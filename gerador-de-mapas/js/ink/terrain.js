(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});
  const { traceChain, createDysonHatchPattern } = NS.InkContours;
  function drawHandDrawnGrid(ctx, W, H, cols, rows, rng, alpha = 0.18) {
    ctx.save();
    ctx.strokeStyle = `rgba(18, 18, 18, ${alpha})`;
    ctx.lineWidth = Math.max(0.8, W / 1550);
    ctx.lineCap = "round";
    const cw = W / cols;
    const ch = H / rows;
    const drawSegLine = (x1, y1, x2, y2) => {
      const steps = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 40));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        ctx.lineTo(x1 + (x2 - x1) * t + (rng() - 0.5) * 0.9, y1 + (y2 - y1) * t + (rng() - 0.5) * 0.9);
      }
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    for (let c = 1; c < cols; c++) drawSegLine(c * cw, 0, c * cw, H);
    for (let r = 1; r < rows; r++) drawSegLine(0, r * ch, W, r * ch);
    ctx.restore();
  }

  function drawTrail(ctx, road, W, H, unit, rng, bw = false) {
    if (!road || road.length < 2) return;
    ctx.save();

    // Sample smooth quadratic curve into dense points so perpendicular offset NEVER pinches or crosses!
    const sampled = [];
    const ptsPx = road.map(([x, y]) => [x * W, y * H]);
    const pushQuad = (x0, y0, cx, cy, x1, y1, steps = 10) => {
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        sampled.push([
          mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
          mt * mt * y0 + 2 * mt * t * cy + t * t * y1
        ]);
      }
    };
    let prevX = ptsPx[0][0];
    let prevY = ptsPx[0][1];
    for (let i = 1; i < ptsPx.length - 1; i++) {
      const xc = (ptsPx[i][0] + ptsPx[i + 1][0]) * 0.5;
      const yc = (ptsPx[i][1] + ptsPx[i + 1][1]) * 0.5;
      pushQuad(prevX, prevY, ptsPx[i][0], ptsPx[i][1], xc, yc, 10);
      prevX = xc;
      prevY = yc;
    }
    const last = ptsPx[ptsPx.length - 1];
    pushQuad(prevX, prevY, (prevX + last[0]) * 0.5, (prevY + last[1]) * 0.5, last[0], last[1], 10);
    sampled.push(last);

    const tracePts = (arr) => {
      ctx.beginPath();
      ctx.moveTo(arr[0][0], arr[0][1]);
      for (let i = 1; i < arr.length; i++) ctx.lineTo(arr[i][0], arr[i][1]);
    };

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = bw ? "rgba(0, 0, 0, 0.07)" : "rgba(168, 148, 112, 0.34)";
    ctx.lineWidth = 42 * unit;
    tracePts(sampled);
    ctx.stroke();

    // True perpendicular left & right organic road shoulders
    const leftEdge = [];
    const rightEdge = [];
    const off = 16 * unit;
    for (let i = 0; i < sampled.length; i++) {
      const a = sampled[Math.max(0, i - 1)];
      const b = sampled[Math.min(sampled.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const wobL = Math.sin(i * 0.7) * 2.2 * unit;
      const wobR = Math.cos(i * 0.65) * 2.2 * unit;
      leftEdge.push([sampled[i][0] + nx * (off + wobL), sampled[i][1] + ny * (off + wobL)]);
      rightEdge.push([sampled[i][0] - nx * (off + wobR), sampled[i][1] - ny * (off + wobR)]);
    }

    ctx.strokeStyle = bw ? "rgba(20, 20, 20, 0.48)" : "rgba(42, 34, 24, 0.52)";
    ctx.lineWidth = Math.max(1.0, 1.35 * unit);
    ctx.setLineDash([14 * unit, 6 * unit, 8 * unit, 5 * unit]);
    tracePts(leftEdge);
    ctx.stroke();
    tracePts(rightEdge);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small scattered road pebbles along shoulders (matching 2MT/OSR roads)
    for (let i = 0; i < sampled.length; i += 3) {
      const side = rng() < 0.5 ? leftEdge[i] : rightEdge[i];
      const px = side[0] + (rng() - 0.5) * 8 * unit;
      const py = side[1] + (rng() - 0.5) * 8 * unit;
      const pr = (1.1 + rng() * 1.6) * unit;
      ctx.fillStyle = bw ? "#ffffff" : "#d8d1c2";
      ctx.strokeStyle = "rgba(20,20,20,0.65)";
      ctx.lineWidth = Math.max(0.75, 0.9 * unit);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCliffLedge(ctx, chains, W, H, unit, rng, fillColor, elevGrid, gw, gh, isPit = false) {
    if (!chains.length) return;

    // 1. Uniform outer shadow all around elevated plateaus (deeper for sandstone desert cliffs)
    if (!isPit) {
      const isWarmSand = fillColor === "#e2c08e" || fillColor === "#d5ac74" || fillColor === "#c7975c" || fillColor === "#b88246";
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = isWarmSand ? "rgba(62, 36, 12, 0.14)" : "rgba(0, 0, 0, 0.08)";
      ctx.lineWidth = (isWarmSand ? 26 : 22) * unit;
      ctx.beginPath();
      for (const c of chains) traceChain(ctx, c, W, H);
      ctx.stroke();
      ctx.strokeStyle = isWarmSand ? "rgba(48, 28, 8, 0.24)" : "rgba(0, 0, 0, 0.16)";
      ctx.lineWidth = (isWarmSand ? 14 : 12) * unit;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Terrace fill (brighter on higher ground, darker in pits!)
    if (fillColor) {
      ctx.save();
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      for (const c of chains) traceChain(ctx, c, W, H);
      ctx.fill();

      // Internal rim shadow for sunken depressions so it clearly reads as going DOWN!
      if (isPit) {
        ctx.clip();
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(0, 0, 0, 0.14)";
        ctx.lineWidth = 28 * unit;
        ctx.stroke();
        ctx.strokeStyle = "rgba(0, 0, 0, 0.24)";
        ctx.lineWidth = 14 * unit;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Delicate downhill cliff hachure ticks pointing strictly toward lower elevation!
    ctx.save();
    ctx.strokeStyle = "rgba(18, 18, 18, 0.65)";
    ctx.lineWidth = Math.max(0.65, 0.85 * unit);
    ctx.lineCap = "round";
    const tickLen = 8.2 * unit;
    for (const c of chains) {
      const pts = c.pts;
      let accDist = 0;
      const spacing = 5.5 * unit;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = (b[0] - a[0]) * W;
        const dy = (b[1] - a[1]) * H;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.2) continue;
        accDist += segLen;
        if (accDist < spacing) continue;
        accDist = 0;

        let nx = -dy / segLen;
        let ny = dx / segLen;
        const sampleDist = 1.4 / gw;
        const sx1 = Math.max(0, Math.min(gw - 1, Math.floor((a[0] + nx * sampleDist) * gw)));
        const sy1 = Math.max(0, Math.min(gh - 1, Math.floor((a[1] + ny * sampleDist) * gh)));
        const sx2 = Math.max(0, Math.min(gw - 1, Math.floor((a[0] - nx * sampleDist) * gw)));
        const sy2 = Math.max(0, Math.min(gh - 1, Math.floor((a[1] - ny * sampleDist) * gh)));
        if (elevGrid[sy1 * gw + sx1] > elevGrid[sy2 * gw + sx2]) {
          nx = -nx;
          ny = -ny;
        }

        const px = a[0] * W;
        const py = a[1] * H;
        const tLen = tickLen * (0.72 + rng() * 0.45);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + nx * tLen, py + ny * tLen);
        ctx.stroke();

        // Occasional small scree pebble at cliff base
        if (!isPit && rng() < 0.14) {
          const pr = (1.4 + rng() * 1.8) * unit;
          ctx.save();
          ctx.fillStyle = "#d9d4c8";
          ctx.strokeStyle = "rgba(18,18,18,0.65)";
          ctx.lineWidth = Math.max(0.75, 0.9 * unit);
          ctx.beginPath();
          ctx.arc(px + nx * (tLen + 2 * unit), py + ny * (tLen + 2 * unit), pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.restore();

    // 4. Inner fine contour ripple lines near the rim of plateaus/ledges for hand-drawn depth!
    ctx.save();
    ctx.strokeStyle = "rgba(18, 18, 18, 0.45)";
    ctx.lineWidth = Math.max(0.85, 1.15 * unit);
    ctx.lineCap = "round";
    ctx.setLineDash([20 * unit, 14 * unit, 9 * unit, 16 * unit]);
    for (const c of chains) {
      const pts = c.pts;
      if (pts.length < 4) continue;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = (b[0] - a[0]) * W;
        const dy = (b[1] - a[1]) * H;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.2) continue;
        let nx = -dy / segLen;
        let ny = dx / segLen;
        const sampleDist = 1.4 / gw;
        const sx1 = Math.max(0, Math.min(gw - 1, Math.floor((a[0] + nx * sampleDist) * gw)));
        const sy1 = Math.max(0, Math.min(gh - 1, Math.floor((a[1] + ny * sampleDist) * gh)));
        const sx2 = Math.max(0, Math.min(gw - 1, Math.floor((a[0] - nx * sampleDist) * gw)));
        const sy2 = Math.max(0, Math.min(gh - 1, Math.floor((a[1] - ny * sampleDist) * gh)));
        // Point inward toward higher ground (or away from pit wall)
        if (elevGrid[sy1 * gw + sx1] < elevGrid[sy2 * gw + sx2]) {
          nx = -nx;
          ny = -ny;
        }
        const off = (isPit ? -9 : 9) * unit;
        const px = a[0] * W + nx * off;
        const py = a[1] * H + ny * off;
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      if (c.closed && started) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 5. Bold ink rim
    ctx.save();
    ctx.strokeStyle = "#0e0e0e";
    ctx.lineWidth = Math.max(1.8, 2.5 * unit);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const c of chains) traceChain(ctx, c, W, H);
    ctx.stroke();
    ctx.restore();
  }

  function drawSwampWater(ctx, waterChains, W, H, unit, rng, bw, biome = "pantano") {
    if (!waterChains.length) return;
    ctx.save();
    if (biome === "pantano") {
      // Soft shallow-water halo separating dry islands/dikes from deep water
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = bw ? "rgba(0, 0, 0, 0.06)" : "rgba(110, 148, 154, 0.16)";
      ctx.lineWidth = 10 * unit;
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H);
      ctx.stroke();
      ctx.restore();
    }
    if (bw) {
      // Classic OSR B&W ink water: very light cool-white wash + concentric broken shoreline ripples + wavy surface wavelets (~ ~)
      ctx.fillStyle = "#eef2f4";
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H);
      ctx.fill();
      ctx.clip();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const traceInsetChain = (pts, insetPx, waveAmp, phase) => {
        if (pts.length < 3) return;
        let area2 = 0;
        for (let i = 0; i < pts.length; i++) {
          const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
          area2 += p0[0] * p1[1] - p1[0] * p0[1];
        }
        const sign = area2 >= 0 ? 1 : -1;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const pPrev = pts[(i - 1 + pts.length) % pts.length];
          const pCurr = pts[i];
          const pNext = pts[(i + 1) % pts.length];
          const dx = (pNext[0] - pPrev[0]) * W;
          const dy = (pNext[1] - pPrev[1]) * H;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * sign;
          const ny = (dx / len) * sign;
          const d = insetPx + Math.sin(i * 0.85 + phase) * waveAmp;
          const ix = pCurr[0] * W + nx * d;
          const iy = pCurr[1] * H + ny * d;
          if (i === 0) ctx.moveTo(ix, iy);
          else ctx.lineTo(ix, iy);
        }
        ctx.closePath();
      };

      // Inner ripple 1
      ctx.strokeStyle = "rgba(18, 18, 18, 0.72)";
      ctx.lineWidth = Math.max(0.95, 1.15 * unit);
      ctx.setLineDash([44 * unit, 12 * unit, 28 * unit, 10 * unit]);
      for (let ci = 0; ci < waterChains.length; ci++) {
        traceInsetChain(waterChains[ci].pts, 5.2 * unit, 1.3 * unit, ci * 1.7);
        ctx.stroke();
      }
      // Inner ripple 2 (more broken, slightly lighter)
      ctx.strokeStyle = "rgba(18, 18, 18, 0.48)";
      ctx.lineWidth = Math.max(0.85, 1.0 * unit);
      ctx.setLineDash([28 * unit, 18 * unit, 18 * unit, 22 * unit]);
      for (let ci = 0; ci < waterChains.length; ci++) {
        traceInsetChain(waterChains[ci].pts, 10.5 * unit, 1.8 * unit, ci * 2.3 + 1.1);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Organic horizontal wavy ink wavelets (~ ~) inside water so it reads immediately as water
      ctx.strokeStyle = "rgba(20, 20, 20, 0.38)";
      ctx.lineWidth = Math.max(0.85, 1.05 * unit);
      const stepY = 22 * unit;
      const stepX = 36 * unit;
      for (let wy = stepY * 0.5; wy < H; wy += stepY) {
        const rowShift = (Math.floor(wy / stepY) % 2) * (stepX * 0.5);
        for (let wx = rowShift + rng() * 12 * unit; wx < W; wx += stepX + rng() * 18 * unit) {
          if (rng() < 0.28) continue;
          const wLen = (14 + rng() * 14) * unit;
          const amp = (1.6 + rng() * 1.1) * unit;
          const jy = wy + (rng() - 0.5) * 6 * unit;
          ctx.beginPath();
          ctx.moveTo(wx, jy);
          ctx.quadraticCurveTo(wx + wLen * 0.25, jy - amp, wx + wLen * 0.5, jy);
          ctx.quadraticCurveTo(wx + wLen * 0.75, jy + amp, wx + wLen, jy);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else {
      const isSwamp = biome === "pantano";
      const isDesert = biome === "deserto";
      ctx.fillStyle = isSwamp ? "#93a198" : (isDesert ? "#a5d8e2" : "#9dc3d4");
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H);
      ctx.fill();

      // Smooth concentric shoreline ripple lines + internal depth shadow
      ctx.clip();
      ctx.lineJoin = "round";
      ctx.strokeStyle = isSwamp ? "rgba(0, 0, 0, 0.14)" : "rgba(35, 78, 98, 0.16)";
      ctx.lineWidth = 26 * unit;
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H);
      ctx.stroke();
      ctx.strokeStyle = isSwamp ? "rgba(0, 0, 0, 0.24)" : "rgba(35, 78, 98, 0.22)";
      ctx.lineWidth = 12 * unit;
      ctx.stroke();

      ctx.strokeStyle = isSwamp ? "rgba(18, 18, 18, 0.25)" : "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = Math.max(0.95, 1.25 * unit);
      ctx.setLineDash([22 * unit, 12 * unit]);
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H, 6 * unit, 6 * unit);
      ctx.stroke();
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H, -6 * unit, -6 * unit);
      ctx.stroke();
      ctx.setLineDash([]);

      // Organic surface glints / river foam streaks inside open water
      ctx.strokeStyle = isSwamp ? "rgba(15, 15, 15, 0.22)" : "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = Math.max(0.9, 1.2 * unit);
      ctx.lineCap = "round";
      for (let i = 0; i < 65; i++) {
        const wx = rng() * W;
        const wy = rng() * H;
        const len = (14 + rng() * 24) * unit;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + len * 0.5, wy + (rng() - 0.5) * 4 * unit, wx + len, wy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crisp shoreline ink border + sparse riverbank pebbles
    ctx.save();
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = Math.max(1.8, (bw ? 2.6 : 2.3) * unit);
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const c of waterChains) traceChain(ctx, c, W, H);
    ctx.stroke();

    for (const c of waterChains) {
      const pts = c.pts;
      for (let i = 0; i < pts.length; i += 4) {
        if (rng() > 0.28) continue;
        const px = pts[i][0] * W + (rng() - 0.5) * 6 * unit;
        const py = pts[i][1] * H + (rng() - 0.5) * 6 * unit;
        const pr = (1.3 + rng() * 2.0) * unit;
        ctx.fillStyle = bw ? "#ffffff" : "#cfc9ba";
        ctx.strokeStyle = "rgba(18,18,18,0.72)";
        ctx.lineWidth = Math.max(0.75, 0.95 * unit);
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawBridges(ctx, bridges, W, H, unit, rc, bw, cellPx) {
    if (!bridges?.length) return;
    ctx.save();
    for (const br of bridges) {
      const px = br.x * W;
      const py = br.y * H;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(br.ang);
      const bwPx = br.lenCells ? Math.max(54 * unit, br.lenCells * (cellPx || 70) * 1.15) : 68 * unit;
      const bhPx = 32 * unit;
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(-bwPx * 0.5 + 3 * unit, -bhPx * 0.5 + 3 * unit, bwPx, bhPx);
      const plankFill = bw ? "#ececec" : "#b38b66";
      if (br.style === "stone") {
        // Natural rustic stone arch bridge over chasm
        ctx.fillStyle = "rgba(0,0,0,0.24)";
        ctx.beginPath();
        ctx.roundRect(-bwPx * 0.52 + 3 * unit, -bhPx * 0.56 + 3 * unit, bwPx * 1.04, bhPx * 1.12, 8 * unit);
        ctx.fill();
        ctx.fillStyle = bw ? "#cfcfcf" : "#b8b4aa";
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(1.4, 1.8 * unit);
        ctx.beginPath();
        ctx.roundRect(-bwPx * 0.52, -bhPx * 0.56, bwPx * 1.04, bhPx * 1.12, 8 * unit);
        ctx.fill();
        ctx.stroke();
        // Stone slab cracks
        ctx.strokeStyle = "rgba(20,20,20,0.55)";
        ctx.lineWidth = Math.max(0.9, 1.1 * unit);
        ctx.beginPath();
        ctx.moveTo(-bwPx * 0.25, -bhPx * 0.52);
        ctx.lineTo(-bwPx * 0.15, bhPx * 0.05);
        ctx.lineTo(-bwPx * 0.28, bhPx * 0.52);
        ctx.moveTo(bwPx * 0.18, -bhPx * 0.52);
        ctx.lineTo(bwPx * 0.12, bhPx * 0.52);
        ctx.stroke();
      } else if (br.style === "rope") {
        // Suspension rope bridge: taut side ropes + spaced planks showing the chasm below
        const plankCount = Math.max(5, Math.floor(bwPx / (11 * unit)));
        const stepX = bwPx / plankCount;
        for (let i = 0; i < plankCount; i++) {
          const px0 = -bwPx * 0.5 + i * stepX + 1.5 * unit;
          const pw = Math.max(4 * unit, stepX - 3.5 * unit);
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(px0 + 2 * unit, -bhPx * 0.44 + 2 * unit, pw, bhPx * 0.88);
          ctx.fillStyle = bw ? "#d8d8d8" : "#bfa989";
          ctx.strokeStyle = "#111111";
          ctx.lineWidth = Math.max(0.9, 1.15 * unit);
          ctx.fillRect(px0, -bhPx * 0.44, pw, bhPx * 0.88);
          ctx.strokeRect(px0, -bhPx * 0.44, pw, bhPx * 0.88);
        }
        ctx.strokeStyle = bw ? "#222222" : "#3a2e20";
        ctx.lineWidth = Math.max(1.8, 2.3 * unit);
        ctx.beginPath();
        ctx.moveTo(-bwPx * 0.52, -bhPx * 0.48);
        ctx.lineTo(bwPx * 0.52, -bhPx * 0.48);
        ctx.moveTo(-bwPx * 0.52, bhPx * 0.48);
        ctx.lineTo(bwPx * 0.52, bhPx * 0.48);
        ctx.stroke();
      } else {
        if (rc) {
          rc.rectangle(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx, {
            fill: plankFill,
            fillStyle: "solid",
            stroke: "#111111",
            strokeWidth: Math.max(1.2, 1.5 * unit),
            roughness: 1.1
          });
        } else {
          ctx.fillStyle = plankFill;
          ctx.strokeStyle = "#111111";
          ctx.lineWidth = Math.max(1.2, 1.6 * unit);
          ctx.fillRect(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx);
          ctx.strokeRect(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx);
        }
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(0.9, 1.1 * unit);
        for (let x = -bwPx * 0.4; x <= bwPx * 0.4; x += 9 * unit) {
          ctx.beginPath();
          ctx.moveTo(x, -bhPx * 0.5);
          ctx.lineTo(x, bhPx * 0.5);
          ctx.stroke();
        }
        // Side guard rails + 4 corner posts (Images 1 & 9)
        const railH = 3.5 * unit;
        ctx.fillStyle = bw ? "#cfcfcf" : "#8f6b4a";
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(1.0, 1.25 * unit);
        ctx.fillRect(-bwPx * 0.52, -bhPx * 0.52, bwPx * 1.04, railH);
        ctx.strokeRect(-bwPx * 0.52, -bhPx * 0.52, bwPx * 1.04, railH);
        ctx.fillRect(-bwPx * 0.52, bhPx * 0.52 - railH, bwPx * 1.04, railH);
        ctx.strokeRect(-bwPx * 0.52, bhPx * 0.52 - railH, bwPx * 1.04, railH);
        const postSz = 5.5 * unit;
        ctx.fillStyle = bw ? "#bdbdbd" : "#735336";
        for (const px0 of [-bwPx * 0.5 - postSz * 0.5, bwPx * 0.5 - postSz * 0.5]) {
          for (const py0 of [-bhPx * 0.54, bhPx * 0.54 - postSz]) {
            ctx.fillRect(px0, py0, postSz, postSz);
            ctx.strokeRect(px0, py0, postSz, postSz);
          }
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLilyPads(ctx, lilyPads, W, H, unit, bw, propRefPx) {
    if (!lilyPads?.length) return;
    ctx.save();
    for (const lp of lilyPads) {
      const px = lp.x * W;
      const py = lp.y * H;
      const r = lp.r * (propRefPx || Math.min(W, H));
      ctx.fillStyle = bw ? "#e6e6e6" : "#89a35c";
      ctx.strokeStyle = "#151515";
      ctx.lineWidth = Math.max(0.85, 1.15 * unit);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, r, lp.rot + 0.35, lp.rot + Math.PI * 2 - 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tiny duckweed dots floating near lily pad in color mode (Image 3)
      if (!bw) {
        ctx.fillStyle = "#9cb564";
        for (let d = 0; d < 3; d++) {
          const da = d * 2.1 + px;
          ctx.beginPath();
          ctx.arc(px + Math.cos(da) * r * 1.55, py + Math.sin(da) * r * 1.55, (1.1 + (d % 2) * 0.6) * unit, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (lp.flower) {
        const fr = r * 0.42;
        ctx.fillStyle = bw ? "#ffffff" : "#f4f2ec";
        ctx.strokeStyle = "#151515";
        ctx.lineWidth = Math.max(0.7, 0.9 * unit);
        for (let p = 0; p < 6; p++) {
          const a = lp.rot + (p / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(px + Math.cos(a) * fr * 0.55, py + Math.sin(a) * fr * 0.55, fr * 0.5, fr * 0.25, a, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = "#2b2b2b";
        ctx.beginPath();
        ctx.arc(px, py, fr * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTufts(ctx, tufts, W, H, unit, rng) {
    if (!tufts?.length) return;
    ctx.save();
    ctx.strokeStyle = "rgba(18, 18, 18, 0.52)";
    ctx.lineWidth = Math.max(0.8, 1.05 * unit);
    ctx.lineCap = "round";
    for (const tf of tufts) {
      const px = tf.x * W;
      const py = tf.y * H;
      const subCount = tf.patch ? 2 : 1;
      for (let s = 0; s < subCount; s++) {
        const ox = tf.patch ? (rng() - 0.5) * 16 * unit : 0;
        const oy = tf.patch ? (rng() - 0.5) * 10 * unit : 0;
        const sx = px + ox;
        const sy = py + oy;
        const blades = 3 + Math.floor(rng() * 3); // 3 to 5 blades from single dark root
        const midIdx = (blades - 1) * 0.5;
        ctx.fillStyle = "#161616";
        ctx.strokeStyle = "#161616";
        ctx.lineCap = "round";
        for (let b = 0; b < blades; b++) {
          const offsetFromCenter = b - midIdx;
          const normDist = midIdx > 0 ? Math.abs(offsetFromCenter) / midIdx : 0;
          const ang = -Math.PI / 2 + offsetFromCenter * 0.36 + (rng() - 0.5) * 0.12;
          const len = (11.5 - normDist * 5.2 + (rng() - 0.5) * 2.5) * unit;
          const tx = sx + Math.cos(ang) * len;
          const ty = sy + Math.sin(ang) * len;
          const cx = sx + Math.cos(ang) * len * 0.45 * 0.8;
          const cy = sy + Math.sin(ang) * len * 0.55;
          ctx.lineWidth = Math.max(0.95, (1.4 - normDist * 0.35) * unit);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(cx, cy, tx, ty);
          ctx.stroke();
        }
        // Darkened base root knot
        ctx.beginPath();
        ctx.arc(sx, sy, 1.3 * unit, 0, Math.PI * 2);
        ctx.fill();
        // 2-3 tiny trailing ink dots to the right
        const dotCount = 2 + Math.floor(rng() * 2);
        for (let d = 0; d < dotCount; d++) {
          ctx.beginPath();
          ctx.arc(sx + (4.2 + d * 3.1 + rng() * 1.2) * unit, sy + (rng() - 0.5) * 1.4 * unit, (0.85 - d * 0.15) * unit, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawHatchedRockWalls(ctx, solidChains, W, H, unit, rng, squareCorners = false, wallStyle = "shadowdark", bw = false) {
    if (!solidChains.length) return;
    const watabouStyle = wallStyle === true || wallStyle === "watabou";
    const dysonStyle = wallStyle === "dyson";

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
    ctx.beginPath();
    for (const c of solidChains) traceChain(ctx, c, W, H, 10 * unit, 10 * unit);
    ctx.fill();
    ctx.restore();

    if (watabouStyle || dysonStyle) {
      // Watabou / Dyson style: clean parchment/white void + hatched rim along wall exterior!
      ctx.save();
      ctx.fillStyle = bw ? "#ffffff" : "#ebe6dc";
      ctx.beginPath();
      for (const c of solidChains) traceChain(ctx, c, W, H);
      ctx.fill();
      ctx.clip();

      const patCanvas = createDysonHatchPattern(unit, rng);
      const pat = ctx.createPattern(patCanvas, "repeat");
      if (pat) {
        ctx.strokeStyle = pat;
        ctx.lineWidth = dysonStyle ? Math.max(26, 48 * unit) : Math.max(14, 28 * unit);
        ctx.lineJoin = squareCorners ? "miter" : "round";
        ctx.beginPath();
        for (const c of solidChains) traceChain(ctx, c, W, H);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = "#f7f6f2";
      ctx.beginPath();
      for (const c of solidChains) traceChain(ctx, c, W, H);
      ctx.fill();
      ctx.clip();

      const patCanvas = createDysonHatchPattern(unit, rng);
      const pat = ctx.createPattern(patCanvas, "repeat");
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();

      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = Math.max(64, Math.round(W * 0.5));
      maskCanvas.height = Math.max(64, Math.round(H * 0.5));
      const mctx = maskCanvas.getContext("2d");
      const mw = maskCanvas.width;
      const mh = maskCanvas.height;
      mctx.fillStyle = "#080808";
      mctx.beginPath();
      for (const c of solidChains) traceChain(mctx, c, mw, mh);
      mctx.fill();
      mctx.globalCompositeOperation = "destination-out";
      mctx.strokeStyle = "#000000";
      mctx.lineWidth = Math.max(7, 13 * unit);
      mctx.lineJoin = squareCorners ? "miter" : "round";
      mctx.miterLimit = 20;
      mctx.beginPath();
      for (const c of solidChains) traceChain(mctx, c, mw, mh);
      mctx.stroke();

      ctx.drawImage(maskCanvas, 0, 0, W, H);
    }

    ctx.save();
    ctx.strokeStyle = "#080808";
    ctx.lineWidth = Math.max(3.0, 4.1 * unit);
    ctx.lineJoin = squareCorners ? "miter" : "round";
    ctx.miterLimit = 20;
    ctx.lineCap = squareCorners ? "square" : "round";
    ctx.beginPath();
    for (const c of solidChains) traceChain(ctx, c, W, H);
    ctx.stroke();
    ctx.restore();
  }

  NS.InkTerrain = { drawHandDrawnGrid, drawTrail, drawCliffLedge, drawSwampWater, drawBridges, drawLilyPads, drawTufts, drawHatchedRockWalls };
})(window);
