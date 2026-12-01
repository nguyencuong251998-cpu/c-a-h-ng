import type {Product, VisualMatchResult} from '../types/inventory';

interface ImageFeatureVector {
  spatialRgb: number[]; // 4x4 grid * 3 channels = 48 values
  hueHist: number[]; // 12 hue bins + 4 brightness bins = 16 values
  edgeGrid: number[]; // 4x4 edge intensity = 16 values
}

const vectorCache = new Map<string, ImageFeatureVector>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Không thể tải ảnh: ${src}`));
    img.src = src;
  });
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

export async function extractImageFeatureVector(imageSrc: string): Promise<ImageFeatureVector> {
  const cached = vectorCache.get(imageSrc);
  if (cached) return cached;

  const img = await loadImageElement(imageSrc);
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D');
  }

  // Center-crop square fit for consistent framing
  const minDim = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = ((img.naturalWidth || img.width) - minDim) / 2;
  const sy = ((img.naturalHeight || img.height) - minDim) / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

  const {data} = ctx.getImageData(0, 0, size, size);

  const grid = 4;
  const cellSize = size / grid; // 8px
  const spatialRgb: number[] = new Array(grid * grid * 3).fill(0);
  const edgeGrid: number[] = new Array(grid * grid).fill(0);
  const hueHist: number[] = new Array(16).fill(0);

  const lum = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      lum[y * size + x] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const gx = Math.floor(x / cellSize);
      const gy = Math.floor(y / cellSize);
      const cellIdx = (gy * grid + gx) * 3;
      spatialRgb[cellIdx] += r / 255;
      spatialRgb[cellIdx + 1] += g / 255;
      spatialRgb[cellIdx + 2] += b / 255;

      const [h, s, v] = rgbToHsv(r, g, b);
      if (s > 0.12) {
        const bin = Math.min(11, Math.floor((h / 360) * 12));
        hueHist[bin] += 1;
      } else {
        // Low saturation neutral/metallic bins (critical for home appliances!)
        const vBin = 12 + Math.min(3, Math.floor(v * 4));
        hueHist[vBin] += 1;
      }
    }
  }

  const pixelsPerCell = cellSize * cellSize;
  for (let i = 0; i < spatialRgb.length; i++) {
    spatialRgb[i] /= pixelsPerCell;
  }

  const totalPixels = size * size;
  for (let i = 0; i < hueHist.length; i++) {
    hueHist[i] /= totalPixels;
  }

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const gxGrad = Math.abs(lum[y * size + (x + 1)] - lum[y * size + (x - 1)]);
      const gyGrad = Math.abs(lum[(y + 1) * size + x] - lum[(y - 1) * size + x]);
      const mag = Math.min(1, gxGrad + gyGrad);
      const gx = Math.floor(x / cellSize);
      const gy = Math.floor(y / cellSize);
      edgeGrid[gy * grid + gx] += mag / pixelsPerCell;
    }
  }

  const vector: ImageFeatureVector = {spatialRgb, hueHist, edgeGrid};
  if (imageSrc.startsWith('/') || imageSrc.startsWith('http')) {
    vectorCache.set(imageSrc, vector);
  }
  return vector;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function l1Similarity(a: number[], b: number[]): number {
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff += Math.abs(a[i] - b[i]);
  }
  return Math.max(0, 1 - diff / a.length);
}

export async function matchProductImagesOffline(
  queryImageSrc: string,
  products: Product[],
): Promise<VisualMatchResult[]> {
  const queryVec = await extractImageFeatureVector(queryImageSrc);
  const candidates = products.filter((p) => !p.deleted && Boolean(p.imageUrl));

  const settled = await Promise.all(
    candidates.map(async (product): Promise<VisualMatchResult | null> => {
      try {
        const prodVec = await extractImageFeatureVector(product.imageUrl);
        const colorSim = l1Similarity(queryVec.spatialRgb, prodVec.spatialRgb);
        const histSim = cosineSimilarity(queryVec.hueHist, prodVec.hueHist);
        const edgeSim = cosineSimilarity(queryVec.edgeGrid, prodVec.edgeGrid);

        const combined = colorSim * 0.45 + histSim * 0.35 + edgeSim * 0.2;
        const score = Math.max(12, Math.min(99, Math.round(combined * 100)));

        let reason = 'Tương đồng trung bình về tông màu';
        if (score >= 92) {
          reason = 'Trùng khớp rất cao về hình khối, màu sắc và đường nét';
        } else if (score >= 80) {
          reason = 'Khớp tốt về bố cục và bảng màu chủ đạo';
        } else if (score >= 65) {
          reason = 'Có nét tương đồng về hình dáng bề mặt';
        }

        return {
          productId: product.id,
          score,
          reason,
          source: 'offline-canvas',
        };
      } catch {
        return null;
      }
    }),
  );

  return settled
    .filter((r): r is VisualMatchResult => r !== null)
    .sort((a, b) => b.score - a.score);
}

export function fileToDataUrl(file: File): Promise<{dataUrl: string; base64: string; mimeType: string}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      resolve({
        dataUrl,
        base64,
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

export async function imageUrlToBase64(imageSrc: string): Promise<{base64: string; mimeType: string}> {
  const img = await loadImageElement(imageSrc);
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 640, img.naturalHeight || 640));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((img.naturalWidth || 640) * scale);
  canvas.height = Math.round((img.naturalHeight || 640) * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return {
    base64: dataUrl.split(',')[1] ?? '',
    mimeType: 'image/jpeg',
  };
}
