from datetime import datetime, timezone
from xml.sax.saxutils import escape

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, JSONResponse

try:
    from config import MH_PUBLIC
    from database import Offer, PriceHistory
    from services.offers_service import _canonical_url, _merge_twins, _safe_offer_url
    from services.scraping_service import SCRAPER_CLASSES, DISABLED_SCRAPERS, PARKED_REASON
except Exception:
    from backend.config import MH_PUBLIC
    from backend.database import Offer, PriceHistory
    from backend.services.offers_service import _canonical_url, _merge_twins, _safe_offer_url
    from backend.services.scraping_service import SCRAPER_CLASSES, DISABLED_SCRAPERS, PARKED_REASON

router = APIRouter()

# set by main.py during wiring
SessionFactory = None
guarded_scrape = None


def _sf():
    # compat: tests may monkeypatch main.SessionFactory
    try:
        import main as _main
        sf = getattr(_main, 'SessionFactory', None)
        if sf is not None:
            return sf
    except Exception:
        pass
    return SessionFactory


async def _guarded_scrape():
    try:
        import main as _main
        fn = getattr(_main, 'guarded_scrape', None)
        if fn is not None and fn is not guarded_scrape:
            return await fn()
    except Exception:
        pass
    return await guarded_scrape()


@router.get("/api/scrapers")
async def scrapers_status():
    """Which sources run, which are parked, and why. Exists so the parked
    list is visible somewhere real instead of only in a source comment."""
    active = []
    for cls in SCRAPER_CLASSES:
        active.append({"name": cls.__name__, "module": cls.__module__.split(".")[-1],
                       "status": "active"})
    parked = [{"name": n, "module": c.__module__.split(".")[-1], "status": "parked",
               "reason": PARKED_REASON.get(n, "brak zanotowanego powodu")}
              for n, c in DISABLED_SCRAPERS.items()]
    return {"active": active, "parked": parked,
            "counts": {"active": len(active), "parked": len(parked)}}


MAX_OFFERS_LIMIT = 1000


@router.get("/api/offers")
async def get_offers(source: str = None, search: str = None, limit: int = 1000,
                     nsfw: int = 0):
    # Unbounded limit meant ?limit=1000000000 pulled the whole table into a
    # JSON list; filterlog and db_rows already clamp, this one did not.
    limit = max(1, min(int(limit), MAX_OFFERS_LIMIT))
    session = _sf()()
    try:
        query = session.query(Offer).filter(Offer.is_active == True)
        if not int(nsfw or 0):
            # Treści 18+ tylko na wyraźne żądanie (?nsfw=1 po bramce wieku
            # w UI). Default milczy, żeby przypadkowy rzut oka na API/RSS
            # nie pokazywał dorosłych tytułów. isnot(True) łapie też NULL
            # ze starych wierszy sprzed kolumny.
            query = query.filter(Offer.is_adult.isnot(True))
        if source:
            query = query.filter(Offer.source == source)
        if search:
            # Escape LIKE wildcards, otherwise a search for "_" matches every
            # row and "%" is a full table scan.
            pattern = (search.replace("\\", "\\\\")
                              .replace("%", r"\%")
                              .replace("_", r"\_"))
            query = query.filter(Offer.title.ilike(f"%{pattern}%"))
        # LIMIT w SQL przed sklejaniem obcinałby losowy podzbiór bliźniaków.
        # Przy setkach wierszy taniej dobrać w pamięci i przyciąć po mergu.
        offers = _merge_twins([
            offer for offer in query.order_by(Offer.created_at.desc()).all()
            if _safe_offer_url(offer.url)
        ])[:limit]
        return [
            {
                  "id": o.id, "title": o.title, "url": o.url, "price": o.price,
                  "price_claim": o.price_claim,
                  "price_source": o.price_source,
                  "price_checked": o.price_checked.isoformat() if o.price_checked else None,
                  "original_price": o.original_price, "category": o.category,
                "source": o.source, "description": o.description,
                "image_url": o.image_url, "requires_login": o.requires_login,
                "has_adfly": o.has_adfly, "has_captcha": o.has_captcha,
                "is_adult": o.is_adult,
                "created_at": o.created_at.isoformat() if o.created_at else "",
            }
            for o in offers
        ]
    finally:
        session.close()


