import { ICONS, iconToPolygons } from '../icons';

const SVG_NS = 'http://www.w3.org/2000/svg';
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const iconLabel = (id: string) => ICONS.find((i) => i.id === id)?.label ?? id;

/** Desenho do ícone em SVG, a partir dos mesmos polígonos usados na peça. */
export function iconSvg(id: string, sizePx: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '-12 -12 24 24');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('aria-hidden', 'true');
  const d = iconToPolygons(id, { sizeMm: 22, xMm: 0, yMm: 0 })
    .flatMap((p) => [p.outer, ...p.holes])
    .map((r) => 'M' + r.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join('L') + 'Z')
    .join('');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}

/** Liga o botão a um diálogo com a grade de ícones e a busca; chama onPick com o id escolhido. */
export function openIconPicker(button: HTMLElement, onPick: (id: string) => void): void {
  let dialog: HTMLDialogElement | null = null;
  button.addEventListener('click', () => {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'icon-dialog';
      const title = document.createElement('h2');
      title.textContent = 'Escolher ícone';
      const search = document.createElement('input');
      search.type = 'search';
      search.placeholder = 'Ex.: coração, casa, pata';
      const grid = document.createElement('div');
      grid.className = 'icon-grid';
      const buttons = ICONS.map((icon) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', icon.label);
        b.title = icon.label;
        b.append(iconSvg(icon.id, 32));
        b.addEventListener('click', () => {
          dialog!.close();
          onPick(icon.id);
        });
        grid.append(b);
        return { b, key: fold(`${icon.label} ${icon.id}`) };
      });
      search.addEventListener('input', () => {
        const q = fold(search.value.trim());
        for (const { b, key } of buttons) b.hidden = !!q && !key.includes(q);
      });
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'ghost';
      close.textContent = 'Fechar';
      close.addEventListener('click', () => dialog!.close());
      const label = document.createElement('label');
      label.className = 'field';
      label.append(Object.assign(document.createElement('span'), { textContent: 'Buscar ícone' }), search);
      dialog.append(title, label, grid, close);
      document.body.append(dialog);
    }
    dialog.showModal();
  });
}
