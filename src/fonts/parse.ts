import * as opentypeNs from 'opentype.js';
import type { Font } from 'opentype.js';

// opentype.js publica CJS/ESM de forma diferente conforme o ambiente; aceitamos os dois formatos.
const opentype: typeof opentypeNs = ((opentypeNs as any).default ?? opentypeNs) as typeof opentypeNs;

export type { Font };

export function parseFont(buf: ArrayBuffer): Font {
  return opentype.parse(buf);
}
