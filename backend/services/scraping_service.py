import asyncio

import aiohttp

try:
    from scrapers.gamerpower import GamerpowerScraper
    from scrapers.epic import EpicScraper
    from scrapers.steam import SteamScraper
    from scrapers.gog import GOGScraper
    from scrapers.itch import ItchScraper
    from scrapers.indiegala import IndieGalaScraper
    from scrapers.freetogame import FreeToGameScraper
    from scrapers.freesteamkeys import FreeSteamKeysScraper
    from scrapers.nebula import NebulaScraper
    from scrapers.shareware import SharewareScraper
    from scrapers.humble import HumbleScraper
    from scrapers.gamejolt import GameJoltScraper
    from scrapers.giveawayradar import GiveawayRadarScraper
    from scrapers.reddit import RedditScraper
    from scrapers.lowcygier import LowcyGierScraper
except Exception:
    from backend.scrapers.gamerpower import GamerpowerScraper
    from backend.scrapers.epic import EpicScraper
    from backend.scrapers.steam import SteamScraper
    from backend.scrapers.gog import GOGScraper
    from backend.scrapers.itch import ItchScraper
    from backend.scrapers.indiegala import IndieGalaScraper
    from backend.scrapers.freetogame import FreeToGameScraper
    from backend.scrapers.freesteamkeys import FreeSteamKeysScraper
    from backend.scrapers.nebula import NebulaScraper
    from backend.scrapers.shareware import SharewareScraper
    from backend.scrapers.humble import HumbleScraper
    from backend.scrapers.gamejolt import GameJoltScraper
    from backend.scrapers.giveawayradar import GiveawayRadarScraper
    from backend.scrapers.reddit import RedditScraper
    from backend.scrapers.lowcygier import LowcyGierScraper


SCRAPER_CLASSES = [
    GamerpowerScraper, EpicScraper, SteamScraper, GOGScraper,
    IndieGalaScraper, RedditScraper, LowcyGierScraper,
]
# Every scraper file is present and imported. The ones below are opt-in
# because they returned 0 or timed out, and their hanging timeouts dominated
# every scrape. They are NOT dead code and NOT deleted - /api/scrapers reports
# them so the list is visible instead of a comment nobody reads.
# FreeToGame is disabled for a different reason: freetogame.com only indexes
# free-to-play, which is not free-to-keep, so every entry was rejected anyway.
DISABLED_SCRAPERS = {
    "FreeSteamKeys": FreeSteamKeysScraper,
    "Nebula": NebulaScraper,
    "SharewareOnSale": SharewareScraper,
    "Humble": HumbleScraper,
    "GameJolt": GameJoltScraper,
    "GiveawayRadar": GiveawayRadarScraper,
    "FreeToGame": FreeToGameScraper,
    # itch.io: /games/free returns author pages, not giveaways, and
    # the parser stamped price="Free" on every row without reading the
    # store page. That is a false statement in the database, not a
    # cosmetic bug - parked until the price is verified per entry.
    "Itch.io": ItchScraper,
}

# Why each one is parked. This was a comment in the source, and /api/scrapers
# returned status="parked" with no reason, so the dashboard could not tell the
# user anything except that something was off. Comments are not an interface.
PARKED_REASON = {
    "FreeSteamKeys": "zwraca 0 ofert albo timeout — czas oczekiwania dominował każdy przebieg",
    "Nebula": "zwraca 0 ofert albo timeout",
    "SharewareOnSale": "zwraca 0 ofert albo timeout",
    "Humble": "zwraca 0 ofert albo timeout",
    "GameJolt": "zwraca 0 ofert albo timeout",
    "GiveawayRadar": "zwraca 0 ofert albo timeout",
    "FreeToGame": "indeksuje tylko free-to-play, a to nie jest free-to-keep — każdy wpis i tak był odrzucany",
    "Itch.io": "/games/free zwraca strony autorów, nie giveawayy; parser stawiał price=\"Free\" bez czytania strony sklepu",
}


async def run_all_scrapers():
    # One hanging source must never stall the whole run (that was the
    # Nebula/GiveawayRadar story: two dead timeouts dominated every scrape
    # and stacked /api/scrape calls could pile up indefinitely).
    async with aiohttp.ClientSession() as session:
        all_deals = []
        refreshed_sources = set()
        for cls in SCRAPER_CLASSES:
            try:
                scraper = cls(session=session)
                deals = await asyncio.wait_for(scraper.scrape(), timeout=45)
                all_deals.extend(deals)
                refreshed_sources.update(
                    deal.source for deal in deals if getattr(deal, "source", None))
                print(f"[{scraper.name}] Found {len(deals)} deals")
            except asyncio.TimeoutError:
                print(f"[{cls.__name__}] Timeout after 45s, skipped")
            except Exception as e:
                print(f"[{cls.__name__}] Error: {e}")
        return all_deals, refreshed_sources


_scrape_lock = asyncio.Lock()


async def guarded_scrape(save_deals_to_db):
    """A scrape is already expensive; never stack two. Concurrent callers
    get 409 instead of queueing another multi-minute run."""
    if _scrape_lock.locked():
        return None
    async with _scrape_lock:
        deals, refreshed_sources = await run_all_scrapers()
        return save_deals_to_db(deals, refresh_sources=refreshed_sources)
