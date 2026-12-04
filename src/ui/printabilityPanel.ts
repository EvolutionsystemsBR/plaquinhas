import type { GeometryFix } from '../model/types';
import { limits, type Issue } from '../printability/detect';
import type { Suggestion } from '../printability/suggest';

export interface PanelState {
  nozzleMm: number;
  issues: Issue[];
  /** null enquanto as sugestões ainda estão sendo calculadas. */
  suggestions: Suggestion[] | null;
  fixesCount: number;
  pending: GeometryFix | null;
  showBefore: boolean;
}

export interface PanelActions {
  show(issue: Issue): void;
  fix(issue: Issue): void;
  applySuggestion(s: Suggestion): void;
  undoFixes(): void;
  acceptFix(): void;
  rejectFix(): void;
  setBefore(before: boolean): void;
}

/** Quantos problemas listar; o resto aparece como "e mais N". */
const MAX_LISTED = 12;
const mm = (n: number) => n.toFixed(2).replace('.', ',');

export function issueText(i: Issue): string {
  if (i.kind === 'thin') return `Traço fino (${mm(i.widthMm ?? 0)} mm) no Slot ${i.slot}`;
  if (i.kind === 'island') return `Ilha minúscula (${mm(i.areaMm2)} mm²) no Slot ${i.slot}`;
  return `Vão estreito (${mm(i.widthMm ?? 0)} mm)`;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const button = (text: string, onClick: () => void, className = 'ghost small') =>
  el('button', { type: 'button', className, textContent: text, onclick: onClick });

export function renderPrintability(panel: HTMLElement, bar: HTMLElement, s: PanelState, a: PanelActions): void {
  const { minLineMm, minGapMm } = limits(s.nozzleMm);
  const kids: (Node | string)[] = [];
  kids.push(
    el('p', {
      className: s.issues.length ? 'summary bad' : 'summary ok',
      textContent: s.issues.length
        ? `${s.issues.length} ${s.issues.length === 1 ? 'ponto' : 'pontos'} com problema para o bico ${s.nozzleMm} mm (traço mínimo ${mm(minLineMm)} mm, vão mínimo ${mm(minGapMm)} mm).`
        : `Tudo imprimível com o bico ${s.nozzleMm} mm.`,
    }),
  );

  if (s.issues.length) {
    const list = el('ul', { className: 'issues' });
    for (const issue of s.issues.slice(0, MAX_LISTED)) {
      list.append(
        el('li', { className: 'issue' }, el('span', { textContent: issueText(issue) }), button('Mostrar', () => a.show(issue)), button('Corrigir', () => a.fix(issue))),
      );
    }
    if (s.issues.length > MAX_LISTED) list.append(el('li', { className: 'more', textContent: `e mais ${s.issues.length - MAX_LISTED}` }));
    kids.push(list);

    const sug = el('div', { className: 'suggestions' }, el('h3', { textContent: 'Sugestões' }));
    if (s.suggestions === null) sug.append(el('p', { className: 'hint-inline', textContent: 'Calculando…' }));
    else if (!s.suggestions.length) sug.append(el('p', { className: 'hint-inline', textContent: 'Nenhum ajuste de bico ou tamanho resolve. Use "Corrigir" em cada ponto.' }));
    for (const sg of s.suggestions ?? []) {
      const note = sg.remaining ? ` (sobram ${sg.remaining})` : ' (resolve tudo)';
      sug.append(el('div', { className: 'suggestion' }, el('span', { textContent: sg.label + note }), button('Aplicar', () => a.applySuggestion(sg))));
    }
    kids.push(sug);
  }

  if (s.fixesCount) {
    kids.push(el('div', { className: 'suggestion' }, el('span', { textContent: `Correções aplicadas: ${s.fixesCount}` }), button('Desfazer correções', a.undoFixes)));
  }
  panel.replaceChildren(...kids);

  bar.hidden = !s.pending;
  if (s.pending) {
    const before = button('Antes', () => a.setBefore(true), s.showBefore ? 'seg-on small' : 'ghost small');
    const after = button('Depois', () => a.setBefore(false), s.showBefore ? 'ghost small' : 'seg-on small');
    bar.replaceChildren(
      el('span', { textContent: s.pending.label }),
      el('span', { className: 'toggle' }, before, after),
      button('Aplicar', a.acceptFix, 'primary small'),
      button('Recusar', a.rejectFix),
    );
  }
}
