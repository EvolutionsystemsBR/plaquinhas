import displayFontUrl from '../fonts/oswald-700.woff?url';
import iconUrl from './icon.svg?url';
import type { Font } from 'opentype.js';
import { BUILTIN_FONTS, getFont, loadFont, loadFontFile } from '../fonts';
import { buildRegions } from '../geometry/regions';
import { buildSolids } from '../geometry/solids';
import { contourPieces, elementHeight, validateLayout, validateProject } from '../geometry/outline';
import { export3mf, type SlicerTarget } from '../export/bambu3mf';
import { ProjectFileError, parseProjectFile, projectFileName, serializeProject, type StoredFont } from '../project/file';
import { DEFAULT_FONT_ID, LAYER_BY_NOZZLE, defaultProject } from '../model/defaults';
import type { ColorRegion, GeometryFix, IconElement, ImageElement, Nozzle, PlateElement, Project, Slot, Solid, TextElement } from '../model/types';
import { buildImageLayers } from '../art/layers';
import { decodeDataUrl, decodeImage } from './imageImport';
import { iconLabel, iconSvg, openIconPicker } from './iconPicker';
import { renderPreview } from './preview';
import { detectIssues, type Issue } from '../printability/detect';
import { applyFixes, proposeFix } from '../printability/fixes';
import { suggestParameters, type Suggestion } from '../printability/suggest';
import { renderPrintability } from './printabilityPanel';

const SLOTS: Slot[] = [1, 2, 3, 4];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const style = document.createElement('style');
style.textContent = `@font-face { font-family: 'Plaquinhas Display'; src: url(${displayFontUrl}) format('woff'); font-weight: 700; }`;
document.head.appendChild(style);
document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon', type: 'image/svg+xml', href: iconUrl }));

const project: Project = defaultProject();
project.elements.push(newText('PLAQUINHA'));
const uploadedFonts: StoredFont[] = [];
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
const margin = $<HTMLInputElement>('margin');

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
  const contour = p.shape === 'contour';
  $('width-field').hidden = contour;
  $('height-field').hidden = circle || contour;
  $('radius-field').hidden = circle || contour;
  $('margin-field').hidden = !contour;
  margin.value = String(p.marginMm);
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
  p.marginMm = num(margin, 0);
}

for (const el of [width, height, radius, thickness, depth, margin]) el.addEventListener('input', () => { readPlate(); schedule(); });
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="shape"]')) {
  r.addEventListener('change', () => { project.plate.shape = r.value as 'rect' | 'circle' | 'contour'; syncPlateInputs(); schedule(); });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="mode"]')) {
  r.addEventListener('change', () => { project.plate.mode = r.value as 'flush' | 'relief'; syncPlateInputs(); renderElements(); schedule(); });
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
        renderElements();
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

// ---------- Elementos ----------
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

function slotSelect(value: Slot | null, allowIgnore: boolean, onChange: (s: Slot | null) => void): HTMLSelectElement {
  const sel = document.createElement('select');
  if (allowIgnore) sel.append(new Option('Ignorar', '', false, value === null));
  sel.append(...SLOTS.map((s) => new Option(`Slot ${s}`, String(s), false, s === value)));
  sel.addEventListener('change', () => { onChange(sel.value ? (Number(sel.value) as Slot) : null); schedule(); });
  return sel;
}

/** Campos comuns a todo elemento: posição, altura no relevo e o botão Remover. */
function commonFields(el: PlateElement, sizeField: HTMLElement): HTMLElement[] {
  const grid = document.createElement('div');
  grid.className = 'grid3';
  grid.append(
    sizeField,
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
    renderElements();
    schedule();
  });
  return [grid, heightField, remove];
}

