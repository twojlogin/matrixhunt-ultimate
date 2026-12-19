import json as _json
import re as _re
from datetime import datetime, timezone
from types import SimpleNamespace
from urllib.parse import urlsplit


# Linki do plików wykonywalnych i archiwów nigdy nie są ofertami ze sklepu,
# tylko śmieciem albo wektorem malwaru (szczególnie z Reddita, gdzie postuje
# każdy). Testy D4/D5 pilnowały tego na gotowej bazie, czyli na gapę —
# ta zapora stoi na wejściu i taki URL w ogóle nie dociera do INSERT.
_UNSAFE_FILE_EXT = (".exe", ".msi", ".bat", ".cmd", ".sh", ".scr", ".com",
                    ".pif", ".jar", ".zip", ".rar", ".7z", ".tar", ".gz")

# Śmieciowe parametry, które mnożą "różne" URLe do tej samej strony.
_TRACKING_PARAMS = ("utm_source", "utm_medium", "utm_campaign", "utm_term",
                    "utm_content", "fbclid", "gclid", "msclkid")


def _is_unsafe_file_url(url):
    """True, gdy URL wskazuje wprost plik wykonywalny / archiwum."""
    try:
        from urllib.parse import unquote
        path = unquote(urlsplit(url).path).lower()
    except Exception:
        return True
    return path.endswith(_UNSAFE_FILE_EXT)


def _safe_offer_url(url):
    try:
        parts = urlsplit(url)
    except (TypeError, ValueError):
        return False
    return bool(
        parts.scheme.lower() in ("http", "https")
        and parts.hostname
        and parts.username is None
        and parts.password is None
        and not _is_unsafe_file_url(url)
    )


def _canonical_url(url):
    """Jedna postać URL-a do porównań i zapisu: mały host, bez zbędnego
    slasha na końcu, bez parametrów śledzących, bez kotwicy. Bez tego ten sam
    giveaway spod .../gra/?utm_source=x i .../gra/ lądował w bazie dwa razy
    i dashboard pokazywał bliźniaki jeden pod drugim."""
    try:
        from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        if not host:
            return url
        netloc = f"[{host}]" if ":" in host else host
        default_port = {"http": 80, "https": 443}.get(parts.scheme.lower())
        if parts.port and parts.port != default_port:
            netloc += f":{parts.port}"
        path = parts.path or ""
        if len(path) > 1 and path.endswith("/"):
            path = path[:-1]
        q = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
             if k.lower() not in _TRACKING_PARAMS]
        q.sort()
        return urlunsplit((parts.scheme.lower(), netloc, path,
                           urlencode(q), ""))
    except Exception:
        return url


def _norm_title(title):
    """Tytuł do porównań: małe litery, bez interpunkcji, pojedyncze spacje."""
    t = (_re.sub(r"[^\w\s]", "", (title or "").lower(), flags=_re.UNICODE))
    return _re.sub(r"\s+", " ", t).strip()


def _merge_twins(offers):
    """Skleja bliźniaki między źródłami: ta sama gra z Epic (api:) i opisana
    w artykule Łowców / GamerPower (listing:) to jeden wiersz na stronie.
    Zostaje pomiar ze sklepu albo nowszy wpis; artykuły znikają z listy,
    ale ich URLe dalej żyją w bazie (nic nie kasujemy).

    Ostrożnie z podciągami: krótszy tytuł musi mieć min. 8 znaków i pasować
    na granicach słów, żeby "Doom" nie zjadł "Doom 2016".
    """
    if len(offers) < 2:
        return offers
    norm = [_norm_title(o.title) for o in offers]
    keep = [True] * len(offers)

    def _rank(i):
        o = offers[i]
        api = 1 if (o.price_source or "").startswith("api:") else 0
        ts = o.created_at.isoformat() if o.created_at else ""
        return (api, ts)

    # 1) dokładne duplikaty znormalizowanego tytułu: jeden zostaje.
    seen_title = {}
    for i, n in enumerate(norm):
        if not n:
            continue
        if n in seen_title:
            j = seen_title[n]
            kill = i if _rank(i) < _rank(j) else j
            keep[kill] = False
            seen_title[n] = j if kill == i else i
        else:
            seen_title[n] = i
    # 2) artykuł (listing) opisujący grę ze sklepu (api:) znika z listy.
    prim = [i for i in range(len(offers))
            if keep[i] and (offers[i].price_source or "").startswith("api:")
            and len(norm[i]) >= 8]
    for i in range(len(offers)):
        if not keep[i] or (offers[i].price_source or "").startswith("api:"):
            continue
        for j in prim:
            if _re.search(r"(?<!\w)" + _re.escape(norm[j]) + r"(?!\w)", norm[i]):
                keep[i] = False
                break
    return [o for k, o in enumerate(offers) if keep[k]]


def _apply_price(offer, deal):
    """Przepisuje cene na istniejacym wierszu. True, gdy cos sie zmienilo.

    Wiersze trzymaja sie po URL, wiec bez tego poprawiony scraper nigdy nie
    naprawilby ceny zapisanej wczesniej zle. Nie pozwalamy tez, by twierdzenie
    ze strony zrodlowej nadpisalo pomiar z API sklepu.
    """
    stare_api = (offer.price_source or "").startswith("api:")
    nowe_api = (getattr(deal, "price_source", "") or "").startswith("api:")
    if stare_api and not nowe_api:
        return False
    nowe = (deal.price, getattr(deal, "price_claim", None),
            getattr(deal, "price_source", None))
    if nowe == (offer.price, offer.price_claim, offer.price_source):
        return False
    offer.price, offer.price_claim, offer.price_source = nowe
    offer.price_checked = datetime.now(timezone.utc)
    return True


