import fs from 'node:fs';
import { parseFont } from '../src/fonts/parse';
export const loadTestFont = (file = 'roboto-700.woff') => {
  const buf = fs.readFileSync(new URL(`../src/fonts/${file}`, import.meta.url));
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
