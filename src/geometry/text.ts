import type { Font } from 'opentype.js';
import type { Polygon, Ring, TextElement } from '../model/types';
import { fromRings } from './poly';

/** Tolerância de achatamento de curvas (mm). */
export const FLATTEN_TOLERANCE_MM = 0.05;

function capHeightUnits(font: Font): number {
  const cap = (font.tables as any).os2?.sCapHeight;
  return cap && cap > 0 ? cap : 0.7 * font.unitsPerEm;
}

const segmentsFor = (deviation: number) =>
  Math.max(1, Math.ceil(Math.sqrt(deviation / FLATTEN_TOLERANCE_MM)));

/** Converte os comandos de caminho do opentype (y para baixo) em anéis em mm (y para cima). */
function pathToRings(commands: any[]): Ring[] {
  const rings: Ring[] = [];
  let cur: Ring = [];
  let x = 0;
  let y = 0;
  const push = (px: number, py: number) => cur.push([px, -py]);
  const close = () => {
    if (cur.length >= 3) rings.push(cur);
    cur = [];
  };
  for (const c of commands) {
    switch (c.type) {
      case 'M':
        close();
        push(c.x, c.y);
        break;
      case 'L':
        push(c.x, c.y);
        break;
      case 'Q': {
        const dev = Math.hypot(x - 2 * c.x1 + c.x, y - 2 * c.y1 + c.y) / 4;
        const n = segmentsFor(dev);
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const u = 1 - t;
          push(u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y);
        }
        break;
      }
      case 'C': {
        const dev =
          (3 / 4) *
          Math.max(Math.hypot(x - 2 * c.x1 + c.x2, y - 2 * c.y1 + c.y2), Math.hypot(c.x1 - 2 * c.x2 + c.x, c.y1 - 2 * c.y2 + c.y));
        const n = segmentsFor(dev);
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const u = 1 - t;
          push(
            u * u * u * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
            u * u * u * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y,
          );
        }
        break;
      }
      case 'Z':
        close();
        break;
    }
    if (c.type !== 'Z') {
      x = c.x;
      y = c.y;
    }
  }
  close();
  // Remove o ponto final repetido quando o contorno termina no ponto inicial.
  return rings.map((r) => {
    const [a, b] = [r[0], r[r.length - 1]];
    return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9 ? r.slice(0, -1) : r;
  });
}

/**
 * Comandos de caminho do texto inteiro. Usa o shaping do opentype.js; quando a fonte tem
 * tabelas GSUB que ele não suporta, cai para um layout glifo a glifo com kerning.
 */
function layoutCommands(font: Font, text: string, fontSize: number): any[] {
  try {
    return font.getPath(text, 0, 0, fontSize).commands;
  } catch {
    const scale = fontSize / font.unitsPerEm;
    const glyphs = Array.from(text).map((ch) => font.charToGlyph(ch));
    const out: any[] = [];
    let x = 0;
    glyphs.forEach((g, i) => {
      out.push(...g.getPath(x, 0, fontSize).commands);
      x += (g.advanceWidth ?? 0) * scale;
      if (i + 1 < glyphs.length) x += font.getKerningValue(g, glyphs[i + 1]) * scale;
    });
    return out;
  }
}

/** Texto → polígonos em mm, altura de capitular = sizeMm, centrado em (xMm, yMm). */
export function textToPolygons(font: Font, el: TextElement): Polygon[] {
  if (!el.text.trim() || !(el.sizeMm > 0)) return [];
  const fontSize = (el.sizeMm * font.unitsPerEm) / capHeightUnits(font);
  const commands = layoutCommands(font, el.text, fontSize);
  const polys = fromRings(pathToRings(commands), 'nonzero');
  if (!polys.length) return [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [px, py] of p.outer) {
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
  }
  const dx = el.xMm - (minX + maxX) / 2;
  const dy = el.yMm - (minY + maxY) / 2;
  const move = (r: Ring): Ring => r.map(([px, py]) => [px + dx, py + dy]);
  return polys.map((p) => ({ outer: move(p.outer), holes: p.holes.map(move) }));
}
