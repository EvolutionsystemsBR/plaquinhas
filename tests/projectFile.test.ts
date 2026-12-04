import { describe, it, expect } from 'vitest';
import { parseProjectFile, projectFileName, serializeProject, ProjectFileError } from '../src/project/file';
import { DEFAULT_FONT_ID, defaultProject } from '../src/model/defaults';
import type { Project } from '../src/model/types';

const sample = (): Project => {
  const p = defaultProject();
  p.plate.shape = 'contour';
  p.plate.mode = 'relief';
  p.profile = { nozzleMm: 0.6, layerHeightMm: 0.3 };
  p.slots[2].hex = '#00FF00';
  p.elements.push(
    { id: 't1', kind: 'text', text: 'Olá\nMundo', align: 'left', fontId: 'roboto-bold', sizeMm: 8, xMm: 1, yMm: 2, slot: 3, heightMm: 1.5 },
    { id: 'c1', kind: 'icon', iconId: 'heart', sizeMm: 12, xMm: -20, yMm: 0, slot: 4 },
  );
  p.fixes = [{ id: 'f1', kind: 'remove', slot: 2, polygons: [{ outer: [[0, 0], [1, 0], [1, 1]], holes: [] }], label: 'Remover ilha' }];
  return p;
};
const bytes = (...n: number[]) => new Uint8Array(n).buffer;

describe('project file', () => {
  it('round-trips a project', () => {
    const p = sample();
    const { project, fonts, warnings } = parseProjectFile(serializeProject(p, []));
    expect(project).toEqual(p);
    expect(fonts).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('round-trips uploaded fonts', () => {
    const p = sample();
    (p.elements[0] as { fontId: string }).fontId = 'upload:Minha.ttf';
    const unused = { id: 'upload:Outra.ttf', label: 'Outra', data: bytes(9) };
    const text = serializeProject(p, [{ id: 'upload:Minha.ttf', label: 'Minha', data: bytes(0, 1, 2, 250, 255) }, unused]);
    const { project, fonts, warnings } = parseProjectFile(text);
    expect(warnings).toEqual([]);
    expect(fonts).toHaveLength(1);
    expect(fonts[0].id).toBe('upload:Minha.ttf');
    expect(fonts[0].label).toBe('Minha');
    expect([...new Uint8Array(fonts[0].data)]).toEqual([0, 1, 2, 250, 255]);
    expect((project.elements[0] as { fontId: string }).fontId).toBe('upload:Minha.ttf');
  });

  it('rejects foreign files', () => {
    for (const text of ['não é json', '{"a":1}', '[]', 'null', JSON.stringify({ format: 'plaquinha', version: 1 })]) {
      expect(() => parseProjectFile(text)).toThrow(ProjectFileError);
    }
    expect(() => parseProjectFile('{"a":1}')).toThrow('não é um projeto de plaquinha');
  });

  it('rejects newer versions', () => {
    const text = JSON.stringify({ format: 'plaquinha', version: 2, project: sample(), fonts: [] });
    expect(() => parseProjectFile(text)).toThrow('versão mais nova');
  });

  it('fills missing fields with defaults', () => {
    const p = sample() as unknown as { plate: Record<string, unknown>; fixes?: unknown; slots: unknown[] };
    delete p.plate.marginMm;
    delete p.fixes;
    p.slots = p.slots.slice(0, 2);
    const { project } = parseProjectFile(JSON.stringify({ format: 'plaquinha', version: 1, project: p }));
    expect(project.plate.marginMm).toBe(3);
    expect(project.fixes).toEqual([]);
    expect(project.slots.map((s) => s.slot)).toEqual([1, 2, 3, 4]);
    expect(project.slots[3].hex).toBe('#1E88E5');
  });

  it('missing uploaded font falls back', () => {
    const p = sample();
    (p.elements[0] as { fontId: string }).fontId = 'upload:Sumiu.ttf';
    const text = JSON.stringify({ format: 'plaquinha', version: 1, project: p, fonts: [] });
    const { project, warnings } = parseProjectFile(text);
    expect((project.elements[0] as { fontId: string }).fontId).toBe(DEFAULT_FONT_ID);
    expect(warnings).toEqual(['A fonte "Sumiu.ttf" não estava no arquivo; o texto passou a usar Roboto Bold.']);
  });

  it('names the file with the date', () => {
    expect(projectFileName(new Date(2026, 11, 4))).toBe('plaquinha-2026-12-04.plaquinha.json');
  });
});
