import ClipperLib from 'clipper-lib';
import type { Polygon, Ring } from '../model/types';

/** Clipper trabalha em inteiros: 1 mm = 1000 unidades (µm). */
const SCALE = 1000;

type Path = { X: number; Y: number }[];
export type FillRule = 'nonzero' | 'evenodd';

const toPath = (r: Ring): Path => r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }));
const fromPath = (p: Path): Ring => p.map((pt) => [pt.X / SCALE, pt.Y / SCALE]);

export function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

const orient = (r: Ring, ccw: boolean): Ring => ((ringArea(r) > 0) === ccw ? r : [...r].reverse());

const toPaths = (ps: Polygon[]): Path[] => ps.flatMap((p) => [toPath(p.outer), ...p.holes.map(toPath)]);

function treeToPolygons(tree: any): Polygon[] {
  const out: Polygon[] = [];
  const walk = (node: any) => {
    for (const child of node.Childs()) {
      // child é um contorno externo; seus filhos são furos; netos voltam a ser externos.
      const outer = orient(fromPath(child.Contour()), true);
      const holes: Ring[] = [];
      for (const hole of child.Childs()) {
        holes.push(orient(fromPath(hole.Contour()), false));
        walk(hole);
      }
      if (outer.length >= 3 && Math.abs(ringArea(outer)) > 0) out.push({ outer, holes });
    }
  };
  walk(tree);
  return out;
}

function exec(type: number, subj: Path[], clip: Path[], fill: FillRule = 'nonzero'): Polygon[] {
  const c = new ClipperLib.Clipper();
  c.AddPaths(subj, ClipperLib.PolyType.ptSubject, true);
  if (clip.length) c.AddPaths(clip, ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  const ft = fill === 'nonzero' ? ClipperLib.PolyFillType.pftNonZero : ClipperLib.PolyFillType.pftEvenOdd;
  c.Execute(type, tree, ft, ft);
  return treeToPolygons(tree);
}

/** Une anéis soltos (ex.: contornos de glifos) segundo a regra de preenchimento. */
export function fromRings(rings: Ring[], fill: FillRule = 'nonzero'): Polygon[] {
  const paths = rings.filter((r) => r.length >= 3).map(toPath);
  if (!paths.length) return [];
  return exec(ClipperLib.ClipType.ctUnion, paths, [], fill);
}

export function union(a: Polygon[]): Polygon[] {
  if (!a.length) return [];
  return exec(ClipperLib.ClipType.ctUnion, toPaths(a), []);
}

export function difference(a: Polygon[], b: Polygon[]): Polygon[] {
  if (!a.length) return [];
  if (!b.length) return union(a);
  return exec(ClipperLib.ClipType.ctDifference, toPaths(a), toPaths(b));
}

export function intersection(a: Polygon[], b: Polygon[]): Polygon[] {
  if (!a.length || !b.length) return [];
  return exec(ClipperLib.ClipType.ctIntersection, toPaths(a), toPaths(b));
}

/** Área em mm², com furos descontados. */
export function area(ps: Polygon[]): number {
  return ps.reduce((s, p) => s + Math.abs(ringArea(p.outer)) - p.holes.reduce((h, r) => h + Math.abs(ringArea(r)), 0), 0);
}

/** Espelha no eixo X (x → −x) e restaura a orientação (outer CCW, furos CW). */
export function mirrorX(ps: Polygon[]): Polygon[] {
  const m = (r: Ring): Ring => r.map(([x, y]) => [-x, y] as [number, number]);
  return ps.map((p) => ({ outer: orient(m(p.outer), true), holes: p.holes.map((h) => orient(m(h), false)) }));
}

/**
 * Offset (positivo = engorda) com junção arredondada. A tolerância de arco acompanha o raio
 * (1%, entre 0,002 e 0,05 mm): com tolerância fixa, raios pequenos viravam chanfros.
 */
export function offset(ps: Polygon[], deltaMm: number): Polygon[] {
  if (!ps.length || deltaMm === 0) return ps;
  const arcTolMm = Math.min(0.05, Math.max(0.002, Math.abs(deltaMm) * 0.01));
  const co = new ClipperLib.ClipperOffset(2, arcTolMm * SCALE);
  co.AddPaths(toPaths(ps), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const tree = new ClipperLib.PolyTree();
  co.Execute(tree, deltaMm * SCALE);
  return treeToPolygons(tree);
}
