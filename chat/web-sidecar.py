#!/usr/bin/env python3
# web-sidecar.py — keyless WEB SEARCH and PAGE READING for the Fold chat, from this computer's own address, through libraries that have already solved it:
#   ddgs         meta-search over DuckDuckGo, Brave, Yahoo, Mojeek, Startpage (text) and Bing, DuckDuckGo, Yahoo (news); it speaks as a browser (primp), which is what Node's fetch could not do
#                (found 2026-10-05: DuckDuckGo answered Node with a bot check and Brave with 429, on the same address where a browser got every result; experiments/source-routing)
#   primp        the browser-impersonating HTTP client, used for page reads
#   trafilatura  main-text extraction and the page's date, instead of a hand-written reader
# Nothing here is a scraper of ours: no selector, no engine parser. What this file adds is only what the suite measured it needs (heimdall websearch.js, 2026-10-05): politeness to an engine, a short cache,
# a cool-down after a bot check, and the page reader's SAFETY: public addresses only, every redirect asked again, a capped body, a time box.
#   python -I web-sidecar.py --serve <socket> <idle-seconds>     stay: answer HTTP on a local unix socket, leave after that long with nothing asked
#   python -I web-sidecar.py --selftest                          check the safety rules and the extraction with no network
# POST /search {"q", "kind": "text"|"news", "n"}  ->  {"ok", "results": [{"title","href","body","date","engine"}], "tried": [{"backend","n","ms","err"}]}
# POST /read   {"url"}                              ->  {"ok", "url", "host", "title", "date", "text"} | {"ok": false, "gap", "why"}
# The privacy door (net-gate.mjs) cannot see a program in python, so the NODE side asks it before every call (web.mjs); this file never decides what may leave.
import concurrent.futures, fcntl, ipaddress, json, os, socket, socketserver, sys, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler

# DECLARED, with the measurement that decided them (experiments/web/RESULTS.md): the engines each kind is asked of, all at once
TEXT_BACKENDS = ("brave", "yahoo", "duckduckgo")
NEWS_BACKENDS = ("bing", "yahoo", "duckduckgo")
LIMITS = dict(min_gap_s=1.2, cache_s=90, cool_down_s=60, page_bytes=1_500_000, text_chars=60_000, page_timeout_s=10, search_timeout_s=9, max_redirects=4, body_chars=500)

_lock = threading.Lock(); _last = {}; _cool = {}; _cache = {}

