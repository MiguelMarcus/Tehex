(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function drawScallopedCanopy(ctx, cx, cy, rad, unit, rng, bw, isShrub = false) {
    const lobes = isShrub ? (8 + Math.floor(rng() * 3)) : (14 + Math.floor(rng() * 5));
    const pts = [];
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const rr = rad * (0.78 + Math.sin(a * 3) * 0.1 + rng() * 0.22);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    const traceScalloped = (ox = 0, oy = 0) => {
      ctx.beginPath();
      for (let i = 0; i < lobes; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % lobes];
        const mx = (p0[0] + p1[0]) * 0.5 + ox;
        const my = (p0[1] + p1[1]) * 0.5 + oy;
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
        const len = Math.hypot(dx, dy) || 1;
        // Outward normal bulge for fluffy leaf scallop
        const nx = dy / len, ny = -dx / len;
        const bulge = len * (0.34 + rng() * 0.14);
        if (i === 0) ctx.moveTo(p0[0] + ox, p0[1] + oy);
        ctx.quadraticCurveTo(mx + nx * bulge, my + ny * bulge, p1[0] + ox, p1[1] + oy);
      }
      ctx.closePath();
    };

    // Cast shadow
    ctx.fillStyle = bw ? "rgba(0, 0, 0, 0.2)" : "rgba(28, 44, 34, 0.24)";
    traceScalloped(isShrub ? 2.8 * unit : 5 * unit, isShrub ? 3.2 * unit : 6 * unit);
    ctx.fill();

    // Base fill: clean white in B&W (Image 1), varied sage/forest/autumn watercolor in color (Images 2, 8 & 10)
    const palRoll = rng();
    const canopyColor = bw
      ? "#ffffff"
      : (palRoll < 0.55 ? "#8ba372" : palRoll < 0.85 ? "#6e8c5b" : "#c49658");
    ctx.fillStyle = canopyColor;
    traceScalloped(0, 0);
    ctx.fill();

    if (!bw) {
      ctx.save();
      traceScalloped(0, 0);
      ctx.clip();
      // Shaded lower-right foliage
      ctx.fillStyle = "rgba(52, 74, 42, 0.34)";
      ctx.beginPath();
      ctx.arc(cx + rad * 0.36, cy + rad * 0.36, rad * 0.9, 0, Math.PI * 2);
      ctx.fill();
      // Sunlit upper-left crown highlight
      ctx.fillStyle = "rgba(210, 228, 175, 0.42)";
      ctx.beginPath();
      ctx.arc(cx - rad * 0.24, cy - rad * 0.24, rad * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp scalloped ink outline
    ctx.strokeStyle = "#141414";
    ctx.lineWidth = Math.max(isShrub ? 1.2 : 1.7, (isShrub ? 1.55 : 2.3) * unit);
    ctx.lineJoin = "round";
    traceScalloped(0, 0);
    ctx.stroke();

    // Sketchy inner foliage cluster arcs & tiny hatch ticks
    ctx.strokeStyle = bw ? "rgba(18, 18, 18, 0.62)" : "rgba(18, 28, 16, 0.55)";
    ctx.lineWidth = Math.max(0.8, 1.05 * unit);
    ctx.lineCap = "round";
    const clusterCount = isShrub ? 2 : 5;
    for (let c = 0; c < clusterCount; c++) {
      const ca = rng() * Math.PI * 2;
      const cd = rad * (0.2 + rng() * 0.42);
      const lx = cx + Math.cos(ca) * cd;
      const ly = cy + Math.sin(ca) * cd;
      const lr = rad * (0.18 + rng() * 0.14);
      const startA = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, startA, startA + 1.3 + rng() * 0.9);
      ctx.stroke();
    }
  }

  function drawTree(ctx, tx, ty, rPx, style, unit, rng, rc, bw) {
    ctx.save();

    if (style === "palm") {
      // Top-down desert palm tree with 7 radiating fronds (Images 1 & 3)
      const fronds = 7;
      const drawPalm = (ox, oy, fill, stroke, shadowOnly) => {
        for (let i = 0; i < fronds; i++) {
          const a = (i / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.22;
          const len = rPx * (0.9 + (i % 2) * 0.2);
          ctx.save();
          ctx.translate(tx + ox, ty + oy);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(len * 0.45, -rPx * 0.22, len, 0);
          ctx.quadraticCurveTo(len * 0.45, rPx * 0.22, 0, 0);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          if (!shadowOnly) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = Math.max(1.0, 1.35 * unit);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(len * 0.88, 0);
            ctx.stroke();
          }
          ctx.restore();
        }
      };
      drawPalm(5 * unit, 6 * unit, "rgba(0,0,0,0.22)", "", true);
      drawPalm(0, 0, bw ? "#ffffff" : "#7ca355", "#141414", false);
      ctx.fillStyle = bw ? "#cfcfcf" : "#8f7153";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.1, 1.4 * unit);
      ctx.beginPath();
      ctx.arc(tx, ty, rPx * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (style === "dead") {
      // Gnarled twisting dead tree with double-outlined bark fill (Image 2 left)
      const drawBranches = (ox, oy, col, widthScale) => {
        ctx.strokeStyle = col;
        ctx.lineCap = "round";
        const branches = 5;
        for (let b = 0; b < branches; b++) {
          const ang = (b / branches) * Math.PI * 2 + (b % 2 === 0 ? 0.25 : -0.18);
          const len = rPx * (0.76 + (b % 3) * 0.14);
          const mx = tx + ox + Math.cos(ang + 0.36) * len * 0.5;
          const my = ty + oy + Math.sin(ang + 0.36) * len * 0.5;
          const ex = tx + ox + Math.cos(ang) * len;
          const ey = ty + oy + Math.sin(ang) * len;
          ctx.lineWidth = Math.max(1.8, 3.6 * unit * widthScale);
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();

          const fang = ang + (b % 2 === 0 ? 0.55 : -0.55);
          ctx.lineWidth = Math.max(1.0, 1.8 * unit * widthScale);
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx + Math.cos(fang) * len * 0.45, my + Math.sin(fang) * len * 0.45);
          ctx.stroke();
        }
      };
      drawBranches(4 * unit, 5 * unit, "rgba(0,0,0,0.22)", 1.35);
      drawBranches(0, 0, "#111111", 1.35);
      drawBranches(0, 0, bw ? "#dcdcdc" : "#8e8170", 0.72);
      ctx.fillStyle = bw ? "#d2d2d2" : "#7d7161";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.4, 1.8 * unit);
      ctx.beginPath();
      ctx.arc(tx, ty, 4.6 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (style === "pine") {
      // Feathery 2MT/OSR Pine: layered irregular boughs + bright center + radiating needle hatches
      const spikes = 16 + Math.floor(rng() * 4);
      const pts = [];
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const rad = i % 2 === 0 ? rPx * (0.88 + rng() * 0.24) : rPx * (0.58 + rng() * 0.14);
        pts.push([tx + Math.cos(a) * rad, ty + Math.sin(a) * rad]);
      }
      const tracePoly = (arr, ox = 0, oy = 0) => {
        ctx.beginPath();
        ctx.moveTo(arr[0][0] + ox, arr[0][1] + oy);
        for (let i = 1; i < arr.length; i++) ctx.lineTo(arr[i][0] + ox, arr[i][1] + oy);
        ctx.closePath();
      };

      // Cast shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      tracePoly(pts, 5 * unit, 6 * unit);
      ctx.fill();

      // Main silhouette fill: clean white in B&W, deep pine green in color
      ctx.fillStyle = bw ? "#ffffff" : "#67855c";
      tracePoly(pts);
      ctx.fill();

      if (!bw) {
        const grad = ctx.createRadialGradient(tx - rPx * 0.15, ty - rPx * 0.15, rPx * 0.05, tx, ty, rPx * 0.85);
        grad.addColorStop(0, "rgba(180, 212, 136, 0.72)");
        grad.addColorStop(1, "rgba(62, 88, 56, 0)");
        ctx.fillStyle = grad;
        tracePoly(pts);
        ctx.fill();
      }

      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.8, 2.4 * unit);
      ctx.lineJoin = "round";
      tracePoly(pts);
      ctx.stroke();

      // Radiating sketchy pine-needle hatch strokes (Images 6 & 7)
      ctx.strokeStyle = bw ? "rgba(18, 18, 18, 0.58)" : "rgba(18, 28, 16, 0.48)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.lineCap = "round";
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + (rng() - 0.5) * 0.15;
        const r0 = rPx * (0.28 + rng() * 0.14);
        const r1 = rPx * (0.68 + rng() * 0.2);
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * r0, ty + Math.sin(a) * r0);
        ctx.lineTo(tx + Math.cos(a) * r1, ty + Math.sin(a) * r1);
        ctx.stroke();
      }

      ctx.restore();
      return;
    }

    if (style === "pine2") {
      // 2nd Conifer: double-tiered spiky fir with radial inner branch ribs
      const drawTier = (rad, spikes, fill, ox = 0, oy = 0, stroke = true) => {
        const pts = [];
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * Math.PI * 2 + (rng() - 0.5) * 0.1;
          const rr = i % 2 === 0 ? rad * (0.9 + rng() * 0.2) : rad * (0.5 + rng() * 0.1);
          pts.push([tx + ox + Math.cos(a) * rr, ty + oy + Math.sin(a) * rr]);
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) {
          ctx.strokeStyle = "#161816";
          ctx.lineWidth = Math.max(1.5, 2.2 * unit);
          ctx.lineJoin = "round";
          ctx.stroke();
        }
        return pts;
      };
      drawTier(rPx * 1.02, 10, "rgba(0,0,0,0.22)", 5 * unit, 6 * unit, false);
      drawTier(rPx * 1.0, 10, bw ? "#c4c4c4" : "#a8ada3", 0, 0, true);
      const inner = drawTier(rPx * 0.62, 8, bw ? "#dcdcdc" : "#c0c5bb", -1.5 * unit, -1.5 * unit, true);
      ctx.strokeStyle = "rgba(20,20,20,0.45)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      for (let i = 0; i < inner.length; i += 4) {
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(inner[i][0], inner[i][1]);
        ctx.stroke();
      }
      ctx.fillStyle = "#151515";
      ctx.beginPath();
      ctx.arc(tx, ty, 2.2 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (style === "oak2") {
      drawScallopedCanopy(ctx, tx, ty, rPx, unit, rng, bw, false);
      ctx.restore();
      return;
    }

    // Mangrove roots dipping into swamp water with THICKER gnarled trunks & concentric ripples
    if (style === "mangrove") {
      const rootCount = 5 + Math.floor(rng() * 2);
      for (let r = 0; r < rootCount; r++) {
        const a = (r / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.4;
        const len = rPx * (1.08 + rng() * 0.42);
        const mx = tx + Math.cos(a + 0.22) * len * 0.52;
        const my = ty + Math.sin(a + 0.22) * len * 0.52;
        const ex = tx + Math.cos(a) * len;
        const ey = ty + Math.sin(a) * len;

        // Thicker gnarled root outline + core
        ctx.strokeStyle = "#161616";
        ctx.lineWidth = Math.max(3.4, 5.2 * unit);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();

        ctx.strokeStyle = bw ? "#c8c8c8" : "#a8a396";
        ctx.lineWidth = Math.max(1.8, 2.8 * unit);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();

        // Water ripples around root tip
        ctx.strokeStyle = "rgba(15, 15, 15, 0.38)";
        ctx.lineWidth = Math.max(0.7, 0.9 * unit);
        for (let w = 1; w <= 2; w++) {
          ctx.beginPath();
          ctx.arc(ex, ey, (4 + w * 4.5) * unit, a - 1.3, a + 1.3);
          ctx.stroke();
        }
      }
      // Thick central gnarled trunk base
      ctx.fillStyle = bw ? "#b5b5b5" : "#8f897c";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.6, 2.2 * unit);
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(4.5, rPx * 0.24), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawScallopedCanopy(ctx, tx, ty, rPx, unit, rng, bw, false);
    ctx.restore();
  }

  function drawProp(ctx, prop, W, H, unit, rng, rc, bw, propRefPx, biome = "") {
    const px = prop.x * W;
    const py = prop.y * H;
    const r = prop.r * (propRefPx || Math.min(W, H));
    ctx.save();
    if (prop.kind === "cattail" || prop.kind === "reeds") {
      // Swamp cattails (taboas): radiating pointed leaves + tall stalks with dark cylindrical heads
      const leaves = 5 + Math.floor(rng() * 3);
      ctx.lineCap = "round";
      for (let i = 0; i < leaves; i++) {
        const a = (i / leaves) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        const len = r * (0.8 + rng() * 0.55);
        const ex = px + Math.cos(a) * len;
        const ey = py + Math.sin(a) * len;
        // Shadow
        ctx.strokeStyle = "rgba(0,0,0,0.22)";
        ctx.lineWidth = Math.max(2.0, 3.0 * unit);
        ctx.beginPath();
        ctx.moveTo(px + 2 * unit, py + 2.5 * unit);
        ctx.lineTo(ex + 2 * unit, ey + 2.5 * unit);
        ctx.stroke();
        // Leaf body
        ctx.strokeStyle = "#161616";
        ctx.lineWidth = Math.max(2.2, 3.2 * unit);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = bw ? "#dadada" : "#b8bdb4";
        ctx.lineWidth = Math.max(1.0, 1.6 * unit);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Dark cattail cylinder head on 2-3 stalks
        if (i % 2 === 0) {
          const hx = px + Math.cos(a) * len * 0.78;
          const hy = py + Math.sin(a) * len * 0.78;
          ctx.save();
          ctx.translate(hx, hy);
          ctx.rotate(a);
          ctx.fillStyle = "#262320";
          ctx.strokeStyle = "#0e0e0e";
          ctx.lineWidth = Math.max(0.8, 1.0 * unit);
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.2 * unit, 1.8 * unit, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "rosette") {
      // Broad-leaf swamp plant rosette (reference: 60da22d9 & 9a91751e)
      const leaves = 7;
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath();
      ctx.arc(px + 2.5 * unit, py + 3 * unit, r * 0.95, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < leaves; i++) {
        const a = (prop.rot || 0) + (i / leaves) * Math.PI * 2 + (rng() - 0.5) * 0.2;
        const len = r * (0.75 + rng() * 0.3);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a);
        ctx.fillStyle = bw ? (i % 2 === 0 ? "#cfcfcf" : "#e2e2e2") : (i % 2 === 0 ? "#aeb5aa" : "#bfc5bb");
        ctx.strokeStyle = "#151515";
        ctx.lineWidth = Math.max(1.0, 1.3 * unit);
        ctx.beginPath();
        ctx.ellipse(len * 0.5, 0, len * 0.5, len * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Center vein
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len * 0.85, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = bw ? "#f5f5f5" : "#e6e3db";
      ctx.strokeStyle = "#151515";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "cactus") {
      // Top-down ribbed desert cactus cluster (Image 3)
      const lobes = 6;
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.beginPath();
      ctx.arc(px + 2.2 * unit, py + 2.6 * unit, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bw ? "#ffffff" : "#7ca159";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.1, 1.45 * unit);
      ctx.beginPath();
      for (let i = 0; i < lobes * 2; i++) {
        const a = (i / (lobes * 2)) * Math.PI * 2;
        const rr = i % 2 === 0 ? r * 0.92 : r * 0.62;
        const vx = px + Math.cos(a) * rr, vy = py + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "runestone") {
      // Standing carved runestone monolith with concentric ritual ground ring (Image 2 center)
      ctx.strokeStyle = "rgba(20, 20, 20, 0.35)";
      ctx.lineWidth = Math.max(0.9, 1.1 * unit);
      ctx.setLineDash([12 * unit, 8 * unit]);
      ctx.beginPath();
      ctx.arc(px, py, r * 1.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.beginPath();
      ctx.ellipse(3 * unit, 3.5 * unit, r * 0.92, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bw ? "#e6e6e6" : "#b8b4aa";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.4, 1.8 * unit);
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -r * 0.45);
      ctx.lineTo(0, -r * 0.85);
      ctx.lineTo(r * 0.8, -r * 0.3);
      ctx.lineTo(r * 0.65, r * 0.65);
      ctx.lineTo(-r * 0.6, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Carved rune glyph in center
      ctx.strokeStyle = bw ? "#222222" : "#3a454d";
      ctx.lineWidth = Math.max(0.9, 1.15 * unit);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.moveTo(0, -r * 0.4);
      ctx.lineTo(0, r * 0.4);
      ctx.moveTo(-r * 0.22, -r * 0.15);
      ctx.lineTo(r * 0.22, r * 0.15);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "fence" && prop.pts?.length >= 2) {
      // Broken wooden fence or low stacked stonewall along road (reference: 88dfc245)
      const pts = prop.pts.map(([x, y]) => [x * W, y * H]);
      if (prop.stonewall) {
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
          const dist = Math.hypot(bx - ax, by - ay);
          const count = Math.max(2, Math.round(dist / (11 * unit)));
          for (let s = 0; s < count; s++) {
            const t = (s + 0.5) / count;
            if (s === Math.floor(count * 0.5) && rng() < 0.28) continue;
            const sx = ax + (bx - ax) * t + (rng() - 0.5) * 2.2 * unit;
            const sy = ay + (by - ay) * t + (rng() - 0.5) * 2.2 * unit;
            const sr = (4.2 + rng() * 2.4) * unit;
            ctx.fillStyle = "rgba(0,0,0,0.2)";
            ctx.beginPath();
            ctx.arc(sx + 1.8 * unit, sy + 2.2 * unit, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = bw ? "#dedede" : "#b8b4aa";
            ctx.strokeStyle = "#141414";
            ctx.lineWidth = Math.max(1.0, 1.3 * unit);
            ctx.beginPath();
            ctx.ellipse(sx, sy, sr * 1.15, sr * 0.8, Math.atan2(by - ay, bx - ax), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
        return;
      }
      ctx.lineCap = "round";
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        const dist = Math.hypot(bx - ax, by - ay);
        const steps = Math.max(2, Math.round(dist / (28 * unit)));
        for (let s = 0; s < steps; s++) {
          if (s === Math.floor(steps * 0.5) && rng() < 0.35) continue; // natural broken gap
          const t0 = s / steps;
          const t1 = (s + 1) / steps;
          const x0 = ax + (bx - ax) * t0;
          const y0 = ay + (by - ay) * t0;
          const x1 = ax + (bx - ax) * t1;
          const y1 = ay + (by - ay) * t1;
          // Shadow
          ctx.strokeStyle = "rgba(0,0,0,0.18)";
          ctx.lineWidth = Math.max(2.0, 2.8 * unit);
          ctx.beginPath();
          ctx.moveTo(x0 + 2 * unit, y0 + 2.5 * unit);
          ctx.lineTo(x1 + 2 * unit, y1 + 2.5 * unit);
          ctx.stroke();
          // Wooden rail
          ctx.strokeStyle = "#161616";
          ctx.lineWidth = Math.max(2.0, 2.8 * unit);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
          ctx.strokeStyle = bw ? "#d2d2d2" : "#b5b0a4";
          ctx.lineWidth = Math.max(1.0, 1.4 * unit);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const postX = ax + (bx - ax) * t;
          const postY = ay + (by - ay) * t;
          ctx.fillStyle = bw ? "#bdbdbd" : "#9d988c";
          ctx.strokeStyle = "#111111";
          ctx.lineWidth = Math.max(1.0, 1.3 * unit);
          ctx.beginPath();
          ctx.arc(postX, postY, Math.max(1.8, 2.4 * unit), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "leafcluster") {
      // Forest floor leaf sprigs & tiny wildflowers (reference: 65992dd0)
      const count = 4 + Math.floor(rng() * 4);
      for (let i = 0; i < count; i++) {
        const lx = px + (rng() - 0.5) * r * 2.2;
        const ly = py + (rng() - 0.5) * r * 2.2;
        const a = rng() * Math.PI * 2;
        const lr = (2.4 + rng() * 2.2) * unit;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(a);
        ctx.fillStyle = bw
          ? (prop.flowers && i % 2 === 0 ? "#ffffff" : "#d4d4d4")
          : (prop.flowers && i % 2 === 0 ? "#f2efe7" : "#b8beb3");
        ctx.strokeStyle = "rgba(18,18,18,0.65)";
        ctx.lineWidth = Math.max(0.7, 0.9 * unit);
        ctx.beginPath();
        ctx.ellipse(0, 0, lr, lr * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "log") {
      // 4 natural fallen log / stump / plank variants (no giant pillar rectangle!)
      const v = prop.variant ?? 0;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);

      if (v === 2) {
        // Hollowed/mossy tree stump with root flare (reference: 9453fb84)
        const rad = r * 0.95;
        const pts = [];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const rr = i % 2 === 0 ? rad * (1.0 + rng() * 0.32) : rad * 0.62;
          pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
        }
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(x + 2.5 * unit, y + 3 * unit) : ctx.moveTo(x + 2.5 * unit, y + 3 * unit)));
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = bw ? "#d2d2d2" : "#9c7e5e";
        ctx.strokeStyle = "#121212";
        ctx.lineWidth = Math.max(1.3, 1.7 * unit);
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Lighter cut-wood top with concentric tree-ring circles
        ctx.fillStyle = bw ? "#f5f5f5" : "#d8c3a0";
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.54, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(20, 16, 12, 0.48)";
        ctx.lineWidth = Math.max(0.75, 0.9 * unit);
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v === 3) {
        // Cluster of 2-3 weathered wooden planks (reference: 9453fb84)
        const planks = 3;
        for (let k = 0; k < planks; k++) {
          ctx.save();
          ctx.translate((k - 1) * r * 0.25, (k - 1) * r * 0.32);
          ctx.rotate((k - 1) * 0.22);
          const pl = r * (0.95 + (k % 2) * 0.25);
          const pw = r * 0.19;
          ctx.fillStyle = "rgba(0,0,0,0.18)";
          ctx.fillRect(-pl + 2 * unit, -pw + 2 * unit, pl * 2, pw * 2);
          ctx.fillStyle = bw ? (k % 2 === 0 ? "#d6d6d6" : "#bdbdbd") : (k % 2 === 0 ? "#a9a397" : "#979185");
          ctx.strokeStyle = "#141414";
          ctx.lineWidth = Math.max(1.1, 1.4 * unit);
          ctx.fillRect(-pl, -pw, pl * 2, pw * 2);
          ctx.strokeRect(-pl, -pw, pl * 2, pw * 2);
          ctx.restore();
        }
      } else {
        // Slim curved log (v === 0) or forked Y-branch log (v === 1)
        const halfL = r * 1.45;
        const thick = Math.max(3.2, r * 0.42);
        const curveY = (rng() - 0.5) * r * 0.4;

        // Shadow
        ctx.strokeStyle = "rgba(0,0,0,0.22)";
        ctx.lineWidth = thick + 1.5 * unit;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-halfL + 2 * unit, 2.5 * unit);
        ctx.quadraticCurveTo(2 * unit, curveY + 2.5 * unit, halfL + 2 * unit, 2.5 * unit);
        ctx.stroke();

        // Bark outline + core fill
        ctx.strokeStyle = "#121212";
        ctx.lineWidth = thick + 2.2 * unit;
        ctx.beginPath();
        ctx.moveTo(-halfL, 0);
        ctx.quadraticCurveTo(0, curveY, halfL, 0);
        ctx.stroke();

        ctx.strokeStyle = bw ? "#c6c6c6" : "#a39e93";
        ctx.lineWidth = thick;
        ctx.beginPath();
        ctx.moveTo(-halfL, 0);
        ctx.quadraticCurveTo(0, curveY, halfL, 0);
        ctx.stroke();

        if (v === 1) {
          // Forked branch
          ctx.strokeStyle = "#121212";
          ctx.lineWidth = thick * 0.72 + 2 * unit;
          ctx.beginPath();
          ctx.moveTo(halfL * 0.1, curveY * 0.5);
          ctx.lineTo(halfL * 0.9, -r * 0.65);
          ctx.stroke();
          ctx.strokeStyle = bw ? "#c6c6c6" : "#a39e93";
          ctx.lineWidth = thick * 0.72;
          ctx.beginPath();
          ctx.moveTo(halfL * 0.1, curveY * 0.5);
          ctx.lineTo(halfL * 0.9, -r * 0.65);
          ctx.stroke();
        }

        // Bark grain lines + moss tufts + cut wood ring (Sheet 3)
        ctx.strokeStyle = "rgba(18,18,18,0.58)";
        ctx.lineWidth = Math.max(0.8, 1.0 * unit);
        for (const gy of [-0.18, 0.25]) {
          ctx.beginPath();
          ctx.moveTo(-halfL * 0.65, curveY * 0.4 + gy * thick);
          ctx.lineTo(halfL * 0.55, curveY * 0.4 + gy * thick);
          ctx.stroke();
        }
        if (!bw) {
          ctx.fillStyle = "#7d9b61";
          ctx.strokeStyle = "#161616";
          ctx.lineWidth = Math.max(0.75, 0.9 * unit);
          for (const mx of [-halfL * 0.2, halfL * 0.3]) {
            ctx.beginPath();
            ctx.arc(mx, curveY * 0.4 - thick * 0.28, thick * 0.28, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.fillStyle = bw ? "#ededed" : "#d9c4a3";
        ctx.strokeStyle = "#141414";
        ctx.beginPath();
        ctx.ellipse(-halfL, 0, thick * 0.25, thick * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "stairs") {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      if (prop.natural) {
        // Organic rough-hewn stone steps (no uniform stacked brick rectangles!)
        ctx.fillStyle = bw ? "#dedede" : "#d4d0c6";
        ctx.strokeStyle = "#141414";
        ctx.lineWidth = Math.max(1.0, 1.3 * unit);
        ctx.lineJoin = "round";
        for (let i = 0; i < 4; i++) {
          const t = i / 3;
          const sx = (i - 1.5) * 4.2 * unit;
          const hw = r * (0.72 - t * 0.22);
          const w = (3.4 + (rng() - 0.5) * 0.9) * unit;
          const oy = (rng() - 0.5) * 1.4 * unit;
          ctx.beginPath();
          ctx.moveTo(sx - w * 0.5, -hw + oy);
          ctx.lineTo(sx + w * 0.45, -hw * 0.92 + oy);
          ctx.lineTo(sx + w * 0.52, hw * 0.9 + oy);
          ctx.lineTo(sx - w * 0.48, hw + oy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        ctx.restore();
        return;
      }
      // Tapered parallel stair treads (wide at high/wall end, tapering to a point toward low end — exact sketch style!)
      const len = r * 1.9;
      const halfW = r * 0.92;
      const treads = 7;
      ctx.strokeStyle = "#111111";
      ctx.lineCap = "round";
      for (let i = 0; i < treads; i++) {
        const t = i / (treads - 1);
        const x = (t - 0.15) * len;
        const hw = halfW * (1 - t * 0.86);
        ctx.lineWidth = Math.max(1.2, (1.8 - t * 0.45) * unit);
        ctx.beginPath();
        ctx.moveTo(x, -hw);
        ctx.lineTo(x, hw);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "branch") {
      // 3 types of fallen branches / twigs (curved, forked, leafy)
      const v = prop.variant ?? 0;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.lineCap = "round";
      ctx.strokeStyle = "#181818";
      ctx.lineWidth = Math.max(1.1, 1.5 * unit);
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, 0);
      ctx.quadraticCurveTo(0, r * 0.35, r * 1.1, -r * 0.15);
      ctx.stroke();
      if (v >= 1) {
        ctx.lineWidth = Math.max(0.85, 1.1 * unit);
        ctx.beginPath();
        ctx.moveTo(0, r * 0.15);
        ctx.lineTo(r * 0.75, r * 0.65);
        ctx.stroke();
      }
      if (v === 2) {
        ctx.fillStyle = bw ? "#dcdcdc" : "#bcc2b6";
        ctx.beginPath();
        ctx.ellipse(r * 0.85, -r * 0.25, 2.8 * unit, 1.4 * unit, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "stone") {
      // 3 types of small ground stones (flat pebble, trio, sharp chipped rock) with subtle contact shadow
      const v = prop.variant ?? 0;
      const drawShadowEllipse = (cx, cy, rx, ry, rot) => {
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.beginPath();
        ctx.ellipse(cx + 1.5 * unit, cy + 2 * unit, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      };
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(0.9, 1.15 * unit);
      if (v === 1) {
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + 0.4;
          const ox = Math.cos(a) * r * 0.55;
          const oy = Math.sin(a) * r * 0.55;
          drawShadowEllipse(px + ox, py + oy, r * 0.42, r * 0.3, a);
          ctx.fillStyle = bw ? "#cccccc" : "#b8b5ad";
          ctx.beginPath();
          ctx.ellipse(px + ox, py + oy, r * 0.42, r * 0.3, a, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (v === 2) {
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.beginPath();
        ctx.moveTo(px - r * 0.8 + 1.5 * unit, py + r * 0.2 + 2 * unit);
        ctx.lineTo(px - r * 0.1 + 1.5 * unit, py - r * 0.7 + 2 * unit);
        ctx.lineTo(px + r * 0.8 + 1.5 * unit, py + r * 0.1 + 2 * unit);
        ctx.lineTo(px + r * 0.2 + 1.5 * unit, py + r * 0.65 + 2 * unit);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = bw ? "#cccccc" : "#b8b5ad";
        ctx.beginPath();
        ctx.moveTo(px - r * 0.8, py + r * 0.2);
        ctx.lineTo(px - r * 0.1, py - r * 0.7);
        ctx.lineTo(px + r * 0.8, py + r * 0.1);
        ctx.lineTo(px + r * 0.2, py + r * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const rot = rng() * Math.PI;
        drawShadowEllipse(px, py, r * 0.85, r * 0.58, rot);
        ctx.fillStyle = bw ? "#cccccc" : "#b8b5ad";
        ctx.beginPath();
        ctx.ellipse(px, py, r * 0.85, r * 0.58, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "minecart") {
      // Top-down mining cart with ore chunks on tracks
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const w = r * 1.65, h = r * 1.1;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(-w * 0.5 + 2 * unit, -h * 0.5 + 2.5 * unit, w, h);
      ctx.fillStyle = bw ? "#555555" : "#4a433d";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.1, 1.4 * unit);
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      // Ore chunks inside cart
      ctx.fillStyle = bw ? "#cfcfcf" : "#8f9499";
      for (const [ox, oy, or] of [[-0.2, -0.1, 0.24], [0.18, 0.12, 0.22], [0.05, -0.18, 0.18]]) {
        ctx.beginPath();
        ctx.arc(ox * w, oy * h, or * h, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "eggcluster") {
      // Cluster of 4 translucent monster eggs/cocoons
      for (const [ox, oy, er] of [[-0.35, -0.2, 0.42], [0.3, -0.25, 0.36], [-0.1, 0.32, 0.38], [0.35, 0.25, 0.3]]) {
        const ex = px + ox * r, ey = py + oy * r;
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.arc(ex + 1.5 * unit, ey + 1.8 * unit, r * er, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bw ? "#ececec" : "#d9dfc8";
        ctx.strokeStyle = "#181818";
        ctx.lineWidth = Math.max(0.85, 1.1 * unit);
        ctx.beginPath();
        ctx.arc(ex, ey, r * er, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "speleothem") {
      // Natural fluted cave column (fused stalagmite/stalactite) for tactical cover
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.beginPath();
      ctx.arc(px + 3 * unit, py + 3.5 * unit, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bw ? "#d4d4d4" : "#b8b4aa";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.3, 1.7 * unit);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (prop.ang || 0) + (i / 10) * Math.PI * 2;
        const rr = r * (i % 2 === 0 ? 1.02 : 0.82);
        const vx = px + Math.cos(a) * rr, vy = py + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(20,20,20,0.45)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "web") {
      // Delicate radial spiderweb threads
      ctx.strokeStyle = bw ? "rgba(60,60,60,0.7)" : "rgba(70,68,62,0.68)";
      ctx.lineWidth = Math.max(0.75, 0.95 * unit);
      const spokes = 7;
      for (let i = 0; i < spokes; i++) {
        const a = (prop.ang || 0) + (i / spokes) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
        ctx.stroke();
      }
      for (const ring of [0.38, 0.68, 0.95]) {
        ctx.beginPath();
        for (let i = 0; i <= spokes; i++) {
          const a = (prop.ang || 0) + (i / spokes) * Math.PI * 2;
          const wx = px + Math.cos(a) * r * ring, wy = py + Math.sin(a) * r * ring;
          if (i === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "giantbones") {
      // Large subterranean creature ribcage & skull fossil
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.strokeStyle = "#161616";
      ctx.lineWidth = Math.max(1.8, 2.3 * unit);
      ctx.lineCap = "round";
      // Spine
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, 0);
      ctx.lineTo(r * 0.75, 0);
      ctx.stroke();
      for (let i = -2; i <= 1; i++) {
        const rx = i * r * 0.34;
        ctx.beginPath();
        ctx.arc(rx, 0, r * 0.48, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
      }
      ctx.fillStyle = bw ? "#f2f2f2" : "#e8e2d4";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.0, 1.3 * unit);
      ctx.beginPath();
      ctx.ellipse(-r * 0.85, 0, r * 0.38, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "ropeaccess") {
      // Vertical access shaft with coiled rope & wooden ladder rungs
      ctx.fillStyle = "#1b1b1b";
      ctx.strokeStyle = "#48453f";
      ctx.lineWidth = Math.max(1.8, 2.4 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Ladder / rope rungs
      ctx.strokeStyle = bw ? "#e6e6e6" : "#c7b28e";
      ctx.lineWidth = Math.max(1.2, 1.6 * unit);
      ctx.beginPath();
      ctx.moveTo(px - r * 0.35, py - r * 0.75);
      ctx.lineTo(px - r * 0.35, py + r * 0.75);
      ctx.moveTo(px + r * 0.35, py - r * 0.75);
      ctx.lineTo(px + r * 0.35, py + r * 0.75);
      for (let ry = -0.45; ry <= 0.45; ry += 0.3) {
        ctx.moveTo(px - r * 0.35, py + r * ry);
        ctx.lineTo(px + r * 0.35, py + r * ry);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "altar") {
      ctx.fillStyle = "#ecebe7";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.4, 1.8 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      // 5-pointed star motif (Watabou shrine/ritual room)
      ctx.fillStyle = "#111111";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r * 0.45 : r * 0.18;
        const x = px + Math.cos(a) * rr;
        const y = py + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (prop.kind === "minecart") {
      // Top-down mining cart with ore chunks on tracks
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const w = r * 1.65, h = r * 1.1;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(-w * 0.5 + 2 * unit, -h * 0.5 + 2.5 * unit, w, h);
      ctx.fillStyle = bw ? "#555555" : "#4a433d";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.1, 1.4 * unit);
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      // Ore chunks inside cart
      ctx.fillStyle = bw ? "#cfcfcf" : "#8f9499";
      for (const [ox, oy, or] of [[-0.2, -0.1, 0.24], [0.18, 0.12, 0.22], [0.05, -0.18, 0.18]]) {
        ctx.beginPath();
        ctx.arc(ox * w, oy * h, or * h, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "eggcluster") {
      // Cluster of 4 translucent monster eggs/cocoons
      for (const [ox, oy, er] of [[-0.35, -0.2, 0.42], [0.3, -0.25, 0.36], [-0.1, 0.32, 0.38], [0.35, 0.25, 0.3]]) {
        const ex = px + ox * r, ey = py + oy * r;
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.arc(ex + 1.5 * unit, ey + 1.8 * unit, r * er, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bw ? "#ececec" : "#d9dfc8";
        ctx.strokeStyle = "#181818";
        ctx.lineWidth = Math.max(0.85, 1.1 * unit);
        ctx.beginPath();
        ctx.arc(ex, ey, r * er, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "speleothem") {
      // Natural fluted cave column (fused stalagmite/stalactite) for tactical cover
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.beginPath();
      ctx.arc(px + 3 * unit, py + 3.5 * unit, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bw ? "#d4d4d4" : "#b8b4aa";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.3, 1.7 * unit);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (prop.ang || 0) + (i / 10) * Math.PI * 2;
        const rr = r * (i % 2 === 0 ? 1.02 : 0.82);
        const vx = px + Math.cos(a) * rr, vy = py + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(20,20,20,0.45)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "web") {
      // Delicate radial spiderweb threads
      ctx.strokeStyle = bw ? "rgba(60,60,60,0.7)" : "rgba(70,68,62,0.68)";
      ctx.lineWidth = Math.max(0.75, 0.95 * unit);
      const spokes = 7;
      for (let i = 0; i < spokes; i++) {
        const a = (prop.ang || 0) + (i / spokes) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
        ctx.stroke();
      }
      for (const ring of [0.38, 0.68, 0.95]) {
        ctx.beginPath();
        for (let i = 0; i <= spokes; i++) {
          const a = (prop.ang || 0) + (i / spokes) * Math.PI * 2;
          const wx = px + Math.cos(a) * r * ring, wy = py + Math.sin(a) * r * ring;
          if (i === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "giantbones") {
      // Large subterranean creature ribcage & skull fossil
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.strokeStyle = "#161616";
      ctx.lineWidth = Math.max(1.8, 2.3 * unit);
      ctx.lineCap = "round";
      // Spine
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, 0);
      ctx.lineTo(r * 0.75, 0);
      ctx.stroke();
      for (let i = -2; i <= 1; i++) {
        const rx = i * r * 0.34;
        ctx.beginPath();
        ctx.arc(rx, 0, r * 0.48, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
      }
      ctx.fillStyle = bw ? "#f2f2f2" : "#e8e2d4";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.0, 1.3 * unit);
      ctx.beginPath();
      ctx.ellipse(-r * 0.85, 0, r * 0.38, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "ropeaccess") {
      // Vertical access shaft with coiled rope & wooden ladder rungs
      ctx.fillStyle = "#1b1b1b";
      ctx.strokeStyle = "#48453f";
      ctx.lineWidth = Math.max(1.8, 2.4 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Ladder / rope rungs
      ctx.strokeStyle = bw ? "#e6e6e6" : "#c7b28e";
      ctx.lineWidth = Math.max(1.2, 1.6 * unit);
      ctx.beginPath();
      ctx.moveTo(px - r * 0.35, py - r * 0.75);
      ctx.lineTo(px - r * 0.35, py + r * 0.75);
      ctx.moveTo(px + r * 0.35, py - r * 0.75);
      ctx.lineTo(px + r * 0.35, py + r * 0.75);
      for (let ry = -0.45; ry <= 0.45; ry += 0.3) {
        ctx.moveTo(px - r * 0.35, py + r * ry);
        ctx.lineTo(px + r * 0.35, py + r * ry);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "altar") {
      // Carved ancient stone altar / ritual dais with subtle rune lines
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const w = r * 1.65, h = r * 1.05;
      ctx.fillStyle = "rgba(0,0,0,0.24)";
      ctx.fillRect(-w * 0.5 + 2.2 * unit, -h * 0.5 + 2.5 * unit, w, h);
      ctx.fillStyle = bw ? "#dedede" : "#c7c2b7";
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(1.1, 1.4 * unit);
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeStyle = "rgba(20,20,20,0.5)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.strokeRect(-w * 0.34, -h * 0.32, w * 0.68, h * 0.64);
      ctx.beginPath();
      ctx.arc(0, 0, h * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "steppingstone") {
      // Flat wet river/underground stepping stone with subtle water ripple ring
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.25, r * 0.95, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = bw ? "#dedede" : "#c8c4ba";
      ctx.strokeStyle = "#161616";
      ctx.lineWidth = Math.max(1.0, 1.25 * unit);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "campfire") {
      // Stone ring + crossed charred logs + glowing ember center
      const stones = 7;
      for (let i = 0; i < stones; i++) {
        const a = (i / stones) * Math.PI * 2;
        const sx = px + Math.cos(a) * r * 0.72;
        const sy = py + Math.sin(a) * r * 0.72;
        ctx.fillStyle = bw ? "#cfcfcf" : "#b8b4aa";
        ctx.strokeStyle = "#151515";
        ctx.lineWidth = Math.max(0.85, 1.05 * unit);
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = "#261d17";
      ctx.lineWidth = Math.max(2.0, 2.6 * unit);
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI + 0.3;
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(a) * r * 0.45, py - Math.sin(a) * r * 0.45);
        ctx.lineTo(px + Math.cos(a) * r * 0.45, py + Math.sin(a) * r * 0.45);
        ctx.stroke();
      }
      ctx.fillStyle = bw ? "#888888" : "#d96a2b";
      ctx.beginPath();
      ctx.arc(px, py, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bw ? "#dddddd" : "#f5c451";
      ctx.beginPath();
      ctx.arc(px, py, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (prop.kind === "crates") {
      // Cluster of 2 wooden supply crates / barrel
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const drawCrate = (cx, cy, s, rot) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.fillRect(-s * 0.5 + 1.8 * unit, -s * 0.5 + 2 * unit, s, s);
        ctx.fillStyle = bw ? "#dedede" : "#c7b89e";
        ctx.strokeStyle = "#151515";
        ctx.lineWidth = Math.max(1.0, 1.2 * unit);
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ctx.strokeRect(-s * 0.5, -s * 0.5, s, s);
        ctx.beginPath();
        ctx.moveTo(-s * 0.5, -s * 0.5);
        ctx.lineTo(s * 0.5, s * 0.5);
        ctx.stroke();
        ctx.restore();
      };
      drawCrate(-r * 0.35, -r * 0.1, r * 0.9, 0.15);
      drawCrate(r * 0.45, r * 0.25, r * 0.72, -0.4);
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "bones") {
      // Scattered bones & small skull in lair
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.strokeStyle = "#151515";
      ctx.lineWidth = Math.max(1.6, 2.2 * unit);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.25);
      ctx.lineTo(r * 0.55, r * 0.35);
      ctx.moveTo(-r * 0.4, r * 0.5);
      ctx.lineTo(r * 0.45, -r * 0.4);
      ctx.stroke();
      ctx.strokeStyle = bw ? "#f5f5f5" : "#ebe6d8";
      ctx.lineWidth = Math.max(0.9, 1.2 * unit);
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.25);
      ctx.lineTo(r * 0.55, r * 0.35);
      ctx.moveTo(-r * 0.4, r * 0.5);
      ctx.lineTo(r * 0.45, -r * 0.4);
      ctx.stroke();
      ctx.fillStyle = bw ? "#f2f2f2" : "#e8e2d2";
      ctx.strokeStyle = "#151515";
      ctx.lineWidth = Math.max(0.9, 1.1 * unit);
      ctx.beginPath();
      ctx.arc(r * 0.15, -r * 0.05, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "mushroom") {
      // Subtle bioluminescent halo in color mode
      if (!bw) {
        const g = ctx.createRadialGradient(px, py, r * 0.1, px, py, r * 1.9);
        g.addColorStop(0, "rgba(165, 225, 145, 0.28)");
        g.addColorStop(1, "rgba(165, 225, 145, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subterranean mushroom cluster (3-5 organic caps with shadow & gill dots)
      const count = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rng() * 0.6;
        const dist = i === 0 ? 0 : r * (0.45 + rng() * 0.38);
        const mx = px + Math.cos(a) * dist;
        const my = py + Math.sin(a) * dist;
        const mr = r * (i === 0 ? 0.52 : 0.28 + rng() * 0.18);
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.arc(mx + 1.5 * unit, my + 2 * unit, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bw ? "#f2f2f2" : "#dfd4c2";
        ctx.strokeStyle = "#141414";
        ctx.lineWidth = Math.max(0.9, 1.15 * unit);
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Subtle radial cap line
        ctx.strokeStyle = "rgba(20,20,20,0.45)";
        ctx.lineWidth = Math.max(0.65, 0.85 * unit);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a) * mr * 0.72, my + Math.sin(a) * mr * 0.72);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "crystal") {
      // Subtle prismatic glow halo in color mode
      if (!bw) {
        const g = ctx.createRadialGradient(px, py, r * 0.1, px, py, r * 2.1);
        g.addColorStop(0, "rgba(120, 205, 245, 0.3)");
        g.addColorStop(1, "rgba(120, 205, 245, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cluster of 3-4 sharp prismatic crystal shards
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const shards = 3 + Math.floor(rng() * 2);
      for (let i = 0; i < shards; i++) {
        const a = (i / shards) * Math.PI * 2 + (rng() - 0.5) * 0.4;
        const len = r * (0.85 + rng() * 0.45);
        const w = r * 0.34;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.moveTo(2 * unit, -w * 0.5 + 2 * unit);
        ctx.lineTo(len + 2 * unit, 2 * unit);
        ctx.lineTo(2 * unit, w * 0.5 + 2 * unit);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = bw ? "#ffffff" : "#dce8ed";
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(1.0, 1.3 * unit);
        ctx.beginPath();
        ctx.moveTo(0, -w * 0.5);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, w * 0.5);
        ctx.lineTo(-w * 0.35, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Facet shadow
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, w * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "rubble") {
      // Cluster of small rounded OSR pebbles with double-ring & satellite dots
      const rr = r * 1.65;
      const count = 3 + Math.floor(rng() * 3);
      ctx.lineJoin = "round";
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const dist = (0.18 + rng() * 0.68) * rr;
        const cx = px + Math.cos(a) * dist;
        const cy = py + Math.sin(a) * dist;
        const sr = rr * (0.22 + rng() * 0.22);
        ctx.fillStyle = bw ? "#ffffff" : "#e5e1d7";
        ctx.strokeStyle = "#141414";
        ctx.lineWidth = Math.max(1.0, 1.3 * unit);
        ctx.beginPath();
        ctx.ellipse(cx, cy, sr, sr * (0.75 + rng() * 0.25), rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (sr > rr * 0.28) {
          ctx.strokeStyle = "rgba(20,20,20,0.6)";
          ctx.lineWidth = Math.max(0.7, 0.85 * unit);
          ctx.beginPath();
          ctx.arc(cx, cy, sr * 0.58, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "stalagmite") {
      // Faceted cave stalagmite spire with off-center ridge lines & shaded side (not a bullseye/eye!)
      const verts = 7;
      const basePts = [];
      for (let i = 0; i < verts; i++) {
        const a = (i / verts) * Math.PI * 2 + (rng() - 0.5) * 0.25;
        const rr = r * (0.72 + rng() * 0.4);
        basePts.push([px + Math.cos(a) * rr, py + Math.sin(a) * rr]);
      }
      const peakX = px + (rng() - 0.6) * r * 0.25;
      const peakY = py + (rng() - 0.6) * r * 0.25;

      ctx.fillStyle = "rgba(0,0,0,0.24)";
      ctx.beginPath();
      basePts.forEach(([x, y], i) => (i ? ctx.lineTo(x + 2.8 * unit, y + 3.2 * unit) : ctx.moveTo(x + 2.8 * unit, y + 3.2 * unit)));
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = bw ? "#cccccc" : "#b8b5ad";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.3, 1.7 * unit);
      ctx.lineJoin = "bevel";
      ctx.beginPath();
      basePts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shaded lower-right facets converging to peak
      ctx.fillStyle = bw ? "#9e9e9e" : "#8f8c84";
      for (let f = 0; f < 3; f++) {
        const p1 = basePts[f];
        const p2 = basePts[(f + 1) % verts];
        ctx.beginPath();
        ctx.moveTo(peakX, peakY);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.closePath();
        ctx.fill();
      }

      // Ridge lines from vertices to off-center spire tip
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(0.85, 1.05 * unit);
      for (let i = 0; i < verts; i += 2) {
        ctx.beginPath();
        ctx.moveTo(peakX, peakY);
        ctx.lineTo(basePts[i][0], basePts[i][1]);
        ctx.stroke();
      }
      ctx.fillStyle = "#161616";
      ctx.beginPath();
      ctx.arc(peakX, peakY, Math.max(1.3, 1.8 * unit), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (prop.kind === "pillar") {
      if (prop.round) {
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath();
        ctx.arc(px + 2 * unit, py + 2.5 * unit, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#181818";
        ctx.strokeStyle = "#0a0a0a";
        ctx.lineWidth = Math.max(1.2, 1.5 * unit);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = bw ? "#ffffff" : "#e8e4dc";
        ctx.lineWidth = Math.max(0.8, 1.0 * unit);
        ctx.beginPath();
        ctx.moveTo(px - r * 0.45, py - r * 0.45);
        ctx.lineTo(px + r * 0.45, py + r * 0.45);
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(px - r + 4 * unit, py - r + 4 * unit, r * 2, r * 2);
      if (rc) {
        rc.rectangle(px - r, py - r, r * 2, r * 2, {
          fill: "#1a1a1a",
          fillStyle: "hachure",
          hachureAngle: 45,
          hachureGap: Math.max(3, 4 * unit),
          stroke: "#0a0a0a",
          strokeWidth: Math.max(1.5, 2.0 * unit),
          roughness: 1.1
        });
      } else {
        ctx.fillStyle = "#1a1a1a";
        ctx.strokeStyle = "#0a0a0a";
        ctx.lineWidth = Math.max(1.5, 2.0 * unit);
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
        ctx.strokeRect(px - r, py - r, r * 2, r * 2);
      }
      ctx.restore();
      return;
    }

    if (prop.kind === "table" || prop.kind === "bookshelf" || prop.kind === "sarcophagus") {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const w = r * (prop.kind === "bookshelf" ? 2.2 : 2.1);
      const h = r * (prop.kind === "bookshelf" ? 0.85 : 1.15);
      ctx.fillStyle = bw ? "#e8e8e8" : (prop.kind === "sarcophagus" ? "#b7b2a6" : "#8b633c");
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.2, 1.5 * unit);
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      ctx.lineWidth = Math.max(0.8, 1.0 * unit);
      if (prop.kind === "sarcophagus") {
        ctx.strokeRect(-w * 0.34, -h * 0.28, w * 0.68, h * 0.56);
      } else if (prop.kind === "bookshelf") {
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(i * w * 0.16, -h * 0.45); ctx.lineTo(i * w * 0.16, h * 0.45); ctx.stroke();
        }
      } else {
        ctx.beginPath(); ctx.moveTo(-w * 0.42, 0); ctx.lineTo(w * 0.42, 0); ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "barrel") {
      ctx.fillStyle = bw ? "#e4e4e4" : "#9c7248";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.1, 1.4 * unit);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (prop.kind === "wagon") {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      const w = r * 2.1, h = r * 1.15;
      ctx.fillStyle = bw ? "#dedede" : "#966d46";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.2, 1.5 * unit);
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      ctx.beginPath();
      ctx.moveTo(w * 0.5, -h * 0.25); ctx.lineTo(w * 0.85, -h * 0.1);
      ctx.moveTo(w * 0.5, h * 0.25); ctx.lineTo(w * 0.85, h * 0.1);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "ruinwall") {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.fillStyle = bw ? "#d2d2d2" : "#b8b2a4";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = Math.max(1.2, 1.6 * unit);
      ctx.fillRect(-r * 1.2, -r * 0.32, r * 2.4, r * 0.64);
      ctx.strokeRect(-r * 1.2, -r * 0.32, r * 2.4, r * 0.64);
      ctx.fillRect(-r * 1.2, -r * 0.32, r * 0.64, r * 1.6);
      ctx.strokeRect(-r * 1.2, -r * 0.32, r * 0.64, r * 1.6);
      ctx.restore();
      ctx.restore();
      return;
    }

    if (prop.kind === "cavemouth") {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.ang || 0);
      ctx.fillStyle = "#111111";
      ctx.strokeStyle = "#3a352e";
      ctx.lineWidth = Math.max(1.4, 1.8 * unit);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.1, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 3 Boulder/Rock variants + 3 Shrub variants
    if (prop.kind === "boulder") {
      const bv = prop.variant ?? 0;
      const br = r * (bv === 2 ? 1.55 : 2.25);
      const traceSmoothLoop = (pts, ox = 0, oy = 0, scale = 1) => {
        const n = pts.length;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const p0 = pts[i];
          const p1 = pts[(i + 1) % n];
          const mx = ox + ((p0[0] + p1[0]) * 0.5) * scale;
          const my = oy + ((p0[1] + p1[1]) * 0.5) * scale;
          const vx = ox + p0[0] * scale;
          const vy = oy + p0[1] * scale;
          if (i === 0) {
            const pLast = pts[n - 1];
            ctx.moveTo(ox + ((pLast[0] + p0[0]) * 0.5) * scale, oy + ((pLast[1] + p0[1]) * 0.5) * scale);
          }
          ctx.quadraticCurveTo(vx, vy, mx, my);
        }
        ctx.closePath();
      };

      const rockFill = bw ? "#ffffff" : (biome === "deserto" ? "#d6b285" : "#eae6dc");

      if (bv === 2) {
        // Double-ringed rounded OSR boulder + tiny satellite pebbles
        const pts = [];
        const verts = 9;
        for (let v = 0; v < verts; v++) {
          const a = (v / verts) * Math.PI * 2 + (rng() - 0.5) * 0.22;
          const vr = br * (0.78 + rng() * 0.22);
          pts.push([Math.cos(a) * vr, Math.sin(a) * vr]);
        }
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        traceSmoothLoop(pts, px + 2.2 * unit, py + 2.6 * unit, 1);
        ctx.fill();

        ctx.fillStyle = rockFill;
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(1.5, 2.0 * unit);
        traceSmoothLoop(pts, px, py, 1);
        ctx.fill();
        ctx.stroke();

        // Inner concentric beveled/irregular stone ring
        ctx.strokeStyle = "rgba(18,18,18,0.72)";
        ctx.lineWidth = Math.max(0.85, 1.05 * unit);
        traceSmoothLoop(pts, px, py, 0.66);
        ctx.stroke();
      } else {
        // Organic lumpy OSR rock formation with sketchy double outline & stippled slope dots
        const pts = [];
        const verts = 16;
        const elong = bv === 1 ? 1.45 : 1.05;
        const rot = rng() * Math.PI;
        const ca = Math.cos(rot), sa = Math.sin(rot);
        for (let v = 0; v < verts; v++) {
          const a = (v / verts) * Math.PI * 2;
          const lobe = 0.72 + Math.sin(a * 4 + rot) * 0.14 + (rng() - 0.5) * 0.26;
          const lx = Math.cos(a) * br * lobe * elong;
          const ly = Math.sin(a) * br * lobe * (bv === 1 ? 0.72 : 0.95);
          pts.push([lx * ca - ly * sa, lx * sa + ly * ca]);
        }

        ctx.fillStyle = "rgba(0,0,0,0.18)";
        traceSmoothLoop(pts, px + 2.5 * unit, py + 3.0 * unit, 1);
        ctx.fill();

        ctx.fillStyle = rockFill;
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(1.5, 2.0 * unit);
        ctx.lineJoin = "round";
        traceSmoothLoop(pts, px, py, 1);
        ctx.fill();
        ctx.stroke();

        // Sketchy broken secondary contour hugging the rock rim
        ctx.save();
        traceSmoothLoop(pts, px, py, 1.06);
        ctx.strokeStyle = "rgba(18,18,18,0.62)";
        ctx.lineWidth = Math.max(0.8, 0.95 * unit);
        ctx.setLineDash([16 * unit, 7 * unit, 9 * unit, 6 * unit]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Stippled ink dots & tiny slope dashes inside the rock (bright crest in center)
        ctx.save();
        traceSmoothLoop(pts, px, py, 0.94);
        ctx.clip();
        ctx.fillStyle = "rgba(18,18,18,0.72)";
        const dotCount = Math.round(22 + br * 0.85);
        for (let d = 0; d < dotCount; d++) {
          const a = rng() * Math.PI * 2;
          const radFrac = 0.42 + rng() * 0.48;
          const dx = Math.cos(a) * br * radFrac * (bv === 1 ? 1.25 : 0.95);
          const dy = Math.sin(a) * br * radFrac * (bv === 1 ? 0.7 : 0.9);
          const rx = px + dx * ca - dy * sa;
          const ry = py + dx * sa + dy * ca;
          ctx.beginPath();
          ctx.arc(rx, ry, (0.85 + rng() * 0.75) * unit, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2-3 small rounded satellite pebbles beside the rock
      ctx.fillStyle = rockFill;
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = Math.max(0.85, 1.1 * unit);
      const chipCount = 2 + Math.floor(rng() * 2);
      for (let s = 0; s < chipCount; s++) {
        const sa = rng() * Math.PI * 2;
        const sd = br * (1.1 + rng() * 0.38);
        const cx = px + Math.cos(sa) * sd;
        const cy = py + Math.sin(sa) * sd;
        const sr = (1.8 + rng() * 2.3) * unit;
        ctx.beginPath();
        ctx.arc(cx, cy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 3 Shrub variants (0 & 1: fluffy scalloped 2MT/OSR bush, 2: thorny dry scrub)
    const sv = prop.variant ?? 0;
    if (sv === 2) {
      // Thorny dry scrub bush
      ctx.strokeStyle = "#161616";
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(1.1, 1.45 * unit);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + (rng() - 0.5) * 0.3;
        const len = r * (0.75 + rng() * 0.4);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    drawScallopedCanopy(ctx, px, py, r * (sv === 1 ? 1.08 : 0.92), unit, rng, bw, true);
    ctx.restore();
  }

  function drawDoors(ctx, doors, W, H, cellPx, unit, bw, secretOnly = false) {
    if (!doors?.length) return;
    ctx.save();
    for (const d of doors) {
      if (Boolean(d.secret) !== secretOnly) continue;
      const px = d.x * W;
      const py = d.y * H;
      if (d.secret) {
        ctx.save();
        ctx.fillStyle = bw ? "#ffffff" : "#f4f1ea";
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = Math.max(1.4, 1.8 * unit);
        ctx.setLineDash([4 * unit, 3 * unit]);
        const sz = cellPx * 0.56;
        ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
        ctx.strokeRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
        ctx.setLineDash([]);
        ctx.fillStyle = "#111111";
        ctx.font = `bold ${Math.round(cellPx * 0.38)}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("S", px, py + 1 * unit);
        ctx.restore();
        continue;
      }
      const span = d.double ? cellPx * 1.52 : cellPx * 1.15;
      const thick = cellPx * 0.24;
      const dw = d.horiz ? span : thick;
      const dh = d.horiz ? thick : span;

      if (d.portcullis) {
        ctx.strokeStyle = "#0a0a0a";
        ctx.lineWidth = Math.max(1.5, 2.0 * unit);
        ctx.beginPath();
        if (d.horiz) {
          ctx.moveTo(px - dw * 0.5, py); ctx.lineTo(px + dw * 0.5, py);
        } else {
          ctx.moveTo(px, py - dh * 0.5); ctx.lineTo(px, py + dh * 0.5);
        }
        ctx.stroke();
        const bars = 5;
        ctx.fillStyle = "#0a0a0a";
        for (let b = 0; b < bars; b++) {
          const t = (b + 0.5) / bars - 0.5;
          const bx = d.horiz ? px + t * dw : px;
          const by = d.horiz ? py : py + t * dh;
          ctx.beginPath();
          ctx.arc(bx, by, Math.max(1.6, 2.2 * unit), 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      ctx.fillStyle = bw ? "#ffffff" : "#f4f1ea";
      ctx.strokeStyle = "#0a0a0a";
      ctx.lineWidth = Math.max(1.8, 2.3 * unit);
      ctx.fillRect(px - dw * 0.5, py - dh * 0.5, dw, dh);
      ctx.strokeRect(px - dw * 0.5, py - dh * 0.5, dw, dh);
      if (d.double) {
        ctx.beginPath();
        if (d.horiz) { ctx.moveTo(px, py - dh * 0.5); ctx.lineTo(px, py + dh * 0.5); }
        else { ctx.moveTo(px - dw * 0.5, py); ctx.lineTo(px + dw * 0.5, py); }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function applyPaperInkGrain(ctx, W, H, rng, bw) {
    const grain = document.createElement("canvas");
    grain.width = 128;
    grain.height = 128;
    const gctx = grain.getContext("2d");
    const img = gctx.createImageData(128, 128);
    const d = img.data;
    const maxAlpha = bw ? 7 : 14;
    for (let i = 0; i < d.length; i += 4) {
      const v = rng() < 0.5 ? 0 : 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = Math.floor(rng() * maxAlpha);
    }
    gctx.putImageData(img, 0, 0);
    const pat = ctx.createPattern(grain, "repeat");
    if (pat) {
      ctx.save();
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (!bw) {
      // Subtle aged paper edge vignette so it feels printed, not flat HTML!
      ctx.save();
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.36, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(18,14,10,0.16)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  NS.InkProps = { drawScallopedCanopy, drawTree, drawProp, drawDoors, applyPaperInkGrain };
})(window);
