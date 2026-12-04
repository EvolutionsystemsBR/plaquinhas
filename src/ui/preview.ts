import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Solid, SlotColor } from '../model/types';

interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  group: THREE.Group;
  grid?: THREE.GridHelper;
  framedSize?: number;
}

/** Ponto com problema, nas coordenadas das regiões (antes do espelhamento do modo nivelado). */
export interface Marker { id: string; x: number; y: number }

const MARKER_COLOR = 0xd32f2f;
const ACTIVE_COLOR = 0xffb300;

const views = new WeakMap<HTMLElement, View | null>();

function createView(container: HTMLElement): View | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    container.textContent = 'Este navegador não conseguiu abrir o preview 3D (WebGL indisponível). A exportação continua funcionando.';
    return null;
  }
  renderer.setPixelRatio(window.devicePixelRatio);
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#E4E7E2');
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 5000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f88, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-60, -90, 160);
  scene.add(sun);
  const group = new THREE.Group();
  scene.add(group);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(container);
  resize();
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
  return { renderer, scene, camera, controls, group };
}

/**
 * Desenha os sólidos na mesa, uma cor por slot. Com flipFaceUp (modo nivelado), a peça é
 * girada 180° no eixo Y para mostrar a face da arte como ela fica depois de impressa.
 */
export function renderPreview(
  container: HTMLElement,
  solids: Solid[],
  slots: SlotColor[],
  flipFaceUp = false,
  markers: Marker[] = [],
  focusId?: string,
): void {
  if (!views.has(container)) views.set(container, createView(container));
  const view = views.get(container);
  if (!view) return;

  for (const child of [...view.group.children]) {
    view.group.remove(child);
    const m = child as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material)?.dispose();
  }

  view.group.rotation.y = flipFaceUp ? Math.PI : 0;
  const box = new THREE.Box3();
  for (const s of solids) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.mesh.vertices, 3));
    g.setIndex(s.mesh.triangles);
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    const hex = slots.find((c) => c.slot === s.slot)?.hex ?? '#cccccc';
    const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, metalness: 0 }));
    flat.computeBoundingBox();
    box.union(flat.boundingBox!);
    view.group.add(mesh);
  }
  if (box.isEmpty()) return;
  view.group.position.z = flipFaceUp ? box.max.z : 0;

  // Marcadores: no nivelado as peças estão espelhadas e de face para baixo (z = 0); o grupo as desvira.
  for (const m of markers) {
    const active = m.id === focusId;
    const color = active ? ACTIVE_COLOR : MARKER_COLOR;
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(active ? 0.9 : 0.6, 16, 12), mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(active ? 2.2 : 1.4, 0.18, 8, 32), mat.clone());
    const x = flipFaceUp ? -m.x : m.x;
    const z = flipFaceUp ? -0.4 : box.max.z + 0.4;
    for (const obj of [dot, ring]) {
      obj.position.set(x, m.y, z);
      obj.renderOrder = 10;
      view.group.add(obj);
    }
    if (active) {
      view.group.updateMatrixWorld(true);
      const target = dot.getWorldPosition(new THREE.Vector3());
      const shift = target.clone().sub(view.controls.target);
      view.controls.target.copy(target);
      view.camera.position.add(shift);
    }
  }

  const size = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
  const gridSize = Math.ceil((size * 1.6) / 10) * 10;
  if (view.grid?.userData.size !== gridSize) {
    if (view.grid) view.scene.remove(view.grid);
    const grid = new THREE.GridHelper(gridSize, gridSize / 10, 0xb3b9b1, 0xcfd3cd);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.01;
    grid.userData.size = gridSize;
    view.scene.add(grid);
    view.grid = grid;
  }
  // Reenquadra só quando o tamanho da placa muda, para não brigar com a órbita do usuário.
  if (view.framedSize !== size) {
    view.framedSize = size;
    const d = size * 1.5 + 20;
    view.camera.position.set(0, -d * 0.75, d);
    view.controls.target.set(0, 0, 0);
  }
}
