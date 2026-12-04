import earcut from 'earcut';
import type { ColorRegion, Mesh, Polygon, Project, Solid } from '../model/types';
import { plateOutline } from './outline';
import { mirrorX, union } from './poly';

function appendMesh(into: Mesh, m: Mesh): Mesh {
  const offset = into.vertices.length / 3;
  into.vertices.push(...m.vertices);
  for (const i of m.triangles) into.triangles.push(i + offset);
  return into;
}

/** Extrusão de polígonos (outer CCW, furos CW) entre z0 e z1, em malha fechada com normais para fora. */
export function extrude(polys: Polygon[], z0: number, z1: number): Mesh {
  const mesh: Mesh = { vertices: [], triangles: [] };
  for (const p of polys) {
    const rings = [p.outer, ...p.holes];
    const flat: number[] = [];
    const holeStarts: number[] = [];
    for (const r of rings) {
      if (r !== p.outer) holeStarts.push(flat.length / 2);
      for (const [x, y] of r) flat.push(x, y);
    }
    const n = flat.length / 2;
    const base = mesh.vertices.length / 3;
    for (let i = 0; i < n; i++) mesh.vertices.push(flat[2 * i], flat[2 * i + 1], z0);
    for (let i = 0; i < n; i++) mesh.vertices.push(flat[2 * i], flat[2 * i + 1], z1);

    // Tampas: topo voltado para +z (CCW visto de cima), fundo invertido.
    const tris = earcut(flat, holeStarts, 2);
    for (let t = 0; t < tris.length; t += 3) {
      let [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
      const cross =
        (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) -
        (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]);
      if (cross < 0) [b, c] = [c, b];
      mesh.triangles.push(base + n + a, base + n + b, base + n + c);
      mesh.triangles.push(base + a, base + c, base + b);
    }

    // Paredes: em cada aresta a→b, o interior fica à esquerda (outer CCW, furos CW).
    let start = 0;
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) {
        const a = base + start + i;
        const b = base + start + ((i + 1) % r.length);
        mesh.triangles.push(a, b, b + n, a, b + n, a + n);
      }
      start += r.length;
    }
  }
  return mesh;
}

/**
 * Regiões de cor → sólidos. Nivelado: arte de 0 a artDepth (espelhada) e corpo até a espessura.
 * Relevo: corpo de 0 à espessura da placa e cada região sobe heightMm acima dela.
 */
export function buildSolids(project: Project, regions: ColorRegion[]): Solid[] {
  const { plate } = project;
  const T = plate.thicknessMm;
  const flush = plate.mode === 'flush';
  // No contorno, as regiões ladrilham o outline: a união delas é o próprio contorno.
  const base = plate.shape === 'contour' ? union(regions.flatMap((r) => r.polygons)) : [plateOutline(plate)];
  const outline = flush ? mirrorX(base) : base;
  const body = () => (flush ? extrude(outline, plate.artDepthMm, T) : extrude(outline, 0, T));
  const perSlot = new Map<number, number>();
  for (const r of regions) if ((r.heightMm ?? 1) > 0) perSlot.set(r.slot, (perSlot.get(r.slot) ?? 0) + 1);

  let hasBody = false;
  const solids: Solid[] = [];
  for (const region of regions) {
    const h = region.heightMm ?? 0;
    let mesh: Mesh;
    if (flush) {
      mesh = extrude(mirrorX(region.polygons), 0, plate.artDepthMm);
    } else {
      mesh = h > 0 ? extrude(region.polygons, T, T + h) : { vertices: [], triangles: [] };
    }
    const isBase = region.slot === plate.baseSlot && (flush || h === 0);
    if (isBase) {
      mesh = appendMesh(body(), mesh);
      hasBody = true;
    }
    const shared = !flush && !isBase && ((perSlot.get(region.slot) ?? 0) > 1 || region.slot === plate.baseSlot);
    solids.push({ slot: region.slot, name: shared ? `Cor ${region.slot} (${h} mm)` : `Cor ${region.slot}`, mesh });
  }
  // A arte pode cobrir a placa inteira; o corpo continua existindo no slot da base.
  if (!hasBody) solids.unshift({ slot: plate.baseSlot, name: `Cor ${plate.baseSlot}`, mesh: body() });
  return solids;
}
