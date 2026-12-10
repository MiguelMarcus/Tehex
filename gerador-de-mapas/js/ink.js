(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});
  const { extractGridRectContours, extractContours, traceChain } = NS.InkContours;
  const { drawHandDrawnGrid, drawTrail, drawCliffLedge, drawSwampWater, drawBridges, drawLilyPads, drawTufts, drawHatchedRockWalls } = NS.InkTerrain;
  const { drawTree, drawProp, drawDoors, applyPaperInkGrain } = NS.InkProps;
  function renderShadowdarkMap(canvas, mapData, opts) {
    if (!canvas || !mapData) return { wallSegments: [] };
    const { cols, rows, gw, gh, solid, elevation, levelGrid, water, marsh, chasm, road, props, doors, trees, tufts, lilyPads, bridges, skylights, rockSteps, mineTracks, cavernWalls, cavernTheme, cavernRiver } = mapData;
    const cellPx = Math.max(40, Math.min(140, Number(opts.cellPx || 70)));
    const W = cols * cellPx;
    const H = rows * cellPx;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const rc = global.rough?.canvas ? global.rough.canvas(canvas) : null;
    const rng = NS.createRng((opts.seed || 1) + 777);
    // Anchor line thickness and tactical prop/tree size to cellPx so small & large maps stay tactically proportional!
    const unit = cellPx / 70;
    const propRefPx = cellPx * 18;
    const bw = opts.colorMode === "bw";

    // 1. Base ground (pure #ffffff in B&W dungeon/cavern; light #ededed in B&W outdoors so white plateaus pop!)
    const isDesert = mapData.biome === "deserto";
    const isOutdoor = mapData.biome === "floresta" || mapData.biome === "planicie" || mapData.biome === "pantano" || isDesert;
    ctx.fillStyle = bw
      ? (isOutdoor ? "#ededed" : "#ffffff")
      : isDesert
        ? "#ead3ad"
        : mapData.biome === "pantano"
          ? "#d5d6cf"
          : mapData.biome === "planicie"
            ? "#e2e0d9"
            : "#e6e4de";
    ctx.fillRect(0, 0, W, H);

    if (!opts.printClean && (!bw || isOutdoor)) {
      for (let i = 0; i < 40; i++) {
        const gx = rng() * W;
        const gy = rng() * H;
        const gr = (70 + rng() * 150) * unit;
        const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
        if (!bw && isDesert) {
          grad.addColorStop(0, i % 2 === 0 ? "rgba(206, 158, 102, 0.24)" : "rgba(255, 240, 210, 0.22)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else if (!bw && isOutdoor) {
          const isMoss = i % 3 !== 0;
          grad.addColorStop(0, isMoss ? "rgba(132, 160, 96, 0.22)" : "rgba(166, 144, 108, 0.16)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else {
          grad.addColorStop(0, bw ? "rgba(0, 0, 0, 0.025)" : "rgba(0, 0, 0, 0.04)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Stepped Elevation / Relief (in masmorra, use exact grid rect contours + softer gray; outdoors step up to pure #ffffff!)
    const isDungeon = mapData.biome === "masmorra";
    const pitChains = isDungeon
      ? extractGridRectContours(elevation, gw, gh, (v) => v < 0)
      : extractContours(elevation, gw, gh, (v) => v < 0, 2);
    const tierColors = bw
      ? (isOutdoor ? ["#f6f6f6", "#fbfbfb", "#ffffff", "#ffffff"] : ["#ffffff", "#ffffff", "#ffffff", "#ffffff"])
      : isDesert
        ? ["#e2c08e", "#d5ac74", "#c7975c", "#b88246"]
        : ["#efede7", "#f5f4ef", "#faf9f5", "#ffffff"];

    if (isDungeon) {
      if (pitChains.length) {
        ctx.save();
        ctx.fillStyle = bw ? "#e6e6e6" : "#dbd7cd";
        ctx.beginPath();
        for (const c of pitChains) traceChain(ctx, c, W, H);
        ctx.fill();
        ctx.restore();
      }
      for (let lv = 1; lv <= 4; lv++) {
        const chains = extractGridRectContours(elevation, gw, gh, (v) => v >= lv);
        if (chains.length) {
          ctx.save();
          ctx.fillStyle = tierColors[lv - 1];
          ctx.strokeStyle = bw ? "rgba(0,0,0,0.28)" : "rgba(60,55,46,0.34)";
          ctx.lineWidth = Math.max(1.0, 1.3 * unit);
          ctx.beginPath();
          for (const c of chains) traceChain(ctx, c, W, H);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      drawCliffLedge(ctx, pitChains, W, H, unit, rng, bw ? "#d2d2d2" : "#b8b5ad", elevation, gw, gh, true);
      for (let lv = 1; lv <= 4; lv++) {
        const chains = extractContours(elevation, gw, gh, (v) => v >= lv);
        if (chains.length) {
          drawCliffLedge(ctx, chains, W, H, unit, rng, tierColors[lv - 1], elevation, gw, gh, false);
        }
      }
    }

    // 2b. Desert Sand Dune Ridges & Oasis Lush Verge (Image 1 & 4)
    if (mapData.dunes?.length) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const dn of mapData.dunes) {
        const pts = dn.pts.map(([x, y]) => [x * W, y * H]);
        if (pts.length < 3) continue;
        const traceDune = (ox = 0, oy = 0) => {
          ctx.beginPath();
          ctx.moveTo(pts[0][0] + ox, pts[0][1] + oy);
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) * 0.5 + ox;
            const my = (pts[i][1] + pts[i + 1][1]) * 0.5 + oy;
            ctx.quadraticCurveTo(pts[i][0] + ox, pts[i][1] + oy, mx, my);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last[0] + ox, last[1] + oy);
        };
        // Wide, soft leeward slope shadow fading smoothly into the sand
        for (const [w, a, dy] of [[44 * unit, 0.055, 16 * unit], [24 * unit, 0.08, 9 * unit], [11 * unit, 0.11, 4 * unit]]) {
          ctx.strokeStyle = bw ? `rgba(0, 0, 0, ${a * 0.55})` : `rgba(162, 114, 58, ${a})`;
          ctx.lineWidth = w;
          traceDune(0, dy);
          ctx.stroke();
        }
        // Sunlit upper crest highlight in color mode
        if (!bw) {
          ctx.strokeStyle = "rgba(255, 246, 224, 0.45)";
          ctx.lineWidth = 6 * unit;
          traceDune(0, -3 * unit);
          ctx.stroke();
        }
        // Continuous wind-crest line with subtle natural tapering
        ctx.strokeStyle = bw ? "rgba(20, 20, 20, 0.45)" : "rgba(128, 88, 44, 0.50)";
        ctx.lineWidth = Math.max(1.0, 1.3 * unit);
        traceDune(0, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (mapData.dryBeds?.length) {
      ctx.save();
      for (const db of mapData.dryBeds) {
        ctx.save();
        ctx.translate(db.x * W, db.y * H);
        ctx.rotate(db.ang || 0);
        const rx = db.rx * W, ry = db.ry * H;
        // Pure organic stippling & micro-fissures (no visible fill blob in B&W)
        ctx.fillStyle = bw ? "rgba(35, 35, 35, 0.24)" : "rgba(142, 106, 62, 0.28)";
        for (let k = 0; k < 22; k++) {
          const a = (k * 2.39996) + db.x * 13;
          const r = Math.sqrt((k + 0.5) / 22) * 0.85;
          const px = Math.cos(a) * rx * r;
          const py = Math.sin(a) * ry * r;
          ctx.beginPath();
          ctx.arc(px, py, (0.6 + (k % 3) * 0.35) * unit, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = bw ? "rgba(40, 40, 40, 0.22)" : "rgba(142, 106, 62, 0.26)";
        ctx.lineWidth = Math.max(0.55, 0.72 * unit);
        const cracks = [
          [[-0.36, -0.08], [-0.18, -0.18], [0.02, -0.10]],
          [[-0.18, -0.18], [-0.14, 0.06], [0.06, 0.14]],
          [[0.10, -0.06], [0.24, 0.06], [0.34, 0.20]]
        ];
        for (const seg of cracks) {
          ctx.beginPath();
          seg.forEach(([sx, sy], idx) => {
            if (idx === 0) ctx.moveTo(sx * rx, sy * ry);
            else ctx.lineTo(sx * rx, sy * ry);
          });
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    if (!bw && mapData.oasisCenters?.length) {
      ctx.save();
      for (const oa of mapData.oasisCenters) {
        const ox = oa.x * W, oy = oa.y * H;
        const or = oa.r * Math.min(W, H) * 1.45;
        const grad = ctx.createRadialGradient(ox, oy, or * 0.4, ox, oy, or);
        grad.addColorStop(0, "rgba(124, 166, 86, 0.42)");
        grad.addColorStop(1, "rgba(124, 166, 86, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, or, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Charco / Marshland (clusters of small puddles & water-filled holes around main water) + Water pools
    if (marsh) {
      const marshChains = extractContours(marsh, gw, gh, (v) => v === 1);
      if (marshChains.length) {
        ctx.save();
        ctx.fillStyle = bw ? "#eef2f4" : "#929f97";
        ctx.beginPath();
        for (const c of marshChains) traceChain(ctx, c, W, H);
        ctx.fill();
        ctx.clip();

        // Subtle sunken rim shadow + tiny water ripple arc inside each puddle
        ctx.strokeStyle = bw ? "rgba(0, 0, 0, 0.14)" : "rgba(0, 0, 0, 0.22)";
        ctx.lineWidth = 6 * unit;
        ctx.stroke();

        ctx.strokeStyle = bw ? "rgba(18, 18, 18, 0.52)" : "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = Math.max(0.8, 1.0 * unit);
        ctx.lineCap = "round";
        for (const c of marshChains) {
          if (!c.pts.length) continue;
          let sx = 0, sy = 0;
          for (const p of c.pts) { sx += p[0]; sy += p[1]; }
          const cx = (sx / c.pts.length) * W;
          const cy = (sy / c.pts.length) * H;
          ctx.beginPath();
          ctx.moveTo(cx - 4.5 * unit, cy);
          ctx.quadraticCurveTo(cx, cy - 2 * unit, cx + 4.5 * unit, cy);
          ctx.stroke();
        }
        ctx.restore();

        // Crisp puddle ink border
        ctx.save();
        ctx.strokeStyle = "#161616";
        ctx.lineWidth = Math.max(1.2, 1.65 * unit);
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (const c of marshChains) traceChain(ctx, c, W, H);
        ctx.stroke();
        ctx.restore();
      }
    }

    const waterChains = extractContours(water, gw, gh, (v) => v === 1);
    for (const c of waterChains) {
      for (const p of c.pts) {
        if (p[0] <= 0.015) p[0] = -0.02;
        else if (p[0] >= 0.985) p[0] = 1.02;
        if (p[1] <= 0.015) p[1] = -0.02;
        else if (p[1] >= 0.985) p[1] = 1.02;
      }
    }
    drawSwampWater(ctx, waterChains, W, H, unit, rng, bw, mapData.biome);
    if (waterChains.length && (cavernTheme === "gelida" || cavernRiver)) {
      ctx.save();
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H);
      ctx.clip();
      if (cavernTheme === "gelida" && !bw) {
        ctx.fillStyle = "rgba(195, 232, 248, 0.48)";
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        ctx.lineWidth = Math.max(0.8, 1.1 * unit);
        for (let i = 0; i < 45; i++) {
          const ix = rng() * W, iy = rng() * H;
          const ia = rng() * Math.PI * 2, il = (16 + rng() * 28) * unit;
          ctx.beginPath();
          ctx.moveTo(ix, iy);
          ctx.lineTo(ix + Math.cos(ia) * il, iy + Math.sin(ia) * il);
          ctx.stroke();
        }
      }
      if (cavernRiver) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
        ctx.lineWidth = Math.max(0.9, 1.2 * unit);
        ctx.lineCap = "round";
        for (let i = 0; i < 40; i++) {
          const rx = rng() * W, ry = rng() * H;
          const ra = rng() * Math.PI;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(rx + Math.cos(ra) * 9 * unit, ry + Math.sin(ra) * 9 * unit - 3 * unit, rx + Math.cos(ra) * 18 * unit, ry + Math.sin(ra) * 18 * unit);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    drawLilyPads(ctx, lilyPads, W, H, unit, bw, propRefPx);

    // 3b. Deep Chasm (drawn BEFORE bridges so wooden bridges cross cleanly over the abyss)
    if (chasm) {
      const chasmChains = extractContours(chasm, gw, gh, (v) => v === 1);
      if (chasmChains.length) {
        ctx.save();
        ctx.beginPath();
        for (const c of chasmChains) traceChain(ctx, c, W, H);
        const isLava = cavernTheme === "vulcanica" && !bw;
        ctx.fillStyle = isLava ? "#3b1106" : "#111111";
        ctx.fill();
        ctx.strokeStyle = isLava ? "#d9480f" : "#48453f";
        ctx.lineWidth = Math.max(3.6, 5.0 * unit);
        ctx.stroke();
        ctx.strokeStyle = isLava ? "#ffa94d" : "#0b0b0b";
        ctx.lineWidth = Math.max(1.2, 1.5 * unit);
        ctx.stroke();

        // Inward cliff hachure ticks pointing strictly into the abyss via polygon winding
        ctx.strokeStyle = "#524e46";
        ctx.lineWidth = Math.max(0.9, 1.1 * unit);
        ctx.lineCap = "round";
        for (const c of chasmChains) {
          const pts = c.pts;
          let area2 = 0;
          for (let i = 0; i < pts.length; i++) {
            const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
            area2 += p0[0] * p1[1] - p1[0] * p0[1];
          }
          const sign = area2 >= 0 ? 1 : -1;
          for (let i = 0; i < pts.length; i++) {
            const p0 = pts[i];
            const p1 = pts[(i + 1) % pts.length];
            const x0 = p0[0] * W, y0 = p0[1] * H;
            const x1 = p1[0] * W, y1 = p1[1] * H;
            const segLen = Math.hypot(x1 - x0, y1 - y0);
            if (segLen < 1) continue;
            const ux = (x1 - x0) / segLen, uy = (y1 - y0) / segLen;
            const nx = -uy * sign, ny = ux * sign;
            const step = Math.max(6, 7.5 * unit);
            for (let d = step * 0.5; d < segLen; d += step) {
              const hx = x0 + ux * d, hy = y0 + uy * d;
              const tickLen = (6 + ((i + Math.floor(d)) % 3) * 3) * unit;
              ctx.beginPath();
              ctx.moveTo(hx, hy);
              ctx.lineTo(hx + nx * tickLen, hy + ny * tickLen);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }
    }

    // 3c. Natural Terraced Rock Steps / Ramps (integrated stone slabs masking the cliff outline)
    if (rockSteps?.length) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const rampBase = bw ? "#dedede" : (isDesert ? "#e5c596" : "#d9d5cb");
      const slabFill = bw ? "#efefef" : (isDesert ? "#ecd0a6" : "#e5e2da");
      for (const st of rockSteps) {
        const ax = st.ax * W, ay = st.ay * H;
        const bx = st.bx * W, by = st.by * H;
        const dx = bx - ax, dy = by - ay;
        const span = Math.hypot(dx, dy);
        if (span < 4) continue;
        const ux = dx / span, uy = dy / span;
        const stepCount = st.count || 4;
        const stepDepth = 7.5 * unit;
        const halfDepth = (stepCount * stepDepth) * 0.58;
        const ang = Math.atan2(dy, dx);

        // 1. Soft ramp bed masking the harsh cliff border behind the steps
        ctx.save();
        ctx.translate((ax + bx) * 0.5, (ay + by) * 0.5);
        ctx.rotate(ang);
        ctx.fillStyle = rampBase;
        ctx.beginPath();
        ctx.roundRect(-span * 0.52, -halfDepth, span * 1.04, halfDepth * 2, 5 * unit);
        ctx.fill();
        ctx.restore();

        // 2. Stepped stone slabs from high side (-dir) down to low side (+dir)
        for (let s = 0; s < stepCount; s++) {
          const offset = (s - (stepCount - 1) * 0.5) * stepDepth;
          const ox = st.dirX * offset;
          const oy = st.dirY * offset;
          const tShrink = (s / stepCount) * 0.14;
          const sx0 = ax + dx * tShrink + ox;
          const sy0 = ay + dy * tShrink + oy;
          const sx1 = bx - dx * tShrink + ox;
          const sy1 = by - dy * tShrink + oy;
          const dSlab = stepDepth * 0.44;
          const wob0 = (rng() - 0.5) * 1.5 * unit;
          const wob1 = (rng() - 0.5) * 1.5 * unit;

          ctx.fillStyle = slabFill;
          ctx.strokeStyle = "#181818";
          ctx.lineWidth = Math.max(0.95, 1.2 * unit);
          ctx.beginPath();
          ctx.moveTo(sx0 - st.dirX * dSlab + ux * wob0, sy0 - st.dirY * dSlab + uy * wob0);
          ctx.lineTo(sx1 - st.dirX * dSlab + ux * wob1, sy1 - st.dirY * dSlab + uy * wob1);
          ctx.lineTo(sx1 + st.dirX * dSlab, sy1 + st.dirY * dSlab);
          ctx.lineTo(sx0 + st.dirX * dSlab, sy0 + st.dirY * dSlab);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 4. Winding Dirt Trail + White water foam around bridges (Image 1)
    if (!bw && waterChains.length && bridges?.length) {
      ctx.save();
      ctx.beginPath();
      for (const c of waterChains) traceChain(ctx, c, W, H);
      ctx.clip();
      for (const br of bridges) {
        const bx = br.x * W, by = br.y * H;
        for (let f = 0; f < 10; f++) {
          const a = br.ang + Math.PI * 0.5 + (rng() - 0.5) * 1.1;
          const dist = (14 + rng() * 26) * unit;
          const fx = bx + Math.cos(a) * dist;
          const fy = by + Math.sin(a) * dist;
          const fr = (4 + rng() * 6.5) * unit;
          ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
          ctx.strokeStyle = "rgba(35, 65, 82, 0.35)";
          ctx.lineWidth = Math.max(0.75, 0.9 * unit);
          ctx.beginPath();
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    drawTrail(ctx, road, W, H, unit, rng, bw);
    if (mapData.roadBranch?.length) drawTrail(ctx, mapData.roadBranch, W, H, unit * 0.72, rng, bw);
    drawBridges(ctx, bridges, W, H, unit, rc, bw, cellPx);

    // 5. Tactical Grid + Flagstone cracks in dungeons
    if (opts.showGrid !== false) {
      drawHandDrawnGrid(ctx, W, H, cols, rows, rng, 0.2);
    }
    if (mapData.biome === "masmorra" || mapData.biome === "caverna") {
      ctx.save();
      ctx.strokeStyle = "rgba(15, 15, 15, 0.28)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.lineCap = "round";
      const crackCount = Math.round(cols * rows * 0.22);
      for (let i = 0; i < crackCount; i++) {
        let cx = rng() * W;
        let cy = rng() * H;
        const gx = Math.min(gw - 1, Math.floor((cx / W) * gw));
        const gy = Math.min(gh - 1, Math.floor((cy / H) * gh));
        if (solid[gy * gw + gx] === 1) continue;
        let ang = rng() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 3; s++) {
          ang += (rng() - 0.5) * 1.1;
          cx += Math.cos(ang) * (7 + rng() * 8) * unit;
          cy += Math.sin(ang) * (7 + rng() * 8) * unit;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Grass tufts & scattered pebbles
    drawTufts(ctx, tufts, W, H, unit, rng);
    const dotCount = Math.round(cols * rows * 0.7);
    ctx.fillStyle = "#141414";
    for (let i = 0; i < dotCount; i++) {
      const px = rng() * W;
      const py = rng() * H;
      const gx = Math.min(gw - 1, Math.floor((px / W) * gw));
      const gy = Math.min(gh - 1, Math.floor((py / H) * gh));
      if (solid[gy * gw + gx] === 1) continue;
      ctx.beginPath();
      ctx.arc(px, py, (0.7 + rng() * 1.4) * unit, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6b. Natural Skylight Shafts (soft ceiling light halo on cavern floor)
    if (skylights?.length) {
      ctx.save();
      for (const sk of skylights) {
        const sx = sk.x * W;
        const sy = sk.y * H;
        const sr = sk.r * Math.min(W, H);
        const grad = ctx.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr * 1.4);
        grad.addColorStop(0, "rgba(255, 255, 245, 0.72)");
        grad.addColorStop(0.55, "rgba(255, 254, 240, 0.35)");
        grad.addColorStop(1, "rgba(255, 255, 240, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = Math.max(1.0, 1.4 * unit);
        ctx.setLineDash([5 * unit, 4 * unit]);
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 6c. Abandoned Minecart Tracks (wooden ties + double iron rails)
    if (mineTracks?.length) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const pts of mineTracks) {
        if (pts.length < 2) continue;
        // Crossties
        ctx.strokeStyle = bw ? "#444444" : "#5c4a36";
        ctx.lineWidth = Math.max(1.8, 2.3 * unit);
        for (let i = 0; i < pts.length - 1; i++) {
          const x0 = pts[i][0] * W, y0 = pts[i][1] * H;
          const x1 = pts[i + 1][0] * W, y1 = pts[i + 1][1] * H;
          const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
          if (len < 1) continue;
          const nx = -dy / len, ny = dx / len;
          const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
          ctx.beginPath();
          ctx.moveTo(mx - nx * 8 * unit, my - ny * 8 * unit);
          ctx.lineTo(mx + nx * 8 * unit, my + ny * 8 * unit);
          ctx.stroke();
        }
        // Double rails
        ctx.strokeStyle = "#1c1c1c";
        ctx.lineWidth = Math.max(1.2, 1.6 * unit);
        for (const side of [-4.5 * unit, 4.5 * unit]) {
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i], pNext = pts[Math.min(pts.length - 1, i + 1)], pPrev = pts[Math.max(0, i - 1)];
            const dx = pNext[0] * W - pPrev[0] * W, dy = pNext[1] * H - pPrev[1] * H;
            const len = Math.hypot(dx, dy) || 1;
            const rx = p[0] * W + (-dy / len) * side;
            const ry = p[1] * H + (dx / len) * side;
            if (i === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 7. Props (boulders, pillars, shrubs, reeds)
    for (const p of props || []) drawProp(ctx, p, W, H, unit, rng, rc, bw, propRefPx, mapData.biome);

    // 8. Normal doors drawn UNDER walls so walls cleanly overlap and anchor both ends!
    drawDoors(ctx, doors, W, H, cellPx, unit, bw, false);

    // 9. Solid Rock / Dungeon Walls with roomShape control (quadrado = 90° exato / semiquadrado / arredondado)
    const shapeMode = opts.roomShape || "quadrado";
    const squareCorners = isDungeon && shapeMode === "quadrado";
    const smoothPasses = isDungeon ? (shapeMode === "arredondado" ? 1 : 0) : (cavernWalls === "sinuosa" ? 1 : 2);
    const smoothWeight = isDungeon && shapeMode === "arredondado" ? 0.14 : (cavernWalls === "sinuosa" ? 0.14 : 0.25);
    const solidChains = squareCorners
      ? extractGridRectContours(solid, gw, gh, (v) => v === 1)
      : extractContours(solid, gw, gh, (v) => v === 1, smoothPasses, smoothWeight);
    // Push outer map-edge solid boundary slightly outside canvas (-0.04..1.04) so no rounded black border gap appears at canvas edges
    for (const c of solidChains) {
      for (const p of c.pts) {
        if (p[0] <= 0.025) p[0] = -0.04;
        else if (p[0] >= 0.975) p[0] = 1.04;
        if (p[1] <= 0.025) p[1] = -0.04;
        else if (p[1] >= 0.975) p[1] = 1.04;
      }
    }
    const wallStyle = opts.wallStyle || "shadowdark";
    drawHatchedRockWalls(ctx, solidChains, W, H, unit, rng, squareCorners, wallStyle, bw);

    // 9b. Secret doors ('S') drawn OVER walls so they are never hidden by solid rock fill!
    drawDoors(ctx, doors, W, H, cellPx, unit, bw, true);

    // 9c. Watabou-style cavern entrance arrows
    if (mapData.entries?.length) {
      ctx.save();
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.5, 2.0 * unit);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const ent of mapData.entries) {
        const ex = ent.x * W + Math.cos(ent.ang) * 20 * unit;
        const ey = ent.y * H + Math.sin(ent.ang) * 20 * unit;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ent.ang);
        ctx.beginPath();
        ctx.moveTo(-14 * unit, 0);
        ctx.lineTo(10 * unit, 0);
        ctx.moveTo(3 * unit, -6 * unit);
        ctx.lineTo(10 * unit, 0);
        ctx.lineTo(3 * unit, 6 * unit);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 10. Trees
    for (const tr of trees || []) {
      drawTree(ctx, tr.x * W, tr.y * H, tr.r * propRefPx, tr.style, unit, rng, rc, bw);
    }

    // 11. Scanned paper ink grain + subtle edge vignette (skipped in clean print mode)
    if (!opts.printClean) {
      applyPaperInkGrain(ctx, W, H, rng, bw);
    }

    // 12. Optional OSR Compass Rose & Scale Bar
    if (opts.showCompass) {
      const cx = Math.max(44 * unit, W - 52 * unit);
      const cy = 52 * unit;
      const cr = 22 * unit;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = bw ? "rgba(255,255,255,0.85)" : "rgba(245,242,235,0.85)";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.2, 1.5 * unit);
      ctx.beginPath();
      ctx.arc(0, 0, cr * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 4-pointed star
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 - Math.PI / 2;
        const len = i === 0 ? cr * 0.92 : cr * 0.68;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      }
      ctx.stroke();
      ctx.fillStyle = "#141414";
      ctx.beginPath();
      ctx.moveTo(0, -cr * 0.92);
      ctx.lineTo(5 * unit, -cr * 0.25);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.font = `bold ${Math.round(11 * unit)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("N", 0, -cr * 1.22);
      ctx.restore();
    }

    if (opts.showScale) {
      const barCells = 3;
      const barW = barCells * cellPx;
      const bx = 24 * unit;
      const by = H - 28 * unit;
      const bh = 8 * unit;
      ctx.save();
      ctx.fillStyle = bw ? "rgba(255,255,255,0.88)" : "rgba(245,242,235,0.88)";
      ctx.fillRect(bx - 6 * unit, by - 16 * unit, barW + 12 * unit, bh + 22 * unit);
      for (let i = 0; i < barCells; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#141414" : "#ffffff";
        ctx.strokeStyle = "#141414";
        ctx.lineWidth = Math.max(1.0, 1.2 * unit);
        ctx.fillRect(bx + i * cellPx, by, cellPx, bh);
        ctx.strokeRect(bx + i * cellPx, by, cellPx, bh);
      }
      ctx.fillStyle = "#141414";
      ctx.font = `bold ${Math.round(10 * unit)}px Georgia, serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("1 quad = 1,5m (5 ft)  |  Barra = 4,5m", bx, by - 3 * unit);
      ctx.restore();
    }

    const simplifyChain = (pts, closed, tol = 0.008) => {
      if (pts.length < 4) return pts;
      const out = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) {
        const a = out[out.length - 1];
        const b = pts[i];
        const c = pts[i + 1];
        const dx = c[0] - a[0];
        const dy = c[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const dist = Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / len;
        if (dist > tol || Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.06) out.push(b);
      }
      out.push(pts[pts.length - 1]);
      if (closed && out.length > 2) {
        const last = out[out.length - 1];
        if (Math.hypot(last[0] - out[0][0], last[1] - out[0][1]) > 1e-4) out.push(out[0]);
      }
      return out;
    };

    const wallPolys = [];
    const wallSegments = [];
    for (const c of solidChains) {
      const poly = simplifyChain(c.pts, c.closed, 0.006);
      if (poly.length >= 2) wallPolys.push(poly);
      for (let i = 0; i < poly.length - 1; i++) {
        wallSegments.push({ ax: poly[i][0], ay: poly[i][1], bx: poly[i + 1][0], by: poly[i + 1][1] });
      }
    }

    // Extract relief & chasm cliff contours for MGL Map Importer (`objects_line_of_sight`)
    const reliefPolys = [];
    const addReliefChains = (chains) => {
      for (const c of chains) {
        const poly = simplifyChain(c.pts, c.closed, 0.008);
        if (poly.length >= 2) reliefPolys.push(poly);
      }
    };
    addReliefChains(pitChains);
    for (let lv = 1; lv <= 4; lv++) {
      const lvChains = isDungeon
        ? extractGridRectContours(elevation, gw, gh, (v) => v >= lv)
        : extractContours(elevation, gw, gh, (v) => v >= lv);
      addReliefChains(lvChains);
    }
    if (chasm) {
      addReliefChains(extractContours(chasm, gw, gh, (v) => v === 1));
    }

    return { wallSegments, wallPolys, reliefPolys };
  }

  NS.renderShadowdarkMap = renderShadowdarkMap;
})(window);
