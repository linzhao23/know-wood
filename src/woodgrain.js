// 木纹生成工具：值噪声 + 年轮着色，供开料、打磨实验台和 3D 贴图共用

function hash(x, y, seed) {
  let h = x * 374761393 + y * 668265263 + seed * 982451653;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

export function makeNoise(seed = 1) {
  return function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed);
    const c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

export function fbm(noise, x, y, oct = 3) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * noise(x * f, y * f); f *= 2; amp *= 0.5; }
  return s;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 木材调色：早材浅、晚材深
export const PALETTE = {
  early: [214, 172, 122],
  late: [138, 88, 48],
};

export function ringColor(f, palette = PALETTE, jitter = 0) {
  // f: 0..1 一年内位置；早材 → 晚材渐深，年界处突变
  const w = smooth(0.5, 0.96, f) * 0.95;
  const e = palette.early, l = palette.late;
  return [
    e[0] + (l[0] - e[0]) * w + jitter,
    e[1] + (l[1] - e[1]) * w + jitter * 0.8,
    e[2] + (l[2] - e[2]) * w + jitter * 0.6,
  ];
}

/**
 * 绘制板面纹理到 ImageData
 * d: 锯切平面离树心的距离（0..1，单位为原木半径）
 * 板面坐标：x 为板宽方向（-c..c），z 为长度方向（0..1）
 */
export function paintBoardFace(img, { d = 0.6, width = 1, rings = 22, taper = 0.07, seed = 3, palette = PALETTE } = {}) {
  const { width: W, height: H, data } = img;
  const noise = makeNoise(seed);
  const halfC = Math.sqrt(Math.max(0, 1 - d * d)) * width;
  for (let j = 0; j < H; j++) {
    // 板宽方向沿画布纵向
    const x = ((j + 0.5) / H * 2 - 1) * halfC;
    for (let i = 0; i < W; i++) {
      const z = i / W;
      const wob = (fbm(noise, x * 3 + 10, z * 2.2, 3) - 0.5) * 0.05;
      const r = Math.sqrt(x * x + d * d) + taper * (z - 0.5) + wob;
      const ringPos = r * rings;
      const f = ringPos - Math.floor(ringPos);
      const streak = (noise(x * 90, z * 3) - 0.5) * 16 + (noise(x * 300, z * 40) - 0.5) * 8;
      const c = ringColor(f, palette, streak);
      const k = (j * W + i) * 4;
      data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
    }
  }
  return img;
}

/** 端面（横截面）年轮 */
export function paintEndGrain(img, { rings = 22, seed = 7, bark = 0.06, palette = PALETTE } = {}) {
  const { width: W, height: H, data } = img;
  const noise = makeNoise(seed);
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4;
      const dx = (i - cx) / R, dy = (j - cy) / R;
      let r = Math.sqrt(dx * dx + dy * dy);
      const ang = Math.atan2(dy, dx);
      r += (fbm(noise, Math.cos(ang) * 2 + 5, Math.sin(ang) * 2 + 5, 3) - 0.5) * 0.04 * r;
      if (r > 1) { data[k + 3] = 0; continue; }
      if (r > 1 - bark) {
        const n = noise(ang * 30, r * 40);
        data[k] = 70 + n * 30; data[k + 1] = 55 + n * 22; data[k + 2] = 42 + n * 16; data[k + 3] = 255;
        continue;
      }
      const ringPos = r * rings;
      const f = ringPos - Math.floor(ringPos);
      const c = ringColor(f, palette, (noise(i * 0.5, j * 0.5) - 0.5) * 10);
      // 心材略深
      const heart = r < 0.68 ? 0.86 : 1;
      data[k] = c[0] * heart; data[k + 1] = c[1] * heart; data[k + 2] = c[2] * heart; data[k + 3] = 255;
      // 射线
      const ray = noise(ang * 80, 0.5);
      if (ray > 0.93) { data[k] *= 0.9; data[k + 1] *= 0.9; data[k + 2] *= 0.9; }
    }
  }
  return img;
}

export function canvasFrom(w, h, painter, opts) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  painter(img, opts);
  ctx.putImageData(img, 0, 0);
  return c;
}
