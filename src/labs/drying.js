const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function initDryingLab() {
  const root = document.getElementById('lab-drying');
  if (!root) return;

  const canvas = root.querySelector('.dry-canvas');
  const mcNumEl = root.querySelector('.dry-mc-num');
  const barFree = root.querySelector('.bar-free');
  const barBound = root.querySelector('.bar-bound');
  const statusEl = root.querySelector('.dry-status');
  const rangeEl = root.querySelector('.dry-range');
  const modeInputs = Array.from(root.querySelectorAll('input[name="dry-mode"]'));
  if (!canvas || !rangeEl) return;

  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const FSP = 30;

  let mc = 80 - Number(rangeEl.value);
  let mode = modeInputs.find((i) => i.checked)?.value || 'slow';

  function getStatus(val, m) {
    if (val > 55) {
      return {
        text: '刚锯下的生材，细胞腔里灌满自由水。此时先散失自由水，木头尺寸几乎不变。',
        cls: '',
      };
    }
    if (val > FSP) {
      if (m === 'fast') {
        return {
          text: '急速烘烤下表层水分先跑光，内外收缩不均，板面已经开始出现拉裂。',
          cls: 'warn',
        };
      }
      return {
        text: '仍在纤维饱和点（约 30%）以上，自由水缓慢蒸发，板材尺寸保持稳定。',
        cls: '',
      };
    }
    if (val > 12) {
      if (m === 'fast') {
        return {
          text: '进入结合水流失阶段：板材剧烈收缩、向远离树心一侧翘曲，裂纹持续向深处扩展。',
          cls: 'warn',
        };
      }
      return {
        text: '已低于 30%，结合水开始散失，木头真正开始收缩，弦切板会轻微瓦翘。',
        cls: '',
      };
    }
    if (val >= 8) {
      if (m === 'fast') {
        return {
          text: '虽然降到了 8%–12%，但干燥太急导致严重内应力和端裂，板材已难做精细家具。',
          cls: 'warn',
        };
      }
      return {
        text: '理想含水率（8%–12%）：与室内环境达到平衡，可以放心下料制作家具了。',
        cls: 'ok',
      };
    }
    return {
      text: m === 'fast'
        ? '过度烘干且开裂明显，入室后还会重新吸湿膨胀。'
        : '略低于常规室内平衡含水率，进入潮湿环境后会轻微吸湿膨胀。',
      cls: 'warn',
    };
  }

  function render() {
    const freeRatio = clamp((mc - FSP) / 50, 0, 1);
    const boundRatio = clamp(mc / FSP, 0, 1);
    const shrinkT = Math.max(0, (FSP - mc) / FSP);
    const wScale = 1 - shrinkT * 0.22; // 弦向收缩（放大约 3 倍）
    const hScale = 1 - shrinkT * 0.10; // 径向收缩
    const cup = shrinkT * (mode === 'fast' ? 0.42 : 0.26);
    const crack = mode === 'fast' ? clamp((55 - mc) / 45, 0, 1) : 0;

    // 同步 DOM 状态
    if (mcNumEl) mcNumEl.textContent = String(mc);
    if (barFree) barFree.style.width = `${Math.round(freeRatio * 100)}%`;
    if (barBound) barBound.style.width = `${Math.round(boundRatio * 100)}%`;
    rangeEl.setAttribute('aria-valuetext', `${mc}%`);

    const st = getStatus(mc, mode);
    if (statusEl) {
      statusEl.textContent = st.text;
      statusEl.className = `dry-status${st.cls ? ' ' + st.cls : ''}`;
    }

    // 绘制画布
    ctx.fillStyle = '#ede4d3';
    ctx.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = 175;
    const origW = 420;
    const origH = 110;
    const pithY = 322;

    // 树心位置与参考圆弧
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 72, 38, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    [130, 175, 220].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, pithY, r, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.fillStyle = '#3b2a1c';
    ctx.beginPath();
    ctx.arc(cx, pithY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '13px "Kaiti SC", "STKaiti", "KaiTi", serif';
    ctx.fillStyle = '#6e4826';
    ctx.textAlign = 'center';
    ctx.fillText('树心方向', cx, pithY + 22);
    ctx.restore();

    // 生材原尺寸虚线框
    ctx.save();
    ctx.strokeStyle = 'rgba(31, 29, 26, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(cx - origW / 2, cy - origH / 2, origW, origH);
    ctx.setLineDash([]);
    ctx.font = '12px "Kaiti SC", "STKaiti", "KaiTi", serif';
    ctx.fillStyle = '#8f887c';
    ctx.textAlign = 'right';
    ctx.fillText('生材原尺寸', cx + origW / 2, cy - origH / 2 - 8);
    ctx.restore();

    // 计算翘曲后的弦切板端面（40 段）
    const segs = 40;
    const curW = origW * wScale;
    const curH = origH * hScale;
    const cupAmp = cup * 110;
    const topPts = [];
    const botPts = [];

    for (let i = 0; i <= segs; i++) {
      const s = (i / segs) * 2 - 1; // -1..1
      const x = cx + s * (curW / 2);
      const yMid = cy + cupAmp * 0.25 - cupAmp * (s * s);
      // 切线斜率 dy/dx，用于法向厚度
      const slope = (-2 * cupAmp * s) / Math.max(1, curW / 2);
      const len = Math.hypot(1, slope);
      const nx = slope / len;
      const ny = -1 / len;
      topPts.push({ x: x + nx * (curH / 2), y: yMid + ny * (curH / 2) });
      botPts.push({ x: x - nx * (curH / 2), y: yMid - ny * (curH / 2) });
    }

    const traceBoardPath = () => {
      ctx.beginPath();
      topPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i].x, botPts[i].y);
      ctx.closePath();
    };

    // 柔和阴影
    ctx.save();
    ctx.translate(0, 7);
    traceBoardPath();
    ctx.fillStyle = 'rgba(42, 29, 18, 0.12)';
    ctx.fill();
    ctx.restore();

    // 填充木板端面（湿材略淡微润，干材暖琥珀）
    const grad = ctx.createLinearGradient(cx, cy - curH / 2 - cupAmp, cx, cy + curH / 2);
    if (mc > FSP) {
      grad.addColorStop(0, '#c8ab86');
      grad.addColorStop(1, '#9d7d57');
    } else {
      grad.addColorStop(0, '#cfa270');
      grad.addColorStop(1, '#a87644');
    }
    traceBoardPath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 裁剪内部：画年轮弧线、水汽、开裂
    ctx.save();
    traceBoardPath();
    ctx.clip();

    // 以树心为圆心的年轮弧
    ctx.strokeStyle = 'rgba(72, 42, 20, 0.34)';
    ctx.lineWidth = 1.4;
    for (let r = 80; r < 340; r += 13) {
      ctx.beginPath();
      ctx.arc(cx, pithY, r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }

    // 高于纤维饱和点时的自由水微光水珠
    if (freeRatio > 0.01) {
      ctx.fillStyle = `rgba(98, 146, 178, ${0.14 + freeRatio * 0.24})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(220, 240, 252, ${0.22 + freeRatio * 0.42})`;
      for (let k = 0; k < 28; k++) {
        const px = cx - origW * 0.44 + ((k * 73) % 100) / 100 * origW * 0.88;
        const py = cy - origH * 0.36 + ((k * 41) % 100) / 100 * origH * 0.72;
        const rr = 2 + (k % 3) * 1.4 * freeRatio;
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 急速烘烤时的表面干裂与端裂
    if (crack > 0.05) {
      const cracks = [
        { idx: 9, side: 'top', depth: 46, sway: -5 },
        { idx: 20, side: 'top', depth: 62, sway: 4 },
        { idx: 30, side: 'top', depth: 38, sway: 6 },
        { idx: 15, side: 'bot', depth: 28, sway: -3 },
        { idx: 25, side: 'bot', depth: 34, sway: 4 },
      ];
      cracks.forEach((c) => {
        const p = c.side === 'top' ? topPts[c.idx] : botPts[c.idx];
        const dir = c.side === 'top' ? 1 : -1;
        const dLen = c.depth * crack;
        const halfMouth = 1.5 + crack * 5.2;
        ctx.beginPath();
        ctx.moveTo(p.x - halfMouth, p.y - dir * 2);
        ctx.lineTo(p.x + c.sway * 0.4, p.y + dir * dLen * 0.45);
        ctx.lineTo(p.x + c.sway * 0.9, p.y + dir * dLen);
        ctx.lineTo(p.x + c.sway * 0.4 + halfMouth * 0.55, p.y + dir * dLen * 0.45);
        ctx.lineTo(p.x + halfMouth, p.y - dir * 2);
        ctx.closePath();
        ctx.fillStyle = '#241810';
        ctx.fill();
      });

      // 左右端面 V 型开裂
      const drawEndSplit = (isLeft) => {
        const pTop = isLeft ? topPts[0] : topPts[segs];
        const pBot = isLeft ? botPts[0] : botPts[segs];
        const mx = (pTop.x + pBot.x) / 2;
        const my = (pTop.y + pBot.y) / 2;
        const inward = isLeft ? 1 : -1;
        const dLen = 48 * crack;
        const halfMouth = 1.8 + crack * 4.5;
        ctx.beginPath();
        ctx.moveTo(mx - inward * 2, my - halfMouth);
        ctx.lineTo(mx + inward * dLen * 0.5, my - 1.5);
        ctx.lineTo(mx + inward * dLen, my + 2);
        ctx.lineTo(mx + inward * dLen * 0.5, my + 2.5);
        ctx.lineTo(mx - inward * 2, my + halfMouth);
        ctx.closePath();
        ctx.fillStyle = '#241810';
        ctx.fill();
      };
      drawEndSplit(true);
      drawEndSplit(false);
    }

    ctx.restore();

    // 工笔外轮廓
    traceBoardPath();
    ctx.strokeStyle = '#2b2118';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 若收缩明显，在两侧标出收缩差值
    if (shrinkT > 0.08) {
      const gap = (origW - curW) / 2;
      ctx.save();
      ctx.strokeStyle = '#b23a2a';
      ctx.fillStyle = '#b23a2a';
      ctx.lineWidth = 1.2;
      const ly = cy + origH / 2 + 22;
      // 左侧收缩箭头
      ctx.beginPath();
      ctx.moveTo(cx - origW / 2, ly);
      ctx.lineTo(cx - curW / 2, ly);
      ctx.moveTo(cx + curW / 2, ly);
      ctx.lineTo(cx + origW / 2, ly);
      ctx.stroke();
      ctx.font = '12px "Kaiti SC", "STKaiti", "KaiTi", serif';
      ctx.textAlign = 'center';
      ctx.fillText(`弦向收缩约 ${Math.round(shrinkT * 7.5)}%`, cx, ly + 4);
      ctx.restore();
      void gap;
    }
  }

  rangeEl.addEventListener('input', () => {
    mc = 80 - Number(rangeEl.value);
    render();
  });

  modeInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (input.checked) {
        mode = input.value;
        render();
      }
    });
  });

  render();
}
