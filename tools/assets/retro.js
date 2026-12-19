tml>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="referrer" content="no-referrer">
    <script>try{var _l=localStorage.getItem('mh_lang');if(_l!=='pl'&&_l!=='en'){_l=(navigator.language||'en').toLowerCase().indexOf('pl')===0?'pl':'en';}document.documentElement.setAttribute('data-lang',_l);}catch(e){document.documentElement.setAttribute('data-lang','en');}</script>
    <script>try{var _t=localStorage.getItem('mh_theme');document.documentElement.setAttribute('data-theme',_t==='matrix'||_t==='night'||_t==='day'?_t:'night')}catch(e){document.documentElement.setAttribute('data-theme','night')}</script>
    <title>MATRIXHUNT // RETRO HUB</title>
    <style>
        :root { --green:#0f0; --dim:rgba(0,255,0,.12); --bg:#000; --card:rgba(0,18,0,.88); --border:rgba(0,255,0,.28); --glow:0 0 10px #0f0,0 0 24px rgba(0,255,0,.18); --font:'Courier New',monospace; --red:#ff5c5c; --orange:#ff9f43; --cyan:#52ffff; --muted:rgba(0,255,0,.62); }
        * { box-sizing:border-box; margin:0; padding:0; }
        body { background:var(--bg); color:var(--green); font-family:var(--font); min-height:100vh; }
        canvas#matrix-bg,.scanlines { position:fixed; inset:0; width:100%; height:100%; pointer-events:none; }
        canvas#matrix-bg { z-index:0; } .scanlines { z-index:1; background:repeating-linear-gradient(0deg,rgba(0,0,0,.14) 0,rgba(0,0,0,.14) 1px,transparent 1px,transparent 3px); }
        .container { position:relative; z-index:2; max-width:1240px; margin:0 auto; padding:20px 14px 60px; }
        header { text-align:center; margin-bottom:18px; }
        header h1 { display:inline-block; padding:12px 28px; border:2px solid var(--green); background:rgba(0,20,0,.92); letter-spacing:5px; text-shadow:var(--glow); font-size:clamp(1.4rem,4vw,2.2rem); }
        .lead { margin-top:10px; color:var(--muted); font-size:.82rem; letter-spacing:1px; }
        .nav-tabs { display:flex; flex-wrap:wrap; gap:6px; margin:18px 0 0; }
        .nav-tab { flex:1 1 120px; padding:11px 10px; background:rgba(0,12,0,.9); color:var(--green); border:1px solid var(--border); cursor:pointer; font:inherit; font-size:.72rem; letter-spacing:1px; text-transform:uppercase; }
        .nav-tab:hover,.nav-tab.active { background:var(--green); color:#000; box-shadow:var(--glow); }
        .tab-content { display:none; padding-top:18px; } .tab-content.active { display:block; }
        .section-title { margin:22px 0 12px; padding-bottom:6px; border-bottom:1px solid var(--border); font-size:1rem; letter-spacing:3px; text-shadow:var(--glow); }
        .note { background:rgba(0,0,0,.65); border:1px solid var(--border); color:var(--muted); padding:10px 12px; font-size:.74rem; margin-bottom:14px; }
        .note.warn { border-color:rgba(255,159,67,.45); color:#ffd3a3; }
        .cards-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:12px; }
        .card,.vault-card,.delisted-card,.flash-card,.guide-box,.scan-section,.arcade-box,.hash-box { border:1px solid var(--border); background:var(--card); padding:15px; }
        .card,.vault-card,.flash-card { display:block; color:var(--green); text-decoration:none; transition:.18s; }
        .card:hover,.vault-card:hover,.flash-card:hover,.delisted-card:hover { transform:translateY(-2px); box-shadow:var(--glow); background:rgba(0,35,0,.85); }
        .card h3,.vault-card h3,.flash-card h3,.delisted-card h3,.guide-box h3,.scan-section h3,.arcade-box h3,.hash-box h3 { font-size:.95rem; letter-spacing:1px; margin-bottom:6px; }
        .card p,.vault-card .format,.flash-card .cat,.delisted-card .reason,.guide-box li,.guide-box p,.arcade-box p { font-size:.78rem; color:var(--muted); line-height:1.5; }
        .systems,.vault-card .safety { margin-top:8px; font-size:.72rem; color:#7dff7d; }
        .vault-card .safety { display:inline-block; padding:2px 7px; border:1px solid var(--border); }
        .delisted-card { border-color:rgba(255,159,67,.45); background:rgba(35,18,0,.55); }
        .delisted-card h3,.delisted-card a,.arcade-box a { color:var(--orange); }
        .delisted-card .badge { display:inline-block; margin-bottom:6px; padding:2px 6px; border:1px solid rgba(255,159,67,.55); color:var(--orange); font-size:.66rem; }
        .flash-card { border-color:rgba(82,255,255,.4); background:rgba(0,20,24,.75); } .flash-card h3 { color:var(--cyan); }
        .arcade-box { border-color:rgba(82,255,255,.4); } .arcade-box h3,.arcade-box .stat { color:var(--cyan); } .arcade-box .stat { font-size:1.25rem; margin:10px 0; font-weight:bold; }
        .guide-box ol,.guide-box ul { padding-left:20px; } .guide-box li { margin:6px 0; }
        .rec-list { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; } .rec-item { border:1px solid var(--border); padding:7px 10px; font-size:.74rem; color:var(--muted); background:rgba(0,25,0,.5); }
        .scan-btn { background:#001100; color:var(--green); border:1px solid var(--green); padding:12px 22px; font:inherit; letter-spacing:2px; cursor:pointer; text-transform:uppercase; }
        .scan-btn:hover { background:var(--green); color:#000; box-shadow:var(--glow); }
        .scan-section { margin:14px 0; } .scan-section h3 { border-bottom:1px solid var(--border); padding-bottom:6px; margin-bottom:10px; }
        .emu-bar-container { display:flex; align-items:center; gap:8px; margin:4px 0; padding:3px 4px; }
        .emu-bar-name { width:140px; font-size:.78rem; flex-shrink:0; } .emu-bar-track { flex:1; height:18px; background:#001100; border:1px solid var(--border); overflow:hidden; } .emu-bar-fill { height:100%; transition:width .6s; }
        .emu-bar-score { width:42px; text-align:right; font-size:.82rem; font-weight:bold; } .emu-bar-status { width:115px; font-size:.66rem; color:var(--muted); }
        .tier-header { margin:14px 0 6px; padding:4px 6px; border-bottom:1px solid var(--border); font-size:.68rem; color:var(--muted); letter-spacing:2px; }
        .preset-card { border:1px solid var(--border); background:rgba(0,18,0,.8); padding:12px; } .preset-card.match { border-color:var(--green); box-shadow:var(--glow); }
        .note-text { font-size:.68rem; color:var(--muted); margin-left:148px; margin-bottom:3px; }
        .disclaimer-box { border:1px solid rgba(255,92,92,.45); background:rgba(20,0,0,.5); color:#ffb0b0; padding:10px 12px; font-size:.72rem; line-height:1.5; }
        .hash-box label { display:block; margin:10px 0 5px; font-size:.75rem; color:var(--muted); }
        .hash-box input[type="file"], .hash-box input[type="text"] { width:100%; padding:10px; background:#001100; border:1px solid var(--border); color:var(--green); font:inherit; }
        .hash-result { display:none; margin-top:14px; padding:12px; border:1px solid var(--border); background:rgba(0,0,0,.45); }
        .hash-result.show { display:block; } .hash-result .label { font-size:.72rem; color:var(--muted); } .hash-result .value { word-break:break-all; margin:2px 0 10px; font-size:.8rem; }
        .hash-status { display:inline-block; padding:4px 10px; border:1px solid; font-size:.75rem; letter-spacing:1px; } .hash-status.clean { color:var(--green); border-color:var(--green); } .hash-status.warning { color:var(--red); border-color:var(--red); }
        footer { margin-top:28px; padding-top:18px; border-top:1px solid var(--border); text-align:center; }
        footer a { color:var(--green); text-decoration:none; margin:0 6px; font-size:.74rem; } footer a:hover { text-decoration:underline; }
        .foot-meta { margin-top:10px; font-size:.68rem; color:var(--muted); line-height:1.5; }
        @media (max-width:700px) { .emu-bar-container { flex-wrap:wrap; } .emu-bar-name,.emu-bar-status { width:100%; } .note-text { margin-left:0; } }
    </style>
    <link rel="stylesheet" href="/tools/assets/theme.css">
</head>
<body>
    <canvas id="matrix-bg"></canvas>
    <div class="scanlines"></div>
    <div class="container">
        <header>
            <h1>RETRO HUB</h1>
            <div class="lead">Emulatory, archiwa, narzędzia i skan kompatybilności // MATRIXHUNT</div>
        </header>

        <div class="nav-tabs">
            <button class="nav-tab active" onclick="showTab('emulators', this)" data-i18n="retro.emulators">EMULATORS</button>
            <button class="nav-tab" onclick="showTab('cyie', this)" data-i18n="retro.cyie">CAN YOU EMULATE IT?</button>
            <button class="nav-tab" onclick="showTab('roms', this)" data-i18n="retro.roms">ROM SOURCES</button>
            <button class="nav-tab" onclick="showTab('vault', this)" data-i18n="retro.vault">ARCHIVE.VAULT</button>
            <button class="nav-tab" onclick="showTab('delisted', this)" data-i18n="retro.delisted">DELISTED STEAM</button>
            <button class="nav-tab" onclick="showTab('flash', this)" data-i18n="retro.flash">FLASH GAMES</button>
            <button class="nav-tab" onclick="showTab('hash', this)" data-i18n="retro.hash">HASH VERIFIER</button>
        </div>

        <div id="tab-emulators" class="tab-content active">
            <div class="section-title">// PC EMULATORS</div>
            <div class="cards-grid">
                <a class="card" href="https://www.retroarch.com" target="_blank" rel="noopener"><h3>RetroArch</h3><p>Multi-system emulator frontend</p><div class="systems">NES, SNES, Genesis, PS1, N64, Arcade, and more</div></a>
                <a class="card" href="https://dolphin-emu.org" target="_blank" rel="noopener"><h3>Dolphin</h3><p>GameCube & Wii emulator</p><div class="systems">GameCube, Wii</div></a>
                <a class="card" href="https://pcsx2.net" target="_blank" rel="noopener"><h3>PCSX2</h3><p>PlayStation 2 emulator</p><div class="systems">PlayStation 2</div></a>
                <a class="card" href="https://www.ppsspp.org" target="_blank" rel="noopener"><h3>PPSSPP</h3><p>PSP emulator</p><div class="systems">PlayStation Portable</div></a>
                <a class="card" href="https://cemu.info" target="_blank" rel="noopener"><h3>Cemu</h3><p>Wii U emulator</p><div class="systems">Wii U</div></a>
                <a class="card" href="https://xemu.app" target="_blank" rel="noopener"><h3>Xemu</h3><p>Original Xbox emulator</p><div class="systems">Xbox</div></a>
                <a class="card" href="https://github.com/flyinghead/flycast" target="_blank" rel="noopener"><h3>Flycast</h3><p>Dreamcast emulator</p><div class="systems">Dreamcast, Naomi, Atomiswave</div></a>
                <a class="card" href="https://github.com/Lime3DS/Lime3DS" target="_blank" rel="noopener"><h3>Lime3DS</h3><p>3DS emulator (Citra fork)</p><div class="systems">Nintendo 3DS</div></a>
                <a class="card" href="https://github.com/sudachi-emu/sudachi" target="_blank" rel="noopener"><h3>Sudachi</h3><p>Switch emulator</p><div class="systems">Nintendo Switch</div></a>
            </div>

            <div class="section-title">// ANDROID EMULATORS</div>
            <div class="cards-grid">
                <a class="card" href="https://play.google.com/store/apps/details?id=org.ppsspp.ppsspp" target="_blank" rel="noopener"><h3>PPSSPP</h3><p>PSP emulator for Android</p><div class="systems">PlayStation Portable</div></a>
                <a class="card" href="https://play.google.com/store/apps/details?id=com.dsemu.drastic" target="_blank" rel="noopener"><h3>DraStic</h3><p>Nintendo DS emulator</p><div class="systems">Nintendo DS</div></a>
                <a class="card" href="https://play.google.com/store/apps/details?id=com.fastemulator.gba" target="_blank" rel="noopener"><h3>MyBoy!</h3><p>GBA emulator</p><div class="systems">Game Boy Advance</div></a>
                <a class="card" href="https://play.google.com/store/apps/details?id=org.m64plus_fz" target="_blank" rel="noopener"><h3>M64Plus FZ</h3><p>Nintendo 64 emulator</p><div class="systems">Nintendo 64</div></a>
                <a class="card" href="https://play.google.com/store/apps/details?id=org.dolphinemu.dolphinemu" target="_blank" rel="noopener"><h3>Dolphin</h3><p>GameCube/Wii on Android</p><div class="systems">GameCube, Wii</div></a>
                <a class="card" href="https://aethersx2.com" target="_blank" rel="noopener"><h3>AetherSX2</h3><p>PS2 emulator for Android</p><div class="systems">PlayStation 2</div></a>
            </div>

            <div class="section-title">// CONTROLLER SETUP</div>
            <div class="guide-box">
                <h3>Controller Setup Guide</h3>
                <ol>
                    <li>Connect your controller via USB or Bluetooth.</li>
                    <li>Windows: zwykle wykrywa automatycznie; w razie problemów x360ce.</li>
                    <li>Linux: sprawdź `jstest /dev/input/js0`.</li>
                    <li>Android: sparuj Bluetooth i ustaw w emulatorze.</li>
                    <li>Mapuj przyciski w ustawieniach emulatora.</li>
                    <li>Przetestuj w <a href="/pad">/pad</a>.</li>
                </ol>
                <h3 style="margin-top:12px;">Recommended Controllers</h3>
                <div class="rec-list">
                    <div class="rec-item">Xbox Series Controller</div>
                    <div class="rec-item">PS5 DualSense</div>
                    <div class="rec-item">8BitDo Pro 2</div>
                </div>
            </div>
        </div>

        <div id="tab-roms" class="tab-content">
            <div class="section-title">// LEGAL ROM SOURCES</div>
            <div class="note warn">Pobieraj tylko to, do czego masz prawa. To nie jest hosting plików; linki prowadzą do zewnętrznych serwisów. Zawartość archiwów może być niezaufana – weryfikuj przed użyciem.</div>
            <div class="cards-grid">
                <a class="card" href="https://archive.org/details/software" target="_blank" rel="noopener"><h3>Archive.org Software</h3><p>Legal ROMs, homebrew & software library</p></a>
                <a class="card" href="https://archive.org/details/homebrew" target="_blank" rel="noopener"><h3>Archive.org Homebrew</h3><p>Homebrew games and demos</p></a>
                <a class="card" href="https://archive.org/details/tosec" target="_blank" rel="noopener"><h3>TOSEC Archive</h3><p>The Old School Emulation Center</p></a>
                <a class="card" href="https://archive.org/details/internetarcade" target="_blank" rel="noopener"><h3>Internet Arcade</h3><p>Playable arcade games in browser</p></a>
                <a class="card" href="https://itch.io/game-assets/free" target="_blank" rel="noopener"><h3>itch.io Assets</h3><p>Free game assets and homebrew</p></a>
                <a class="card" href="https://www.mamedev.org/roms" target="_blank" rel="noopener"><h3>MAME ROMs</h3><p>Arcade ROMs (MAME format)</p></a>
            </div>
        </div>

        <div id="tab-vault" class="tab-content">
            <div class="section-title">// ARCHIVE.VAULT - SEARCH & PRESERVATION</div>
            <div class="note">Linki do wyszukiwania w Archive.org. Sprawdzaj legalność i bezpieczeństwo przed pobraniem.</div>
            <div class="cards-grid">
                <a class="vault-card" href="https://archive.org/search?query=playstation+1+roms&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>PlayStation 1</h3><div class="format">SEARCH: PS1 ROMs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/search?query=ps2+iso&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>PlayStation 2</h3><div class="format">SEARCH: PS2 ISOs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/search?query=psp+roms&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>PlayStation Portable</h3><div class="format">SEARCH: PSP ROMs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/search?query=xbox+iso&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>Xbox</h3><div class="format">SEARCH: Xbox ISOs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/search?query=nintendo+gamecube+iso&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>GameCube</h3><div class="format">SEARCH: GC ISOs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/search?query=wii+iso&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>Wii</h3><div class="format">SEARCH: Wii ISOs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/search?query=sega+dreamcast+iso&and%5B%5D=mediatype%3A%22software%22" target="_blank" rel="noopener"><h3>Dreamcast</h3><div class="format">SEARCH: DC ISOs</div><div class="safety">SEARCH LINK</div></a>
                <a class="vault-card" href="https://archive.org/details/tosec" target="_blank" rel="noopener"><h3>TOSEC Archive</h3><div class="format">Old School Emulation Center</div><div class="safety">ARCHIVE.ORG</div></a>
                <a class="vault-card" href="https://archive.org/details/internetarcade" target="_blank" rel="noopener"><h3>Internet Arcade</h3><div class="format">Playable in browser</div><div class="safety">PLAY IN BROWSER</div></a>
            </div>
        </div>

        <div id="tab-delisted" class="tab-content">
            <div class="section-title">// DELISTED STEAM - GONE BUT NOT FORGOTTEN</div>
            <p style="font-size:.78rem;color:var(--muted);margin-bottom:10px;">Gry usunięte ze Steama: licencje, wydawcy, wyłączność, zastąpienia edycjami.</p>
            <div class="note warn">Sekcja informacyjna/archiwalna. MatrixHunt nie hostuje tych gier. Użytkownik odpowiada za legalność dostępu.</div>
            <div class="cards-grid" id="delisted-grid"></div>
        </div>

        <div id="tab-flash" class="tab-content">
            <div class="section-title">// FLASH GAME ARCHIVE</div>
            <div class="arcade-box">
                <h3>PLAY ARCADE GAMES IN YOUR BROWSER</h3>
                <div class="stat">NO GAME FILE DOWNLOAD REQUIRED</div>
                <p>Wybierz grę we wbudowanym playerze. Źródła są zewnętrzne/archiwalne; nie instaluj losowych launcherów.</p>
                <p style="margin-top:10px;"><a href="/flash">OPEN THE IN-APP ARCADE &raquo;</a></p>
            </div>
            <div class="section-title" style="margin-top:22px;">// PLAY IN YOUR BROWSER</div>
            <a class="card" href="/flash"><h3>OPEN THE IN-APP ARCADE</h3><p>Otwórz arkadę MatrixHunt i graj bez pobierania pliku gry.</p></a>
        </div>

        <div id="tab-hash" class="tab-content">
            <div class="section-title">// FILE HASH VERIFIER</div>
            <div class="hash-box">
                <h3>Verify ROM / File Integrity</h3>
                <p style="font-size:.76rem;color:var(--muted);margin-bottom:10px;">Oblicza MD5/SHA-1/SHA-256 lokalnie w przeglądarce. Plik nie jest wysyłany na serwer.</p>
                <label for="hash-file">Select file:</label>
                <input type="file" id="hash-file">
                <label for="hash-input">Expected hash (MD5, SHA-1, or SHA-256):</label>
                <input type="text" id="hash-input" placeholder="e.g. d41d8cd98f00b204e9800998ecf8427e">
                <button class="scan-btn" style="font-size:.8rem;padding:10px 20px;" onclick="verifyHash()">VERIFY HASH</button>
                <div id="hash-result" class="hash-result">
                    <div class="label">FILE NAME</div><div class="value" id="hr-name">-</div>
                    <div class="label">FILE SIZE</div><div class="value" id="hr-size">-</div>
                    <div class="label">ALGORITHM</div><div class="value" id="hr-algo">-</div>
                    <div class="label">CALCULATED HASH</div><div class="value" id="hr-calc">-</div>
                    <div id="hr-status"></div>
                </div>
            </div>
        </div>

        <div id="tab-cyie" class="tab-content">
            <div class="scan-section" style="text-align:center;padding:28px;">
                <h2 style="letter-spacing:5px;font-size:clamp(1.2rem,4vw,1.8rem);margin-bottom:8px;">CAN YOU EMULATE IT?</h2>
                <p style="font-size:.78rem;color:var(--muted);margin-bottom:18px;">Smart Hardware Scan // Emulator Compatibility Check // No Plugin Required</p>
                <button id="btn-scan" class="scan-btn" onclick="runCYIEScan()" data-i18n="retro.scan">SCAN MY HARDWARE</button>
            </div>
            <div id="cyie-results" style="display:none;">
                <div class="scan-section"><h3>DETECTED HARDWARE</h3><div id="cyie-hardware"></div></div>
                <div class="scan-section"><h3>EMULATOR COMPATIBILITY</h3><div id="cyie-matrix"></div></div>
                <div class="scan-section"><h3>RECOMMENDED SETTINGS</h3><div id="cyie-recommended"></div></div>
                <div class="scan-section"><h3>HARDWARE PRESETS</h3><div id="cyie-presets"></div></div>
                <div style="text-align:center;margin:14px 0;">
                    <button onclick="exportCYIEProfile()" class="scan-btn" style="font-size:.78rem;padding:10px 18px;margin:4px;" data-i18n="retro.export">EXPORT PROFILE</button>
                    <button onclick="copyCYIEToClipboard()" class="scan-btn" style="font-size:.78rem;padding:10px 18px;margin:4px;" data-i18n="retro.copy">COPY TO CLIPBOARD</button>
                </div>
            </div>
            <div class="disclaimer-box">
                DISCLAIMER: Skan używa API przeglądarki (WebGL, Gamepad, Screen). Wyniki to szacunki, nie gwarancje.
                RAM 0 = przeglądarka ukrywa; RAM 8 GB w Chromium może być limitem; Vulkan/WebGPU bywa UNKNOWN; zamaskowany renderer GPU jest szacowany.
            </div>
        </div>

        <footer>
            <a href="/">HOME</a><a href="/offers">OFERTY</a><a href="/view">VIEW</a><a href="/db">DB</a><a href="/retro">RETRO</a><a href="/pad">PAD</a><a href="/wiki">WIKI</a><a href="/bookmarks">BOOKMARKS</a><a href="/flash">FLASH</a><a href="/uwagi">UWAGI</a><a href="/view#privacy">PRIVACY</a>
            <div class="foot-meta">MATRIXHUNT ULTIMATE v2.0 // License: MIT // Author: h5n1<br>This software is FREE. If someone is selling it, they are scammers.</div>
        </footer>
    </div>

    <script src="/tools/scripts/emulator-db.js"></script>
    <script src="/tools/assets/hardware-detect.js"></script>
    <script src="/tools/scripts/site.js"></script>
    <script>
        window.MH && window.MH.matrixRain && window.MH.matrixRain();

        function showTab(name, btn) {
            document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
            const tab = document.getElementById('tab-' + name);
            if (tab) tab.classList.add('active');
            if (btn) btn.classList.add('active');
        }

        const delisted = [
            { title: "Spec Ops: The Line", reason: "License expired", appid: "204830" },
            { title: "Driver: San Francisco", reason: "License expired", appid: "334400" },
            { title: "Prey (2006)", reason: "License transferred", appid: "3970" },
            { title: "Wolfenstein (2009)", reason: "License expired", appid: "10170" },
            { title: "Deadpool", reason: "License expired", appid: "224060" },
            { title: "Blur", reason: "License expired", appid: "42640" },
            { title: "Dark Souls: PTDE", reason: "Succeeded by Remastered", appid: "211420" },
            { title: "Rocket League", reason: "Epic exclusive", appid: "252950" },
            { title: "GTA Trilogy", reason: "Trilogy Definitive replaced", appid: "various" },
            { title: "Dead Island", reason: "Definitive Edition", appid: "91310" }
        ];
        const dg = document.getElementById('delisted-grid');
        delisted.forEach(g => {
            const link = g.appid !== 'various' ? 'https://store.steampowered.com/app/' + g.appid : 'https://store.steampowered.com/app/12120';
            dg.innerHTML += '<div class="delisted-card"><div class="badge">[DELISTED]</div><h3>' + g.title + '</h3><div class="reason">Reason: ' + g.reason + '</div><a href="' + link + '" target="_blank" rel="noopener">Steam Store &raquo;</a></div>';
        });

        function toHex(buf) { return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join(''); }
        function detectAlgorithm(hash) {
            const h = hash.toLowerCase().replace(/\s/g, '');
            if (/^[0-9a-f]{32}$/.test(h)) return { algo: 'MD5', hex: h };
            if (/^[0-9a-f]{40}$/.test(h)) return { algo: 'SHA-1', hex: h };
            if (/^[0-9a-f]{64}$/.test(h)) return { algo: 'SHA-256', hex: h };
            return null;
        }
        function formatSize(bytes) {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
            if (bytes < 1073741824) return (bytes / 1048576).toFixed(1) + ' MB';
            return (bytes / 1073741824).toFixed(2) + ' GB';
        }
        function md5(bytes) {
            const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
            const K = new Uint32Array(64);
            for (let i = 0; i < 64; i++) K[i] = (Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296)) >>> 0;
            const originalBitLength = bytes.length * 8;
            const paddedLength = (((bytes.length + 8) >> 6) + 1) << 6;
            const msg = new Uint8Array(paddedLength);
            msg.set(bytes); msg[bytes.length] = 0x80;
            const view = new DataView(msg.buffer);
            view.setUint32(paddedLength - 8, originalBitLength >>> 0, true);
            view.setUint32(paddedLength - 4, Math.floor(originalBitLength / 4294967296), true);
            let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
            const rotl=(x,c)=>((x<<c)|(x>>>(32-c)))>>>0;
            for (let chunk=0; chunk<paddedLength; chunk+=64) {
                const M=new Uint32Array(16); for (let i=0;i<16;i++) M[i]=view.getUint32(chunk+i*4,true);
                let A=a0,B=b0,C=c0,D=d0;
                for (let i=0;i<64;i++) {
                    let F,g;
                    if (i<16){F=(B&C)|(~B&D);g=i;} else if (i<32){F=(D&B)|(~D&C);g=(5*i+1)%16;} else if (i<48){F=B^C^D;g=(3*i+5)%16;} else {F=C^(B|~D);g=(7*i)%16;}
                    F=(F+A+K[i]+M[g])>>>0; A=D; D=C; C=B; B=(B+rotl(F,S[i]))>>>0;
                }
                a0=(a0+A)>>>0; b0=(b0+B)>>>0; c0=(c0+C)>>>0; d0=(d0+D)>>>0;
            }
            const out=new Uint8Array(16), outView=new DataView(out.buffer);
            outView.setUint32(0,a0,true); outView.setUint32(4,b0,true); outView.setUint32(8,c0,true); outView.setUint32(12,d0,true);
            return out;
        }
        async function verifyHash() {
            const fileInput = document.getElementById('hash-file');
            const hashInput = document.getElementById('hash-input').value.trim();
            const resultDiv = document.getElementById('hash-result');
            if (!fileInput.files.length) return alert('Select a file first.');
            if (!hashInput) return alert('Enter an expected hash.');
            const detected = detectAlgorithm(hashInput);
            if (!detected) return alert('Invalid hash format. Expected MD5 (32 chars), SHA-1 (40 chars), or SHA-256 (64 chars).');
            const file = fileInput.files[0];
            document.getElementById('hr-name').textContent = file.name;
            document.getElementById('hr-size').textContent = formatSize(file.size) + ' (' + file.size.toLocaleString() + ' bytes)';
            document.getElementById('hr-algo').textContent = detected.algo;
            const buffer = await file.arrayBuffer();
            let calculated;
            try {
                calculated = detected.algo === 'MD5' ? toHex(md5(new Uint8Array(buffer))) : toHex(new Uint8Array(await crypto.subtle.digest(detected.algo === 'SHA-1' ? 'SHA-1' : 'SHA-256', buffer)));
            } catch (err) { return alert('Could not hash this file: ' + err.message); }
            document.getElementById('hr-calc').textContent = calculated;
            const match = calculated === detected.hex;
            document.getElementById('hr-status').innerHTML = '<span class="hash-status ' + (match ? 'clean' : 'warning') + '">' + (match ? 'STATUS: CLEAN - HASH MATCH' : 'STATUS: WARNING - HASH MISMATCH') + '</span>';
            resultDiv.classList.add('show');
        }

        let cyieHardware = null;
        async function runCYIEScan() {
            const btn = document.getElementById('btn-scan');
            const T = function (k, fb) { try { if (window.mhLang && typeof window.mhLang.t === 'function') { var v = window.mhLang.t(k); if (v && v !== k) return v; } } catch (e) {} return fb; };
            const pl = (document.documentElement.getAttribute('data-lang') === 'pl');
            btn.textContent = T('retro.scanning', pl ? 'SKANOWANIE...' : 'SCANNING...');
            btn.disabled = true;
            try {
                const detector = new HardwareDetector();
                cyieHardware = await detector.detectAll();
                document.getElementById('cyie-results').style.display = 'block';
                renderHardwareSummary(cyieHardware, 'cyie-hardware');
                renderCompatibilityMatrix(cyieHardware, 'cyie-matrix');
                renderRecommendedProfile(cyieHardware, 'cyie-recommended');
                renderPresetProfiles(cyieHardware, 'cyie-presets');
                btn.textContent = T('retro.rescan', pl ? 'SKANUJ PONOWNIE' : 'RESCAN');
                btn.disabled = false;
            } catch (err) {
                btn.textContent = pl ? 'SKAN NIEUDANY - SPRÓBUJ' : 'SCAN FAILED - RETRY';
                btn.disabled = false;
                console.error('CYIE scan error:', err);
            }
        }
        function exportCYIEProfile() {
            if (!cyieHardware) return alert('Run a scan first.');
            const profile = {
                version: '2.0', generator: 'MATRIXHUNT ULTIMATE - Can You Emulate It?', author: 'h5n1', license: 'MIT', timestamp: new Date().toISOString(),
                hardware: { gpu: cyieHardware.gpu.renderer, gpuScore: cyieHardware.gpu.score, cpuCores: cyieHardware.cpu.cores, ramGB: cyieHardware.ram.gb, vulkan: cyieHardware.vulkan.supported, display: cyieHardware.display.width + 'x' + cyieHardware.display.height, browser: cyieHardware.browser.name + ' ' + cyieHardware.browser.version, os: cyieHardware.os.name + ' ' + cyieHardware.os.arch },
                emulators: {}
            };
            for (const [key, emu] of Object.entries(EMULATOR_DB)) {
                const score = scoreEmulator(emu, cyieHardware);
                const status = getScoreStatus(score);
                profile.emulators[key] = { name: emu.fullName || emu.name, emulator: emu.emulator, score, status: status.text, tier: emu.tier };
            }
            const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'matrixhunt-cyie-profile-' + Date.now() + '.json'; a.click(); URL.revokeObjectURL(url);
        }
        function copyCYIEToClipboard() {
            if (!cyieHardware) return alert('Run a scan first.');
            let text = '=== CAN YOU EMULATE IT? - Hardware Report ===\n';
            text += 'Generated: ' + new Date().toISOString() + '\nAuthor: h5n1 // License: MIT\n\n--- DETECTED HARDWARE ---\n';
            text += 'GPU: ' + cyieHardware.gpu.renderer + ' (score: ' + cyieHardware.gpu.score + '/100)\n';
            text += 'CPU: ' + cyieHardware.cpu.cores + ' cores [' + cyieHardware.cpu.tier + ']\n';
            text += 'RAM: ' + (cyieHardware.ram.gb > 0 ? cyieHardware.ram.gb + ' GB' : 'Unknown') + '\n';
            text += 'Display: ' + cyieHardware.display.width + 'x' + cyieHardware.display.height + '\n';
            text += 'Vulkan/WebGPU: ' + (cyieHardware.vulkan.supported ? 'YES' : 'NO') + '\n';
            text += 'Browser: ' + cyieHardware.browser.name + ' ' + cyieHardware.browser.version + '\n';
            text += 'OS: ' + cyieHardware.os.name + ' ' + cyieHardware.os.arch + '\n\n--- EMULATOR COMPATIBILITY ---\n';
            for (const [key, emu] of Object.entries(EMULATOR_DB)) {
                const score = scoreEmulator(emu, cyieHardware); const status = getScoreStatus(score);
                text += emu.name.padEnd(15) + score.toString().padStart(3) + '/100  ' + status.text + '\n';
            }
            navigator.clipboard.writeText(text).then(() => alert('Profile copied to clipboard!'));
        }
