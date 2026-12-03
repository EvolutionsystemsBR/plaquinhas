import type { PlateSpec, Polygon, Project, Ring } from '../model/types';
import { A1_PROFILE } from '../model/defaults';

const CORNER_SEGMENTS = 16;
const CIRCLE_SEGMENTS = 128;

/** Contorno da placa centrado na origem, em CCW. */
export function plateOutline(plate: PlateSpec): Polygon {
  if (plate.shape === 'circle') {
    const r = plate.widthMm / 2;
    const outer: Ring = [];
    for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
      const a = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
      outer.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return { outer, holes: [] };
  }
  const w = plate.widthMm / 2;
  const h = plate.heightMm / 2;
  const r = Math.max(0, Math.min(plate.cornerRadiusMm, w, h));
  if (r === 0) return { outer: [[-w, -h], [w, -h], [w, h], [-w, h]], holes: [] };
  const outer: Ring = [];
  const corners: [number, number, number][] = [
    [w - r, -h + r, -Math.PI / 2],
    [w - r, h - r, 0],
    [-w + r, h - r, Math.PI / 2],
    [-w + r, -h + r, Math.PI],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= CORNER_SEGMENTS; i++) {
      const a = start + (Math.PI / 2) * (i / CORNER_SEGMENTS);
      outer.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return { outer, holes: [] };
}

/** Mensagens de erro que bloqueiam a exportação; vazio = placa válida. */
export function validatePlate(plate: PlateSpec): string[] {
  const errors: string[] = [];
  const h = plate.shape === 'circle' ? plate.widthMm : plate.heightMm;
  const sizes = [plate.widthMm, h, plate.thicknessMm];
  if (plate.mode === 'flush') sizes.push(plate.artDepthMm);
  if (sizes.some((v) => !(v > 0))) errors.push('Medidas precisam ser maiores que zero.');
  if (plate.widthMm > A1_PROFILE.bedMm || h > A1_PROFILE.bedMm) {
    errors.push(`Plaquinha maior que a área da A1 (${A1_PROFILE.bedMm} mm).`);
  }
  if (plate.mode === 'flush' && plate.thicknessMm > 0 && plate.thicknessMm <= plate.artDepthMm) {
    errors.push('A espessura precisa ser maior que a profundidade da arte.');
  }
  return errors;
}

/** Altura acima da placa de um elemento no modo relevo. */
export const elementHeight = (project: Project, el: { heightMm?: number }) => el.heightMm ?? project.plate.reliefHeightMm;

/** Validação completa do projeto (placa + elementos); vazio = pode exportar. */
export function validateProject(project: Project): string[] {
  const errors = validatePlate(project.plate);
  if (project.plate.mode === 'relief' && project.elements.some((el) => !(elementHeight(project, el) > 0))) {
    errors.push('Altura sobre a placa precisa ser maior que zero.');
  }
  return errors;
}
