/** Lado máximo para imagens raster e para a rasterização de SVG (px). */
const MAX_RASTER_PX = 512;
const SVG_RASTER_PX = 1024;

export interface DecodedImage { rgba: Uint8ClampedArray; w: number; h: number; dataUrl: string }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Imagem inválida'));
    img.src = src;
  });
}

function rasterize(img: HTMLImageElement, maxSide: number, allowUpscale: boolean): DecodedImage {
  const nw = img.naturalWidth || maxSide;
  const nh = img.naturalHeight || maxSide;
  const scale = allowUpscale ? maxSide / Math.max(nw, nh) : Math.min(1, maxSide / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { rgba: ctx.getImageData(0, 0, w, h).data, w, h, dataUrl: canvas.toDataURL('image/png') };
}

/** PNG/JPG são reduzidos para até 512 px; SVG é desenhado com 1024 px no lado maior. */
export async function decodeImage(file: File): Promise<DecodedImage> {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return isSvg ? rasterize(img, SVG_RASTER_PX, true) : rasterize(img, MAX_RASTER_PX, false);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Decodifica de novo a imagem guardada no elemento (para mudar o número de cores). */
export async function decodeDataUrl(dataUrl: string): Promise<DecodedImage> {
  const img = await loadImage(dataUrl);
  return rasterize(img, Math.max(img.naturalWidth, img.naturalHeight), true);
}
