import displayFontUrl from '../fonts/oswald-700.woff?url';
import type { Font } from 'opentype.js';
import { BUILTIN_FONTS, getFont, loadFont, loadFontFile } from '../fonts';
import { buildRegions } from '../geometry/regions';
import { buildSolids } from '../geometry/solids';
import { elementHeight, validateProject } from '../geometry/outline';
import { exportBambu3mf } from '../export/bambu3mf';
import { DEFAULT_FONT_ID, LAYER_BY_NOZZLE, defaultProject } from '../model/defaults';
import type { Nozzle, Project, Slot, Solid, TextElement } from '../model/types';
import { renderPreview } from './preview';

const SLOTS: Slot[] = [1, 2, 3, 4];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const style = document.createElement('style');
style.textContent = `@font-face { font-family: 'Plaquinhas Display'; src: url(${displayFontUrl}) format('woff'); font-weight: 700; }`;
document.head.appendChild(style);

const project: Project = defaultProject();
project.elements.push(newText('PLAQUINHA'));
const uploadedFonts: { id: string; label: string }[] = [];
let solids: Solid[] = [];
let nextId = 1;

function newText(text = 'Texto'): TextElement {
  return { id: `t${Date.now()}${nextId++}`, kind: 'text', text, align: 'center', heightMm: project.plate.reliefHeightMm, fontId: DEFAULT_FONT_ID, sizeMm: 10, xMm: 0, yMm: 0, slot: 2 };
}

const colorOf = (slot: Slot) => project.slots.find((s) => s.slot === slot)!.hex;
const num = (el: HTMLInputElement, fallback: number) => (el.value.trim() === '' ? fallback : Number(el.value));

// ---------- Placa ----------
const width = $<HTMLInputElement>('width');
const height = $<HTMLInputElement>('height');
const radius = $<HTMLInputElement>('radius');
const thickness = $<HTMLInputElement>('thickness');
const depth = $<HTMLInputElement>('depth');

function syncPlateInputs() {
  const p = project.plate;
  width.value = String(p.widthMm);
  height.value = String(p.heightMm);
  radius.value = String(p.cornerRadiusMm);
  thickness.value = String(p.thicknessMm);
  depth.value = String(p.artDepthMm);
  // No relevo, a altura é definida em cada elemento.
  $('depth-field').hidden = p.mode === 'relief';
  $('thickness-label').textContent = p.mode === 'flush' ? 'Espessura (mm)' : 'Espessura da placa (mm)';
  const circle = p.shape === 'circle';
  $('height-field').hidden = circle;
  $('radius-field').hidden = circle;
  width.previousElementSibling!.textContent = circle ? 'Diâmetro (mm)' : 'Largura (mm)';
  width.setAttribute('aria-label', circle ? 'Diâmetro (mm)' : 'Largura (mm)');
}

function readPlate() {
  const p = project.plate;
  p.widthMm = num(width, 0);
  p.heightMm = num(height, 0);
  p.cornerRadiusMm = num(radius, 0);
  p.thicknessMm = num(thickness, 0);
  p.artDepthMm = num(depth, 0);
}

for (const el of [width, height, radius, thickness, depth]) el.addEventListener('input', () => { readPlate(); schedule(); });
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="shape"]')) {
  r.addEventListener('change', () => { project.plate.shape = r.value as 'rect' | 'circle'; syncPlateInputs(); schedule(); });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="mode"]')) {
  r.addEventListener('change', () => { project.plate.mode = r.value as 'flush' | 'relief'; syncPlateInputs(); renderTexts(); schedule(); });
}

// ---------- Filamentos ----------
const baseSlot = $<HTMLSelectElement>('base-slot');

function renderSpools() {
  const box = $('spools');
  box.replaceChildren(
    ...SLOTS.map((slot) => {
      const label = document.createElement('label');
      label.className = 'spool' + (slot === project.plate.baseSlot ? ' is-base' : '');
      label.style.setProperty('--c', colorOf(slot));
      const input = document.createElement('input');
      input.type = 'color';
      input.value = colorOf(slot).toLowerCase();
      input.setAttribute('aria-label', `Cor do slot ${slot}`);
      input.addEventListener('input', () => {
        project.slots.find((s) => s.slot === slot)!.hex = input.value.toUpperCase();
        label.style.setProperty('--c', input.value);
        renderTexts();
        schedule();
      });
      const disc = document.createElement('span');
      disc.className = 'disc';
      const name = document.createElement('span');
      name.textContent = `Slot ${slot}`;
      label.append(input, disc, name);
      return label;
    }),
  );
  baseSlot.replaceChildren(...SLOTS.map((s) => new Option(`Slot ${s}`, String(s), false, s === project.plate.baseSlot)));
}
baseSlot.addEventListener('change', () => {
  project.plate.baseSlot = Number(baseSlot.value) as Slot;
  renderSpools();
  schedule();
});

// ---------- Textos ----------
function fontOptions(selected: string): HTMLOptionElement[] {
  return [...BUILTIN_FONTS, ...uploadedFonts].map((f) => new Option(f.label, f.id, false, f.id === selected));
}

function field(labelText: string, input: HTMLElement): HTMLLabelElement {
  const l = document.createElement('label');
  l.className = 'field';
  const s = document.createElement('span');
  s.textContent = labelText;
  l.append(s, input);
  return l;
}

function numberInput(value: number, step: string, onChange: (v: number) => void): HTMLInputElement {
  const i = document.createElement('input');
  i.type = 'number';
  i.step = step;
  i.value = String(value);
  i.addEventListener('input', () => { if (i.value.trim() !== '') { onChange(Number(i.value)); schedule(); } });
  return i;
}

