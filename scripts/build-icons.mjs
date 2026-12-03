// Gera src/icons/icons.json a partir do pacote @phosphor-icons/web (peso fill, licença MIT).
// Uso: npm pack @phosphor-icons/web && tar xzf phosphor-icons-web-*.tgz
//      node scripts/build-icons.mjs <pasta/package>
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';

const ICONS = [
  ['house', 'Casa'], ['door', 'Porta'], ['bed', 'Cama'], ['shower', 'Chuveiro'], ['toilet', 'Banheiro'],
  ['heart', 'Coração'], ['hand-heart', 'Mão com coração'], ['star', 'Estrela'], ['crown', 'Coroa'], ['diamond', 'Diamante'],
  ['smiley', 'Carinha feliz'], ['baby', 'Bebê'], ['baby-carriage', 'Carrinho de bebê'], ['user', 'Pessoa'], ['users', 'Pessoas'],
  ['paw-print', 'Pata'], ['dog', 'Cachorro'], ['cat', 'Gato'], ['bird', 'Pássaro'], ['fish', 'Peixe'], ['butterfly', 'Borboleta'],
  ['flower', 'Flor'], ['flower-lotus', 'Flor de lótus'], ['leaf', 'Folha'], ['tree', 'Árvore'], ['plant', 'Planta'], ['cactus', 'Cacto'],
  ['sun', 'Sol'], ['moon', 'Lua'], ['cloud', 'Nuvem'], ['lightning', 'Raio'], ['snowflake', 'Floco de neve'], ['fire', 'Fogo'],
  ['coffee', 'Café'], ['wine', 'Vinho'], ['beer-bottle', 'Cerveja'], ['fork-knife', 'Talheres'], ['cake', 'Bolo'], ['gift', 'Presente'],
  ['bell', 'Sino'], ['music-notes', 'Música'], ['guitar', 'Violão'], ['soccer-ball', 'Bola de futebol'], ['basketball', 'Basquete'],
  ['bicycle', 'Bicicleta'], ['car', 'Carro'], ['car-profile', 'Carro de lado'], ['airplane', 'Avião'], ['anchor', 'Âncora'],
  ['phone', 'Telefone'], ['envelope', 'Envelope'], ['wifi-high', 'Wi-Fi'], ['key', 'Chave'], ['lock', 'Cadeado'],
  ['warning', 'Atenção'], ['info', 'Informação'], ['prohibit', 'Proibido'], ['cigarette-slash', 'Proibido fumar'],
  ['wheelchair', 'Acessibilidade'], ['first-aid', 'Primeiros socorros'], ['recycle', 'Reciclagem'], ['trash', 'Lixo'], ['church', 'Igreja'],
  ['check-circle', 'Confirmado'], ['x-circle', 'Cancelado'],
  ['arrow-right', 'Seta para a direita'], ['arrow-left', 'Seta para a esquerda'], ['arrow-up', 'Seta para cima'], ['arrow-down', 'Seta para baixo'],
];

const pkg = process.argv[2];
if (!pkg) throw new Error('Informe a pasta do pacote @phosphor-icons/web.');
const css = fs.readFileSync(path.join(pkg, 'src/fill/style.css'), 'utf8');
const buf = fs.readFileSync(path.join(pkg, 'src/fill/Phosphor-Fill.ttf'));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const r = (v) => Math.round(v * 10) / 10;

const out = ICONS.map(([id, label]) => {
  const m = css.match(new RegExp(`\\.ph-fill\\.ph-${id}:before\\s*\\{\\s*content:\\s*"\\\\([0-9a-f]+)"`));
  if (!m) throw new Error(`Ícone não encontrado: ${id}`);
  const glyph = font.charToGlyph(String.fromCodePoint(parseInt(m[1], 16)));
  const commands = glyph.getPath(0, 0, font.unitsPerEm).commands.map((c) => {
    if (c.type === 'Z') return ['Z'];
    if (c.type === 'Q') return ['Q', r(c.x1), r(c.y1), r(c.x), r(c.y)];
    if (c.type === 'C') return ['C', r(c.x1), r(c.y1), r(c.x2), r(c.y2), r(c.x), r(c.y)];
    return [c.type, r(c.x), r(c.y)];
  });
  return { id, label, commands };
});
fs.writeFileSync(new URL('../src/icons/icons.json', import.meta.url), JSON.stringify(out));
fs.copyFileSync(path.join(pkg, 'LICENSE'), new URL('../src/icons/licenses/phosphor-MIT.txt', import.meta.url));
console.log(`${out.length} ícones gravados.`);