@router.get("/api/price-changes")
async def price_changes(limit: int = 30):
    """Ostatnie zmiany cen, najnowsze pierwsze.

    To jedyne miejsce, gdzie widac, ze cena sie zmienila — oferta trzyma
    tylko biezaca wartosc. Bez ruchu sieciowego: czyta to, co zapisal scrape.
    """
    limit = max(1, min(int(limit), 200))
    session = _sf()()
    try:
        rows = (session.query(PriceHistory, Offer)
                .join(Offer, Offer.id == PriceHistory.offer_id)
                .order_by(PriceHistory.seen_at.desc())
                .limit(limit).all())
        rows = [(history, offer) for history, offer in rows
                if _safe_offer_url(offer.url)]
        return {"count": len(rows), "changes": [
            {"offer_id": h.offer_id, "title": o.title, "source": o.source,
             "url": o.url, "price": o.price, "price_claim": h.price_claim,
             "price_source": h.price_source,
             "seen_at": h.seen_at.isoformat() if h.seen_at else None}
            for h, o in rows
        ]}
    finally:
        session.close()


@router.get("/api/stats")
async def get_stats():
    session = _sf()()
    try:
        active = session.query(Offer).filter(Offer.is_active == True).count()
        visible_offers = _merge_twins(
            session.query(Offer)
            .filter(Offer.is_active == True, Offer.is_adult.isnot(True))
            .all())
        total = len(visible_offers)
        sources = {}
        for offer in visible_offers:
            sources[offer.source] = sources.get(offer.source, 0) + 1
        # Ile cen jest zmierzonych, ile tylko zgloszonych, a ile wcale.
        # Strona glowna pokazuje te trzy liczby osobno, bo "darmowe" bez
        # informacji, kto to sprawdzil, jest tym samym klamstwem co kiedys.
        measured = sum((o.price_source or "").startswith("api:")
                       for o in visible_offers)
        claimed = sum((o.price_source or "").startswith("listing:")
                      for o in visible_offers)
        return {
            "total": total, "active": active,
            "sources": sources,
            "price_measured": measured,
            "price_claimed": claimed,
            "price_unknown": total - measured - claimed,
            "last_update": datetime.now(timezone.utc).isoformat(),
        }
    finally:
        session.close()


@router.post("/api/scrape")
async def trigger_scrape():
    wynik = await _guarded_scrape()
    if wynik is None:
        return JSONResponse({"status": "busy", "detail": "scrape already running"}, status_code=409)
    new, updated = wynik
    return {"status": "ok", "new": new, "updated": updated}


@router.get("/api/favorites")
async def get_favorites():
    return {"favorites": []}


@router.get("/api/rss")
async def rss_feed():
    session = _sf()()
    try:
        # RSS nie ma bramki wieku, więc 18+ nigdy tu nie trafia.
        offers = session.query(Offer).filter(Offer.is_active == True,
                                             Offer.is_adult.isnot(True)
                                             ).order_by(Offer.created_at.desc()).limit(50).all()
        offers = [offer for offer in offers if _safe_offer_url(offer.url)]
        # Titles/URLs come from third-party markup. Without escaping, a title
        # like "</title></item><item><title>x" forges feed entries and a
        # "<script>" title lands raw in reader DOMs (confirmed live).
        items = "\n".join([
            f'<item><title>{escape(o.title or "")}</title>'
            f'<link>{escape(o.url or "")}</link>'
            f'<source>{escape(o.source or "")}</source></item>'
            for o in offers
        ])
        rss = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>MatrixHunt Ultimate</title>
<description>Free games aggregator</description>
{items}</channel></rss>"""
        return HTMLResponse(content=rss, media_type="application/xml")
    finally:
        session.close()
