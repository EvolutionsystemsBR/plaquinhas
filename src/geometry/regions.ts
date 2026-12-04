import type { Font } from 'opentype.js';
import type { ColorRegion, PlateElement, Polygon, Project, Slot } from '../model/types';
import { contourOutline, elementHeight, plateOutline } from './outline';
import { area, difference, intersection, union } from './poly';
import { textToPolygons } from './text';
import { iconToPolygons } from '../icons';
import { imageLayerToMm } from '../art/trace';
import { applyFixes } from '../printability/fixes';

/** Formas de um elemento em mm, por slot (uma imagem pode ter várias cores). */
export function elementShapes(el: PlateElement, fonts: Map<string, Font>): { slot: Slot; polygons: Polygon[] }[] {
  if (el.kind === 'text') {
    const font = fonts.get(el.fontId);
    return font ? [{ slot: el.slot, polygons: textToPolygons(font, el) }] : [];
  }
  if (el.kind === 'icon') return [{ slot: el.slot, polygons: iconToPolygons(el.iconId, el) }];
  return el.layers
    .filter((l) => l.slot !== null)
    .map((l) => ({ slot: l.slot as Slot, polygons: imageLayerToMm(l.polygons, el.pxWidth, el.pxHeight, el) }));
}

/** Área abaixo da qual uma região é tratada como vazia (mm²). */
const EMPTY_AREA_MM2 = 1e-6;

/**
 * Divide a placa em regiões de cor sem sobreposição: o elemento posterior vence,
 * a arte é recortada pelo contorno e o restante vira a base.
 */
export function buildRegions(project: Project, fonts: Map<string, Font>): ColorRegion[] {
  const shapes = project.elements.map((el) => elementShapes(el, fonts).filter((sh) => sh.polygons.length));
  const outline =
    project.plate.shape === 'contour'
      ? contourOutline(shapes.flat().flatMap((sh) => sh.polygons), project.plate.marginMm)
      : [plateOutline(project.plate)];
  const relief = project.plate.mode === 'relief';
  // No relevo, cada altura vira uma região própria; no nivelado, tudo fica na mesma profundidade.
  const groups = new Map<string, { slot: Slot; heightMm?: number; polys: Polygon[] }>();
  const add = (slot: Slot, heightMm: number | undefined, ps: Polygon[]) => {
    const key = relief ? `${slot}:${heightMm}` : String(slot);
    const g = groups.get(key) ?? { slot, heightMm: relief ? heightMm : undefined, polys: [] };
    g.polys.push(...ps);
    groups.set(key, g);
  };
  let occupied: Polygon[] = [];

  for (let i = project.elements.length - 1; i >= 0; i--) {
    const h = elementHeight(project, project.elements[i]);
    const claimed: Polygon[] = [];
    for (const sh of shapes[i]) {
      const polys = intersection(sh.polygons, outline);
      if (!polys.length) continue;
      add(sh.slot, h, difference(polys, occupied));
      claimed.push(...polys);
    }
    if (claimed.length) occupied = union([...occupied, ...claimed]);
  }
  add(project.plate.baseSlot, 0, difference(outline, occupied));

  let regions: ColorRegion[] = [];
  const ordered = [...groups.values()].sort((a, b) => a.slot - b.slot || (a.heightMm ?? 0) - (b.heightMm ?? 0));
  for (const g of ordered) {
    const ps = union(g.polys);
    if (area(ps) > EMPTY_AREA_MM2) regions.push(g.heightMm === undefined ? { slot: g.slot, polygons: ps } : { slot: g.slot, polygons: ps, heightMm: g.heightMm });
  }
  if (project.fixes?.length) regions = applyFixes(regions, project.fixes, project);
  return regions;
}
