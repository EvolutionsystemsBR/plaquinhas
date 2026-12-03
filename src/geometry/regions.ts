import type { Font } from 'opentype.js';
import type { ColorRegion, Polygon, Project, Slot } from '../model/types';
import { plateOutline } from './outline';
import { area, difference, intersection, union } from './poly';
import { textToPolygons } from './text';

/** Área abaixo da qual uma região é tratada como vazia (mm²). */
const EMPTY_AREA_MM2 = 1e-6;

/**
 * Divide a placa em regiões de cor sem sobreposição: o elemento posterior vence,
 * a arte é recortada pelo contorno e o restante vira a base.
 */
export function buildRegions(project: Project, fonts: Map<string, Font>): ColorRegion[] {
  const outline = [plateOutline(project.plate)];
  const bySlot = new Map<Slot, Polygon[]>();
  const add = (slot: Slot, ps: Polygon[]) => bySlot.set(slot, [...(bySlot.get(slot) ?? []), ...ps]);
  let occupied: Polygon[] = [];

  for (let i = project.elements.length - 1; i >= 0; i--) {
    const el = project.elements[i];
    const font = fonts.get(el.fontId);
    if (!font) continue;
    const polys = intersection(textToPolygons(font, el), outline);
    if (!polys.length) continue;
    add(el.slot, difference(polys, occupied));
    occupied = union([...occupied, ...polys]);
  }
  add(project.plate.baseSlot, difference(outline, occupied));

  const regions: ColorRegion[] = [];
  for (const slot of [1, 2, 3, 4] as Slot[]) {
    const ps = union(bySlot.get(slot) ?? []);
    if (area(ps) > EMPTY_AREA_MM2) regions.push({ slot, polygons: ps });
  }
  return regions;
}