function textItem(el: TextElement): HTMLElement {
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

  const slot = slotSelect(el.slot, false, (s) => {
    el.slot = s as Slot;
    item.style.setProperty('--c', colorOf(el.slot));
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

  const top = document.createElement('div');
  top.className = 'grid2';
  top.append(field('Fonte', font), field('Cor', slot));
  item.append(
    field('Texto', text),
    align,
    top,
    ...commonFields(el, field('Tamanho (mm)', numberInput(el.sizeMm, '0.5', (v) => (el.sizeMm = v)))),
  );
  return item;
}

function imageItem(el: ImageElement): HTMLElement {
  const item = document.createElement('div');
  item.className = 'text-item image-item';
  item.style.setProperty('--c', '#8a918c');

  const head = document.createElement('div');
  head.className = 'item-head';
  const thumb = document.createElement('img');
  thumb.src = el.sourceDataUrl;
  thumb.alt = '';
  const name = document.createElement('strong');
  name.textContent = el.name;
  head.append(thumb, name);

  const count = document.createElement('select');
  count.append(...[2, 3, 4].map((n) => new Option(`${n} cores`, String(n), false, n === el.colorCount)));
  count.addEventListener('change', async () => {
    el.colorCount = Number(count.value) as 2 | 3 | 4;
    const { rgba, w, h } = await decodeDataUrl(el.sourceDataUrl);
    el.layers = buildImageLayers(rgba, w, h, el.colorCount);
    renderElements();
    schedule();
  });

  const layers = document.createElement('div');
  layers.className = 'layers';
  el.layers.forEach((layer, i) => {
    const row = document.createElement('div');
    row.className = 'layer-row';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = layer.hex;
    const sel = slotSelect(layer.slot, true, (s) => (layer.slot = s));
    sel.setAttribute('aria-label', `Cor ${i + 1} da imagem (${layer.hex})`);
    row.append(sw, sel);
    layers.append(row);
  });

  item.append(
    head,
    field('Número de cores', count),
    layers,
    ...commonFields(el, field('Largura da imagem (mm)', numberInput(el.widthMm, '1', (v) => (el.widthMm = v)))),
  );
  return item;
}

function iconItem(el: IconElement): HTMLElement {
  const item = document.createElement('div');
  item.className = 'text-item icon-item';
  item.style.setProperty('--c', colorOf(el.slot));
  const head = document.createElement('div');
  head.className = 'item-head';
  head.append(iconSvg(el.iconId, 28), Object.assign(document.createElement('strong'), { textContent: iconLabel(el.iconId) }));
  const slot = slotSelect(el.slot, false, (s) => {
    el.slot = s as Slot;
    item.style.setProperty('--c', colorOf(el.slot));
  });
  item.append(
    head,
    field('Cor', slot),
    ...commonFields(el, field('Tamanho (mm)', numberInput(el.sizeMm, '0.5', (v) => (el.sizeMm = v)))),
  );
  return item;
}

function renderElements() {
  const list = $('elements');
  if (!project.elements.length) {
    const empty = document.createElement('p');
    empty.className = 'hint-inline';
    empty.textContent = 'Nada na plaquinha ainda. Adicione um texto, uma imagem ou um ícone.';
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...project.elements.map((el) => (el.kind === 'text' ? textItem(el) : el.kind === 'image' ? imageItem(el) : iconItem(el))),
  );
}

$('add-text').addEventListener('click', () => {
  project.elements.push(newText());
  renderElements();
  schedule();
});

$<HTMLInputElement>('image-file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const { rgba, w, h, dataUrl } = await decodeImage(file);
    const layers = buildImageLayers(rgba, w, h, 4);
    if (!layers.length) throw new Error('vazia');
    const widthMm = project.plate.shape === 'contour' ? 60 : Math.max(10, Math.round(Math.min(project.plate.widthMm * 0.6, 60)));
    project.elements.push({
      id: `i${Date.now()}${nextId++}`, kind: 'image', name: file.name, pxWidth: w, pxHeight: h, colorCount: 4,
      sourceDataUrl: dataUrl, layers, widthMm, xMm: 0, yMm: 0, heightMm: project.plate.reliefHeightMm,
    });
    renderElements();
    schedule();
    setStatus(`Imagem "${file.name}" importada com ${layers.length} cores. Confira o slot de cada cor.`);
  } catch {
    setStatus(`Não deu para ler "${file.name}". Envie um PNG, JPG ou SVG.`);
  }
});

