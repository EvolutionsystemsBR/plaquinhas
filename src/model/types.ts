export type Slot = 1 | 2 | 3 | 4;
export type Nozzle = 0.2 | 0.4 | 0.6 | 0.8;
/** Anel em mm; fechado implicitamente. */
export type Ring = [number, number][];
/** outer em CCW, holes em CW. */
export interface Polygon { outer: Ring; holes: Ring[] }

export interface PlateSpec {
  shape: 'rect' | 'circle';
  /** No círculo, widthMm é o diâmetro. */
  widthMm: number;
  heightMm: number;
  cornerRadiusMm: number;
  /** Nivelado: espessura total. Relevo: espessura da placa, sem os elementos. */
  thicknessMm: number;
  mode: 'flush' | 'relief';
  artDepthMm: number;
  /** Altura padrão dos elementos novos no modo relevo. */
  reliefHeightMm: number;
  baseSlot: Slot;
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextElement {
  id: string;
  kind: 'text';
  /** Pode ter várias linhas separadas por \n. */
  text: string;
  /** Alinhamento das linhas entre si; ausente = centralizado. */
  align?: TextAlign;
  fontId: string;
  /** Altura de capitular. */
  sizeMm: number;
  /** Centro do texto, origem no centro da placa, y para cima. */
  xMm: number;
  yMm: number;
  slot: Slot;
  /** Modo relevo: quanto o elemento sobe acima da placa; ausente = plate.reliefHeightMm. */
  heightMm?: number;
}

export interface SlotColor { slot: Slot; hex: string }
export interface PrintProfile { nozzleMm: Nozzle; layerHeightMm: number }

export interface Project {
  version: 1;
  plate: PlateSpec;
  elements: TextElement[];
  slots: SlotColor[];
  profile: PrintProfile;
}

/** heightMm só no modo relevo: altura acima da placa (0 = superfície da base). */
export interface ColorRegion { slot: Slot; polygons: Polygon[]; heightMm?: number }
/** vertices: xyz achatado; triangles: índices. */
export interface Mesh { vertices: number[]; triangles: number[] }
export interface Solid { slot: Slot; name: string; mesh: Mesh }
