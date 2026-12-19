/*
Buduje frontend/*.js z frontend/*.jsx.
Kompilacja JSX w przeglądarce kosztowała setki ms na każdym wejściu.
Robimy to raz, przy budowaniu, i serwujemy zwykły JS.
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DIR = path.join(__dirname, '..', '..', 'frontend');
const ctx = { window: {}, console, setTimeout, clearTimeout, document: { addEventListener(){} }, navigator: {} };
ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DIR, 'vendor', 'babel.min.js'), 'utf8'), ctx);

const TARGETS = ['offers.jsx', 'index.jsx'];

for (const name of TARGETS) {
  const src = path.join(DIR, name);
  if (!fs.existsSync(src)) { console.log(`skip ${name} (missing)`); continue; }
  const out = path.join(DIR, name.replace(/\.jsx$/, '.js'));
  const source = fs.readFileSync(src, 'utf8');
  let result;
  try {
    result = ctx.Babel.transform(source, { presets: ['react'] }).code;
  } catch (e) {
    console.error(`Blad kompilacji ${name}:`, e.message);
    process.exit(1);
  }
  fs.writeFileSync(out, result, 'utf8');
  const kb = (fs.statSync(out).size / 1024).toFixed(1);
  const fromKb = (fs.statSync(src).size / 1024).toFixed(1);
  console.log(`${path.basename(out)}  ${kb} KB  (z ${fromKb} KB JSX)`);
}