openIconPicker($('add-icon'), (iconId) => {
  project.elements.push({
    id: `c${Date.now()}${nextId++}`, kind: 'icon', iconId, sizeMm: 15, xMm: 0, yMm: 0, slot: 2,
    heightMm: project.plate.reliefHeightMm,
  });
  renderElements();
  schedule();
});

$<HTMLInputElement>('font-file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const data = await file.arrayBuffer();
    const { id } = loadFontFile(data, file.name);
    if (!uploadedFonts.some((f) => f.id === id)) uploadedFonts.push({ id, label: file.name.replace(/\.(ttf|otf)$/i, ''), data });
    renderElements();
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
  schedule();
});
layer.addEventListener('input', () => { if (Number(layer.value) > 0) project.profile.layerHeightMm = Number(layer.value); });

// ---------- Pipeline ----------
const exportBtn = $<HTMLButtonElement>('export');
const errorsEl = $('errors');
const status = $('status');
function setStatus(msg: string) { status.textContent = msg; }

let timer: number | undefined;
let generation = 0;
// Imprimibilidade: estado da última montagem e da correção em prévia.
let lastRegions: ColorRegion[] = [];
let lastFonts = new Map<string, Font>();
let issues: Issue[] = [];
let suggestions: Suggestion[] | null = null;
let pendingFix: GeometryFix | null = null;
let showBefore = false;
let focusId: string | undefined;

function syncProfileInputs() {
  nozzle.value = String(project.profile.nozzleMm);
  layer.value = String(project.profile.layerHeightMm);
}

function showRegions() {
  const regions = pendingFix && !showBefore ? applyFixes(lastRegions, [pendingFix], project) : lastRegions;
  solids = regions.length ? buildSolids(project, regions) : [];
  const markers = issues.map((i) => ({ id: i.id, x: i.center[0], y: i.center[1] }));
  renderPreview($('preview'), solids, project.slots, project.plate.mode === 'flush', markers, focusId);
}

function renderPanel() {
  renderPrintability($('printability'), $('fix-bar'), {
    nozzleMm: project.profile.nozzleMm, issues, suggestions, fixesCount: project.fixes?.length ?? 0, pending: pendingFix, showBefore,
  }, {
    show(issue) { focusId = issue.id; showRegions(); },
    fix(issue) {
      pendingFix = proposeFix(issue, project);
      showBefore = false;
      focusId = issue.id;
      exportBtn.disabled = true;
      showRegions();
      renderPanel();
    },
    applySuggestion(sg) {
      sg.apply(project);
      syncPlateInputs();
      syncProfileInputs();
      renderElements();
      schedule();
      setStatus(`Aplicado: ${sg.label}.`);
    },
    undoFixes() { project.fixes = []; schedule(); },
    acceptFix() {
      if (!pendingFix) return;
      project.fixes = [...(project.fixes ?? []), pendingFix];
      setStatus(`Correção aplicada: ${pendingFix.label}.`);
      pendingFix = null;
      schedule();
    },
    rejectFix() { pendingFix = null; focusId = undefined; showRegions(); renderPanel(); recomputeExportState(); },
    setBefore(before) { showBefore = before; showRegions(); renderPanel(); },
  });
}

let exportBlocked = false;
function recomputeExportState() {
  exportBtn.disabled = exportBlocked || !!pendingFix || solids.length === 0;
}

