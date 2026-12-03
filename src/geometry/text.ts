import type { Font } from 'opentype.js';
import type { Polygon, Ring, TextElement } from '../model/types';
import { fromRings } from './poly';

/** Tolerância de achatamento de curvas (mm). */
export const FLATTEN_TOLERANCE_MM = 0.05;

function capHeightUnits(font: Font): number {
  const cap = (font.tables as any).os2?.sCapHeight;
  return cap && cap > 0 ? cap : 0.7 * font.unitsPerEm;
}

const segmentsFor = (deviation: number, tolerance: number) =>
  Math.max(1, Math.ceil(Math.sqrt(deviation / tolerance)));

/** Converte os comandos de caminho do opentype (y para baixo) em anéis em mm (y para cima). */
/** tolerance está nas unidades dos comandos (mm, por padrão). */
export function pathToRings(commands: any[], tolerance = FLATTEN_TOLERANCE_MM): Ring[] {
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
        const n = segmentsFor(dev, tolerance);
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
        const n = segmentsFor(dev, tolerance);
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

/** Distância entre linhas de base, em múltiplos da altura de capitular. */
export const LINE_SPACING = 1.4;

/**
 * Texto → polígonos em mm, altura de capitular = sizeMm. Cada linha (\n) desce LINE_SPACING × sizeMm;
 * as linhas se alinham entre si conforme `align` e o bloco inteiro fica centrado em (xMm, yMm).
 */
export function textToPolygons(font: Font, el: TextElement): Polygon[] {
  if (!el.text.trim() || !(el.sizeMm > 0)) return [];
  const fontSize = (el.sizeMm * font.unitsPerEm) / capHeightUnits(font);
  const align = el.align ?? 'center';
  const move = (ps: Polygon[], dx: number, dy: number) => {
    const m = (r: Ring): Ring => r.map(([px, py]) => [px + dx, py + dy]);
    return ps.map((p) => ({ outer: m(p.outer), holes: p.holes.map(m) }));
  };

  const all: Polygon[] = [];
  el.text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const polys = fromRings(pathToRings(layoutCommands(font, line, fontSize)), 'nonzero');
    if (!polys.length) return;
    const b = bounds(polys);
    const dx = align === 'left' ? -b.minX : align === 'right' ? -b.maxX : -(b.minX + b.maxX) / 2;
    all.push(...move(polys, dx, -i * LINE_SPACING * el.sizeMm));
  });
  if (!all.length) return [];
  const b = bounds(all);
  return move(all, el.xMm - (b.minX + b.maxX) / 2, el.yMm - (b.minY + b.maxY) / 2);
}

function bounds(ps: Polygon[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of ps) for (const [px, py] of p.outer) {
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
  }
  return { minX, minY, maxX, maxY };
}
