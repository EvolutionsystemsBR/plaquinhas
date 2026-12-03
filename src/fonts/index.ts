import { parseFont, type Font } from './parse';

const urls = import.meta.glob('./*.woff', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const LIST: [id: string, label: string, file: string][] = [
  ['roboto-bold', 'Roboto Bold', 'roboto-700.woff'],
  ['montserrat-bold', 'Montserrat Bold', 'montserrat-700.woff'],
  ['oswald-bold', 'Oswald Bold', 'oswald-700.woff'],
  ['bebas-neue', 'Bebas Neue', 'bebas-neue-400.woff'],
  ['anton', 'Anton', 'anton-400.woff'],
  ['merriweather-bold', 'Merriweather Bold', 'merriweather-700.woff'],
  ['playfair-display-bold', 'Playfair Display Bold', 'playfair-display-700.woff'],
  ['lobster', 'Lobster', 'lobster-400.woff'],
  ['pacifico', 'Pacifico', 'pacifico-400.woff'],
  ['dancing-script-bold', 'Dancing Script Bold', 'dancing-script-700.woff'],
  ['fredoka-bold', 'Fredoka Bold', 'fredoka-700.woff'],
  ['black-ops-one', 'Black Ops One', 'black-ops-one-400.woff'],
];

export interface FontEntry { id: string; label: string; file: string; url: string }

/** Pacote OFL embutido (licenças em src/fonts/licenses). */
export const BUILTIN_FONTS: FontEntry[] = LIST.map(([id, label, file]) => ({ id, label, file, url: urls[`./${file}`] }));

const cache = new Map<string, Font>();

/** Fonte já carregada (embutida ou enviada), se houver. */
export function getFont(id: string): Font | undefined {
  return cache.get(id);
}

/** Carrega uma fonte embutida pelo id, com cache. */
export async function loadFont(id: string): Promise<Font> {
  const hit = cache.get(id);
  if (hit) return hit;
  const entry = BUILTIN_FONTS.find((f) => f.id === id);
  if (!entry) throw new Error(`Fonte desconhecida: ${id}`);
  const buf = await (await fetch(entry.url)).arrayBuffer();
  const font = parseFont(buf);
  cache.set(id, font);
  return font;
}

/** Registra uma fonte enviada pelo usuário (.ttf/.otf). */
export function loadFontFile(file: ArrayBuffer, name: string): { id: string; font: Font } {
  const font = parseFont(file);
  const id = `upload:${name}`;
  cache.set(id, font);
  return { id, font };
}