function schedule() {
  exportBtn.disabled = true;
  pendingFix = null;
  focusId = undefined;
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
  try {
    const regions = buildRegions(project, fonts);
    const layoutErrors = validateLayout(regions);
    errorsEl.replaceChildren(...layoutErrors.map((m) => Object.assign(document.createElement('li'), { textContent: m })));
    lastRegions = regions;
    lastFonts = fonts;
    issues = layoutErrors.length ? [] : detectIssues(project, regions);
    suggestions = issues.length ? null : [];
    showRegions();
    exportBlocked = layoutErrors.length > 0;
    recomputeExportState();
    renderPanel();
    if (issues.length) {
      // As sugestões montam a peça várias vezes; ficam para depois da pintura.
      window.setTimeout(() => {
        if (gen !== generation) return;
        suggestions = suggestParameters(project, (p) => buildRegions(p, lastFonts));
        renderPanel();
      }, 30);
    }
    const pieces = project.plate.shape === 'contour' && !layoutErrors.length ? contourPieces(regions) : 1;
    $('warnings').textContent =
      pieces > 1
        ? `O contorno ficou em ${pieces} peças separadas. Aumente a margem ou aproxime os elementos para formar uma plaquinha só.`
        : '';
  } catch (err) {
    console.error(err);
    errorsEl.replaceChildren(
      Object.assign(document.createElement('li'), { textContent: 'Não foi possível montar a peça com esses elementos. Desfaça a última mudança.' }),
    );
    exportBtn.disabled = true;
  }
}

// ---------- Exportação ----------
const SLICER_LABEL: Record<SlicerTarget, string> = { bambu: 'Bambu Studio', orca: 'OrcaSlicer' };
const SLICER_KEY = 'plaquinhas.slicer';
let slicer: SlicerTarget = localStorage.getItem(SLICER_KEY) === 'orca' ? 'orca' : 'bambu';
function syncSlicer() {
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name="slicer"]')) r.checked = r.value === slicer;
  exportBtn.textContent = `Exportar .3mf (${SLICER_LABEL[slicer]})`;
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="slicer"]')) {
  r.addEventListener('change', () => {
    slicer = r.value as SlicerTarget;
    localStorage.setItem(SLICER_KEY, slicer);
    syncSlicer();
  });
}

function download(data: BlobPart, type: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

exportBtn.addEventListener('click', () => {
  if (exportBtn.disabled) return;
  const data = export3mf(project, solids, slicer);
  const name = projectFileName(new Date()).replace(/\.plaquinha\.json$/, '.3mf');
  download(data as BlobPart, 'model/3mf', name);
  setStatus(`Exportado: ${name}. Abra no ${SLICER_LABEL[slicer]} para fatiar.`);
});

// ---------- Projeto ----------
type SavePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) =>
  Promise<{ createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;

$('save-project').addEventListener('click', async () => {
  const text = serializeProject(project, uploadedFonts);
  const name = projectFileName(new Date());
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({ suggestedName: name, types: [{ description: 'Projeto de plaquinha', accept: { 'application/json': ['.json'] } }] });
      const w = await handle.createWritable();
      await w.write(text);
      await w.close();
      setStatus('Projeto salvo.');
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') setStatus('Não foi possível salvar o projeto.');
    }
    return;
  }
  download(text, 'application/json', name);
  setStatus(`Projeto salvo: ${name}.`);
});

$<HTMLInputElement>('open-project').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const { project: loaded, fonts, warnings } = parseProjectFile(await file.text());
    const usable: StoredFont[] = [];
    for (const f of fonts) {
      try {
        loadFontFile(f.data, f.id.replace(/^upload:/, ''));
        usable.push(f);
      } catch {
        warnings.push(`A fonte "${f.label}" do arquivo está corrompida.`);
      }
    }
    for (const f of usable) if (!uploadedFonts.some((u) => u.id === f.id)) uploadedFonts.push(f);
    Object.assign(project, loaded);
    for (const r of document.querySelectorAll<HTMLInputElement>('input[name="shape"]')) r.checked = r.value === project.plate.shape;
    for (const r of document.querySelectorAll<HTMLInputElement>('input[name="mode"]')) r.checked = r.value === project.plate.mode;
    syncPlateInputs();
    syncProfileInputs();
    renderSpools();
    renderElements();
    schedule();
    setStatus([`Projeto "${file.name}" aberto.`, ...warnings].join(' '));
  } catch (err) {
    setStatus(err instanceof ProjectFileError ? err.message : `Não deu para abrir "${file.name}".`);
  }
});

syncPlateInputs();
syncSlicer();
renderSpools();
renderElements();
schedule();
