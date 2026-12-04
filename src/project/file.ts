import { BUILTIN_FONTS } from '../fonts';
import { DEFAULT_FONT_ID, LAYER_BY_NOZZLE, defaultProject } from '../model/defaults';
import type { Nozzle, PlateElement, Project, Slot, SlotColor } from '../model/types';

/** Fonte enviada pelo usuário, guardada dentro do arquivo de projeto. */
export interface StoredFont { id: string; label: string; data: ArrayBuffer }

export const PROJECT_FILE_FORMAT = 'plaquinha';
export const PROJECT_FILE_VERSION = 1;

/** Erro de leitura do arquivo, com mensagem pronta para mostrar ao usuário. */
export class ProjectFileError extends Error {}

const FOREIGN = 'Este arquivo não é um projeto de plaquinha (.plaquinha.json).';
const BROKEN = 'O arquivo de projeto está incompleto ou corrompido.';
const NEWER = 'Este projeto foi salvo por uma versão mais nova do Plaquinhas. Atualize o app para abri-lo.';

const SLOTS: Slot[] = [1, 2, 3, 4];
const NOZZLES: Nozzle[] = [0.2, 0.4, 0.6, 0.8];
const KINDS = new Set(['text', 'image', 'icon']);

function toBase64(buf: ArrayBuffer): string {
  const u8 = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8.buffer;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** JSON do projeto, com as fontes enviadas que algum texto usa. */
export function serializeProject(project: Project, fonts: StoredFont[]): string {
  const used = new Set(project.elements.flatMap((e) => (e.kind === 'text' ? [e.fontId] : [])));
  return JSON.stringify({
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    savedAt: new Date().toISOString(),
    project,
    fonts: fonts.filter((f) => used.has(f.id)).map((f) => ({ id: f.id, label: f.label, base64: toBase64(f.data) })),
  });
}

/** Lê e valida um arquivo de projeto; campos ausentes recebem os valores padrão. */
export function parseProjectFile(text: string): { project: Project; fonts: StoredFont[]; warnings: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError(FOREIGN);
  }
  if (!isObj(raw) || raw.format !== PROJECT_FILE_FORMAT || typeof raw.version !== 'number') throw new ProjectFileError(FOREIGN);
  if (raw.version > PROJECT_FILE_VERSION) throw new ProjectFileError(NEWER);
  const p = raw.project;
  if (!isObj(p) || !isObj(p.plate) || !Array.isArray(p.elements)) throw new ProjectFileError(BROKEN);

  const fonts: StoredFont[] = [];
  try {
    for (const f of Array.isArray(raw.fonts) ? raw.fonts : []) {
      if (isObj(f) && typeof f.id === 'string' && typeof f.base64 === 'string') {
        fonts.push({ id: f.id, label: typeof f.label === 'string' ? f.label : f.id, data: fromBase64(f.base64) });
      }
    }
  } catch {
    throw new ProjectFileError(BROKEN);
  }

  const base = defaultProject();
  const fileSlots = Array.isArray(p.slots) ? (p.slots as SlotColor[]) : [];
  const slots = SLOTS.map((slot) => {
    const hit = fileSlots.find((s) => isObj(s) && s.slot === slot && typeof s.hex === 'string');
    return hit ? { slot, hex: hit.hex } : base.slots[slot - 1];
  });
  const prof = isObj(p.profile) ? p.profile : {};
  const nozzleMm = NOZZLES.includes(prof.nozzleMm as Nozzle) ? (prof.nozzleMm as Nozzle) : base.profile.nozzleMm;
  const layerHeightMm = typeof prof.layerHeightMm === 'number' && prof.layerHeightMm > 0 ? prof.layerHeightMm : LAYER_BY_NOZZLE[nozzleMm];

  const warnings: string[] = [];
  const known = new Set([...BUILTIN_FONTS.map((f) => f.id), ...fonts.map((f) => f.id)]);
  const fallbackLabel = BUILTIN_FONTS.find((f) => f.id === DEFAULT_FONT_ID)!.label;
  const elements = (p.elements as unknown[]).filter((e): e is PlateElement => isObj(e) && KINDS.has(e.kind as string));
  for (const el of elements) {
    if (el.kind === 'text' && !known.has(el.fontId)) {
      const name = el.fontId.replace(/^upload:/, '');
      warnings.push(`A fonte "${name}" não estava no arquivo; o texto passou a usar ${fallbackLabel}.`);
      el.fontId = DEFAULT_FONT_ID;
    }
  }

  const project: Project = {
    version: 1,
    plate: { ...base.plate, ...(p.plate as object) },
    elements,
    slots,
    profile: { nozzleMm, layerHeightMm },
    fixes: Array.isArray(p.fixes) ? (p.fixes as Project['fixes']) : [],
  };
  return { project, fonts, warnings };
}

/** plaquinha-AAAA-MM-DD.plaquinha.json */
export function projectFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `plaquinha-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.plaquinha.json`;
}
