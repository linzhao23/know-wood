import { paintBoardFace, makeNoise } from '../woodgrain.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const STAGES = [
  { max: 0.18, grit: 80, text: '表面粗糙，布满刨痕和毛刺' },
  { max: 0.38, grit: 120, text: '粗毛刺已磨平，木纹轮廓渐显' },
  { max: 0.58, grit: 180, text: '刨痕褪去大半，手感开始顺滑' },
  { max: 0.78, grit: 240, text: '细腻均匀，光泽即将从木里透出' },
  { max: 1.01, grit: 320, text: '打磨完成，可以点击「擦蜡」了' },
];

export function initSandingLab() {
  const root = document.getElementById('lab-sanding');
  if (!root) return;

  const canvas = root.querySelector('.sand-canvas');
  const gritNumEl = root.querySelector('.grit-num');
  const stepEls = Array.from(root.querySelectorAll('.grit-steps i'));
  const statusEl = root.querySelector('.sand-status');
  const waxBtn = root.querySelector('.sand-wax');
  const resetBtn = root.querySelector('.sand-reset');
  if (!canvas || !waxBtn || !resetBtn) return;

  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // 1. 干净木板底图（暖色榆木/核桃山纹）
  const cleanCanvas = document.createElement('canvas');
  cleanCanvas.width = W;
  cleanCanvas.height = H;
  const cleanCtx = cleanCanvas.getContext('2d');
  const cleanImg = cleanCtx.createImageData(W, H);
  paintBoardFace(cleanImg, {
    d: 0.62,
    taper: 0.13,
    rings: 20,
    seed: 11,
    palette: { early: [212, 165, 110], late: [128, 76, 38] },
  });
  cleanCtx.putImageData(cleanImg, 0, 0);

  // 2. 粗糙未打磨层（蒙灰 + 刨痕 + 毛刺）
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.drawImage(cleanCanvas, 0, 0);
  rCtx.fillStyle = 'rgba(232, 220, 200, 0.56)';
  rCtx.fillRect(0, 0, W, H);

  const noise = makeNoise(29);
  for (let i = 0; i < 360; i++) {
    const x = noise(i * 1.13, 0.3) * W;
    const y = noise(0.7, i * 1.71) * H;
    const len = 30 + noise(i, i * 0.4) * 140;
    const dark = i % 2 === 0;
    rCtx.strokeStyle = dark
      ? 'rgba(92, 66, 42, 0.16)'
      : 'rgba(248, 240, 224, 0.38)';
    rCtx.lineWidth = 0.8 + noise(i * 2.1, 1.3) * 1.4;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y + (noise(i, 3.1) - 0.5) * 4);
    rCtx.stroke();
  }
  // 细小起毛的纤维（毛刺）
  for (let i = 0; i < 240; i++) {
    const x = noise(i * 3.1, 5.2) * W;
    const y = noise(2.4, i * 2.3) * H;
    rCtx.fillStyle = i % 3 === 0 ? 'rgba(130, 92, 56, 0.28)' : 'rgba(246, 236, 218, 0.5)';
    rCtx.fillRect(x, y, 2 + noise(i, 8) * 6, 1.2);
  }

  // 3. 遮罩画布（低分辨率以提高擦拭性能）
  const MW = 180;
  const MH = 76;
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MW;
  maskCanvas.height = MH;
  const maskCtx = maskCanvas.getContext('2d');

  // 4. 合成显露层
  const revealCanvas = document.createElement('canvas');
  revealCanvas.width = W;
  revealCanvas.height = H;
  const revCtx = revealCanvas.getContext('2d');

  // 打磨进度网格 45 × 19
  const GW = 45;
  const GH = 19;
  const grid = new Float32Array(GW * GH);
  let totalSmooth = 0;

  let rubbing = false;
  let touched = false;
  let lastPt = null;
  let hoverNorm = { x: 0.38, y: 0.35 };
  let waxT = 0;
  let waxed = false;
  let waxAnimStart = 0;
  let particles = [];
  let rafId = 0;
  let dirtyMask = true;

  function progress() {
    return clamp(totalSmooth / (GW * GH), 0, 1);
  }

  function updateUI() {
    const p = progress();
    if (waxed) {
      if (gritNumEl) gritNumEl.textContent = '320';
      stepEls.forEach((el) => el.classList.add('on'));
      if (statusEl) statusEl.textContent = '蜂蜡渗入木纹，表面泛起温润绸缎光。';
      waxBtn.disabled = true;
      return;
    }

    const stageIdx = STAGES.findIndex((s) => p < s.max);
    const idx = stageIdx === -1 ? STAGES.length - 1 : stageIdx;
    const stage = STAGES[idx];

    if (gritNumEl) gritNumEl.textContent = String(stage.grit);
    stepEls.forEach((el, i) => el.classList.toggle('on', i <= idx));
    if (statusEl) statusEl.textContent = stage.text;
    waxBtn.disabled = p < 0.78;
  }

  function stampMask(nx, ny) {
    const mx = nx * MW;
    const my = ny * MH;
    const radius = 15;

    const grad = maskCtx.createRadialGradient(mx, my, 1, mx, my, radius);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.65)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    maskCtx.save();
    maskCtx.globalAlpha = 0.14;
    maskCtx.fillStyle = grad;
    maskCtx.beginPath();
    maskCtx.arc(mx, my, radius, 0, Math.PI * 2);
    maskCtx.fill();
    maskCtx.restore();

    // 更新本地光滑度网格
    const gxC = nx * GW;
    const gyC = ny * GH;
    const radG = 3.2;
    const x0 = Math.max(0, Math.floor(gxC - radG));
    const x1 = Math.min(GW - 1, Math.ceil(gxC + radG));
    const y0 = Math.max(0, Math.floor(gyC - radG));
    const y1 = Math.min(GH - 1, Math.ceil(gyC + radG));

    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const dist = Math.hypot(gx + 0.5 - gxC, gy + 0.5 - gyC);
        if (dist >= radG) continue;
        const idx = gy * GW + gx;
        const prev = grid[idx];
        if (prev >= 1) continue;
        const delta = (1 - dist / radG) * 0.16;
        const next = Math.min(1, prev + delta);
        grid[idx] = next;
        totalSmooth += next - prev;
      }
    }

    // 仅在尚未完全光滑处扬起木粉
    const cgx = clamp(Math.floor(gxC), 0, GW - 1);
    const cgy = clamp(Math.floor(gyC), 0, GH - 1);
    if (grid[cgy * GW + cgx] < 0.92 && particles.length < 180) {
      for (let k = 0; k < 2; k++) {
        particles.push({
          x: nx * W + (Math.random() - 0.5) * 34,
          y: ny * H + (Math.random() - 0.5) * 24,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 0.4 + Math.random() * 1.4,
          r: 1.2 + Math.random() * 2.2,
          life: 1,
        });
      }
    }

    dirtyMask = true;
  }

  function render() {
    if (dirtyMask) {
      revCtx.clearRect(0, 0, W, H);
      revCtx.globalCompositeOperation = 'source-over';
      revCtx.drawImage(cleanCanvas, 0, 0);
      revCtx.globalCompositeOperation = 'destination-in';
      revCtx.drawImage(maskCanvas, 0, 0, W, H);
      revCtx.globalCompositeOperation = 'source-over';
      dirtyMask = false;
    }

    ctx.drawImage(roughCanvas, 0, 0);
    ctx.drawImage(revealCanvas, 0, 0);

    // 擦蜡温润琥珀增深 + 绸缎高光
    if (waxT > 0.001) {
      ctx.save();
      ctx.globalAlpha = waxT * 0.36;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = '#c47b34';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      const sx = W * (0.15 + hoverNorm.x * 0.7);
      const sy = H * (0.15 + hoverNorm.y * 0.7);
      const sheen = ctx.createLinearGradient(sx - 280, sy - 220, sx + 280, sy + 220);
      sheen.addColorStop(0, 'rgba(255,244,218,0)');
      sheen.addColorStop(0.45, `rgba(255,244,218,${0.08 * waxT})`);
      sheen.addColorStop(0.5, `rgba(255,248,228,${0.32 * waxT})`);
      sheen.addColorStop(0.55, `rgba(255,244,218,${0.08 * waxT})`);
      sheen.addColorStop(1, 'rgba(255,244,218,0)');
      ctx.save();
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 细微边框
    ctx.strokeStyle = 'rgba(43, 33, 24, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    // 首次交互前的温和提示
    if (!touched && progress() === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(31, 29, 26, 0.52)';
      ctx.font = '24px "Kaiti SC", "STKaiti", "KaiTi", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('按住鼠标或手指，在木板上来回擦拭', W / 2, H / 2);
      ctx.restore();
    }

    // 木粉粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      ctx.fillStyle = `rgba(240, 224, 194, ${pt.life * 0.8})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.06;
      pt.life -= 0.03;
      if (pt.life <= 0) particles.splice(i, 1);
    }
  }

  function tick(now) {
    rafId = 0;
    let keepGoing = false;

    if (waxed && waxT < 1) {
      const elapsed = now - waxAnimStart;
      waxT = clamp(elapsed / 750, 0, 1);
      keepGoing = waxT < 1;
    }
    if (particles.length > 0) keepGoing = true;

    render();
    if (keepGoing) rafId = requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function normPt(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((e.clientY - rect.top) / rect.height, 0, 1),
    };
  }

  function strokeTo(pt) {
    if (!lastPt) {
      stampMask(pt.x, pt.y);
      lastPt = pt;
    } else {
      const dist = Math.hypot((pt.x - lastPt.x) * W, (pt.y - lastPt.y) * H);
      const steps = Math.max(1, Math.min(24, Math.ceil(dist / 16)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        stampMask(lastPt.x + (pt.x - lastPt.x) * t, lastPt.y + (pt.y - lastPt.y) * t);
      }
      lastPt = pt;
    }
    updateUI();
    ensureLoop();
  }

  canvas.addEventListener('pointerdown', (e) => {
    rubbing = true;
    touched = true;
    canvas.setPointerCapture(e.pointerId);
    const pt = normPt(e);
    hoverNorm = pt;
    lastPt = pt;
    strokeTo(pt);
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = normPt(e);
    hoverNorm = pt;
    if (rubbing) {
      strokeTo(pt);
    } else if (waxT > 0) {
      ensureLoop();
    }
  });

  const endRub = () => {
    rubbing = false;
    lastPt = null;
  };
  canvas.addEventListener('pointerup', endRub);
  canvas.addEventListener('pointercancel', endRub);

  waxBtn.addEventListener('click', () => {
    if (waxed) return;
    waxed = true;
    waxAnimStart = performance.now();
    updateUI();
    ensureLoop();
  });

  resetBtn.addEventListener('click', () => {
    grid.fill(0);
    totalSmooth = 0;
    maskCtx.clearRect(0, 0, MW, MH);
    particles = [];
    waxed = false;
    waxT = 0;
    touched = false;
    dirtyMask = true;
    updateUI();
    ensureLoop();
  });

  updateUI();
  render();
}
