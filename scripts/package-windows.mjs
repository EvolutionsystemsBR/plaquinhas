// Gera release/Plaquinhas-instalador-windows.zip a partir de dist/index.html e installer/windows.
import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const dir = 'installer/windows';
const files = { 'Plaquinhas/Plaquinhas.html': new Uint8Array(fs.readFileSync('dist/index.html')) };
for (const f of fs.readdirSync(dir)) files[`Plaquinhas/${f}`] = new Uint8Array(fs.readFileSync(path.join(dir, f)));
fs.mkdirSync('release', { recursive: true });
const out = 'release/Plaquinhas-instalador-windows.zip';
fs.writeFileSync(out, zipSync(files, { level: 9 }));
console.log(`${out} (${Object.keys(files).length} arquivos)`);