function renderTexts() {
  const list = $('texts');
  if (!project.elements.length) {
    const empty = document.createElement('p');
    empty.className = 'hint-inline';
    empty.textContent = 'Nenhum texto. Use "Adicionar texto" para escrever na plaquinha.';
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...project.elements.filter((e): e is TextElement => e.kind === 'text').map((el) => {
      const item = document.createElement('div');
      item.className = 'text-item';
      item.style.setProperty('--c', colorOf(el.slot));

      const text = document.createElement('textarea');
      text.rows = 2;
      text.value = el.text;
      text.addEventListener('input', () => { el.text = text.value; schedule(); });

      const font = document.createElement('select');
      font.append(...fontOptions(el.fontId));
      font.addEventListener('change', () => { el.fontId = font.value; schedule(); });

      const slot = document.createElement('select');
      slot.append(...SLOTS.map((s) => new Option(`Slot ${s}`, String(s), false, s === el.slot)));
      slot.addEventListener('change', () => {
        el.slot = Number(slot.value) as Slot;
        item.style.setProperty('--c', colorOf(el.slot));
        schedule();
      });

      const align = document.createElement('div');
      align.className = 'seg';
      align.setAttribute('role', 'radiogroup');
      align.setAttribute('aria-label', 'Alinhamento');
      for (const [value, label] of [['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']] as const) {
        const l = document.createElement('label');
        const r = document.createElement('input');
        r.type = 'radio';
        r.name = `align-${el.id}`;
        r.value = value;
        r.checked = (el.align ?? 'center') === value;
        r.addEventListener('change', () => { el.align = value; schedule(); });
        l.append(r, ` ${label}`);
        align.append(l);
      }

      const grid = document.createElement('div');
      grid.className = 'grid3';
      grid.append(
        field('Tamanho (mm)', numberInput(el.sizeMm, '0.5', (v) => (el.sizeMm = v))),
        field('X (mm)', numberInput(el.xMm, '0.5', (v) => (el.xMm = v))),
        field('Y (mm)', numberInput(el.yMm, '0.5', (v) => (el.yMm = v))),
      );

      const heightField = field(
        'Altura sobre a placa (mm)',
        numberInput(elementHeight(project, el), '0.1', (v) => (el.heightMm = v)),
      );
      heightField.hidden = project.plate.mode !== 'relief';

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ghost remove';
      remove.textContent = 'Remover';
      remove.addEventListener('click', () => {
        project.elements = project.elements.filter((e) => e !== el);
        renderTexts();
        schedule();
      });

      const top = document.createElement('div');
      top.className = 'grid2';
      top.append(field('Fonte', font), field('Cor', slot));
      item.append(field('Texto', text), align, top, grid, heightField, remove);
      return item;
    }),
  );
}

$('add-text').addEventListener('click', () => {
  project.elements.push(newText());
  renderTexts();
  schedule();
});

$<HTMLInputElement>('font-file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const { id } = loadFontFile(await file.arrayBuffer(), file.name);
    if (!uploadedFonts.some((f) => f.id === id)) uploadedFonts.push({ id, label: file.name.replace(/\.(ttf|otf)$/i, '') });
    renderTexts();
    setStatus(`Fonte "${file.name}" carregada. Escolha-a no campo Fonte de um texto.`);
  } catch {
    setStatus(`Não deu para ler "${file.name}". Envie um arquivo .ttf ou .otf válido.`);
  }
  input.value = '';
});

// ---------- Impressão ----------
const nozzle = $<HTMLSelectElement>('nozzle');
const layer = $<HTMLInputElement>('layer');
nozzle.value = String(project.profile.nozzleMm);
layer.value = String(project.profile.layerHeightMm);
nozzle.addEventListener('change', () => {
  const n = Number(nozzle.value) as Nozzle;
  project.profile.nozzleMm = n;
  project.profile.layerHeightMm = LAYER_BY_NOZZLE[n];
  layer.value = String(LAYER_BY_NOZZLE[n]);
});
layer.addEventListener('input', () => { if (Number(layer.value) > 0) project.profile.layerHeightMm = Number(layer.value); });

// ---------- Pipeline ----------
const exportBtn = $<HTMLButtonElement>('export');
const errorsEl = $('errors');
const status = $('status');
function setStatus(msg: string) { status.textContent = msg; }

let timer: number | undefined;
let generation = 0;
function schedule() {
  exportBtn.disabled = true;
  clearTimeout(timer);
  timer = window.setTimeout(recompute, 200);
}

async function recompute() {
  const gen = ++generation;
  const errors = validateProject(project);
  errorsEl.replaceChildren(...errors.map((m) => Object.assign(document.createElement('li'), { textContent: m })));
  if (errors.length) { exportBtn.disabled = true; return; }

  const fonts = new Map<string, Font>();
  for (const id of new Set(project.elements.flatMap((e) => (e.kind === 'text' ? [e.fontId] : [])))) {
    try {
      fonts.set(id, getFont(id) ?? (await loadFont(id)));
    } catch {
      setStatus('Não foi possível carregar uma das fontes.');
    }
  }
  if (gen !== generation) return;
  solids = buildSolids(project, buildRegions(project, fonts));
  renderPreview($('preview'), solids, project.slots, project.plate.mode === 'flush');
  exportBtn.disabled = solids.length === 0;
}

exportBtn.addEventListener('click', () => {
  if (exportBtn.disabled) return;
  const data = exportBambu3mf(project, solids);
  const blob = new Blob([data as BlobPart], { type: 'model/3mf' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  a.download = `plaquinha-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.3mf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  setStatus(`Exportado: ${a.download}. Abra no Bambu Studio para fatiar.`);
});

syncPlateInputs();
renderSpools();
renderTexts();
schedule();
