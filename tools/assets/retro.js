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
