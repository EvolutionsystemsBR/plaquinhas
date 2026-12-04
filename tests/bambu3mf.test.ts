import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { exportBambu3mf, export3mf, BAMBU_3MF_PATHS } from '../src/export/bambu3mf';
import { buildSolids } from '../src/geometry/solids';
import { buildRegions } from '../src/geometry/regions';
import { defaultProject } from '../src/model/defaults';
import type { Nozzle, Project } from '../src/model/types';
import { loadTestFont } from './fontFixture';

const fonts = new Map([['roboto-bold', loadTestFont()]]);
const make = (nozzle: Nozzle = 0.4, layer = 0.2): Project => ({
  ...defaultProject(),
  elements: [
    { id: 'a', kind: 'text', text: 'OI', fontId: 'roboto-bold', sizeMm: 10, xMm: -10, yMm: 0, slot: 2 },
    { id: 'b', kind: 'text', text: 'X', fontId: 'roboto-bold', sizeMm: 10, xMm: 20, yMm: 0, slot: 3 },
  ],
  profile: { nozzleMm: nozzle, layerHeightMm: layer },
});
const exportFiles = (p: Project) => {
  const solids = buildSolids(p, buildRegions(p, fonts));
  return { solids, files: unzipSync(exportBambu3mf(p, solids)) };
};
const FIXTURE = new URL('./fixtures/reference-a1.3mf', import.meta.url);

describe('exportBambu3mf', () => {
  it('writes the Bambu project file set', () => {
    const { files } = exportFiles(make());
    expect(Object.keys(files).sort()).toEqual([...BAMBU_3MF_PATHS].sort());
  });
  it.skipIf(!fs.existsSync(FIXTURE))('reference fixture contains every path we write', () => {
    const ref = Object.keys(unzipSync(new Uint8Array(fs.readFileSync(FIXTURE))));
    for (const p of BAMBU_3MF_PATHS) expect(ref).toContain(p);
  });
  it('one mesh object per solid, assembled as parts of one object', () => {
    const { solids, files } = exportFiles(make());
    const objects = strFromU8(files['3D/Objects/object_1.model']);
    expect(objects.match(/<object /g)).toHaveLength(solids.length);
    const main = strFromU8(files['3D/3dmodel.model']);
    expect(main.match(/<component /g)).toHaveLength(solids.length);
    expect(main).toMatch(/<item [^>]*transform="1 0 0 0 1 0 0 0 1 128 128 0"/);
  });
  it('each part carries its slot as extruder', () => {
    const { solids, files } = exportFiles(make());
    const cfg = strFromU8(files['Metadata/model_settings.config']);
    const parts = [...cfg.matchAll(/<part id="(\d+)"[\s\S]*?<\/part>/g)];
    expect(parts).toHaveLength(solids.length);
    solids.forEach((s, i) => {
      expect(parts[i][0]).toContain(`<metadata key="name" value="${s.name}"/>`);
      expect(parts[i][0]).toContain(`<metadata key="extruder" value="${s.slot}"/>`);
    });
  });
  it('project settings select the A1 profile', () => {
    const { files } = exportFiles(make());
    const cfg = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
    expect(cfg.printer_model).toBe('Bambu Lab A1');
    expect(cfg.nozzle_diameter[0]).toBe('0.4');
    expect(cfg.layer_height).toBe('0.2');
    expect(cfg.filament_colour).toEqual(['#FFFFFF', '#000000', '#E53935', '#1E88E5']);
    expect(cfg.printer_settings_id).toBe('Bambu Lab A1 0.4 nozzle');
  });
  it('nozzle 0.6 uses layer 0.3', () => {
    const { files } = exportFiles(make(0.6, 0.3));
    const cfg = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
    expect(cfg.nozzle_diameter[0]).toBe('0.6');
    expect(cfg.layer_height).toBe('0.3');
    expect(cfg.printer_settings_id).toBe('Bambu Lab A1 0.6 nozzle');
  });
});

describe('export3mf variants', () => {
  const p = make();
  const solids = buildSolids(p, buildRegions(p, fonts));
  const read = (target: 'bambu' | 'orca') => unzipSync(export3mf(p, solids, target));
  it('orca variant identifies OrcaSlicer', () => {
    const files = read('orca');
    const main = strFromU8(files['3D/3dmodel.model']);
    expect(main).toMatch(/<metadata name="Application">OrcaSlicer-[\d.]+<\/metadata>/);
    expect(main).toMatch(/<metadata name="OrcaSlicer">[\d.]+<\/metadata>/);
    const orca = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
    const bambu = JSON.parse(strFromU8(read('bambu')['Metadata/project_settings.config']));
    expect(orca.print_settings_id).toBe(bambu.print_settings_id);
    expect(orca.printer_settings_id).toBe(bambu.printer_settings_id);
    expect(orca.filament_colour).toEqual(bambu.filament_colour);
    expect(Object.keys(files).sort()).toEqual([...BAMBU_3MF_PATHS].sort());
  });
  it('bambu variant unchanged', () => {
    const main = strFromU8(read('bambu')['3D/3dmodel.model']);
    expect(main).toMatch(/<metadata name="Application">BambuStudio-/);
    expect(main).not.toContain('name="OrcaSlicer"');
    expect(read('bambu')).toEqual(unzipSync(exportBambu3mf(p, solids)));
  });
});