def save_deals_to_db(deals, refresh_sources=(), *, session_factory, Offer, PriceHistory):
    session = session_factory()
    new_count = 0
    updated_count = 0
    try:
        # Only the URLs this batch actually collides with need checking.
        # Pulling every stored URL into a set loaded the whole column into
        # memory on each scrape, then copied it a second time into `seen`;
        # on a large catalog that is tens of thousands of rows for nothing.
        batch_urls = set()
        for d in deals:
            if getattr(d, "url", None):
                batch_urls.add(_canonical_url(d.url))
        existing = {}
        if batch_urls:
            for o in session.query(Offer).filter(Offer.url.in_(batch_urls)):
                existing[_canonical_url(o.url)] = o
        seen = set()
        seen_by_source = {}

        for deal in deals:
            if not deal.url or _canonical_url(deal.url) in seen:
                continue
            # Scrapers parse hostile third-party markup; only http(s) links
            # may reach the DB. Anything else (javascript:, data:, ...) would
            # flow into href/src attributes on the dashboard. Host check too:
            # "http://" passes a prefix test and is not a usable link.
            if not _safe_offer_url(deal.url):
                continue
            canon = _canonical_url(deal.url)
            seen.add(canon)
            source = getattr(deal, "source", None)
            if source:
                seen_by_source.setdefault(source, set()).add(canon)

            znany = existing.get(canon)
            if znany is not None:
                znany.is_active = True
                # Re-running a scrape has to refresh the price. Keys are URLs,
                # and skipping known ones meant a scraper fixed today could
                # never repair a price it wrote wrong yesterday. Only a deal
                # that carries a source may overwrite, so a scraper that did
                # not check cannot wipe a figure another source did measure.
                if getattr(deal, "price_source", None) and _apply_price(znany, deal):
                    # Historia zapisuje stan PO zmianie; poprzedni wiersz
                    # historii alba poprzednia wartosc oferty sa punktem
                    # odniesienia. Bez tego "sprawdz zmiany" nie mialoby czego
                    # pokazac, bo oferta trzyma tylko biezaca cene.
                    session.add(PriceHistory(
                        offer_id=znany.id,
                        price_claim=znany.price_claim,
                        price_source=znany.price_source,
                    ))
                    updated_count += 1
                continue

            offer = Offer(
                title=deal.title, url=canon, price=deal.price,
                price_claim=getattr(deal, "price_claim", None),
                price_source=getattr(deal, "price_source", None),
                price_checked=(datetime.now(timezone.utc)
                               if getattr(deal, "price_source", None) else None),
                original_price=deal.original_price, category=deal.category,
                source=deal.source, description=deal.description,
                image_url=deal.image_url, requires_login=deal.requires_login,
                has_adfly=deal.has_adfly, has_captcha=deal.has_captcha,
                is_adult=deal.is_adult,
            )
            session.add(offer)
            existing[canon] = offer
            new_count += 1

        # A non-empty scraper result is a usable snapshot for that source.
        # Retire its old URLs that have disappeared, but keep the last-known
        # catalog when a scraper times out, fails, or returns no valid deals.
        for source in refresh_sources:
            current_urls = seen_by_source.get(source)
            if not current_urls:
                continue
            stale = (session.query(Offer)
                     .filter(Offer.source == source, Offer.is_active == True)
                     .all())
            for offer in stale:
                if _canonical_url(offer.url) not in current_urls:
                    offer.is_active = False

        session.commit()
    except Exception as e:
        session.rollback()
        # Swallowing this made /api/scrape answer {"status":"ok","new":0}
        # with HTTP 200 after a total write failure, so a broken DB looked
        # exactly like a quiet night. Report it.
        print(f"DB Error: {e}")
        raise
    finally:
        session.close()
    return new_count, updated_count


def load_seed_catalog(*, data_dir, session_factory, Offer, PriceHistory):
    """Insert the curated permanent-free catalog when the DB is near-empty.

    Only 1-2 scrapers return live deals on a good day, so a fresh install
    would otherwise show a near-empty page. Seeds are verified (Steam API
    is_free / live page check at build time) and idempotent via URL dedupe.
    Normal operation (DB >= 20 rows) is untouched.
    """
    try:
        seeds = _json.loads((data_dir / "seed_offers.json").read_text())
    except Exception as e:
        print(f"Seed catalog unreadable: {e}")
        return 0
    return save_deals_to_db([
        SimpleNamespace(title=s["title"], url=s["url"],
                        price=s.get("price", ""),
                        price_claim=s.get("price_claim") or s.get("price") or "Free",
                        price_source=s.get("price_source", "listing:seed-catalog"),
                        original_price="", category=s.get("category", "games"),
                        source=s.get("source", "SeedCatalog"),
                        description=s.get("description", ""), image_url="",
                        requires_login=False, has_adfly=False, has_captcha=False,
                        is_adult=False)
        for s in seeds if s.get("title") and s.get("url")
    ], session_factory=session_factory, Offer=Offer, PriceHistory=PriceHistory)