def public_only(url):
    """(ok, why): an http(s) URL whose host resolves ONLY to public addresses (loopback, private, link-local, CGNAT, multicast, unique-local are refused)"""
    u = urllib.parse.urlsplit(url)
    if u.scheme not in ("http", "https") or not u.hostname: return False, "not an http(s) address"
    if u.hostname == "localhost" or u.hostname.endswith(".localhost"): return False, "this computer"
    try: infos = socket.getaddrinfo(u.hostname, u.port or (443 if u.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except OSError as e: return False, f"no such host ({e.__class__.__name__})"
    for info in infos:
        a = ipaddress.ip_address(info[4][0])
        if not a.is_global or a.is_multicast: return False, f"{a} is not a public address"
    return True, None

def _polite(backend):
    """wait out the minimum gap to one engine; refuse while it is cooling down after a bot check"""
    with _lock:
        now = time.time()
        if _cool.get(backend, 0) > now: return False
        wait = _last.get(backend, 0) + LIMITS["min_gap_s"] - now; _last[backend] = max(now, _last.get(backend, 0) + LIMITS["min_gap_s"])
    if wait > 0: time.sleep(wait)
    return True

def _ask(kind, backend, q, n):
    t0 = time.time()
    if not _polite(backend): return backend, [], dict(backend=backend, n=0, ms=0, err="cooling down after a bot check")
    try:
        from ddgs import DDGS
        d = DDGS(timeout=LIMITS["search_timeout_s"]); res = (d.news if kind == "news" else d.text)(q, backend=backend, max_results=n)
        return backend, res, dict(backend=backend, n=len(res), ms=int((time.time() - t0) * 1000), err=None)
    except Exception as e:
        if "ratelimit" in e.__class__.__name__.lower() or "403" in str(e) or "429" in str(e) or "202" in str(e):
            with _lock: _cool[backend] = time.time() + LIMITS["cool_down_s"]
        return backend, [], dict(backend=backend, n=0, ms=int((time.time() - t0) * 1000), err=f"{e.__class__.__name__}: {str(e)[:80]}")

def search(q, kind="text", n=5):
    q = " ".join(str(q).split())[:300]
    if not q: return dict(ok=False, gap="needs_argument", why="no query")
    key = (kind, q, n); hit = _cache.get(key)
    if hit and time.time() - hit[0] < LIMITS["cache_s"]: return hit[1]
    backends = NEWS_BACKENDS if kind == "news" else TEXT_BACKENDS
    out, tried = {}, []
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(backends)) as ex:
        futs = [ex.submit(_ask, kind, b, q, n) for b in backends]
        for f in concurrent.futures.as_completed(futs, timeout=LIMITS["search_timeout_s"] + 4):
            try: b, res, info = f.result()
            except Exception: continue
            tried.append(info); out[b] = res
    # one list, an engine at a time in turn (so one engine's habits do not fill it), each address once
    merged, seen = [], set()
    for rank in range(n):
        for b in backends:
            r = (out.get(b) or [])[rank:rank + 1]
            if not r: continue
            r = r[0]; href = r.get("href") or r.get("url") or ""
            if not href or href in seen: continue
            seen.add(href); merged.append(dict(title=str(r.get("title") or "")[:200], href=href, body=str(r.get("body") or r.get("excerpt") or "")[:LIMITS["body_chars"]], date=r.get("date"), engine=b))
    res = dict(ok=bool(merged), results=merged, tried=sorted(tried, key=lambda t: t["backend"]), **({} if merged else dict(gap="no_results", why="no engine returned a result")))
    if merged: _cache[key] = (time.time(), res)
    return res

def _json_text(raw):
    """a JSON answer (a search address that returns data) as text: its prose values, in order, one to a line; HTML tags inside a value are dropped. -> (title, text) or None.
    A value is prose when it has a space in it: ids, dates and addresses do not. This is a format reading, not language."""
    import html, re
    try: obj = json.loads(raw)
    except Exception: return None
    lines, title = [], [None]
    def walk(x, key=None):
        if isinstance(x, dict):
            for k, v in x.items(): walk(v, k)
        elif isinstance(x, list):
            for v in x: walk(v, key)
        elif isinstance(x, str):
            t = " ".join(html.unescape(re.sub(r"<[^>]+>", "", x)).split())   # regex-ok: markup in a value, not language
            if " " not in t or t.startswith(("http://", "https://")): return
            if key == "title" and title[0] is None: title[0] = t
            if not lines or lines[-1] != t: lines.append(t)
    walk(obj)
    return (title[0] or "", "\n".join(lines)) if lines else None

def read(url):
    import primp, trafilatura
    c = primp.Client(impersonate="chrome", timeout=LIMITS["page_timeout_s"], follow_redirects=False)
    cur = url
    for hop in range(LIMITS["max_redirects"] + 1):
        ok, why = public_only(cur)
        if not ok: return dict(ok=False, gap="not_public", why=why)
        try: r = c.get(cur)
        except Exception as e: return dict(ok=False, gap="unreachable", why=f"{e.__class__.__name__}: {str(e)[:80]}")
        if 300 <= r.status_code < 400 and r.headers.get("location"): cur = urllib.parse.urljoin(cur, r.headers["location"]); continue
        if r.status_code != 200: return dict(ok=False, gap="refused", why=f"HTTP {r.status_code}")
        raw = r.content[:LIMITS["page_bytes"]]
        if "json" in str(r.headers.get("content-type", "")).lower() or raw[:1] in (b"{", b"["):
            got = _json_text(raw)
            if got: return dict(ok=True, url=cur, host=urllib.parse.urlsplit(cur).hostname, title=got[0][:200], date=None, text=got[1][:LIMITS["text_chars"]])
        text = trafilatura.extract(raw, url=cur, include_comments=False, include_tables=False, favor_recall=True)
        if not text: return dict(ok=False, gap="no_text", why="no main text in the page")
        meta = trafilatura.extract_metadata(raw, default_url=cur)
        return dict(ok=True, url=cur, host=urllib.parse.urlsplit(cur).hostname, title=(getattr(meta, "title", None) or "")[:200], date=getattr(meta, "date", None), text=text[:LIMITS["text_chars"]])
    return dict(ok=False, gap="too_many_redirects", why="more than %d" % LIMITS["max_redirects"])

class Handler(BaseHTTPRequestHandler):
    server_version = "fold-web/1"
    def log_message(self, *a): pass
    def _reply(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        self.server.touched = time.time()
        try:
            n = int(self.headers.get("content-length") or 0)
            if n > 65536: return self._reply(413, dict(ok=False, gap="too_large"))
            body = json.loads(self.rfile.read(n) or b"{}")
            if self.path == "/search": return self._reply(200, search(body.get("q", ""), "news" if body.get("kind") == "news" else "text", max(1, min(10, int(body.get("n", 5))))))
            if self.path == "/read": return self._reply(200, read(str(body.get("url", ""))))
            return self._reply(404, dict(ok=False, gap="not_found"))
        except Exception as e: return self._reply(500, dict(ok=False, gap="error", why=f"{e.__class__.__name__}: {str(e)[:120]}"))
    def do_GET(self):
        self.server.touched = time.time()
        if self.path == "/ping": return self._reply(200, dict(ok=True, backends=dict(text=TEXT_BACKENDS, news=NEWS_BACKENDS)))
        return self._reply(404, dict(ok=False, gap="not_found"))

class Server(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True; allow_reuse_address = True; touched = time.time()

def serve(path, idle):
    lock = open(path + ".lock", "w")
    try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError: return   # another is already serving this socket
    try: os.unlink(path)
    except FileNotFoundError: pass
    srv = Server(path, Handler); os.chmod(path, 0o600)
    def watch():
        while True:
            time.sleep(5)
            if time.time() - srv.touched > idle: os._exit(0)
    threading.Thread(target=watch, daemon=True).start(); srv.serve_forever()

def selftest():
    bad = ["http://127.0.0.1/", "http://localhost/", "http://10.0.0.5/", "http://192.168.1.1/", "http://169.254.169.254/", "http://[::1]/", "http://100.64.0.1/", "ftp://8.8.8.8/", "file:///etc/passwd", "http://224.0.0.1/"]
    good = ["http://8.8.8.8/", "https://1.1.1.1/"]
    r = dict(refused=[u for u in bad if not public_only(u)[0]], wrongly_allowed=[u for u in bad if public_only(u)[0]], allowed=[u for u in good if public_only(u)[0]])
    import trafilatura
    html = "<html><head><title>T</title><meta property='article:published_time' content='2027-03-05'/></head><body><nav>menu menu</nav><article><p>The hearing is scheduled for March 5, 2027. Witnesses will testify.</p><p>More detail follows here in a second paragraph of the story.</p></article><footer>copyright</footer></body></html>"
    t = trafilatura.extract(html.encode(), include_comments=False, favor_recall=True); m = trafilatura.extract_metadata(html.encode())
    r.update(extracted=bool(t) and "March 5, 2027" in t and "menu" not in t, date=str(getattr(m, "date", None)))
    r["ok"] = not r["wrongly_allowed"] and len(r["allowed"]) == len(good) and r["extracted"]
    print(json.dumps(r)); sys.exit(0 if r["ok"] else 1)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["--serve"] and len(a) == 3: serve(a[1], float(a[2]))
    elif a[:1] == ["--selftest"]: selftest()
    else: print(__doc__ or "usage: web-sidecar.py --serve <socket> <idle-seconds> | --selftest", file=sys.stderr); sys.exit(2)
