import { strToU8, zipSync } from 'fflate';
import type { Nozzle, Project, Solid } from '../model/types';
import { A1_PROFILE } from '../model/defaults';

/**
 * Estrutura de projeto gravada pelo Bambu Studio (ver bbs_3mf.cpp do BambuStudio/OrcaSlicer):
 * objeto montado em 3D/3dmodel.model apontando para as malhas em 3D/Objects/object_1.model,
 * filamento de cada parte em Metadata/model_settings.config e perfil em project_settings.config.
 */
export const BAMBU_3MF_PATHS = [
  '[Content_Types].xml',
  '_rels/.rels',
  '3D/3dmodel.model',
  '3D/_rels/3dmodel.model.rels',
  '3D/Objects/object_1.model',
  'Metadata/model_settings.config',
  'Metadata/project_settings.config',
] as const;

export type SlicerTarget = 'bambu' | 'orca';

/** Metadados de aplicativo: o OrcaSlicer reconhece os dois e usa os mesmos presets BBL (ver bbs_3mf.cpp do OrcaSlicer). */
const APP: Record<SlicerTarget, { application: string; configVersion: string; orcaTag?: string }> = {
  bambu: { application: 'BambuStudio-01.10.00.00', configVersion: '01.10.00.00' },
  orca: { application: 'OrcaSlicer-2.3.1', configVersion: '2.3.1', orcaTag: '2.3.1' },
};
const OBJECTS_PATH = '/3D/Objects/object_1.model';
const OBJECT_UUID_SUFFIX = '-61cb-4c03-9d28-80fed5dfa1dc';
const COMPONENT_UUID_SUFFIX = '-b206-40ff-9872-83e8017abed1';
const BUILD_UUID = '2c7c17d8-22b5-4d84-8835-1976022ea369';
const ITEM_UUID_SUFFIX = '-b1ec-4553-aec9-835e5b724bb4';

const PRINT_PRESET: Record<Nozzle, string> = {
  0.2: '0.10mm Standard @BBL A1 0.2 nozzle',
  0.4: '0.20mm Standard @BBL A1',
  0.6: '0.30mm Standard @BBL A1 0.6 nozzle',
  0.8: '0.40mm Standard @BBL A1 0.8 nozzle',
};
const FILAMENT_PRESET = 'Bambu PLA Basic @BBL A1';

const hex8 = (n: number) => n.toString(16).padStart(8, '0');
const num = (v: number) => (Math.abs(v) < 5e-7 ? '0' : String(Number(v.toFixed(6))));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS =
  'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" ' +
  'xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" ' +
  'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';

function contentTypes(): string {
  return (
    XML +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
    ' <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n' +
    ' <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n' +
    ' <Default Extension="png" ContentType="image/png"/>\n' +
    ' <Default Extension="gcode" ContentType="text/x.gcode"/>\n' +
    '</Types>\n'
  );
}

const rels = (target: string) =>
  XML +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
  ` <Relationship Target="${target}" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n` +
  '</Relationships>\n';

function objectsModel(solids: Solid[]): string {
  const parts: string[] = [XML, `<model unit="millimeter" xml:lang="en-US" ${NS}>\n`];
  parts.push(` <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n`);
  solids.forEach((s, i) => {
    const id = i + 1;
    parts.push(`  <object id="${id}" p:UUID="${hex8(id)}${OBJECT_UUID_SUFFIX}" type="model">\n   <mesh>\n    <vertices>\n`);
    const v = s.mesh.vertices;
    for (let k = 0; k < v.length; k += 3) parts.push(`     <vertex x="${num(v[k])}" y="${num(v[k + 1])}" z="${num(v[k + 2])}"/>\n`);
    parts.push('    </vertices>\n    <triangles>\n');
    const t = s.mesh.triangles;
    for (let k = 0; k < t.length; k += 3) parts.push(`     <triangle v1="${t[k]}" v2="${t[k + 1]}" v3="${t[k + 2]}"/>\n`);
    parts.push('    </triangles>\n   </mesh>\n  </object>\n');
  });
  parts.push(' </resources>\n <build/>\n</model>\n');
  return parts.join('');
}

