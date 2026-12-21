import { paintBoardFace, paintEndGrain, canvasFrom } from '../woodgrain.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const ZONES = [
  {
    max: 0.28,
    zh: '径切板',
    en: 'Quarter-sawn',
    desc: '切割线贴近树心，与年轮近乎垂直。板面呈现笔直平行的「直纹」，湿胀干缩最小、最不容易翘曲，适合做方凳腿足和需要长期稳固的部件。',
    stable: '极高（最不易变形）',
  },
  {
    max: 0.58,
    zh: '斜切板',
    en: 'Rift-sawn',
    desc: '切割线与年轮呈约 30°–60° 夹角。纹理介于直纹与山纹之间，斜向延展，既保有不错的稳定性，又带有一点流动的层次感。',
    stable: '中高（兼顾美观与稳定）',
  },
  {
    max: 1.0,
    zh: '弦切板',
    en: 'Plain-sawn',
    desc: '切割线远离树心，沿年轮切线方向锯下。板面露出层层叠叠的「山纹」，花纹最生动华丽，常用于明式家具的面心板，但干燥时最容易翘曲成瓦片状。',
    stable: '较低（易向离树心一侧翘曲）',
  },
];

export function initSawingLab() {
  const root = document.getElementById('lab-sawing');
  if (!root) return;

  const endCanvas = root.querySelector('.saw-end');
  const faceCanvas = root.querySelector('.saw-face');
  const typeEl = root.querySelector('.saw-type');
  const descEl = root.querySelector('.saw-desc');
  const widthEl = root.querySelector('.stat-width');
  const stableEl = root.querySelector('.stat-stable');
  const rangeEl = root.querySelector('.saw-range');
  if (!endCanvas || !faceCanvas || !rangeEl) return;

  const endCtx = endCanvas.getContext('2d');
  const faceCtx = faceCanvas.getContext('2d');

  // 预渲染原木端面
  const EW = endCanvas.width;
  const EH = endCanvas.height;
  const logCanvas = canvasFrom(EW, EH, paintEndGrain, { rings: 22, seed: 7 });

  // 离屏板面纹理画布
  const texW = 320;
  const texH = 110;
  const texCanvas = document.createElement('canvas');
  texCanvas.width = texW;
  texCanvas.height = texH;
  const texCtx = texCanvas.getContext('2d');
  const texImg = texCtx.createImageData(texW, texH);

  // offset ∈ [-0.88, 0.88]，负值表示在树心上方切割
  let offset = -0.08;
  let dragging = false;
  let rafId = 0;

  const getZone = (d) => ZONES.find((z) => d <= z.max) || ZONES[ZONES.length - 1];

  function renderEnd() {
    const d = Math.abs(offset);
    const cx = EW / 2;
    const cy = EH / 2;
    const R = Math.min(EW, EH) / 2 - 2;
    const cutY = cy + offset * R * 0.92;
    const bandHalf = 9;

    endCtx.clearRect(0, 0, EW, EH);
    endCtx.drawImage(logCanvas, 0, 0);

    // 高亮即将锯出的板材厚度带（裁剪在原木圆形内）
    endCtx.save();
    endCtx.beginPath();
    endCtx.arc(cx, cy, R - 2, 0, Math.PI * 2);
    endCtx.clip();
    endCtx.fillStyle = 'rgba(248, 232, 198, 0.42)';
    endCtx.fillRect(0, cutY - bandHalf, EW, bandHalf * 2);
    endCtx.strokeStyle = 'rgba(110, 72, 38, 0.6)';
    endCtx.lineWidth = 1.2;
    endCtx.beginPath();
    endCtx.moveTo(0, cutY - bandHalf);
    endCtx.lineTo(EW, cutY - bandHalf);
    endCtx.moveTo(0, cutY + bandHalf);
    endCtx.lineTo(EW, cutY + bandHalf);
    endCtx.stroke();
    endCtx.restore();

    // 树心标注
    endCtx.save();
    endCtx.fillStyle = '#2a1d12';
    endCtx.beginPath();
    endCtx.arc(cx, cy, 4, 0, Math.PI * 2);
    endCtx.fill();
    endCtx.font = '13px "Kaiti SC", "STKaiti", "KaiTi", serif';
    endCtx.fillStyle = 'rgba(31, 29, 26, 0.8)';
    endCtx.textAlign = 'left';
    endCtx.fillText('树心', cx + 8, cy + 4);
    endCtx.restore();

    // 弦长交点与朱红切割线
    const chordHalf = Math.sqrt(Math.max(0, R * R - (cutY - cy) * (cutY - cy)));
    const x1 = Math.max(14, cx - chordHalf - 10);
    const x2 = Math.min(EW - 14, cx + chordHalf + 10);

    endCtx.save();
    endCtx.strokeStyle = '#b23a2a';
    endCtx.lineWidth = 2.4;
    endCtx.setLineDash([7, 5]);
    endCtx.beginPath();
    endCtx.moveTo(x1, cutY);
    endCtx.lineTo(x2, cutY);
    endCtx.stroke();
    endCtx.setLineDash([]);

    // 两侧拖动圆点手柄
    [x1, x2].forEach((hx) => {
      endCtx.beginPath();
      endCtx.arc(hx, cutY, 8, 0, Math.PI * 2);
      endCtx.fillStyle = '#f3ede1';
      endCtx.fill();
      endCtx.lineWidth = 2.2;
      endCtx.strokeStyle = '#b23a2a';
      endCtx.stroke();

      endCtx.beginPath();
      endCtx.arc(hx, cutY, 2.6, 0, Math.PI * 2);
      endCtx.fillStyle = '#b23a2a';
      endCtx.fill();
    });

    // 提示离树心距离
    endCtx.font = '12px Georgia, serif';
    endCtx.fillStyle = '#b23a2a';
    endCtx.textAlign = 'center';
    const labelY = cutY < cy ? cutY - 15 : cutY + 24;
    endCtx.fillText(`d = ${Math.round(d * 100)}%`, cx, clamp(labelY, 18, EH - 10));
    endCtx.restore();
  }

  function renderFace() {
    const d = Math.abs(offset);
    const FW = faceCanvas.width;
    const FH = faceCanvas.height;

    paintBoardFace(texImg, { d, width: 1, rings: 22, taper: 0.14, seed: 3 });
    texCtx.putImageData(texImg, 0, 0);

    // 宣纸底色
    faceCtx.fillStyle = '#ede4d3';
    faceCtx.fillRect(0, 0, FW, FH);

    // 按弦长等比缩放板宽（画布纵向表示板宽）
    const chordRatio = Math.sqrt(Math.max(0.05, 1 - d * d));
    const maxBoardH = 188;
    const bh = Math.max(58, Math.round(maxBoardH * chordRatio));
    const bx = 46;
    const bw = FW - 72;
    const by = Math.round((FH - bh) / 2);

    // 淡淡投影
    faceCtx.fillStyle = 'rgba(42, 29, 18, 0.12)';
    faceCtx.fillRect(bx + 4, by + 5, bw, bh);

    // 木板纹理
    faceCtx.drawImage(texCanvas, bx, by, bw, bh);

    // 工笔细线边框
    faceCtx.strokeStyle = '#2b2118';
    faceCtx.lineWidth = 1.6;
    faceCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    // 左侧板宽尺寸线
    const ax = 22;
    faceCtx.save();
    faceCtx.strokeStyle = '#6e4826';
    faceCtx.fillStyle = '#6e4826';
    faceCtx.lineWidth = 1.2;
    faceCtx.beginPath();
    faceCtx.moveTo(ax - 6, by);
    faceCtx.lineTo(ax + 6, by);
    faceCtx.moveTo(ax - 6, by + bh);
    faceCtx.lineTo(ax + 6, by + bh);
    faceCtx.moveTo(ax, by + 2);
    faceCtx.lineTo(ax, by + bh - 2);
    faceCtx.stroke();

    // 箭头
    const arrow = (x, y, dir) => {
      faceCtx.beginPath();
      faceCtx.moveTo(x, y);
      faceCtx.lineTo(x - 3.5, y + dir * 7);
      faceCtx.lineTo(x + 3.5, y + dir * 7);
      faceCtx.closePath();
      faceCtx.fill();
    };
    arrow(ax, by, 1);
    arrow(ax, by + bh, -1);

    faceCtx.font = '12px "Kaiti SC", "STKaiti", "KaiTi", serif';
    faceCtx.textAlign = 'center';
    faceCtx.save();
    faceCtx.translate(12, FH / 2);
    faceCtx.rotate(-Math.PI / 2);
    faceCtx.fillText(`宽 ${Math.round(chordRatio * 100)}%`, 0, 0);
    faceCtx.restore();
    faceCtx.restore();

    // 更新说明文案（使用安全 DOM API）
    const z = getZone(d);
    if (typeEl) {
      const span = document.createElement('span');
      span.textContent = z.en;
      typeEl.replaceChildren(document.createTextNode(`${z.zh} `), span);
    }
    if (descEl) descEl.textContent = z.desc;
    if (widthEl) widthEl.textContent = `约 ${Math.round(chordRatio * 100)}% 原木直径`;
    if (stableEl) stableEl.textContent = z.stable;
  }

  function scheduleRender() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      renderEnd();
      renderFace();
    });
  }

  function updateFromPointer(e) {
    const rect = endCanvas.getBoundingClientRect();
    if (!rect.height) return;
    const cy = rect.height / 2;
    const R = Math.min(rect.width, rect.height) / 2;
    offset = clamp((e.clientY - rect.top - cy) / (R * 0.92), -0.88, 0.88);
    rangeEl.value = String(Math.round((Math.abs(offset) / 0.88) * 100));
    scheduleRender();
  }

  endCanvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    endCanvas.setPointerCapture(e.pointerId);
    updateFromPointer(e);
  });
  endCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updateFromPointer(e);
  });
  const stopDrag = () => { dragging = false; };
  endCanvas.addEventListener('pointerup', stopDrag);
  endCanvas.addEventListener('pointercancel', stopDrag);

  rangeEl.addEventListener('input', () => {
    const val = Number(rangeEl.value);
    const mag = clamp((val / 100) * 0.88, 0, 0.88);
    const sign = offset > 0 ? 1 : -1;
    offset = mag * sign;
    scheduleRender();
  });

  // 初始绘制
  renderEnd();
  renderFace();
}
