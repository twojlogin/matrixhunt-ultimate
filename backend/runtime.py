import os


def probe_app(port):
    """Who lives on 127.0.0.1:port? 'matrixhunt', 'foreign' or 'closed'.

    TCP first: a cheap connect tells us the port is even taken. Only then
    is HTTP worth probing - doing it the other way round burned two full
    HTTP timeouts on every non-HTTP listener and mislabelled a port with a
    full accept backlog as 'closed'."""
    import socket as _socket
    try:
        s = _socket.create_connection(("127.0.0.1", port), timeout=1)
        s.close()
    except OSError:
        return "closed"

    import json as _json
    from urllib.request import urlopen as _urlopen
    try:
        with _urlopen(f"http://127.0.0.1:{port}/api/stats", timeout=2) as r:
            d = _json.load(r)
            if isinstance(d, dict) and "total" in d and "sources" in d:
                return "matrixhunt"
    except Exception:
        pass
    try:
        with _urlopen(f"http://127.0.0.1:{port}/", timeout=2) as r:
            body = r.read(4000).decode("utf-8", "replace")
            if "MATRIXHUNT" in body:
                return "matrixhunt"
    except Exception:
        pass
    return "foreign"


def find_port(start=None, tries=20):
    """First free loopback port. Occupied ones are identified out loud:
    another MatrixHunt or a foreign app - either way we move on."""
    import socket as _socket
    if start is None:
        env_port = os.environ.get("MH_PORT", "").strip()
        if env_port:
            try:
                start = int(env_port)
            except ValueError:
                raise SystemExit(f"MH_PORT musi być liczbą, dostano: {env_port!r}")
        else:
            start = 8765
    if not (1 <= start <= 65535):
        raise SystemExit(f"MH_PORT poza zakresem 1-65535: {start}")
    for port in range(start, min(start + tries, 65536)):
        s = _socket.socket()
        try:
            s.bind(("127.0.0.1", port))
            s.close()
            if port != start:
                print(f"Port {start} busy, using {port} instead.")
            return port
        except OSError:
            try:
                owner = probe_app(port)
            except Exception:
                owner = "unknown"
            if owner == "matrixhunt":
                print(f"MatrixHunt już działa na porcie {port}. Zatrzymaj istniejącą instancję albo użyj innego portu.")
                raise SystemExit(1)
            print(f"Na porcie {port} działa inna aplikacja ({owner}). Szukam wolnego portu…")
        finally:
            try:
                s.close()
            except Exception:
                pass
    raise RuntimeError("no free loopback port found")


def lock_cors_to_port(app, port):
    """Pin CORS to the port we actually bound.

    The original regex allowed ANY loopback port, so a page served by any
    other local app (localhost:9999) could read /api/client-config and then
    drive every state-changing endpoint with the token - a local-origin
    hijack. The UI is served same-origin, so it never needed CORS at all;
    this only keeps a dev server on the same port working.
    """
    from starlette.middleware.cors import CORSMiddleware
    for mw in app.user_middleware:
        if mw.cls is CORSMiddleware:
            mw.kwargs["allow_origin_regex"] = rf"http://(localhost|127\.0\.0\.1):{port}"
            mw.kwargs["allow_origins"] = []
            return True
    return False