function mainModel(solids: Solid[], assemblyId: number, target: SlicerTarget): string {
  const app = APP[target];
  const comps = solids
    .map(
      (_, i) =>
        `    <component p:path="${OBJECTS_PATH}" objectid="${i + 1}" p:UUID="${hex8(i + 1)}${COMPONENT_UUID_SUFFIX}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>\n`,
    )
    .join('');
  const c = A1_PROFILE.bedMm / 2;
  return (
    XML +
    `<model unit="millimeter" xml:lang="en-US" ${NS}>\n` +
    ` <metadata name="Application">${app.application}</metadata>\n` +
    (app.orcaTag ? ` <metadata name="OrcaSlicer">${app.orcaTag}</metadata>\n` : '') +
    ' <metadata name="BambuStudio:3mfVersion">1</metadata>\n' +
    ' <metadata name="Title">Plaquinha</metadata>\n' +
    ' <resources>\n' +
    `  <object id="${assemblyId}" p:UUID="${hex8(assemblyId)}${OBJECT_UUID_SUFFIX}" type="model">\n   <components>\n${comps}   </components>\n  </object>\n` +
    ' </resources>\n' +
    ` <build p:UUID="${BUILD_UUID}">\n` +
    `  <item objectid="${assemblyId}" p:UUID="${hex8(1)}${ITEM_UUID_SUFFIX}" transform="1 0 0 0 1 0 0 0 1 ${c} ${c} 0" printable="1"/>\n` +
    ' </build>\n</model>\n'
  );
}

function modelSettings(solids: Solid[], assemblyId: number, baseSlot: number): string {
  const parts = solids
    .map(
      (s, i) =>
        `    <part id="${i + 1}" subtype="normal_part">\n` +
        `      <metadata key="name" value="${esc(s.name)}"/>\n` +
        '      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n' +
        `      <metadata key="extruder" value="${s.slot}"/>\n` +
        `      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>\n` +
        '    </part>\n',
    )
    .join('');
  return (
    XML +
    '<config>\n' +
    `  <object id="${assemblyId}">\n` +
    '    <metadata key="name" value="Plaquinha"/>\n' +
    `    <metadata key="extruder" value="${baseSlot}"/>\n` +
    parts +
    '  </object>\n' +
    '  <plate>\n' +
    '    <metadata key="plater_id" value="1"/>\n' +
    '    <metadata key="plater_name" value=""/>\n' +
    '    <metadata key="locked" value="false"/>\n' +
    '    <model_instance>\n' +
    `      <metadata key="object_id" value="${assemblyId}"/>\n` +
    '      <metadata key="instance_id" value="0"/>\n' +
    `      <metadata key="identify_id" value="${assemblyId * 100}"/>\n` +
    '    </model_instance>\n' +
    '  </plate>\n' +
    '  <assemble>\n' +
    `   <assemble_item object_id="${assemblyId}" instance_id="0" transform="1 0 0 0 1 0 0 0 1 0 0 0" offset="0 0 0" />\n` +
    '  </assemble>\n' +
    '</config>\n'
  );
}

function projectSettings(project: Project, target: SlicerTarget): string {
  const nozzle = project.profile.nozzleMm;
  const colours = ([1, 2, 3, 4] as const).map(
    (slot) => project.slots.find((s) => s.slot === slot)?.hex.toUpperCase() ?? '#FFFFFF',
  );
  const printer = `${A1_PROFILE.model} ${nozzle} nozzle`;
  const cfg = {
    from: 'project',
    name: 'project_settings',
    version: APP[target].configVersion,
    printer_model: A1_PROFILE.model,
    printer_settings_id: printer,
    printer_variant: String(nozzle),
    inherits: printer,
    nozzle_diameter: [String(nozzle)],
    print_settings_id: PRINT_PRESET[nozzle],
    default_print_profile: PRINT_PRESET[nozzle],
    layer_height: String(project.profile.layerHeightMm),
    filament_settings_id: colours.map(() => FILAMENT_PRESET),
    filament_type: colours.map(() => 'PLA'),
    filament_colour: colours,
    printable_area: ['0x0', `${A1_PROFILE.bedMm}x0`, `${A1_PROFILE.bedMm}x${A1_PROFILE.bedMm}`, `0x${A1_PROFILE.bedMm}`],
    printable_height: '256',
  };
  return JSON.stringify(cfg, null, 4);
}

/** Gera o .3mf (zip) com as partes já atribuídas aos slots do AMS e o perfil da A1, para o slicer escolhido. */
export function export3mf(project: Project, solids: Solid[], target: SlicerTarget): Uint8Array {
  const assemblyId = solids.length + 1;
  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes()),
    '_rels/.rels': strToU8(rels('/3D/3dmodel.model')),
    '3D/3dmodel.model': strToU8(mainModel(solids, assemblyId, target)),
    '3D/_rels/3dmodel.model.rels': strToU8(rels(OBJECTS_PATH)),
    '3D/Objects/object_1.model': strToU8(objectsModel(solids)),
    'Metadata/model_settings.config': strToU8(modelSettings(solids, assemblyId, project.plate.baseSlot)),
    'Metadata/project_settings.config': strToU8(projectSettings(project, target)),
  });
}

/** Variante Bambu Studio. */
export function exportBambu3mf(project: Project, solids: Solid[]): Uint8Array {
  return export3mf(project, solids, 'bambu');
}
