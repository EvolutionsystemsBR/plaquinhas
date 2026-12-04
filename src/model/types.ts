export type Slot = 1 | 2 | 3 | 4;
export type Nozzle = 0.2 | 0.4 | 0.6 | 0.8;
/** Anel em mm; fechado implicitamente. */
export type Ring = [number, number][];
/** outer em CCW, holes em CW. */
export interface Polygon { outer: Ring; holes: Ring[] }

export interface PlateSpec {
  /** 'contour' acompanha a arte com marginMm de folga; largura/altura são ignoradas. */
  shape: 'rect' | 'circle' | 'contour';
  marginMm: number;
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

/** Uma cor da imagem quantizada: polígonos em pixels (y para cima); slot null = Ignorar. */
export interface ImageLayer { hex: string; slot: Slot | null; polygons: Polygon[] }

export interface ImageElement {
  id: string;
  kind: 'image';
  name: string;
  pxWidth: number;
  pxHeight: number;
  colorCount: 2 | 3 | 4;
  /** Imagem já reduzida (PNG), para quantizar de novo ao mudar o número de cores. */
  sourceDataUrl: string;
  layers: ImageLayer[];
  widthMm: number;
  xMm: number;
  yMm: number;
  heightMm?: number;
}

export interface IconElement {
  id: string;
  kind: 'icon';
  iconId: string;
  /** Maior lado do ícone. */
  sizeMm: number;
  xMm: number;
  yMm: number;
  slot: Slot;
  heightMm?: number;
}

export type PlateElement = TextElement | ImageElement | IconElement;

export interface SlotColor { slot: Slot; hex: string }
export interface PrintProfile { nozzleMm: Nozzle; layerHeightMm: number }

/** Correção de geometria aceita pelo usuário: área (mm, antes do espelhamento) somada a um slot ou removida. */
export interface GeometryFix {
  id: string;
  kind: 'add' | 'remove';
  /** add: slot que recebe a área. remove: slot de onde sai (null = de todas as artes). */
  slot: Slot | null;
  /** Relevo: altura da região alvo. */
  heightMm?: number;
  polygons: Polygon[];
  label: string;
}

export interface Project {
  version: 1;
  plate: PlateSpec;
  elements: PlateElement[];
  slots: SlotColor[];
  profile: PrintProfile;
  fixes?: GeometryFix[];
}

/** heightMm só no modo relevo: altura acima da placa (0 = superfície da base). */
export interface ColorRegion { slot: Slot; polygons: Polygon[]; heightMm?: number }
/** vertices: xyz achatado; triangles: índices. */
export interface Mesh { vertices: number[]; triangles: number[] }
export interface Solid { slot: Slot; name: string; mesh: Mesh }
