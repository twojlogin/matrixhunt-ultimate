        (function () {
            // Internal destinations only. Anything else must arrive as ?url=
            // and goes through the /api/clean sanitiser, never raw.
            var PAGES = {
                '/': 'DASHBOARD',
                '/pad': 'PAD TEST',
                '/retro': 'RETRO HUB',
                '/wiki': 'WIKI',
                '/bookmarks': 'BOOKMARKS',
                '/flash': 'FLASH PLAYER',
                '/muzeum': 'MUZEUM'
            };

            var params = new URLSearchParams(location.search);
            var page = params.get('page');
            var url = params.get('url');
            var frame = document.getElementById('viewer-frame');
            var srcEl = document.getElementById('viewer-src');
            var badge = document.getElementById('viewer-badge');
            var orig = document.getElementById('viewer-original');
            var errBox = document.getElementById('viewer-error');

            function fail(html) {
                frame.style.display = 'none';
                errBox.style.display = 'block';
                errBox.textContent = html;
            }

            // Tylko http(s) — blokuje javascript:, data:, vbscript: itp.
            function safeUrl(raw) {
                try {
                    var u = new URL(raw);
                    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
                } catch (e) {}
                return null;
            }

            // Wewnętrzne strony — hartkodowane ścieżki, nigdy surowy parametr page.
            if (page && PAGES[page]) {
                srcEl.textContent = (window.mhLang ? window.mhLang.t('nav.home') : 'MATRIXHUNT') + ' :: ' + PAGES[page];
                badge.textContent = window.mhLang ? window.mhLang.t('viewer.internal') : 'INTERNAL';
                badge.style.display = 'none';
                orig.style.display = 'none';
                if (page === '/') frame.src = '/';
                else if (page === '/pad') frame.src = '/pad';
                else if (page === '/retro') frame.src = '/retro';
                else if (page === '/wiki') frame.src = '/wiki';
                else if (page === '/bookmarks') frame.src = '/bookmarks';
                else if (page === '/flash') frame.src = '/flash';
                else if (page === '/muzeum') frame.src = '/muzeum';
            } else if (url && /^https?:\/\//i.test(url)) {
                // Third-party sites: cleaned snapshot via the proxy.
                var host = '';
                try { host = new URL(url).hostname; } catch (e) { host = url; }
                srcEl.textContent = (window.mhLang ? window.mhLang.t('viewer.cleaned') : 'CLEANED') + ' :: ' + host;
                badge.textContent = window.mhLang ? window.mhLang.t('viewer.antysyf') : 'ANTYSYF ON';
                var su = safeUrl(url);
                if (su) {
                    orig.href = su;
                    frame.src = cleanUrl(su);
                }
                // --- link doctor: werdykt, bez pobierania treści strony ---
                try {
                    var banner = document.getElementById('ld-verdict');
                    if (!banner) {
                        banner = document.createElement('div');
                        banner.id = 'ld-verdict';
                        banner.style.cssText = 'padding:6px 10px;font-size:0.8em;border-bottom:1px solid var(--green);';
                        frame.parentNode.insertBefore(banner, frame);
                    }
                    banner.style.color = 'var(--green)';
                    banner.textContent = 'LINK DOCTOR: sprawdzam…';
                    if (su) fetch('/api/linkcheck?url=' + encodeURIComponent(su), { cache: 'no-store' })
                        .then(function (r) { return r.json(); })
                        .then(function (d) {
                            var label = d.verdict === 'zablokuj' ? 'ZABLOKUJ'
                                      : d.verdict === 'ostrzez' ? 'OSTRZEŻENIE'
                                      : d.verdict === 'nieznany' ? 'NIEZNANE' : 'OK';
                            banner.style.color = d.verdict === 'zablokuj' ? '#f66'
                                              : d.verdict === 'ostrzez' ? '#fc0' : 'var(--green)';
                            var why = (d.reasons || []).map(function (x) { return x.text; }).join(' · ');
                            // textContent, nie innerHTML: powody mogą pochodzić z sieci.
                            banner.textContent = 'LINK DOCTOR: ' + label + (why ? ' — ' + why : '');
                        })
                        .catch(function () { banner.textContent = 'LINK DOCTOR: nie udało się sprawdzić'; });
                } catch (e) {}
                frame.addEventListener('load', function () {
                    try {
                        var doc = frame.contentDocument;
                        if (doc) doc.addEventListener('click', function (ev) {
                            var target = ev.target && ev.target.nodeType === 1
                                ? ev.target : ev.target && ev.target.parentElement;
                            var link = target && target.closest
                                ? target.closest('a[href]') : null;
                            if (!link) return;
                            var destination;
                            try { destination = new URL(link.href, doc.location.href); }
                            catch (e) { return; }
                            if (destination.protocol !== 'http:' &&
                                destination.protocol !== 'https:') return;
                            if (destination.origin === window.location.origin) return;
                            ev.preventDefault();
                            ev.stopPropagation();
                            window.location.href = '/view?url=' +
                                encodeURIComponent(destination.href);
                        }, true);
                    } catch (e) {}
                    // The proxy answers JSON errors with 4xx/5xx; an empty
                    // document here means the clean failed - offer the raw link.
                    try {
                        var doc = frame.contentDocument;
                        if (doc && doc.body && doc.body.children.length === 0 &&
                            (doc.body.textContent || '').indexOf('{') === 0) {
                            fail((window.mhLang && document.documentElement.getAttribute('data-lang') === 'pl' ? 'CZYSZCZENIE NIEUDANE: ' : 'CLEAN FAILED: ') + doc.body.textContent);
                            var a = document.createElement('a');
                            var su = safeUrl(url);
                            if (su) a.href = su;
                            a.target = '_blank';
                            a.rel = 'noopener';
                            a.textContent = 'OPEN ORIGINAL INSTEAD ↗';
                            errBox.appendChild(document.createElement('br'));
                            errBox.appendChild(a);
                        }
                    } catch (e) { /* cross-origin - content loaded fine */ }
                });
            } else {
                // Goły /view to nie błąd — to strona startowa: wklej URL
                // albo skocz do sklepowego logowania. (Kiedyś był tu tylko
                // komunikat NO PAGE i wyglądało na zepsute.)
                srcEl.textContent = window.mhLang ? window.mhLang.t('viewer.start') : 'VIEWER';
                frame.style.display = 'none';
                errBox.style.display = 'block';
                var chores = '';
                try {
                    chores = Object.keys(PAGES).map(function (p) {
                        return '<a href="/view?page=' + p + '">' + PAGES[p] + '</a>';
                    }).join(' · ');
                } catch (e) { chores = ''; }
                errBox.innerHTML =
                    '<div style="text-align:center;padding:20px;">' +
                    '<div style="font-size:1.1em;letter-spacing:3px;margin-bottom:12px;">' +
                    (window.mhLang ? window.mhLang.t('viewer.paste') : 'PASTE A STORE URL') + '</div>' +
                    '<input id="viewer-start-url" type="text" placeholder="https://…" ' +
                    'style="width:min(480px,90%);padding:10px;background:#000;color:var(--green);' +
                    'border:1px solid var(--green);font-family:inherit;"> ' +
                    '<button id="viewer-start-go" type="button" style="padding:10px 18px;">GO »</button>' +
                    '<div class="hint" style="margin-top:12px;">' + chores + '</div></div>';
                var goBtn = document.getElementById('viewer-start-go');
                var goInput = document.getElementById('viewer-start-url');
                var goFn = function () {
                    var u = (goInput && goInput.value || '').trim();
                    if (/^https?:\/\//i.test(u)) location.search = '?url=' + encodeURIComponent(u);
                };
                if (goBtn) goBtn.addEventListener('click', goFn);
                if (goInput) goInput.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter') goFn();
                });
            }

            // ---- privacy panel ----
            var privProxy = document.getElementById('priv-proxy');
            var privTor = document.getElementById('priv-tor');
            var privTorReach = document.getElementById('priv-tor-reach');
            var privUpstream = document.getElementById('priv-upstream');
            var privSessions = document.getElementById('priv-sessions');

            // Tryb ulotny: ciasteczka tylko w RAM serwera, nigdy na dysk.
            // Trzymane w sessionStorage, więc umiera razem z kartą.
            var ephemeral = false;
            try { ephemeral = sessionStorage.getItem('mh_eph') === '1'; } catch (e) {}
            function cleanUrl(u) {
                return '/api/clean?url=' + encodeURIComponent(u) + (ephemeral ? '&ephemeral=1' : '');
            }
            function paintEph() {
                var b = document.getElementById('priv-eph');
                var t = document.getElementById('priv-eph-btn');
                if (b) b.textContent = ephemeral ? 'ON (RAM tylko)' : 'OFF';
                if (t) t.textContent = ephemeral ? 'TURN OFF' : 'TURN ON';
            }

            function setSetting(key, value, onDone) {
                fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: key, value: value })
                }).then(function (r) { return r.json(); }).then(function (s) {
                    if (s && s.error) { alert('SETTINGS: ' + s.error); return; }
                    refreshSettings();
                    document.dispatchEvent(new CustomEvent('mh:settingschange', { detail: s }));
                    if (onDone) onDone(s);
                }).catch(function () { alert('SETTINGS UNREACHABLE'); });
            }

            function refreshSettings() {
                fetch('/api/settings', { cache: 'no-store' }).then(function (r) {
                    return r.json();
                }).then(function (s) {
                    privProxy.textContent = s.proxy_clean ? 'ON' : 'OFF';
                    privTor.textContent = s.tor ? 'ON' : 'OFF';
                    privTorReach.textContent = s.tor_reachable
                        ? '(exit reachable ✓)' : '(no Tor on 127.0.0.1:9050)';
                    privUpstream.value = s.upstream_proxy || '';
                }).catch(function () {});
                var host = '';
                try { host = new URL(url || 'http://x').hostname; } catch (e) {}
                if (host && host !== 'x') {
                    fetch('/api/sessions').then(function (r) {
                        return r.json();
                    }).then(function (all) {
                        var hit = null;
                        Object.keys(all).forEach(function (k) {
                            if (host.indexOf(k) !== -1 || k.indexOf(host) !== -1) hit = all[k];
                        });
                        var txt = hit
                            ? host + ' (' + hit.cookies + ' cookies)' : 'none for this site';
                        // Dopnij sesje ulotne (RAM) — to osobna półka.
                        fetch('/api/sessions-ephemeral').then(function (r) {
                            return r.json();
                        }).then(function (d) {
                            var eph = (d && d.ephemeral) || {};
                            var ehit = null;
                            Object.keys(eph).forEach(function (k) {
                                if (host.indexOf(k) !== -1 || k.indexOf(host) !== -1) ehit = eph[k];
                            });
                            if (ehit) txt += ' + ' + ehit.cookies + ' ulotne (RAM)';
                            privSessions.textContent = txt;
                        }).catch(function () {
                            privSessions.textContent = txt;
                        });
                    }).catch(function () {});
                } else {
                    privSessions.textContent = 'n/a (internal page)';
                }
            }

            document.getElementById('priv-proxy-btn').addEventListener('click', function () {
                setSetting('proxy_clean', !(privProxy.textContent === 'ON'));
            });
            document.getElementById('priv-tor-btn').addEventListener('click', function () {
                setSetting('tor', !(privTor.textContent === 'ON'));
            });
            document.getElementById('priv-upstream-btn').addEventListener('click', function () {
                setSetting('upstream_proxy', privUpstream.value.trim());
            });
            document.getElementById('priv-net-btn').addEventListener('click', function () {
                var el = document.getElementById('priv-net');
                el.textContent = 'checking…';
                fetch('/api/netcheck', { cache: 'no-store' }).then(function (r) {
                    return r.json();
                }).then(function (d) {
                    var a = (d.direct && d.direct.ip) || '?';
                    var b = (d.egress && d.egress.ip) || '?';
                    var tor = d.egress && d.egress.is_tor ? ' [Tor ✓]' : '';
                    el.textContent = 'YOU ' + a + ' → EXIT ' + b + ' (via ' + d.via + ')' + tor +
                        (d.routed ? '' : ' — same IP, no rerouting active');
                }).catch(function () { el.textContent = 'check failed'; });
            });
            document.getElementById('priv-forget-site').addEventListener('click', function () {
                var host = '';
                try { host = new URL(url).hostname; } catch (e) { return alert('NO SITE LOADED'); }
                fetch('/api/sessions/' + encodeURIComponent(host), { method: 'DELETE' })
                    .then(function () { refreshSettings(); });
            });
            document.getElementById('priv-forget-all').addEventListener('click', function () {
                if (!confirm('Forget ALL site sessions?')) return;
                fetch('/api/sessions', { method: 'DELETE' }).then(function () { refreshSettings(); });
            });
            paintEph();
            document.getElementById('priv-eph-btn').addEventListener('click', function () {
                ephemeral = !ephemeral;
                try {
                    if (ephemeral) sessionStorage.setItem('mh_eph', '1');
                    else sessionStorage.removeItem('mh_eph');
                } catch (e) {}
                paintEph();
                // Przeładuj bieżącą stronę w nowym trybie.
                if (url && /^https?:\/\//i.test(url)) {
                    var su2 = safeUrl(url);
                    if (su2) frame.src = cleanUrl(su2);
                }
                refreshSettings();
            });
            document.getElementById('priv-eph-forget').addEventListener('click', function () {
                fetch('/api/sessions-ephemeral', { method: 'DELETE' })
                    .then(function () { refreshSettings(); });
            });
            refreshSettings();

            // ---- filter lists (menedżer w stylu uBlock) ----
            var listsBox = document.getElementById('filter-lists');
            var customListsBox = document.getElementById('custom-lists');
            var logBox = document.getElementById('filter-log');
            var BUILTIN = ['easylist', 'easyprivacy', 'polish', 'badware'];
            var lastLists = null;   // ostatnia odpowiedź /api/filterlists
            var lastLog = [];       // ostatni log (akcje z przycisków)

            function escHtml(s) {
                return String(s == null ? '' : s).replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            }
            function fetchSettings() {
                return fetch('/api/settings', { cache: 'no-store' })
                    .then(function (r) { return r.json(); });
            }

            function setLists(patch) {
                return fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'filter_lists', value: patch })
                }).then(function (r) { return r.json(); }).then(function () {
                    refreshFilters();
                });
            }
            function saveCustomLists(arr) {
                return fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'custom_lists', value: arr })
                }).then(function (r) { return r.json(); }).then(function (s) {
                    if (s && s.error) { alert('LISTY: ' + s.error); return; }
                    // Świeżo dodana lista nie ma jeszcze reguł w cache - ściągnij.
                    return fetch('/api/filterlists/refresh', { method: 'POST' })
                        .then(function () { refreshFilters(); });
                });
            }
            function paintPower(on) {
                var b = document.getElementById('filters-power');
                if (b) { b.textContent = on ? 'ON' : 'OFF'; b.style.opacity = on ? '1' : '0.5'; }
                var sm = document.getElementById('filters-summary');
                if (sm) sm.textContent = 'FILTER LISTS [' + (on ? 'ON' : 'OFF') +
                    ']: subscriptions, custom rules, block log';
            }
            function toggleCustom(list, on) {
                fetchSettings().then(function (s) {
                    var arr = (s.custom_lists || []).map(function (x) {
                        return { url: x.url, name: x.name, enabled: x.url === list.url ? on : x.enabled };
                    });
                    saveCustomLists(arr);
                });
            }
            function removeCustom(list) {
                if (!confirm('Usunąć listę ' + (list.name || list.url) + '?')) return;
                fetchSettings().then(function (s) {
                    var arr = (s.custom_lists || []).filter(function (x) { return x.url !== list.url; });
                    saveCustomLists(arr);
                });
            }
            function disableList(listId) {
                if (BUILTIN.indexOf(listId) >= 0) {
                    fetchSettings().then(function (s) {
                        var patch = {};
                        BUILTIN.forEach(function (id) { patch[id] = !((s.filter_lists || {})[id] === false); });
                        patch[listId] = false;
                        setLists(patch);
                    });
                } else if (listId.indexOf('custom-') === 0) {
                    var cl = ((lastLists && lastLists.custom_lists) || [])
                        .filter(function (x) { return x.id === listId; })[0];
                    if (cl) toggleCustom(cl, false);
                } else {
                    alert('To reguła z Twoich reguł — dopisz wyjątek @@ albo wyłącz ją w polu "Your rules".');
                }
            }
            function addException(rule) {
                var text = rule || '';
                if (!text) return;
                if (text.indexOf('@@') !== 0) text = '@@' + text;
                fetchSettings().then(function (s) {
                    var cur = s.custom_rules || '';
                    if (cur.split('\n').some(function (l) { return l.trim() === text; })) {
                        alert('wyjątek już jest');
                        return;
                    }
                    var nv = (cur ? cur.replace(/\s*$/, '') + '\n' : '') + text;
                    fetch('/api/settings', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ key: 'custom_rules', value: nv })
                    }).then(function (r) { return r.json(); }).then(function (res) {
                        if (res && res.error) alert('RULES: ' + res.error);
                        else refreshFilters();
                    });
                });
            }

            function refreshFilters() {
                fetch('/api/filterlists', { cache: 'no-store' }).then(function (r) {
                    return r.json();
                }).then(function (d) {
                    lastLists = d;
                    paintPower(d.filters_enabled);
                    listsBox.innerHTML = '';
                    d.lists.forEach(function (l) {
                        var row = document.createElement('div');
                        row.className = 'priv-row';
                        var upd = l.updated ? new Date(l.updated * 1000).toLocaleDateString() : 'never';
                        row.innerHTML = '<button type="button" class="onoff">' + (l.enabled ? 'ON' : 'OFF') + '</button>' +
                            '<span><b>' + escHtml(l.name) + '</b> <span class="hint">' + l.rules + ' rules, updated ' + upd +
                            (l.error ? ' <b>ERR: ' + escHtml(l.error) + '</b>' : '') + '</span></span>';
                        row.querySelector('button').addEventListener('click', function () {
                            var patch = {};
                            d.lists.forEach(function (o) { patch[o.id] = o.enabled; });
                            patch[l.id] = !l.enabled;
                            setLists(patch);
                        });
                        listsBox.appendChild(row);
                    });
                    customListsBox.innerHTML = '';
                    (d.custom_lists || []).forEach(function (l) {
                        var row = document.createElement('div');
                        row.className = 'priv-row';
                        var upd = l.updated ? new Date(l.updated * 1000).toLocaleDateString() : 'never';
                        row.innerHTML = '<button type="button" class="onoff">' + (l.enabled ? 'ON' : 'OFF') + '</button>' +
                            '<span><b>' + escHtml(l.name || l.url) + '</b> <span class="hint">' + l.rules +
                            ' rules, updated ' + upd + '</span></span>' +
                            '<button type="button">USUŃ</button>';
                        var btns = row.querySelectorAll('button');
                        btns[0].addEventListener('click', function () { toggleCustom(l, !l.enabled); });
                        btns[btns.length - 1].addEventListener('click', function () { removeCustom(l); });
                        customListsBox.appendChild(row);
                    });
                    var ta = document.getElementById('custom-rules');
                    if (document.activeElement !== ta) {
                        fetchSettings().then(function (s) {
                            if (document.activeElement !== ta) ta.value = s.custom_rules || '';
                        }).catch(function () {});
                    }
                    document.getElementById('filters-status').textContent =
                        'moje listy: ' + (d.custom_lists || []).length +
                        ' · reguły własne: ' + d.custom_rules;
                }).catch(function () {});
                var host = '';
                try { host = url ? new URL(url).hostname : (page || ''); } catch (e) {}
                fetch('/api/filterlog?limit=50' + (host ? '&host=' + encodeURIComponent(host) : ''),
                    { cache: 'no-store' }).then(function (r) {
                    return r.json();
                }).then(function (items) {
                    lastLog = items;
                    logBox.innerHTML = items.length ? items.map(function (e, i) {
                        return '<div class="hit">✕ ' + escHtml(e.resource) +
                            '<br><span class="rule">' + escHtml(e.rule) + ' [' + escHtml(e.list) + ']</span>' +
                            '<br><button type="button" data-i="' + i + '" data-act="off">wyłącz listę</button> ' +
                            '<button type="button" data-i="' + i + '" data-act="exc">dodaj wyjątek @@</button></div>';
                    }).join('') : '<div class="hit">nothing blocked on this page yet</div>';
                }).catch(function () {});
            }

            document.getElementById('filters-power').addEventListener('click', function () {
                var on = this.textContent === 'ON';
                fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'filters_enabled', value: !on })
                }).then(function (r) { return r.json(); }).then(function (s) {
                    if (s && s.error) { alert('SETTINGS: ' + s.error); return; }
                    refreshFilters();
                });
            });
            document.getElementById('custom-list-add').addEventListener('click', function () {
                var u = document.getElementById('custom-list-url').value.trim();
                var n = document.getElementById('custom-list-name').value.trim();
                if (!/^https?:\/\//i.test(u)) { alert('URL musi być http(s)'); return; }
                fetchSettings().then(function (s) {
                    var arr = (s.custom_lists || []).slice();
                    if (arr.some(function (x) { return x.url === u; })) { alert('już dodana'); return; }
                    arr.push({ url: u, name: n, enabled: true });
                    document.getElementById('custom-list-url').value = '';
                    document.getElementById('custom-list-name').value = '';
                    saveCustomLists(arr);
                });
            });
            logBox.addEventListener('click', function (ev) {
                var b = ev.target.closest ? ev.target.closest('button') : null;
                if (!b) return;
                var i = b.getAttribute('data-i');
                if (i === null) return;
                var e = lastLog[+i];
                if (!e) return;
                if (b.getAttribute('data-act') === 'off') disableList(e.list);
                else addException(e.rule);
            });
            document.getElementById('filters-refresh').addEventListener('click', function () {
                document.getElementById('filters-status').textContent = 'updating…';
                fetch('/api/filterlists/refresh', { method: 'POST' }).then(function () {
                    refreshFilters();
                });
            });
            document.getElementById('custom-save').addEventListener('click', function () {
                fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'custom_rules', value: document.getElementById('custom-rules').value })
                }).then(function (r) { return r.json(); }).then(function (s) {
                    if (s && s.error) alert('RULES: ' + s.error);
                    else refreshFilters();
                });
            });
            refreshFilters();
        })();
    
