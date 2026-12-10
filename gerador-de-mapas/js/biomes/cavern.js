(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});
  const { createGrid, carveCircle, buildWindingPath, applyMultiTierRelief, cleanReliefGrid, applyWaterLayer, canPlacePropSafe, addRiverbankGravel } = NS.BiomesCommon;

  function generateCavern(opts) {
    let { cols, rows, seed, cavernRooms = "media", cavernSize = "media", cavernEntries = 1, cavernLayout = "ramificada", cavernWalls = "suave", cavernTheme = "comum", cavernChasm = "ponte", cavernBridgeStyle = "madeira", cavernSteps = true, cavernMinimal = false, cavernRiver = false, cavernLair = false, cavernMonsterLair = false, cavernMine = false, cavernRuin = false, cavernCollapsed = true, cavernSkylight = false, cavernProfile = "personalizado", obstacleDensity = 0.5, openSpace = 0.5, detailLevel = "padrao", reliefIntensity = 0.55, reliefLevels = 2, reliefType = "misto", waterIntensity = 0.2, waterType = "lago", rockDensity = 0.5 } = opts;
    if (cavernProfile === "natural") {
      cavernWalls = "sinuosa"; cavernChasm = "ponte"; cavernRiver = false;
    } else if (cavernProfile === "mina") {
      cavernMine = true; cavernCollapsed = true; cavernSteps = true;
    } else if (cavernProfile === "covil") {
      cavernLair = true; cavernMonsterLair = true;
    } else if (cavernProfile === "inundada") {
      cavernRiver = true; waterIntensity = Math.max(0.55, waterIntensity); cavernChasm = "nao";
    }
    if (detailLevel === "limpo") cavernMinimal = true;
    const rng = NS.createRng(seed);
    const gw = cols * 3;
    const gh = rows * 3;
    const solid = createGrid(gw, gh, 1);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);
    const chasm = createGrid(gw, gh, 0);
    const bridges = [];
    const skylights = [];
    const rockSteps = [];
    const mineTracks = [];
    const levelGrid = createGrid(gw, gh, 0);
    const isSinuous = cavernWalls === "sinuosa";
    const chasmMode = (cavernChasm === false || cavernChasm === "nao") ? "nao" : (cavernChasm === "sem_ponte" ? "sem_ponte" : "ponte");

    const sizeMult = (cavernSize === "pequena" ? 0.72 : cavernSize === "grande" ? 1.32 : 1.0) * (0.88 + openSpace * 0.26);
    const targetChambers = cavernRooms === "poucas" ? 4 : cavernRooms === "muitas" ? 11 : 7;

    const carveCraggyPocket = (cx, cy, rx, ry, seedOffset) => {
      const x0 = Math.max(2, Math.floor(cx - rx * 1.75));
      const x1 = Math.min(gw - 3, Math.ceil(cx + rx * 1.75));
      const y0 = Math.max(2, Math.floor(cy - ry * 1.75));
      const y1 = Math.min(gh - 3, Math.ceil(cy + ry * 1.75));
      const ang = (rng() - 0.5) * 1.5;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const ox = x - cx, oy = y - cy;
          const dx = (ox * ca - oy * sa) / rx;
          const dy = (ox * sa + oy * ca) / ry;
          const coarse = NS.fbm2D(x * (isSinuous ? 0.11 : 0.085), y * (isSinuous ? 0.11 : 0.085), seed + seedOffset, 3);
          const fine = NS.fbm2D(x * (isSinuous ? 0.34 : 0.26), y * (isSinuous ? 0.34 : 0.26), seed + seedOffset + 99, 2);
          const dist = Math.hypot(dx, dy);
          const thresh = isSinuous
            ? (0.50 + coarse * 0.58 + fine * 0.44 - Math.abs(Math.sin(Math.atan2(dy, dx) * 5 + seedOffset)) * 0.14)
            : (0.62 + coarse * 0.48 + fine * 0.24);
          if (dist < thresh) solid[y * gw + x] = 0;
        }
      }
    };

    const carveCraggyTunnel = (ax, ay, bx, by, baseRad, seedOffset) => {
      const dist = Math.hypot(bx - ax, by - ay);
      const bendAmp = isSinuous ? 0.68 : 0.45;
      const midX = (ax + bx) * 0.5 + (rng() - 0.5) * dist * bendAmp;
      const midY = (ay + by) * 0.5 + (rng() - 0.5) * dist * bendAmp;
      const steps = Math.max(12, Math.ceil(dist * 2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const u = 1 - t;
        const px = u * u * ax + 2 * u * t * midX + t * t * bx;
        const py = u * u * ay + 2 * u * t * midY + t * t * by;
        const n = NS.fbm2D(px * (isSinuous ? 0.29 : 0.22), py * (isSinuous ? 0.29 : 0.22), seed + seedOffset, 2);
        // Flared mouths at chamber junctions + natural tactical pinch (chokepoint) near middle
        const mouthFlare = (t < 0.2 ? (0.2 - t) * 3.2 : 0) + (t > 0.8 ? (t - 0.8) * 3.2 : 0);
        const chokepoint = Math.exp(-Math.pow((t - 0.5) / 0.18, 2)) * 0.35;
        const ribMod = t >= 0.42 && t <= 0.58 ? Math.sin(t * Math.PI * 8) * 0.22 : 0;
        const r = Math.max(0.95, baseRad + mouthFlare - chokepoint + ribMod + (n - 0.5) * (isSinuous ? 2.1 : 1.4));
        carveCircle(solid, gw, gh, px, py, r, 0);
      }
    };

    // Distinct separated cavern chambers across the map so "Muitas" truly creates more separate rooms!
    const chambers = [];
    const startCx = gw * (0.2 + rng() * 0.6);
    const startCy = gh * (0.2 + rng() * 0.6);
    chambers.push({ cx: startCx, cy: startCy, rx: (4.6 + rng() * 2.6) * sizeMult, ry: (4.2 + rng() * 2.4) * sizeMult, parent: -1 });

    for (let i = 1; i < targetChambers; i++) {
      let placed = false;
      for (let attempt = 0; attempt < 40 && !placed; attempt++) {
        const parentIdx = cavernLayout === "linear" ? i - 1 : (rng() < 0.5 ? i - 1 : Math.floor(rng() * i));
        const p = chambers[parentIdx];
        const ang = rng() * Math.PI * 2;
        const isBig = rng() < 0.32;
        const rx = (isBig ? 4.4 + rng() * 2.8 : 2.3 + rng() * 2.1) * sizeMult;
        const ry = (isBig ? 4.0 + rng() * 2.6 : 2.2 + rng() * 2.0) * sizeMult;
        const minStep = (Math.max(p.rx, p.ry) + Math.max(rx, ry)) * 1.15 + 2.5;
        const stepDist = minStep + rng() * 5.0;
        const cx = Math.max(gw * 0.11, Math.min(gw * 0.89, p.cx + Math.cos(ang) * stepDist));
        const cy = Math.max(gh * 0.11, Math.min(gh * 0.89, p.cy + Math.sin(ang) * stepDist));
        const tooClose = chambers.some((o) => Math.hypot(o.cx - cx, o.cy - cy) < (Math.max(o.rx, o.ry) + Math.max(rx, ry)) * 0.95);
        if (!tooClose) {
          chambers.push({ cx, cy, rx, ry, parent: parentIdx });
          placed = true;
        }
      }
      if (!placed) {
        const fallbackParent = cavernLayout === "linear" ? i - 1 : Math.floor(rng() * chambers.length);
        const p = chambers[fallbackParent];
        const ang = rng() * Math.PI * 2;
        const cx = Math.max(gw * 0.1, Math.min(gw * 0.9, p.cx + Math.cos(ang) * 9));
        const cy = Math.max(gh * 0.1, Math.min(gh * 0.9, p.cy + Math.sin(ang) * 9));
        chambers.push({ cx, cy, rx: 2.5 * sizeMult, ry: 2.5 * sizeMult, parent: fallbackParent });
      }
    }

    // Guarantee a spacious main/boss hall at the deepest chamber
    if (chambers.length >= 3) {
      const lastCh = chambers[chambers.length - 1];
      lastCh.rx = Math.max(lastCh.rx, 4.2 * sizeMult);
      lastCh.ry = Math.max(lastCh.ry, 3.8 * sizeMult);
    }

    chambers.forEach((ch, idx) => carveCraggyPocket(ch.cx, ch.cy, ch.rx, ch.ry, idx * 43));

    // Track and carve all tunnel edges (tree + loops) so every chamber is 100% connected
    const tunnelEdges = [];
    for (let i = 1; i < chambers.length; i++) {
      const ch = chambers[i];
      const p = chambers[ch.parent];
      carveCraggyTunnel(ch.cx, ch.cy, p.cx, p.cy, 1.35 + rng() * 0.7, i * 31);
      tunnelEdges.push([ch.parent, i]);
    }

    // Add 1-2 loop connections between nearby chambers in ramificada layout
    if (cavernLayout !== "linear") {
      let loops = 0;
      for (let i = 0; i < chambers.length && loops < 2; i++) {
        for (let j = i + 2; j < chambers.length && loops < 2; j++) {
          const d = Math.hypot(chambers[i].cx - chambers[j].cx, chambers[i].cy - chambers[j].cy);
          if (d < 16 && rng() < 0.45) {
            carveCraggyTunnel(chambers[i].cx, chambers[i].cy, chambers[j].cx, chambers[j].cy, 1.25, 300 + loops * 37);
            tunnelEdges.push([i, j]);
            loops++;
          }
        }
      }
      // 1-2 narrow flanking fissures connecting nearby wings as tactical shortcuts
      let fissures = 0;
      const hasEdge = (a, b) => tunnelEdges.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
      for (let i = 0; i < chambers.length && fissures < 2; i++) {
        for (let j = i + 2; j < chambers.length && fissures < 2; j++) {
          if (hasEdge(i, j)) continue;
          const d = Math.hypot(chambers[i].cx - chambers[j].cx, chambers[i].cy - chambers[j].cy);
          if (d >= 9 && d <= 22 && rng() < 0.38) {
            carveCraggyTunnel(chambers[i].cx, chambers[i].cy, chambers[j].cx, chambers[j].cy, 0.85, 450 + fissures * 41);
            tunnelEdges.push([i, j]);
            fissures++;
          }
        }
      }
    }

    // Carve 0, 1, or 2 winding entrance passages to nearest map edges + record Watabou-style entry arrows
    const entries = [];
    const entryCount = Math.max(0, Math.min(2, Number(cavernEntries ?? 1)));
    const edgeTargets = [
      (ch) => [ch.cx, 1, Math.PI / 2],
      (ch) => [gw - 2, ch.cy, Math.PI],
      (ch) => [ch.cx, gh - 2, -Math.PI / 2],
      (ch) => [1, ch.cy, 0]
    ];
    if (entryCount >= 1) {
      const e1 = Math.floor(rng() * 4);
      const ch1 = chambers[0];
      const [ex1, ey1, eang1] = edgeTargets[e1](ch1);
      carveCraggyTunnel(ex1, ey1, ch1.cx, ch1.cy, 1.35 * Math.max(0.85, Math.min(1.2, sizeMult)), 601);
      carveCircle(solid, gw, gh, ex1, ey1, 2.5 * Math.max(0.85, sizeMult), 0); // Natural funnel mouth
      entries.push({ x: ex1 / gw, y: ey1 / gh, ang: eang1 });
      if (entryCount >= 2) {
        const e2 = (e1 + 2) % 4;
        const ch2 = chambers[chambers.length - 1];
        const [ex2, ey2, eang2] = edgeTargets[e2](ch2);
        carveCraggyTunnel(ex2, ey2, ch2.cx, ch2.cy, 1.25 * Math.max(0.85, Math.min(1.2, sizeMult)), 701);
        carveCircle(solid, gw, gh, ex2, ey2, 2.4 * Math.max(0.85, sizeMult), 0);
        entries.push({ x: ex2 / gw, y: ey2 / gh, ang: eang2 });
      }
    }

    // 1-2 tapering dead-end crevices branching off chambers (great for ambushes/treasure alcoves!)
    const creviceCount = cavernRooms === "poucas" ? 1 : 2;
    for (let c = 0; c < creviceCount; c++) {
      const ch = chambers[Math.floor(rng() * chambers.length)];
      const a = rng() * Math.PI * 2;
      const len = (5 + rng() * 5) * Math.max(0.85, sizeMult);
      const ex = Math.max(3, Math.min(gw - 4, ch.cx + Math.cos(a) * len));
      const ey = Math.max(3, Math.min(gh - 4, ch.cy + Math.sin(a) * len));
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = ch.cx + (ex - ch.cx) * t + (rng() - 0.5) * 0.7;
        const py = ch.cy + (ey - ch.cy) * t + (rng() - 0.5) * 0.7;
        const rad = (1.6 - t * 0.85) * Math.max(0.85, Math.min(1.15, sizeMult));
        carveCircle(solid, gw, gh, px, py, rad, 0);
      }
    }

    // Choose chasm chamber early so we don't place a rock island right in the middle of the chasm/bridge
    let chasmChamber = null;
    if (chasmMode !== "nao" && chambers.length > 0) {
      chasmChamber = chambers.reduce((best, ch) => (ch.rx * ch.ry > best.rx * best.ry ? ch : best), chambers[0]);
      if (chasmChamber.rx < 3.2 || chasmChamber.ry < 3.2) chasmChamber = null;
    }

    // Preserve a craggy rock island inside large chambers (skip chasmChamber so bridge stays clear)
    for (const ch of chambers) {
      if (ch !== chasmChamber && ch.rx > 6.2 && ch.ry > 5.6 && rng() < 0.55) {
        const px = ch.cx + (rng() - 0.5) * 2.0;
        const py = ch.cy + (rng() - 0.5) * 1.8;
        for (let y = Math.floor(py - 2.6); y <= Math.ceil(py + 2.6); y++) {
          for (let x = Math.floor(px - 2.6); x <= Math.ceil(px + 2.6); x++) {
            if (x > 3 && x < gw - 4 && y > 3 && y < gh - 4) {
              const n = NS.fbm2D(x * 0.25, y * 0.25, seed + 505, 2);
              if (Math.hypot(x - px, y - py) < 1.25 + n * 1.0) solid[y * gw + x] = 1;
            }
          }
        }
      }
    }

    // Apply relief ONLY inside wide cavern chambers (never inside narrow corridors!)
    // 1. Descending cavern levels (1 -> 2 -> 3) separated cleanly by wall-to-wall rockSteps across passages
    if (cavernSteps && reliefIntensity > 0.1 && chambers.length > 1) {
      // Compute chamber graph depth from chambers[0]
      const chDepth = new Int32Array(chambers.length).fill(-1);
      const adj = chambers.map(() => []);
      for (const [a, b] of tunnelEdges) {
        adj[a].push(b);
        adj[b].push(a);
      }
      chDepth[0] = 0;
      const q = [0];
      let maxD = 0;
      for (let h = 0; h < q.length; h++) {
        const u = q[h];
        if (chDepth[u] > maxD) maxD = chDepth[u];
        for (const v of adj[u]) {
          if (chDepth[v] === -1) {
            chDepth[v] = chDepth[u] + 1;
            q.push(v);
          }
        }
      }
      const numLevels = Math.max(2, Math.min(3, Math.round(reliefLevels || 2) + 1));
      const chTier = chambers.map((_, idx) => {
        const d = Math.max(0, chDepth[idx]);
        const frac = d / Math.max(1, maxD + 0.5);
        return (numLevels - 1) - Math.min(numLevels - 1, Math.floor(frac * numLevels));
      });

      // Helper: check if a barrier line across (ax,ay)->(bx,by) truly separates chamber a from chamber b on the carved solid grid
      const isGridCut = (aCh, bCh, ax, ay, bx, by) => {
        const block = new Uint8Array(gw * gh);
        const steps = Math.max(10, Math.ceil(Math.hypot(bx - ax, by - ay) * 3));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const rx = Math.round(ax + (bx - ax) * t), ry = Math.round(ay + (by - ay) * t);
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const gx = rx + ox, gy = ry + oy;
              if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) block[gy * gw + gx] = 1;
            }
          }
        }
        const sx = Math.max(1, Math.min(gw - 2, Math.round(aCh.cx)));
        const sy = Math.max(1, Math.min(gh - 2, Math.round(aCh.cy)));
        const tx = Math.max(1, Math.min(gw - 2, Math.round(bCh.cx)));
        const ty = Math.max(1, Math.min(gh - 2, Math.round(bCh.cy)));
        if (solid[sy * gw + sx] === 1 || solid[ty * gw + tx] === 1 || block[sy * gw + sx] || block[ty * gw + tx]) return false;
        const vis = new Uint8Array(gw * gh);
        const fq = [sx, sy];
        vis[sy * gw + sx] = 1;
        for (let h = 0; h < fq.length; h += 2) {
          const cx = fq[h], cy = fq[h + 1];
          if (cx === tx && cy === ty) return false; // Bypass exists!
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy;
            const ni = ny * gw + nx;
            if (nx >= 1 && nx < gw - 1 && ny >= 1 && ny < gh - 1 && solid[ni] === 0 && !block[ni] && !vis[ni]) {
              vis[ni] = 1;
              fq.push(nx, ny);
            }
          }
        }
        return true;
      };

      // Place at most 2 rockSteps only on true cut-passages between major sections (no loops, pillars, or tiny dead-ends)
      const placedTiers = new Set();
      for (let eIdx = 0; eIdx < tunnelEdges.length && rockSteps.length < 2; eIdx++) {
        const [a, b] = tunnelEdges[eIdx];
        if (chTier[a] === chTier[b]) continue;
        const tierKey = `${Math.min(chTier[a], chTier[b])}-${Math.max(chTier[a], chTier[b])}`;
        if (placedTiers.has(tierKey)) continue;
        // Ensure b leads to at least 2 chambers (skip single dead-end rooms)
        if (adj[b].length < 2 && adj[a].length < 2) continue;
        const p = chambers[a], ch = chambers[b];
        const dist = Math.hypot(ch.cx - p.cx, ch.cy - p.cy);
        if (dist < 3) continue;
        const ux = (ch.cx - p.cx) / dist, uy = (ch.cy - p.cy) / dist;
        const perpX = -uy, perpY = ux;
        let bestStep = null;
        for (let s = 3; s <= 9; s++) {
          const t = s / 12;
          const mx = p.cx + (ch.cx - p.cx) * t;
          const my = p.cy + (ch.cy - p.cy) * t;
          const mgx = Math.round(mx), mgy = Math.round(my);
          if (mgx < 2 || mgx >= gw - 2 || mgy < 2 || mgy >= gh - 2 || solid[mgy * gw + mgx] === 1) continue;
          let w1 = 0, w2 = 0;
          for (let k = 1; k <= 6; k++) {
            const wx = Math.round(mx - perpX * k), wy = Math.round(my - perpY * k);
            if (wx < 1 || wx >= gw - 1 || wy < 1 || wy >= gh - 1 || solid[wy * gw + wx] === 1) { w1 = k; break; }
          }
          for (let k = 1; k <= 6; k++) {
            const wx = Math.round(mx + perpX * k), wy = Math.round(my + perpY * k);
            if (wx < 1 || wx >= gw - 1 || wy < 1 || wy >= gh - 1 || solid[wy * gw + wx] === 1) { w2 = k; break; }
          }
          if (w1 >= 1 && w2 >= 1 && w1 + w2 >= 3 && w1 + w2 <= 6 && (!bestStep || w1 + w2 < bestStep.span)) {
            bestStep = { mx, my, w1, w2, span: w1 + w2 };
          }
        }
        if (bestStep) {
          const dirSign = chTier[a] > chTier[b] ? 1 : -1;
          const endAx = Math.round(bestStep.mx - perpX * bestStep.w1);
          const endAy = Math.round(bestStep.my - perpY * bestStep.w1);
          const endBx = Math.round(bestStep.mx + perpX * bestStep.w2);
          const endBy = Math.round(bestStep.my + perpY * bestStep.w2);
          const hitsWallA = endAx >= 0 && endAx < gw && endAy >= 0 && endAy < gh && solid[endAy * gw + endAx] === 1;
          const hitsWallB = endBx >= 0 && endBx < gw && endBy >= 0 && endBy < gh && solid[endBy * gw + endBx] === 1;
          if (!hitsWallA || !hitsWallB) continue;
          if (!isGridCut(p, ch, endAx, endAy, endBx, endBy)) continue;
          placedTiers.add(tierKey);
          rockSteps.push({
            ax: (endAx + (endAx - bestStep.mx) * 0.15) / gw,
            ay: (endAy + (endAy - bestStep.my) * 0.15) / gh,
            bx: (endBx + (endBx - bestStep.mx) * 0.15) / gw,
            by: (endBy + (endBy - bestStep.my) * 0.15) / gh,
            dirX: ux * dirSign, dirY: uy * dirSign,
            count: 3 + (eIdx % 2)
          });
        }
      }
    }

    // 2. Keep elevation plateaus/pits inside chambers (3x3 clearance keeps them off walls/entrances/steps while preserving rich hills & pits!)
    const wideFloor = createGrid(gw, gh, 1);
    for (let y = 2; y < gh - 2; y++) {
      for (let x = 2; x < gw - 2; x++) {
        let allOpen = true;
        for (let oy = -1; oy <= 1 && allOpen; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (solid[(y + oy) * gw + (x + ox)] === 1) { allOpen = false; break; }
          }
        }
        if (allOpen) {
          const nearEntry = entries.some((e) => Math.hypot(x / gw - e.x, y / gh - e.y) < 0.09);
          const nearStep = rockSteps.some((st) => Math.hypot(x / gw - (st.ax + st.bx) * 0.5, y / gh - (st.ay + st.by) * 0.5) < 0.06);
          if (!nearEntry && !nearStep) wideFloor[y * gw + x] = 0;
        }
      }
    }
    applyMultiTierRelief(elevation, wideFloor, gw, gh, seed + 120, reliefIntensity, reliefLevels, 0.045, reliefType, opts.hillIntensity, opts.pitIntensity);
    applyWaterLayer(water, elevation, solid, gw, gh, seed + 77, waterIntensity * 0.85, 0.05, opts, null, null, opts.riverContinuous !== false, marsh);

    // Cavern item 6: prune tiny 1-2 cell micro-puddles and add 1 natural stone islet inside large underground lakes
    {
      const wVis = new Uint8Array(gw * gh);
      const bigLakes = [];
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const idx = y * gw + x;
          if (water[idx] !== 1 || wVis[idx]) continue;
          const comp = [idx];
          wVis[idx] = 1;
          let sx = 0, sy = 0;
          for (let h = 0; h < comp.length; h++) {
            const c = comp[h], cx = c % gw, cy = Math.floor(c / gw);
            sx += cx; sy += cy;
            for (const nb of [c - 1, c + 1, c - gw, c + gw]) {
              if (nb >= 0 && nb < gw * gh && water[nb] === 1 && !wVis[nb]) { wVis[nb] = 1; comp.push(nb); }
            }
          }
          if (comp.length <= 2) {
            for (const c of comp) water[c] = 0;
          } else if (comp.length >= 28) {
            bigLakes.push({ cx: sx / comp.length, cy: sy / comp.length });
          }
        }
      }
      if (bigLakes.length) {
        const lk = bigLakes[0];
        const ix = Math.round(lk.cx), iy = Math.round(lk.cy);
        if (ix >= 3 && ix < gw - 3 && iy >= 3 && iy < gh - 3 && solid[iy * gw + ix] === 0 && water[iy * gw + ix] === 1) {
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              if (Math.abs(ox) + Math.abs(oy) <= 1 && solid[(iy + oy) * gw + (ix + ox)] === 0) {
                water[(iy + oy) * gw + (ix + ox)] = 0;
                elevation[(iy + oy) * gw + (ix + ox)] = 0;
              }
            }
          }
        }
      }
    }

    // Cavern item 5: carve 1-2 natural irregular rock pillars inside spacious non-chasm chambers
    let rockPillars = 0;
    for (let i = 1; i < chambers.length && rockPillars < 2; i++) {
      const ch = chambers[i];
      if (ch === chasmChamber || ch.rx < 4.0 || ch.ry < 3.8) continue;
      const px = Math.round(ch.cx + (rng() - 0.5) * 2.0);
      const py = Math.round(ch.cy + (rng() - 0.5) * 1.8);
      if (px < 4 || px >= gw - 4 || py < 4 || py >= gh - 4) continue;
      let clear = true;
      for (let oy = -3; oy <= 3 && clear; oy++) {
        for (let ox = -3; ox <= 3; ox++) {
          const idx = (py + oy) * gw + (px + ox);
          if (solid[idx] === 1 || water[idx] === 1) { clear = false; break; }
        }
      }
      if (!clear) continue;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (Math.abs(ox) + Math.abs(oy) <= 1 || rng() < 0.45) {
            solid[(py + oy) * gw + (px + ox)] = 1;
            elevation[(py + oy) * gw + (px + ox)] = 0;
          }
        }
      }
      rockPillars++;
    }

    // Cavern item 4: horseshoe chamber wrapping around a natural rock spur jutting from a wall
    for (let i = 1; i < chambers.length; i++) {
      const ch = chambers[i];
      if (ch === chasmChamber || ch.rx < 4.0 || ch.ry < 3.8) continue;
      const sAng = rng() * Math.PI * 2;
      const sx = Math.round(ch.cx + Math.cos(sAng) * ch.rx * 0.65);
      const sy = Math.round(ch.cy + Math.sin(sAng) * ch.ry * 0.65);
      if (sx < 3 || sx >= gw - 3 || sy < 3 || sy >= gh - 3) continue;
      let nearW = false;
      for (let oy = -2; oy <= 2 && !nearW; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          if (water[(sy + oy) * gw + (sx + ox)] === 1) { nearW = true; break; }
        }
      }
      if (nearW) continue;
      for (let d = 0; d <= 2; d++) {
        const px = Math.round(sx - Math.cos(sAng) * d * 0.8);
        const py = Math.round(sy - Math.sin(sAng) * d * 0.8);
        if (Math.hypot(px - ch.cx, py - ch.cy) < 1.6) break;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const gx = px + ox, gy = py + oy;
            if (gx >= 2 && gx < gw - 2 && gy >= 2 && gy < gh - 2 && Math.hypot(gx - ch.cx, gy - ch.cy) >= 1.8 && (Math.abs(ox) + Math.abs(oy) <= 1 || rng() < 0.4)) {
              solid[gy * gw + gx] = 1;
              elevation[gy * gw + gx] = 0;
            }
          }
        }
      }
      break;
    }

    // Guarantee 100% single-component connectivity of carved cavern floor via BFS
    {
      const startX = Math.max(1, Math.min(gw - 2, Math.round(chambers[0].cx)));
      const startY = Math.max(1, Math.min(gh - 2, Math.round(chambers[0].cy)));
      const startIdx = startY * gw + startX;
      if (solid[startIdx] === 0) {
        for (let guard = 0; guard < 10; guard++) {
          const vis = new Uint8Array(gw * gh);
          const q = [startIdx];
          vis[startIdx] = 1;
          for (let h = 0; h < q.length; h++) {
            const c = q[h], x = c % gw, y = Math.floor(c / gw);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = x + dx, ny = y + dy, nk = ny * gw + nx;
              if (nx >= 0 && nx < gw && ny >= 0 && ny < gh && !vis[nk] && solid[nk] === 0) {
                vis[nk] = 1; q.push(nk);
              }
            }
          }
          let discX = -1, discY = -1;
          for (let k = 0; k < gw * gh; k++) {
            if (solid[k] === 0 && !vis[k]) { discX = k % gw; discY = Math.floor(k / gw); break; }
          }
          if (discX < 0) break;
          let bestX = startX, bestY = startY, bestD = Infinity;
          for (let k = 0; k < gw * gh; k++) {
            if (!vis[k]) continue;
            const gx = k % gw, gy = Math.floor(k / gw);
            const d = Math.abs(gx - discX) + Math.abs(gy - discY);
            if (d < bestD) { bestD = d; bestX = gx; bestY = gy; }
          }
          const steps = Math.max(12, Math.ceil(Math.hypot(bestX - discX, bestY - discY) * 1.5));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            carveCircle(solid, gw, gh, discX + (bestX - discX) * t, discY + (bestY - discY) * t, 1.4, 0);
          }
        }
      }
    }

    const hasNeighborVal = (grid, gx, gy, val, rad = 1) => {
      for (let oy = -rad; oy <= rad; oy++) {
        for (let ox = -rad; ox <= rad; ox++) {
          const sx = gx + ox, sy = gy + oy;
          if (sx < 0 || sx >= gw || sy < 0 || sy >= gh || grid[sy * gw + sx] === val) return true;
        }
      }
      return false;
    };

    // Optional Deep Chasm cutting wall-to-wall across a chamber so the bridge is genuinely needed
    if (chasmChamber) {
      let bestChasm = null;
      const candChambers = [chasmChamber, ...chambers.filter((c) => c !== chasmChamber && c.rx >= 3.0 && c.ry >= 3.0)];
      for (const ch of candChambers) {
        if (bestChasm) break;
        const startA = rng() * Math.PI;
        for (let k = 0; k < 8; k++) {
          const ang = startA + (k * Math.PI) / 8;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          let d1 = 0, d2 = 0;
          for (let d = 1; d <= 10; d++) {
            const x = Math.round(ch.cx - ca * d), y = Math.round(ch.cy - sa * d);
            if (x < 1 || x >= gw - 1 || y < 1 || y >= gh - 1 || solid[y * gw + x] === 1) { d1 = d; break; }
          }
          for (let d = 1; d <= 10; d++) {
            const x = Math.round(ch.cx + ca * d), y = Math.round(ch.cy + sa * d);
            if (x < 1 || x >= gw - 1 || y < 1 || y >= gh - 1 || solid[y * gw + x] === 1) { d2 = d; break; }
          }
          if (d1 >= 2 && d2 >= 2 && d1 + d2 >= 5 && d1 + d2 <= 16) {
            const ba = ang + Math.PI / 2;
            const lx1 = Math.round(ch.cx - Math.cos(ba) * 2.4), ly1 = Math.round(ch.cy - Math.sin(ba) * 2.4);
            const lx2 = Math.round(ch.cx + Math.cos(ba) * 2.4), ly2 = Math.round(ch.cy + Math.sin(ba) * 2.4);
            if (!hasNeighborVal(solid, lx1, ly1, 1, 1) && !hasNeighborVal(solid, lx2, ly2, 1, 1)) {
              bestChasm = { ch, ang, d1, d2 };
              break;
            }
          }
        }
      }

      if (bestChasm) {
        const { ch, ang, d1, d2 } = bestChasm;
        const ax = ch.cx - Math.cos(ang) * (d1 + 1.2);
        const ay = ch.cy - Math.sin(ang) * (d1 + 1.2);
        const bx = ch.cx + Math.cos(ang) * (d2 + 1.2);
        const by = ch.cy + Math.sin(ang) * (d2 + 1.2);
        const totalLen = Math.hypot(bx - ax, by - ay);
        const steps = Math.max(14, Math.ceil(totalLen * 3));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const midBend = Math.sin(t * Math.PI);
          const px = ax + (bx - ax) * t + (NS.fbm2D(t * 3.1, seed + 501, 2) - 0.5) * 1.1 * midBend;
          const py = ay + (by - ay) * t + (NS.fbm2D(seed + 509, t * 3.1, 2) - 0.5) * 1.1 * midBend;
          const ledgeMod = Math.sin(t * Math.PI * 3.0 + seed) * 0.25;
          const rad = Math.max(0.8, 1.0 + ledgeMod + NS.fbm2D(px * 0.25, py * 0.25, seed + 521, 2) * 0.55);
          const x0 = Math.max(1, Math.floor(px - rad));
          const x1 = Math.min(gw - 2, Math.ceil(px + rad));
          const y0 = Math.max(1, Math.floor(py - rad));
          const y1 = Math.min(gh - 2, Math.ceil(py + rad));
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              if (Math.hypot(x - px, y - py) <= rad) {
                chasm[y * gw + x] = 1;
                elevation[y * gw + x] = 0;
                water[y * gw + x] = 0;
                marsh[y * gw + x] = 0;
              }
            }
          }
        }
        // Optional small Y-fork chasm fissure
        if (rng() < 0.48) {
          const fAng = ang + (rng() < 0.5 ? 0.72 : -0.72);
          for (let s = 1; s <= 6; s++) {
            const fx = ch.cx + Math.cos(fAng) * s * 0.85;
            const fy = ch.cy + Math.sin(fAng) * s * 0.85;
            const fr = Math.max(0.7, 1.1 - s * 0.08);
            for (let y = Math.max(1, Math.floor(fy - fr)); y <= Math.min(gh - 2, Math.ceil(fy + fr)); y++) {
              for (let x = Math.max(1, Math.floor(fx - fr)); x <= Math.min(gw - 2, Math.ceil(fx + fr)); x++) {
                if (Math.hypot(x - fx, y - fy) <= fr) {
                  chasm[y * gw + x] = 1; elevation[y * gw + x] = 0; water[y * gw + x] = 0; marsh[y * gw + x] = 0;
                }
              }
            }
          }
        }
        // Clear water & elevation around chasm and bridge landing so neither clips the bridge
        const brX = ch.cx, brY = ch.cy;
        for (let y = 2; y < gh - 2; y++) {
          for (let x = 2; x < gw - 2; x++) {
            const nearChasm = chasm[y * gw + x] === 0 && hasNeighborVal(chasm, x, y, 1, 1);
            const nearBridgeArea = Math.hypot(x - brX, y - brY) <= 3.4;
            if (nearChasm || nearBridgeArea) {
              water[y * gw + x] = 0;
              if (elevation[y * gw + x] > 0) elevation[y * gw + x] = 0;
            }
          }
        }
        if (chasmMode === "ponte") {
          const bStyle = cavernBridgeStyle === "pedra" ? "stone" : (cavernBridgeStyle === "corda" ? "rope" : "wood");
          const bAng = ang + Math.PI / 2;
          bridges.push({ x: ch.cx / gw, y: ch.cy / gh, ang: bAng, lenCells: 1.7, style: bStyle });
          // Anchor both bridge abutments onto dry solid ground
          for (const side of [-1, 1]) {
            const ax = Math.round(ch.cx + Math.cos(bAng) * side * 2.5);
            const ay = Math.round(ch.cy + Math.sin(bAng) * side * 2.5);
            if (ax >= 1 && ax < gw - 1 && ay >= 1 && ay < gh - 1) {
              solid[ay * gw + ax] = 0; chasm[ay * gw + ax] = 0; water[ay * gw + ax] = 0;
            }
          }
        }
      }
    }

    // Flooded grotto with a small dry central island when water is present
    let floodChamber = null;
    if (waterIntensity > 0.18 && chambers.length > 1) {
      floodChamber = chambers.find((ch) => ch !== chasmChamber && ch.rx >= 3.4 && ch.ry >= 3.2);
      if (floodChamber) {
        const x0 = Math.max(2, Math.floor(floodChamber.cx - floodChamber.rx * 0.9));
        const x1 = Math.min(gw - 3, Math.ceil(floodChamber.cx + floodChamber.rx * 0.9));
        const y0 = Math.max(2, Math.floor(floodChamber.cy - floodChamber.ry * 0.9));
        const y1 = Math.min(gh - 3, Math.ceil(floodChamber.cy + floodChamber.ry * 0.9));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (solid[y * gw + x] === 1 || chasm[y * gw + x] === 1) continue;
            const d = Math.hypot((x - floodChamber.cx) / floodChamber.rx, (y - floodChamber.cy) / floodChamber.ry);
            const cDist = Math.hypot(x - floodChamber.cx, y - floodChamber.cy);
            if (d < 0.76 && cDist > 1.85 && !hasNeighborVal(solid, x, y, 1, 1)) {
              water[y * gw + x] = 1;
              elevation[y * gw + x] = 0;
            } else if (cDist <= 1.85) {
              water[y * gw + x] = 0;
              marsh[y * gw + x] = 0;
            }
          }
        }
      }
    }

    // Optional continuous underground river emerging from a rock wall spring and draining into a sinkhole/lake
    if (cavernRiver && chambers.length >= 2) {
      const riverCh = chambers.filter((c) => c !== chasmChamber).slice(0, 3);
      if (riverCh.length >= 2) {
        const springCh = riverCh[0];
        const dirToNext = Math.atan2(riverCh[1].cy - springCh.cy, riverCh[1].cx - springCh.cx);
        const backAng = dirToNext + Math.PI;
        let sx = springCh.cx, sy = springCh.cy;
        for (let d = 1; d <= 12; d++) {
          const nx = Math.round(springCh.cx + Math.cos(backAng) * d);
          const ny = Math.round(springCh.cy + Math.sin(backAng) * d);
          if (nx < 2 || nx >= gw - 2 || ny < 2 || ny >= gh - 2 || solid[ny * gw + nx] === 1) {
            sx = nx; sy = ny; break;
          }
        }
        const riverNodes = [{ cx: sx, cy: sy }, ...riverCh];
        if (chasmChamber) riverNodes.push({ cx: chasmChamber.cx, cy: chasmChamber.cy });
        let bridgePlaced = false;
        for (let rIdx = 0; rIdx < riverNodes.length - 1; rIdx++) {
          const a = riverNodes[rIdx], b = riverNodes[rIdx + 1];
          const midX = (a.cx + b.cx) * 0.5 + (rng() - 0.5) * 4;
          const midY = (a.cy + b.cy) * 0.5 + (rng() - 0.5) * 4;
          const steps = 22;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps, u = 1 - t;
            const px = u * u * a.cx + 2 * u * t * midX + t * t * b.cx;
            const py = u * u * a.cy + 2 * u * t * midY + t * t * b.cy;
            const rad = 1.05 + NS.fbm2D(px * 0.25, py * 0.25, seed + 613, 2) * 0.35;
            for (let y = Math.floor(py - rad); y <= Math.ceil(py + rad); y++) {
              for (let x = Math.floor(px - rad); x <= Math.ceil(px + rad); x++) {
                if (x >= 2 && x < gw - 2 && y >= 2 && y < gh - 2 && solid[y * gw + x] === 0 && chasm[y * gw + x] === 0 && Math.hypot(x - px, y - py) <= rad) {
                  water[y * gw + x] = 1;
                  elevation[y * gw + x] = 0;
                  marsh[y * gw + x] = 0;
                }
              }
            }
            if (!bridgePlaced && rIdx >= 1 && s === Math.floor(steps * 0.5)) {
              const gx = Math.round(px), gy = Math.round(py);
              if (gx >= 3 && gx < gw - 3 && gy >= 3 && gy < gh - 3 && !hasNeighborVal(solid, gx, gy, 1, 1) && !hasNeighborVal(chasm, gx, gy, 1, 2)) {
                const ang = Math.atan2(b.cy - a.cy, b.cx - a.cx) + Math.PI / 2;
                bridges.push({ x: px / gw, y: py / gh, ang, lenCells: 1.4 });
                bridgePlaced = true;
              }
            }
          }
        }
        // Sinkhole pool at the end of the river (if not draining into chasm)
        if (!chasmChamber) {
          const endCh = riverNodes[riverNodes.length - 1];
          for (let y = Math.floor(endCh.cy - 2); y <= Math.ceil(endCh.cy + 2); y++) {
            for (let x = Math.floor(endCh.cx - 2); x <= Math.ceil(endCh.cx + 2); x++) {
              if (x >= 2 && x < gw - 2 && y >= 2 && y < gh - 2 && solid[y * gw + x] === 0 && Math.hypot(x - endCh.cx, y - endCh.cy) <= 1.9) {
                water[y * gw + x] = 1;
                elevation[y * gw + x] = -1;
              }
            }
          }
        }
      }
    }

    // Cavern item 6: damp marsh/puddle transition rim around underground lakes and rivers
    for (let y = 2; y < gh - 2; y++) {
      for (let x = 2; x < gw - 2; x++) {
        const idx = y * gw + x;
        if (solid[idx] !== 0 || chasm[idx] !== 0 || water[idx] !== 0) continue;
        if ((water[idx - 1] === 1 || water[idx + 1] === 1 || water[idx - gw] === 1 || water[idx + gw] === 1) && rng() < 0.5) {
          marsh[idx] = 1;
        }
      }
    }

    // Elevated spring pool on a +1 plateau
    if (waterIntensity > 0.1) {
      let springDone = false;
      for (let y = 4; y < gh - 4 && !springDone; y++) {
        for (let x = 4; x < gw - 4 && !springDone; x++) {
          if (elevation[y * gw + x] !== 1 || solid[y * gw + x] !== 0) continue;
          let allHigh = true;
          for (let oy = -1; oy <= 1 && allHigh; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              if (elevation[(y + oy) * gw + (x + ox)] !== 1 || solid[(y + oy) * gw + (x + ox)] !== 0) { allHigh = false; break; }
            }
          }
          if (allHigh) {
            water[y * gw + x] = 1;
            water[y * gw + x + 1] = 1;
            springDone = true;
          }
        }
      }
    }

    // Cavern item 5: split 1 large chamber internally with a natural rock step when rockSteps < 2
    if (rockSteps.length < 2) {
      const splitCh = chambers.find((c) => c !== chasmChamber && c.rx >= 4.2 && c.ry >= 4.0);
      if (splitCh) {
        const sx = Math.round(splitCh.cx);
        let yTop = Math.round(splitCh.cy), yBot = Math.round(splitCh.cy);
        while (yTop > 2 && solid[(yTop - 1) * gw + sx] === 0) yTop--;
        while (yBot < gh - 3 && solid[(yBot + 1) * gw + sx] === 0) yBot++;
        if (yBot - yTop >= 4) {
          for (let y = yTop; y <= yBot; y++) {
            for (let x = sx + 1; x <= Math.min(gw - 3, Math.ceil(splitCh.cx + splitCh.rx)); x++) {
              if (solid[y * gw + x] === 0 && water[y * gw + x] === 0 && chasm[y * gw + x] === 0) elevation[y * gw + x] = 1;
            }
          }
          rockSteps.push({
            ax: sx / gw, ay: (yTop + 0.5) / gh,
            bx: sx / gw, by: (yBot - 0.5) / gh,
            dirX: -1, dirY: 0, count: 4
          });
        }
      }
    }

    // Keep water off the entire rockSteps segment (after water layer, flooded grotto, and underground river)
    for (const st of rockSteps) {
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const mx = Math.round((st.ax + (st.bx - st.ax) * t) * gw);
        const my = Math.round((st.ay + (st.by - st.ay) * t) * gh);
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const gx = mx + ox, gy = my + oy;
            if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) { water[gy * gw + gx] = 0; marsh[gy * gw + gx] = 0; }
          }
        }
      }
    }

    // Final cleanup of disconnected 1-cell spurs and tiny plateau/pit fragments after water & chasm cuts
    for (let pass = 0; pass < 2; pass++) {
      const nextEl = elevation.slice();
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const i = y * gw + x;
          if (wideFloor[i] === 1 || water[i] === 1 || chasm[i] === 1) continue;
          const v = elevation[i];
          const posN = (elevation[i - 1] > 0 ? 1 : 0) + (elevation[i + 1] > 0 ? 1 : 0) + (elevation[i - gw] > 0 ? 1 : 0) + (elevation[i + gw] > 0 ? 1 : 0);
          const negN = (elevation[i - 1] < 0 ? 1 : 0) + (elevation[i + 1] < 0 ? 1 : 0) + (elevation[i - gw] < 0 ? 1 : 0) + (elevation[i + gw] < 0 ? 1 : 0);
          if (v === 0 && posN >= 3) nextEl[i] = 1;
          else if (v > 0 && posN <= 1) nextEl[i] = 0;
          else if (v === 0 && negN >= 3) nextEl[i] = -1;
          else if (v < 0 && negN <= 1) nextEl[i] = 0;
        }
      }
      elevation.set(nextEl);
    }
    const pruneSmallRelief = (isPos, minSize) => {
      const vis = new Uint8Array(gw * gh);
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const idx = y * gw + x;
          const match = isPos ? elevation[idx] > 0 : elevation[idx] < 0;
          if (!match || vis[idx]) continue;
          const comp = [idx];
          vis[idx] = 1;
          for (let h = 0; h < comp.length; h++) {
            const c = comp[h];
            for (const nb of [c - 1, c + 1, c - gw, c + gw]) {
              const ok = isPos ? elevation[nb] > 0 : elevation[nb] < 0;
              if (ok && !vis[nb]) { vis[nb] = 1; comp.push(nb); }
            }
          }
          if (comp.length < minSize) {
            for (const c of comp) elevation[c] = 0;
          }
        }
      }
    };
    pruneSmallRelief(true, 5);
    pruneSmallRelief(false, 4);

    const props = [];
    const overlapsCavProp = (px, py, pr) => props.some((p) => Math.hypot(p.x - px, p.y - py) < (p.r + pr) * 1.4);
    const nearBridge = (px, py) => bridges.some((br) => Math.hypot(br.x - px, br.y - py) < 0.055);
    const isClearFloor = (gx, gy, wallRad = 1, waterRad = 1) => {
      if (gx < 2 || gx >= gw - 2 || gy < 2 || gy >= gh - 2) return false;
      if (hasNeighborVal(solid, gx, gy, 1, wallRad)) return false;
      if (hasNeighborVal(chasm, gx, gy, 1, 1)) return false;
      if (waterRad >= 0 && hasNeighborVal(water, gx, gy, 1, waterRad)) return false;
      if (nearBridge(gx / gw, gy / gh)) return false;
      return true;
    };

    // Stepping stones across underground water when water is present
    if (waterIntensity > 0.12 || cavernRiver) {
      const waterCells = [];
      for (let gy = 3; gy < gh - 3; gy++) {
        for (let gx = 3; gx < gw - 3; gx++) {
          if (water[gy * gw + gx] === 1 && !hasNeighborVal(solid, gx, gy, 1, 1) && !hasNeighborVal(chasm, gx, gy, 1, 1)) {
            waterCells.push([gx, gy]);
          }
        }
      }
      let bestCross = null;
      for (let attempt = 0; attempt < Math.min(60, waterCells.length) && !bestCross; attempt++) {
        const [gx, gy] = waterCells[Math.floor(rng() * waterCells.length)];
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          let s1 = 0, s2 = 0;
          for (let k = 1; k <= 5; k++) {
            const x = gx - dx * k, y = gy - dy * k;
            if (x < 2 || x >= gw - 2 || y < 2 || y >= gh - 2 || solid[y * gw + x] === 1 || chasm[y * gw + x] === 1) break;
            if (water[y * gw + x] === 0) { s1 = k; break; }
          }
          for (let k = 1; k <= 5; k++) {
            const x = gx + dx * k, y = gy + dy * k;
            if (x < 2 || x >= gw - 2 || y < 2 || y >= gh - 2 || solid[y * gw + x] === 1 || chasm[y * gw + x] === 1) break;
            if (water[y * gw + x] === 0) { s2 = k; break; }
          }
          if (s1 >= 1 && s2 >= 1 && s1 + s2 >= 3 && s1 + s2 <= 7) {
            const bx1 = gx - dx * s1, by1 = gy - dy * s1;
            const bx2 = gx + dx * s2, by2 = gy + dy * s2;
            if (isClearFloor(bx1, by1, 1, -1) && isClearFloor(bx2, by2, 1, -1)) {
              bestCross = {
                ax: (gx - dx * (s1 - 0.6)) / gw,
                ay: (gy - dy * (s1 - 0.6)) / gh,
                bx: (gx + dx * (s2 - 0.6)) / gw,
                by: (gy + dy * (s2 - 0.6)) / gh,
                count: Math.max(3, Math.min(5, s1 + s2 - 1))
              };
              break;
            }
          }
        }
      }
      if (bestCross) {
        const perpX = -(bestCross.by - bestCross.ay);
        const perpY = bestCross.bx - bestCross.ax;
        const arc = (rng() - 0.5) * 0.14;
        for (let i = 0; i < bestCross.count; i++) {
          const t = (i + 0.5) / bestCross.count;
          const bend = Math.sin(t * Math.PI) * arc;
          const sx = bestCross.ax + (bestCross.bx - bestCross.ax) * t + perpX * bend;
          const sy = bestCross.ay + (bestCross.by - bestCross.ay) * t + perpY * bend;
          const sgx = Math.floor(sx * gw), sgy = Math.floor(sy * gh);
          if (!hasNeighborVal(solid, sgx, sgy, 1, 1)) {
            props.push({ kind: "steppingstone", x: sx, y: sy, r: 0.0072 + rng() * 0.0022, ang: rng() * Math.PI * 2 });
          }
        }
      }
    }

    // Vertical access (rope/ladder shaft) when cavern has 0 edge entrances
    if (entryCount === 0 && chambers.length > 0) {
      const entCh = chambers.find((ch) => {
        if (ch === chasmChamber || ch === floodChamber) return false;
        const gx = Math.max(1, Math.min(gw - 2, Math.floor(ch.cx)));
        const gy = Math.max(1, Math.min(gh - 2, Math.floor(ch.cy)));
        return isClearFloor(gx, gy, 1, 1);
      }) || chambers[0];
      const ex = entCh.cx / gw, ey = entCh.cy / gh;
      const egx = Math.max(1, Math.min(gw - 2, Math.floor(entCh.cx)));
      const egy = Math.max(1, Math.min(gh - 2, Math.floor(entCh.cy)));
      if (isClearFloor(egx, egy, 1, 1) && !overlapsCavProp(ex, ey, 0.013)) {
        props.push({ kind: "ropeaccess", x: ex, y: ey, r: 0.013 });
      }
    }

    // Optional ancient ruin / ritual altar chamber (altar + broken pillars)
    if (!cavernMinimal && cavernRuin && chambers.length > 0) {
      const ruinCh = chambers.find((ch) => {
        if (ch === chasmChamber || ch === floodChamber || ch.rx < 3.0) return false;
        const gx = Math.max(0, Math.min(gw - 1, Math.floor(ch.cx)));
        const gy = Math.max(0, Math.min(gh - 1, Math.floor(ch.cy)));
        return isClearFloor(gx, gy, 1, 1);
      }) || chambers[chambers.length - 1];
      const rx = ruinCh.cx / gw;
      const ry = ruinCh.cy / gh;
      const rgx = Math.max(0, Math.min(gw - 1, Math.floor(ruinCh.cx)));
      const rgy = Math.max(0, Math.min(gh - 1, Math.floor(ruinCh.cy)));
      if (isClearFloor(rgx, rgy, 1, 1) && !overlapsCavProp(rx, ry, 0.015)) {
        props.push({ kind: "altar", x: rx, y: ry, r: 0.015, ang: rng() * Math.PI });
      }
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2 + 0.4;
        const px = rx + Math.cos(a) * 0.032;
        const py = ry + Math.sin(a) * 0.032;
        const pgx = Math.floor(px * gw), pgy = Math.floor(py * gh);
        if (isClearFloor(pgx, pgy, 1, 1) && !overlapsCavProp(px, py, 0.01)) {
          props.push({ kind: "pillar", x: px, y: py, r: 0.0085 });
        }
      }
    }

    // Optional abandoned minecart tracks across connected chambers
    if (!cavernMinimal && cavernMine && tunnelEdges.length > 0) {
      for (const [a, b] of tunnelEdges) {
        const ca = chambers[a], cb = chambers[b];
        if (ca === chasmChamber || cb === chasmChamber) continue;
        const pts = [];
        let ok = true;
        for (let s = 0; s <= 12; s++) {
          const t = s / 12;
          const px = ca.cx + (cb.cx - ca.cx) * t;
          const py = ca.cy + (cb.cy - ca.cy) * t;
          const gx = Math.round(px), gy = Math.round(py);
          if (gx < 2 || gx >= gw - 2 || gy < 2 || gy >= gh - 2 || solid[gy * gw + gx] === 1 || chasm[gy * gw + gx] === 1 || elevation[gy * gw + gx] !== 0 || water[gy * gw + gx] === 1) {
            ok = false;
            break;
          }
          pts.push([px / gw, py / gh]);
        }
        if (ok && pts.length >= 6) {
          mineTracks.push(pts);
          for (let ci = Math.floor(pts.length * 0.7); ci >= 1; ci--) {
            const cPt = pts[ci];
            const nPt = pts[Math.min(pts.length - 1, ci + 1)];
            const cartAng = Math.atan2(nPt[1] - cPt[1], nPt[0] - cPt[0]);
            const cgx = Math.floor(cPt[0] * gw), cgy = Math.floor(cPt[1] * gh);
            if (isClearFloor(cgx, cgy, 1, 1) && !overlapsCavProp(cPt[0], cPt[1], 0.012)) {
              props.push({ kind: "minecart", x: cPt[0], y: cPt[1], r: 0.013, ang: cartAng });
              break;
            }
          }
          const endPt = pts[pts.length - 1];
          const egx = Math.floor(endPt[0] * gw), egy = Math.floor(endPt[1] * gh);
          if (isClearFloor(egx, egy, 1, 1) && !overlapsCavProp(endPt[0], endPt[1], 0.011)) {
            props.push({ kind: "crates", x: endPt[0], y: endPt[1], r: 0.011, ang: rng() * Math.PI });
          }
          break;
        }
      }
    }

    // Optional monster lair (giant spiderwebs near walls + large creature bones)
    if (!cavernMinimal && cavernMonsterLair && chambers.length > 0) {
      const mCh = chambers.find((ch) => {
        if (ch === chasmChamber || ch === floodChamber || ch.rx < 3.0) return false;
        const gx = Math.max(1, Math.min(gw - 2, Math.floor(ch.cx)));
        const gy = Math.max(1, Math.min(gh - 2, Math.floor(ch.cy)));
        return isClearFloor(gx, gy, 1, 1);
      }) || chambers[chambers.length - 1];
      const mx = mCh.cx / gw, my = mCh.cy / gh;
      const mgx = Math.max(1, Math.min(gw - 2, Math.floor(mCh.cx)));
      const mgy = Math.max(1, Math.min(gh - 2, Math.floor(mCh.cy)));
      if (isClearFloor(mgx, mgy, 1, 1) && !overlapsCavProp(mx, my, 0.014)) {
        props.push({ kind: "giantbones", x: mx, y: my, r: 0.016, ang: rng() * Math.PI * 2 });
      }
      let wPlaced = 0;
      for (let w = 0; w < 12 && wPlaced < 3; w++) {
        const a = (w / 12) * Math.PI * 2 + rng() * 0.4;
        const wx = mCh.cx / gw + Math.cos(a) * Math.max(0.036, (mCh.rx * 0.55) / gw);
        const wy = mCh.cy / gh + Math.sin(a) * Math.max(0.036, (mCh.ry * 0.55) / gh);
        const wgx = Math.floor(wx * gw), wgy = Math.floor(wy * gh);
        if (isClearFloor(wgx, wgy, 1, 1) && !overlapsCavProp(wx, wy, 0.008)) {
          props.push({ kind: "web", x: wx, y: wy, r: 0.012 + rng() * 0.004, ang: a });
          if (wPlaced === 0) {
            props.push({ kind: "eggcluster", x: wx + 0.012, y: wy + 0.01, r: 0.0095, ang: rng() * Math.PI });
          }
          wPlaced++;
        }
      }
    }

    // Natural speleothem columns in large open halls for tactical cover
    for (const ch of chambers) {
      if (ch !== chasmChamber && ch !== floodChamber && ch.rx >= 4.4 && ch.ry >= 4.0 && rng() < 0.7) {
        const sx = (ch.cx + (rng() - 0.5) * ch.rx * 0.45) / gw;
        const sy = (ch.cy + (rng() - 0.5) * ch.ry * 0.45) / gh;
        const gx = Math.floor(sx * gw), gy = Math.floor(sy * gh);
        if (isClearFloor(gx, gy, 1, 1) && !overlapsCavProp(sx, sy, 0.015)) {
          props.push({ kind: "speleothem", x: sx, y: sy, r: 0.015 + rng() * 0.004, ang: rng() * Math.PI * 2 });
        }
      }
    }

    // Optional lair / occupation props (campfire, crates, bones)
    if (!cavernMinimal && cavernLair && chambers.length > 0) {
      const lairChamber = chambers.find((ch) => ch !== chasmChamber && ch.rx >= 3.0) || chambers[0];
      const lx = lairChamber.cx / gw;
      const ly = lairChamber.cy / gh;
      const lgx = Math.max(0, Math.min(gw - 1, Math.floor(lairChamber.cx)));
      const lgy = Math.max(0, Math.min(gh - 1, Math.floor(lairChamber.cy)));
      if (isClearFloor(lgx, lgy, 1, 1)) {
        props.push({ kind: "campfire", x: lx, y: ly, r: 0.013 });
      }
      for (let c = 0; c < 3; c++) {
        const ang = rng() * Math.PI * 2;
        const dist = 0.024 + rng() * 0.022;
        const cx = lx + Math.cos(ang) * dist;
        const cy = ly + Math.sin(ang) * dist;
        const cgx = Math.floor(cx * gw), cgy = Math.floor(cy * gh);
        if (isClearFloor(cgx, cgy, 1, 1) && !overlapsCavProp(cx, cy, 0.011)) {
          props.push({ kind: c < 2 ? "crates" : "bones", x: cx, y: cy, r: 0.01 + rng() * 0.003, ang: rng() * Math.PI * 2 });
        }
      }
    }

    // Collapsed tunnel (dense rubble + boulder blockade in a side passage)
    if (!cavernMinimal && cavernCollapsed && chambers.length > 0) {
      const cCh = chambers.find((ch) => ch !== chasmChamber) || chambers[0];
      const ang = rng() * Math.PI * 2;
      const len = 4.2 + rng() * 2.5;
      const ex = Math.max(4, Math.min(gw - 5, cCh.cx + Math.cos(ang) * len));
      const ey = Math.max(4, Math.min(gh - 5, cCh.cy + Math.sin(ang) * len));
      carveCraggyTunnel(cCh.cx, cCh.cy, ex, ey, 1.25, 913);
      for (let b = 0; b < 5; b++) {
        const bx = (ex + (rng() - 0.5) * 1.6) / gw;
        const by = (ey + (rng() - 0.5) * 1.6) / gh;
        const bgx = Math.floor(bx * gw), bgy = Math.floor(by * gh);
        if (bgx >= 2 && bgx < gw - 2 && bgy >= 2 && bgy < gh - 2 && solid[bgy * gw + bgx] === 0 && water[bgy * gw + bgx] === 0 && chasm[bgy * gw + bgx] === 0 && !nearBridge(bx, by)) {
          props.push({ kind: b < 2 ? "boulder" : "rubble", x: bx, y: by, r: 0.011 + rng() * 0.005, variant: b % 3 });
        }
      }
    }

    // Optional natural skylight shaft in a wide dry chamber
    if (!cavernMinimal && cavernSkylight && chambers.length > 0) {
      const skyCh = chambers.find((ch) => ch !== chasmChamber && ch !== floodChamber && ch.rx >= 3.2) || chambers[0];
      const sgx = Math.floor(skyCh.cx), sgy = Math.floor(skyCh.cy);
      if (isClearFloor(sgx, sgy, 1, 1)) {
        const sr = Math.min(0.075, Math.max(0.045, Math.min(skyCh.rx, skyCh.ry) * 0.42 / Math.min(gw, gh)));
        skylights.push({ x: skyCh.cx / gw, y: skyCh.cy / gh, r: sr });
        for (let m = 0; m < 3; m++) {
          const ma = rng() * Math.PI * 2;
          const md = sr * (0.35 + rng() * 0.45);
          const mx = skyCh.cx / gw + Math.cos(ma) * md;
          const my = skyCh.cy / gh + Math.sin(ma) * md;
          const mgx = Math.floor(mx * gw), mgy = Math.floor(my * gh);
          if (isClearFloor(mgx, mgy, 1, 1) && !overlapsCavProp(mx, my, 0.009)) {
            props.push({ kind: "shrub", x: mx, y: my, r: 0.008 + rng() * 0.003 });
          }
        }
      }
    }

    // Thematic crystal vein & mushroom garden clusters
    if (!cavernMinimal && rockDensity > 0.15 && chambers.length > 0) {
      const crystalCh = chambers.find((c) => c !== chasmChamber && c !== floodChamber) || chambers[0];
      let cPlaced = 0;
      for (let k = 0; k < 16 && cPlaced < 4; k++) {
        const ang = rng() * Math.PI * 2;
        const px = (crystalCh.cx + Math.cos(ang) * crystalCh.rx * (0.25 + rng() * 0.4)) / gw;
        const py = (crystalCh.cy + Math.sin(ang) * crystalCh.ry * (0.25 + rng() * 0.4)) / gh;
        const gx = Math.floor(px * gw), gy = Math.floor(py * gh);
        if (isClearFloor(gx, gy, 1, 1) && !overlapsCavProp(px, py, 0.01)) {
          props.push({ kind: "crystal", x: px, y: py, r: 0.0095 + rng() * 0.005, ang: rng() * Math.PI * 2 });
          cPlaced++;
        }
      }
      const mushCh = chambers.find((c) => c !== crystalCh && c !== chasmChamber && c !== floodChamber) || chambers[chambers.length - 1];
      let mPlaced = 0;
      for (let k = 0; k < 16 && mPlaced < 4; k++) {
        const ang = rng() * Math.PI * 2;
        const px = (mushCh.cx + Math.cos(ang) * mushCh.rx * (0.2 + rng() * 0.45)) / gw;
        const py = (mushCh.cy + Math.sin(ang) * mushCh.ry * (0.2 + rng() * 0.45)) / gh;
        const gx = Math.floor(px * gw), gy = Math.floor(py * gh);
        if (isClearFloor(gx, gy, 1, 1) && !overlapsCavProp(px, py, 0.01)) {
          props.push({ kind: "mushroom", x: px, y: py, r: 0.009 + rng() * 0.004 });
          mPlaced++;
        }
      }
    }

    // Stalagmite cones & scattered boulders/crystals/mushrooms/rubble scaled by rockDensity
    if (!cavernMinimal) {
      for (const ch of chambers) {
      if (ch.rx >= 4.2 && rng() < 0.2 + rockDensity * 0.75) {
        const sx = (ch.cx + (rng() - 0.5) * ch.rx * 0.55) / gw;
        const sy = (ch.cy + (rng() - 0.5) * ch.ry * 0.55) / gh;
        const gx = Math.max(0, Math.min(gw - 1, Math.floor(sx * gw)));
        const gy = Math.max(0, Math.min(gh - 1, Math.floor(sy * gh)));
        if (isClearFloor(gx, gy, 2, 2) && !overlapsCavProp(sx, sy, 0.016)) {
          props.push({ kind: "stalagmite", x: sx, y: sy, r: 0.011 + rng() * 0.006 });
        }
      }
    }
    const nearWall = (gx, gy) => hasNeighborVal(solid, gx, gy, 1, 3);

    const cavPropsTarget = Math.round(rockDensity * 28);
    for (let i = 0; i < cavPropsTarget * 3 && props.length < cavPropsTarget + chambers.length; i++) {
      const px = 0.08 + rng() * 0.84;
      const py = 0.08 + rng() * 0.84;
      const gx = Math.floor(px * gw);
      const gy = Math.floor(py * gh);
      if (!isClearFloor(gx, gy, 1, 1)) continue;
      const pr = 0.009 + rng() * 0.007;
      if (overlapsCavProp(px, py, pr)) continue;
      const atWall = nearWall(gx, gy);
      const roll = rng();
      if (marsh[gy * gw + gx] === 1 || (atWall && roll < 0.24)) {
        props.push({ kind: "mushroom", x: px, y: py, r: pr * 0.95 });
      } else if (roll < 0.36) {
        props.push({ kind: "crystal", x: px, y: py, r: pr * 1.05, ang: rng() * Math.PI * 2 });
      } else if (atWall && roll < 0.68) {
        props.push({ kind: "rubble", x: px, y: py, r: pr });
      } else if (atWall || roll < 0.2) {
        props.push({ kind: "boulder", x: px, y: py, r: pr, variant: Math.floor(rng() * 3) });
      }
    }
    }

    // Guarantee no decorative prop ever sits inside solid rock or on top of mine tracks
    const safeProps = props.filter((p) => {
      if (p.kind === "stairs" || p.kind === "ropeaccess") return true;
      const gx = Math.max(0, Math.min(gw - 1, Math.floor(p.x * gw)));
      const gy = Math.max(0, Math.min(gh - 1, Math.floor(p.y * gh)));
      if (solid[gy * gw + gx] === 1) return false;
      if (p.kind !== "minecart" && p.kind !== "crates" && mineTracks.some((tr) => tr.some(([tx, ty]) => Math.hypot(tx - p.x, ty - p.y) < 0.045))) return false;
      return true;
    });

    return { biome: "caverna", cols, rows, gw, gh, solid, elevation, levelGrid, water, marsh, chasm, entries, road: null, props: safeProps, doors: [], trees: [], tufts: [], lilyPads: [], bridges, skylights, rockSteps, mineTracks, cavernWalls, cavernTheme, cavernRiver };
  }

  NS.generateCavern = generateCavern;
})(window);
