/** Rótulo dos pixels transparentes (alfa < 128). */
export const TRANSPARENT = 255;

const MAX_ITERATIONS = 20;
const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Reduz a imagem RGBA para até k cores com k-means ponderado pelas cores distintas.
 * Inicialização determinística (k-means++ guloso): a cor mais frequente e, depois, a mais distante.
 */
export function quantize(rgba: Uint8ClampedArray, w: number, h: number, k: number): { palette: string[]; labels: Uint8Array } {
  const n = w * h;
  const keys = new Int32Array(n).fill(-1);
  const counts = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3] < 128) continue;
    const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
    keys[i] = key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const colors = [...counts.keys()].map((key) => [(key >> 16) & 255, (key >> 8) & 255, key & 255]);
  const weights = [...counts.values()];
  const labels = new Uint8Array(n).fill(TRANSPARENT);
  if (!colors.length) return { palette: [], labels };

  const kk = Math.min(k, colors.length);
  let first = 0;
  weights.forEach((wt, i) => { if (wt > weights[first]) first = i; });
  let centers = [colors[first].slice()];
  while (centers.length < kk) {
    let best = 0;
    let bestScore = -1;
    colors.forEach((c, i) => {
      const d = Math.min(...centers.map((ct) => dist2(c, ct)));
      const score = d * weights[i];
      if (score > bestScore) { bestScore = score; best = i; }
    });
    centers.push(colors[best].slice());
  }

  const assign = new Int32Array(colors.length);
  for (let it = 0; it < MAX_ITERATIONS; it++) {
    let changed = false;
    colors.forEach((c, i) => {
      let bi = 0;
      for (let j = 1; j < centers.length; j++) if (dist2(c, centers[j]) < dist2(c, centers[bi])) bi = j;
      if (assign[i] !== bi) changed = true;
      assign[i] = bi;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    colors.forEach((c, i) => {
      const s = sums[assign[i]];
      s[0] += c[0] * weights[i]; s[1] += c[1] * weights[i]; s[2] += c[2] * weights[i]; s[3] += weights[i];
    });
    centers = centers.map((ct, j) => (sums[j][3] ? [sums[j][0] / sums[j][3], sums[j][1] / sums[j][3], sums[j][2] / sums[j][3]] : ct));
    if (!changed && it > 0) break;
  }

  // Remove grupos vazios e renumera.
  const used = [...new Set(assign)].sort((a, b) => a - b);
  const remap = new Map(used.map((u, i) => [u, i]));
  const palette = used.map((u) => hex(centers[u]));
  const byKey = new Map<number, number>();
  [...counts.keys()].forEach((key, i) => byKey.set(key, remap.get(assign[i])!));
  for (let i = 0; i < n; i++) if (keys[i] >= 0) labels[i] = byKey.get(keys[i])!;
  return { palette, labels };
}

/**
 * Pixels com menos vizinhos iguais que isto são trocados pela moda dos vizinhos: remove ruído de JPG
 * e franjas de 1 px criadas pela suavização das bordas, preservando cantos de formas (3 vizinhos).
 */
const MIN_SAME_NEIGHBORS = 3;

/** Um passe 3×3 de limpeza dos rótulos. */
export function majorityFilter(labels: Uint8Array, w: number, h: number): Uint8Array {
  const out = labels.slice();
  const tally = new Map<number, number>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const own = labels[y * w + x];
      tally.clear();
      let same = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const l = labels[ny * w + nx];
        if (l === own) same++;
        tally.set(l, (tally.get(l) ?? 0) + 1);
      }
      if (same >= MIN_SAME_NEIGHBORS || !tally.size) continue;
      let best = own, bestN = -1;
      for (const [l, c] of tally) if (c > bestN) { best = l; bestN = c; }
      out[y * w + x] = best;
    }
  }
  return out;
}
