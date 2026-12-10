(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});
  const { createGrid, carveCircle, buildWindingPath, applyMultiTierRelief, cleanReliefGrid, applyWaterLayer, canPlacePropSafe, addRiverbankGravel } = NS.BiomesCommon;

  function generateForest(opts) {
    const {
      cols, rows, seed, hasRoad = true,
      reliefIntensity = 0.55, reliefLevels = 2, reliefType = "misto",
      waterIntensity = 0.2, waterType = "lago", riverContinuous = true,
      featureDensity = 0.5, treeDensity = featureDensity, shrubDensity = featureDensity, rockDensity = featureDensity, logDensity = featureDensity
    } = opts;
    const rng = NS.createRng(seed);
    const gw = cols * 3;
    const gh = rows * 3;
    const solid = createGrid(gw, gh, 0);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);
    const bridges = [];

    const road = hasRoad ? buildWindingPath(rng) : null;
    let roadBranch = null;
    const sampleSmoothRoad = (r) => {
      if (!r || r.length < 2) return [];
      const out = [r[0]];
      for (let i = 1; i < r.length - 1; i++) {
        const p0 = r[i - 1], p1 = r[i], p2 = r[i + 1];
        const a = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5];
        const c = [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
        for (let s = 1; s <= 6; s++) {
          const t = s / 6, u = 1 - t;
          out.push([u * u * a[0] + 2 * u * t * p1[0] + t * t * c[0], u * u * a[1] + 2 * u * t * p1[1] + t * t * c[1]]);
        }
      }
      out.push(r[r.length - 1]);
      return out;
    };
    applyMultiTierRelief(elevation, solid, gw, gh, seed, reliefIntensity, reliefLevels, 0.036, reliefType, opts.hillIntensity, opts.pitIntensity);
    applyWaterLayer(water, elevation, solid, gw, gh, seed, waterIntensity * 0.8, 0.042, opts, road, bridges, riverContinuous, marsh);

    const smoothForestRoad = sampleSmoothRoad(road);
    if (smoothForestRoad.length >= 6 && rng() < 0.35) {
      const mid = smoothForestRoad[Math.floor(smoothForestRoad.length * 0.5)];
      const goTop = mid[1] >= 0.5;
      const tx = Math.max(0.15, Math.min(0.85, mid[0] + (rng() - 0.5) * 0.18));
      const ty = goTop ? -0.02 : 1.02;
      const ctrl = [(mid[0] + tx) * 0.5, (mid[1] + ty) * 0.5];
      roadBranch = [mid, ctrl, [tx, ty]];
      for (let s = 0; s <= 14; s++) {
        const t = s / 14, u = 1 - t;
        const bx = u * u * mid[0] + 2 * u * t * ctrl[0] + t * t * tx;
        const by = u * u * mid[1] + 2 * u * t * ctrl[1] + t * t * ty;
        carveCircle(elevation, gw, gh, bx * gw, by * gh, 2.5, 0);
      }
    }

    const nearRoad = (nx, ny, minDist) => {
      if (!road) return false;
      for (let i = 0; i < road.length - 1; i++) {
        const [ax, ay] = road[i];
        const [bx, by] = road[i + 1];
        const dx = bx - ax, dy = by - ay;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((nx - ax) * dx + (ny - ay) * dy) / lenSq));
        if (Math.hypot(nx - (ax + t * dx), ny - (ay + t * dy)) < minDist) return true;
      }
      return false;
    };

    const hasRiver = (opts.riverIntensity ?? 0) > 0.02 || opts.hasRiver || waterType === "rio" || waterType === "misto";
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        if (nearRoad(x / gw, y / gh, 0.12)) {
          elevation[y * gw + x] = 0;
          if (!hasRiver) water[y * gw + x] = 0;
        }
      }
    }
    cleanReliefGrid(elevation, solid, gw, gh, 8, 7);

    const trees = [];
    // When road is disabled and trees > 0, wrap perimeter in dense ring of trees
    if (!hasRoad && treeDensity > 0.02) {
      const perimStepsX = Math.max(10, Math.round(cols * 0.72));
      const perimStepsY = Math.max(8, Math.round(rows * 0.72));
      const addPerimTree = (tx, ty) => {
        const jx = Math.max(0.01, Math.min(0.99, tx + (rng() - 0.5) * 0.025));
        const jy = Math.max(0.01, Math.min(0.99, ty + (rng() - 0.5) * 0.025));
        const gx = Math.min(gw - 1, Math.floor(jx * gw));
        const gy = Math.min(gh - 1, Math.floor(jy * gh));
        if (water[gy * gw + gx] === 1) return;
        const rad = 0.032 + rng() * 0.022;
        if (trees.some((tr) => Math.hypot(tr.x - jx, tr.y - jy) < (tr.r + rad) * 0.48)) return;
        const treeRoll = rng();
        const style = treeRoll < 0.28 ? "pine" : treeRoll < 0.54 ? "pine2" : treeRoll < 0.78 ? "oak" : "oak2";
        trees.push({ x: jx, y: jy, r: rad, style });
      };
      for (let ix = 0; ix <= perimStepsX; ix++) {
        const px = ix / perimStepsX;
        addPerimTree(px, 0.022);
        addPerimTree(px, 0.978);
        if (ix % 2 === 0) {
          addPerimTree(px, 0.058);
          addPerimTree(px, 0.942);
        }
      }
      for (let iy = 1; iy < perimStepsY; iy++) {
        const py = iy / perimStepsY;
        addPerimTree(0.022, py);
        addPerimTree(0.978, py);
        if (iy % 2 === 0) {
          addPerimTree(0.058, py);
          addPerimTree(0.942, py);
        }
      }
    }

    // Dense overlapping forest canopy scaled by map area (so large maps feel full & small maps stay balanced!)
    const areaScale = Math.max(0.45, Math.min(2.4, (cols * rows) / (24 * 16)));
    const perimCount = trees.length;
    let clearingX = 0.25 + rng() * 0.5;
    let clearingY = 0.25 + rng() * 0.5;
    if (road && road.length >= 2) {
      const rPt = road[Math.floor(road.length * (0.35 + rng() * 0.3))];
      const ang = rng() * Math.PI * 2;
      clearingX = Math.max(0.18, Math.min(0.82, rPt[0] + Math.cos(ang) * 0.1));
      clearingY = Math.max(0.18, Math.min(0.82, rPt[1] + Math.sin(ang) * 0.1));
    }
    const targetTrees = treeDensity <= 0.02 ? 0 : Math.round((24 + treeDensity * 156) * areaScale * (1.2 - (opts.openSpace ?? 0.5) * 0.4));
    const treeClusters = Array.from({ length: 4 }, () => [0.12 + rng() * 0.76, 0.12 + rng() * 0.76]);
    for (let i = 0; i < targetTrees * 8 && trees.length < perimCount + targetTrees; i++) {
      const useCluster = rng() < 0.72;
      const cl = treeClusters[Math.floor(rng() * treeClusters.length)];
      const tx = useCluster ? Math.max(0.03, Math.min(0.97, cl[0] + (rng() - 0.5) * 0.28)) : (0.02 + rng() * 0.96);
      const ty = useCluster ? Math.max(0.03, Math.min(0.97, cl[1] + (rng() - 0.5) * 0.28)) : (0.02 + rng() * 0.96);
      if (nearRoad(tx, ty, 0.078)) continue;
      if (Math.hypot(tx - clearingX, ty - clearingY) < (0.11 + (opts.openSpace ?? 0.5) * 0.05) && rng() < 0.92) continue;
      const gx = Math.min(gw - 1, Math.floor(tx * gw));
      const gy = Math.min(gh - 1, Math.floor(ty * gh));
      if (water[gy * gw + gx] === 1) continue;
      const rad = 0.028 + rng() * 0.022;
      if (trees.some((tr) => Math.hypot(tr.x - tx, tr.y - ty) < (tr.r + rad) * 0.56)) continue;
      const treeRoll = rng();
      const style = treeRoll < 0.28 ? "pine" : treeRoll < 0.54 ? "pine2" : treeRoll < 0.78 ? "oak" : "oak2";
      trees.push({ x: tx, y: ty, r: rad, style });
    }

    const props = [];
    const overlapsProp = (px, py, pr) => props.some((p) => Math.hypot(p.x - px, p.y - py) < (p.r + pr) * 1.15);

    // Clearing focal landmark (ancient runestone circle or traveler campsite)
    if (!nearRoad(clearingX, clearingY, 0.08) && canPlacePropSafe(elevation, water, solid, gw, gh, clearingX, clearingY)) {
      if (rng() < 0.52) {
        props.push({ kind: "runestone", x: clearingX, y: clearingY, r: 0.016, ang: rng() * Math.PI });
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.35;
          const sx = clearingX + Math.cos(a) * 0.036;
          const sy = clearingY + Math.sin(a) * 0.036;
          if (canPlacePropSafe(elevation, water, solid, gw, gh, sx, sy)) {
            props.push({ kind: "stone", x: sx, y: sy, r: 0.0065, variant: k % 3 });
          }
        }
      } else {
        props.push({ kind: "campfire", x: clearingX, y: clearingY, r: 0.013 });
        for (let k = 0; k < 2; k++) {
          const a = rng() * Math.PI + k * Math.PI;
          const lx = clearingX + Math.cos(a) * 0.028;
          const ly = clearingY + Math.sin(a) * 0.028;
          if (canPlacePropSafe(elevation, water, solid, gw, gh, lx, ly)) {
            props.push({ kind: "log", x: lx, y: ly, r: 0.012, ang: a + Math.PI * 0.5, variant: 0 });
          }
        }
      }
    }
    const rocksCount = Math.round(rockDensity * 10 * areaScale);
    for (let i = 0; i < rocksCount * 2; i++) {
      const bx = 0.06 + rng() * 0.88;
      const by = 0.06 + rng() * 0.88;
      if (nearRoad(bx, by, 0.06)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, bx, by)) continue;
      const pr = 0.012 + rng() * 0.01;
      if (overlapsProp(bx, by, pr)) continue;
      if (rng() < 0.55) {
        props.push({ kind: "boulder", x: bx, y: by, r: pr, variant: Math.floor(rng() * 3) });
      } else {
        props.push({ kind: "stone", x: bx, y: by, r: 0.007 + rng() * 0.005, variant: Math.floor(rng() * 3) });
      }
    }
    const forestShrubs = Math.round(shrubDensity * 9 * areaScale);
    for (let i = 0; i < forestShrubs * 2; i++) {
      const bx = 0.06 + rng() * 0.88;
      const by = 0.06 + rng() * 0.88;
      if (nearRoad(bx, by, 0.06)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, bx, by)) continue;
      const pr = 0.011 + rng() * 0.009;
      if (overlapsProp(bx, by, pr)) continue;
      props.push({ kind: "shrub", x: bx, y: by, r: pr, variant: Math.floor(rng() * 3) });
    }
    const forestLogs = Math.round(logDensity * 8 * areaScale);
    for (let i = 0; i < forestLogs * 4 && props.filter((p) => p.kind === "log").length < forestLogs; i++) {
      const lx = 0.08 + rng() * 0.84;
      const ly = 0.08 + rng() * 0.84;
      if (nearRoad(lx, ly, 0.07)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, lx, ly)) continue;
      const lr = 0.011 + rng() * 0.007;
      if (overlapsProp(lx, ly, lr)) continue;
      props.push({ kind: "log", x: lx, y: ly, r: lr, ang: rng() * Math.PI * 2, variant: Math.floor(rng() * 3) });
    }
    const branchCount = Math.round(shrubDensity * 16 * areaScale);
    for (let i = 0; i < branchCount * 2; i++) {
      const fx = 0.05 + rng() * 0.9;
      const fy = 0.05 + rng() * 0.9;
      if (nearRoad(fx, fy, 0.055)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, fx, fy)) continue;
      if (overlapsProp(fx, fy, 0.009)) continue;
      props.push({ kind: "branch", x: fx, y: fy, r: 0.009 + rng() * 0.006, ang: rng() * Math.PI * 2, variant: Math.floor(rng() * 3) });
    }
    const leafClusters = Math.round((8 + shrubDensity * 24) * areaScale);
    for (let i = 0; i < leafClusters; i++) {
      const fx = 0.05 + rng() * 0.9;
      const fy = 0.05 + rng() * 0.9;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, fx, fy)) continue;
      props.push({ kind: "leafcluster", x: fx, y: fy, r: 0.01 + rng() * 0.008, flowers: rng() < 0.35 });
    }

    const tufts = [];
    const forestTuftCount = opts.detailLevel === "limpo" ? 0 : Math.round((opts.detailLevel === "ornamentado" ? 58 : 42) * areaScale);
    for (let i = 0; i < forestTuftCount; i++) tufts.push({ x: 0.04 + rng() * 0.92, y: 0.04 + rng() * 0.92 });
    addRiverbankGravel(props, water, elevation, solid, gw, gh, nearRoad, rng, opts.detailLevel === "limpo" ? 0 : Math.round(12 * areaScale));
    if (opts.detailLevel !== "limpo") {
      if (road && road.length >= 3 && rng() < 0.48) {
        const rp = road[Math.floor(road.length * (0.25 + rng() * 0.5))];
        const wx = Math.max(0.08, Math.min(0.92, rp[0] + (rng() - 0.5) * 0.06));
        const wy = Math.max(0.08, Math.min(0.92, rp[1] + (rng() - 0.5) * 0.06));
        if (canPlacePropSafe(elevation, water, solid, gw, gh, wx, wy)) props.push({ kind: "wagon", x: wx, y: wy, r: 0.018, ang: rng() * Math.PI });
      }
      if (rng() < 0.48 && canPlacePropSafe(elevation, water, solid, gw, gh, clearingX, clearingY)) {
        props.push({ kind: "ruinwall", x: Math.min(0.9, clearingX + 0.04), y: Math.min(0.9, clearingY + 0.03), r: 0.02, ang: rng() * Math.PI });
      }
    }

    return { biome: "floresta", cols, rows, gw, gh, solid, elevation, water, marsh, road, roadBranch, props, doors: [], trees, tufts, lilyPads: [], bridges };
  }

  function generatePlains(opts) {
    const {
      cols, rows, seed, hasRoad = true,
      reliefIntensity = 0.6, reliefLevels = 2, reliefType = "misto",
      waterIntensity = 0.15, waterType = "lago", riverContinuous = true,
      featureDensity = 0.5, treeDensity = featureDensity, shrubDensity = featureDensity, rockDensity = featureDensity, logDensity = featureDensity
    } = opts;
    const rng = NS.createRng(seed);
    const gw = cols * 3;
    const gh = rows * 3;
    const solid = createGrid(gw, gh, 0);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);
    const bridges = [];

    const road = hasRoad ? buildWindingPath(rng) : null;
    let roadBranch = null;
    applyMultiTierRelief(elevation, solid, gw, gh, seed, reliefIntensity, Math.min(2, reliefLevels), 0.024, reliefType, opts.hillIntensity, opts.pitIntensity);
    applyWaterLayer(water, elevation, solid, gw, gh, seed, waterIntensity * 0.75, 0.04, opts, road, bridges, riverContinuous, marsh);

    // Sample the exact quadratic midpoint curve that ink.js draws so fences & clearing match 100%
    const smoothRoad = [];
    if (road && road.length >= 2) {
      smoothRoad.push(road[0]);
      for (let i = 1; i < road.length - 1; i++) {
        const p0 = road[i - 1], p1 = road[i], p2 = road[i + 1];
        const a = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5];
        const b = p1;
        const c = [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
        for (let s = 1; s <= 6; s++) {
          const t = s / 6, u = 1 - t;
          smoothRoad.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]);
        }
      }
      smoothRoad.push(road[road.length - 1]);
      if (smoothRoad.length >= 6 && rng() < 0.35) {
        const mid = smoothRoad[Math.floor(smoothRoad.length * 0.5)];
        const goTop = mid[1] >= 0.5;
        const tx = Math.max(0.15, Math.min(0.85, mid[0] + (rng() - 0.5) * 0.16));
        const ty = goTop ? -0.02 : 1.02;
        const ctrl = [(mid[0] + tx) * 0.5, (mid[1] + ty) * 0.5];
        roadBranch = [mid, ctrl, [tx, ty]];
        for (let s = 0; s <= 14; s++) {
          const t = s / 14, u = 1 - t;
          const bx = u * u * mid[0] + 2 * u * t * ctrl[0] + t * t * tx;
          const by = u * u * mid[1] + 2 * u * t * ctrl[1] + t * t * ty;
          carveCircle(elevation, gw, gh, bx * gw, by * gh, 2.6, 0);
        }
      }
      const hasRiver = (opts.riverIntensity ?? 0) > 0.02 || opts.hasRiver || waterType === "rio" || waterType === "misto";
      for (let i = 0; i < smoothRoad.length - 1; i++) {
        const [ax, ay] = smoothRoad[i];
        const [bx, by] = smoothRoad[i + 1];
        for (let s = 0; s <= 4; s++) {
          const t = s / 4;
          const cx = (ax + (bx - ax) * t) * gw;
          const cy = (ay + (by - ay) * t) * gh;
          carveCircle(elevation, gw, gh, cx, cy, 2.8, 0);
          if (!hasRiver) carveCircle(water, gw, gh, cx, cy, 2.4, 0);
        }
      }
    }
    cleanReliefGrid(elevation, solid, gw, gh, 8, 7);

    const distToSmoothRoad = (nx, ny) => {
      if (!smoothRoad.length) return Infinity;
      let best = Infinity;
      for (let i = 0; i < smoothRoad.length - 1; i++) {
        const [ax, ay] = smoothRoad[i];
        const [bx, by] = smoothRoad[i + 1];
        const dx = bx - ax, dy = by - ay;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((nx - ax) * dx + (ny - ay) * dy) / lenSq));
        const d = Math.hypot(nx - (ax + t * dx), ny - (ay + t * dy));
        if (d < best) best = d;
      }
      return best;
    };
    const nearRoad = (nx, ny, minDist) => distToSmoothRoad(nx, ny) < minDist;

    const areaScale = Math.max(0.45, Math.min(2.4, (cols * rows) / (24 * 16)));
    const props = [];
    const overlapsProp = (px, py, pr) => props.some((p) => p.pts ? false : Math.hypot(p.x - px, p.y - py) < (p.r + pr) * 1.15);
    const rockCount = Math.round(rockDensity * 18 * areaScale);
    for (let i = 0; i < rockCount * 3 && props.length < rockCount; i++) {
      const bx = 0.06 + rng() * 0.88;
      const by = 0.06 + rng() * 0.88;
      if (nearRoad(bx, by, 0.08)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, bx, by)) continue;
      const pr = 0.013 + rng() * 0.013;
      if (overlapsProp(bx, by, pr)) continue;
      if (rng() < 0.62) {
        props.push({ kind: "boulder", x: bx, y: by, r: pr, variant: Math.floor(rng() * 3) });
      } else {
        props.push({ kind: "stone", x: bx, y: by, r: 0.007 + rng() * 0.005, variant: Math.floor(rng() * 3) });
      }
    }
    const shrubCount = Math.round(shrubDensity * 16 * areaScale);
    for (let i = 0; i < shrubCount * 3; i++) {
      const bx = 0.06 + rng() * 0.88;
      const by = 0.06 + rng() * 0.88;
      if (nearRoad(bx, by, 0.07)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, bx, by)) continue;
      const pr = 0.012 + rng() * 0.01;
      if (overlapsProp(bx, by, pr)) continue;
      props.push({ kind: "shrub", x: bx, y: by, r: pr, variant: Math.floor(rng() * 3) });
    }
    const plainsLogs = Math.round(logDensity * 7 * areaScale);
    for (let i = 0; i < plainsLogs * 4 && props.filter((p) => p.kind === "log").length < plainsLogs; i++) {
      const lx = 0.08 + rng() * 0.84;
      const ly = 0.08 + rng() * 0.84;
      if (nearRoad(lx, ly, 0.08)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, lx, ly)) continue;
      const lr = 0.01 + rng() * 0.006;
      if (overlapsProp(lx, ly, lr)) continue;
      props.push({ kind: "log", x: lx, y: ly, r: lr, ang: rng() * Math.PI * 2, variant: Math.floor(rng() * 3) });
    }
    const plainsBranches = Math.round(shrubDensity * 10 * areaScale);
    for (let i = 0; i < plainsBranches * 2; i++) {
      const fx = 0.06 + rng() * 0.88;
      const fy = 0.06 + rng() * 0.88;
      if (nearRoad(fx, fy, 0.06)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, fx, fy)) continue;
      if (overlapsProp(fx, fy, 0.008)) continue;
      props.push({ kind: "branch", x: fx, y: fy, r: 0.008 + rng() * 0.005, ang: rng() * Math.PI * 2, variant: Math.floor(rng() * 3) });
    }
    // Smooth wooden fence strictly parallel to smoothed road, avoiding relief, water, and props!
    let activeFencePts = null;
    if (smoothRoad.length >= 12 && rng() < 0.85) {
      const startIdx = 2 + Math.floor(rng() * Math.max(1, smoothRoad.length - 14));
      const endIdx = Math.min(smoothRoad.length - 2, startIdx + 10 + Math.floor(rng() * 8));
      const side = rng() < 0.5 ? 1 : -1;
      const isValidFencePt = (fx, fy) => {
        if (fx < 0.04 || fx > 0.96 || fy < 0.04 || fy > 0.96) return false;
        if (distToSmoothRoad(fx, fy) < 0.062) return false;
        const gx = Math.max(0, Math.min(gw - 1, Math.floor(fx * gw)));
        const gy = Math.max(0, Math.min(gh - 1, Math.floor(fy * gh)));
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const sx = gx + ox, sy = gy + oy;
            if (sx >= 0 && sx < gw && sy >= 0 && sy < gh) {
              const idx = sy * gw + sx;
              if (elevation[idx] !== 0 || water[idx] === 1 || marsh[idx] === 1) return false;
            }
          }
        }
        for (const p of props) {
          if (Math.hypot(p.x - fx, p.y - fy) < Math.max(0.036, (p.r || 0.012) * 2.5)) return false;
        }
        return true;
      };
      const fencePts = [];
      for (let i = startIdx; i <= endIdx; i += 2) {
        const [rx, ry] = smoothRoad[i];
        const next = smoothRoad[Math.min(smoothRoad.length - 1, i + 2)];
        const prev = smoothRoad[Math.max(0, i - 2)];
        const dx = next[0] - prev[0], dy = next[1] - prev[1];
        const len = Math.hypot(dx, dy) || 1;
        const fx = rx + (-dy / len) * 0.078 * side;
        const fy = ry + (dx / len) * 0.078 * side;
        let ok = isValidFencePt(fx, fy);
        if (ok && fencePts.length > 0) {
          const [px, py] = fencePts[fencePts.length - 1];
          ok = isValidFencePt(px + (fx - px) * 0.25, py + (fy - py) * 0.25)
            && isValidFencePt((px + fx) * 0.5, (py + fy) * 0.5)
            && isValidFencePt(px + (fx - px) * 0.75, py + (fy - py) * 0.75);
        }
        if (ok) {
          fencePts.push([fx, fy]);
        } else if (fencePts.length >= 2) {
          break;
        } else {
          fencePts.length = 0;
        }
      }
      if (fencePts.length >= 2) {
        activeFencePts = fencePts;
        props.push({ kind: "fence", x: fencePts[0][0], y: fencePts[0][1], r: 0.01, pts: fencePts, stonewall: rng() < 0.38 });
      }
    }

    const nearFence = (tx, ty) => {
      if (!activeFencePts) return false;
      for (let i = 0; i < activeFencePts.length - 1; i++) {
        const [ax, ay] = activeFencePts[i], [bx, by] = activeFencePts[i + 1];
        const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / len2));
        if (Math.hypot(tx - (ax + dx * t), ty - (ay + dy * t)) < 0.045) return true;
      }
      return false;
    };

    const trees = [];
    const loneTrees = treeDensity <= 0.02 ? 0 : Math.round(treeDensity * 10 * areaScale);
    for (let i = 0; i < loneTrees * 5 && trees.length < loneTrees; i++) {
      const tx = 0.1 + rng() * 0.8;
      const ty = 0.1 + rng() * 0.8;
      if (nearRoad(tx, ty, 0.09) || nearFence(tx, ty)) continue;
      if (!canPlacePropSafe(elevation, water, solid, gw, gh, tx, ty)) continue;
      const r = rng();
      const style = r < 0.4 ? "oak" : r < 0.75 ? "oak2" : r < 0.9 ? "pine" : "pine2";
      trees.push({ x: tx, y: ty, r: 0.028 + rng() * 0.014, style });
    }

    const tufts = [];
    const tuftCount = opts.detailLevel === "limpo" ? 0 : Math.round((55 + featureDensity * 50) * areaScale);
    for (let i = 0; i < tuftCount * 2 && tufts.length < tuftCount; i++) {
      const tx = 0.04 + rng() * 0.92;
      const ty = 0.04 + rng() * 0.92;
      if (nearRoad(tx, ty, 0.06)) continue;
      tufts.push({ x: tx, y: ty, patch: rng() < 0.65 });
    }
    addRiverbankGravel(props, water, elevation, solid, gw, gh, nearRoad, rng, opts.detailLevel === "limpo" ? 0 : Math.round(12 * areaScale));
    if (opts.detailLevel !== "limpo") {
      if (road && road.length >= 3 && rng() < 0.45) {
        const rp = road[Math.floor(road.length * (0.25 + rng() * 0.5))];
        const wx = Math.max(0.08, Math.min(0.92, rp[0] + (rng() - 0.5) * 0.06));
        const wy = Math.max(0.08, Math.min(0.92, rp[1] + (rng() - 0.5) * 0.06));
        if (canPlacePropSafe(elevation, water, solid, gw, gh, wx, wy)) props.push({ kind: "wagon", x: wx, y: wy, r: 0.018, ang: rng() * Math.PI });
      }
      for (let attempt = 0; attempt < 40; attempt++) {
        const gx = 3 + Math.floor(rng() * (gw - 6)), gy = 3 + Math.floor(rng() * (gh - 6));
        if (elevation[gy * gw + gx] === 0 && elevation[(gy - 1) * gw + gx] >= 1 && water[gy * gw + gx] === 0) {
          props.push({ kind: "cavemouth", x: (gx + 0.5) / gw, y: (gy + 0.2) / gh, r: 0.022, ang: 0 });
          break;
        }
      }
    }

    return { biome: "planicie", cols, rows, gw, gh, solid, elevation, water, marsh, road, roadBranch, props, doors: [], trees, tufts, lilyPads: [], bridges };
  }

  function generateSwamp(opts) {
    const {
      cols, rows, seed,
      reliefIntensity = 0.5, reliefLevels = 2, reliefType = "misto",
      waterIntensity = 0.65, waterType = "lago",
      featureDensity = 0.5, treeDensity = featureDensity, shrubDensity = featureDensity, logDensity = featureDensity
    } = opts;
    const rng = NS.createRng(seed);
    const gw = cols * 3;
    const gh = rows * 3;
    const solid = createGrid(gw, gh, 0);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);

    applyMultiTierRelief(elevation, solid, gw, gh, seed, reliefIntensity * 0.75, reliefLevels, 0.042, reliefType, opts.hillIntensity, opts.pitIntensity);
    applyWaterLayer(water, elevation, solid, gw, gh, seed + 137, Math.max(0.15, waterIntensity), 0.045, opts, null, null, true, marsh);

    const road = buildWindingPath(rng);
    const bridges = [];
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i];
      const [bx, by] = road[i + 1];
      for (let s = 0; s <= 24; s++) {
        const t = s / 24;
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        const gx = Math.min(gw - 1, Math.floor(px * gw));
        const gy = Math.min(gh - 1, Math.floor(py * gh));
        if (water[gy * gw + gx] === 1 && s % 6 === 0 && rng() < 0.75) {
          bridges.push({ x: px, y: py, ang: Math.atan2(by - ay, bx - ax) });
        }
        carveCircle(water, gw, gh, px * gw, py * gh, 1.9, 0);
        carveCircle(elevation, gw, gh, px * gw, py * gh, 2.5, 0);
      }
    }
    // Connect nearby swamp lakes with shallow winding channels
    const lVis = new Uint8Array(gw * gh);
    const lakes = [];
    for (let y = 2; y < gh - 2; y++) {
      for (let x = 2; x < gw - 2; x++) {
        const idx = y * gw + x;
        if (water[idx] !== 1 || lVis[idx]) continue;
        const q = [x, y];
        lVis[idx] = 1;
        let sx = 0, sy = 0, cnt = 0;
        for (let h = 0; h < q.length; h += 2) {
          const cx = q[h], cy = q[h + 1];
          sx += cx; sy += cy; cnt++;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy, ni = ny * gw + nx;
            if (nx >= 1 && nx < gw - 1 && ny >= 1 && ny < gh - 1 && water[ni] === 1 && !lVis[ni]) {
              lVis[ni] = 1;
              q.push(nx, ny);
            }
          }
        }
        if (cnt >= 10) lakes.push({ x: sx / cnt, y: sy / cnt, size: cnt });
      }
    }
    lakes.sort((a, b) => b.size - a.size);
    for (let i = 0; i < Math.min(2, lakes.length - 1); i++) {
      const a = lakes[i], b = lakes[i + 1];
      const midX = (a.x + b.x) * 0.5 + (rng() - 0.5) * 8;
      const midY = (a.y + b.y) * 0.5 + (rng() - 0.5) * 8;
      for (let s = 0; s <= 18; s++) {
        const t = s / 18, u = 1 - t;
        const px = u * u * a.x + 2 * u * t * midX + t * t * b.x;
        const py = u * u * a.y + 2 * u * t * midY + t * t * b.y;
        carveCircle(water, gw, gh, px, py, 1.05, 1);
        carveCircle(elevation, gw, gh, px, py, 1.8, 0);
      }
    }

    // Optional central flooded basin with ring of dry islets (alternating with braided-channel layout)
    if (rng() < 0.45) {
      const cx = gw * 0.5 + (rng() - 0.5) * gw * 0.14;
      const cy = gh * 0.5 + (rng() - 0.5) * gh * 0.14;
      const basinR = Math.min(gw, gh) * 0.22;
      carveCircle(water, gw, gh, cx, cy, basinR, 1);
      carveCircle(elevation, gw, gh, cx, cy, basinR + 1.2, 0);
      const isletCount = 5;
      for (let k = 0; k < isletCount; k++) {
        const a = (k / isletCount) * Math.PI * 2 + rng() * 0.4;
        const ix = cx + Math.cos(a) * (basinR + 1.4);
        const iy = cy + Math.sin(a) * (basinR + 1.4);
        carveCircle(water, gw, gh, ix, iy, 2.2, 0);
      }
    }

    // Braided swamp channels & shallow marsh transition rims around open water
    for (let ch = 0; ch < 2; ch++) {
      const horiz = ch === 0 ? rng() < 0.5 : !true;
      const base = 0.25 + rng() * 0.5;
      const phase = rng() * Math.PI * 2;
      for (let s = 0; s <= 28; s++) {
        const t = s / 28;
        const wob = Math.sin(t * Math.PI * 2.5 + phase) * 0.14;
        const px = (horiz ? t : base + wob) * gw;
        const py = (horiz ? base + wob : t) * gh;
        carveCircle(water, gw, gh, px, py, 1.15, 1);
        carveCircle(elevation, gw, gh, px, py, 1.8, 0);
      }
    }
    // Slight dry knolls (+1) at the core of larger dry swamp islands
    const wSnap = water.slice();
    for (let y = 3; y < gh - 3; y++) {
      for (let x = 3; x < gw - 3; x++) {
        if (wSnap[y * gw + x] !== 0 || marsh[y * gw + x] !== 0 || elevation[y * gw + x] !== 0) continue;
        let dryCore = true;
        for (let oy = -2; oy <= 2 && dryCore; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            if (wSnap[(y + oy) * gw + (x + ox)] === 1) { dryCore = false; break; }
          }
        }
        if (dryCore && rng() < 0.35) elevation[y * gw + x] = 1;
      }
    }
    cleanReliefGrid(elevation, solid, gw, gh, 8, 6);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const idx = y * gw + x;
        if (water[idx] !== 0 || elevation[idx] !== 0) continue;
        if (water[idx - 1] === 1 || water[idx + 1] === 1 || water[idx - gw] === 1 || water[idx + gw] === 1) {
          if (rng() < 0.65) marsh[idx] = 1;
        }
      }
    }

    // Natural causeways (narrow winding dry-earth dikes) linking dry islands across the swamp
    const islandPts = [];
    for (let k = 0; k < 24 && islandPts.length < 3; k++) {
      const ix = Math.floor((0.15 + rng() * 0.7) * gw);
      const iy = Math.floor((0.15 + rng() * 0.7) * gh);
      if (water[iy * gw + ix] === 0 && elevation[iy * gw + ix] >= 0) islandPts.push([ix, iy]);
    }
    for (let i = 0; i < islandPts.length - 1; i++) {
      const [ax, ay] = islandPts[i], [bx, by] = islandPts[i + 1];
      const mx = (ax + bx) * 0.5 + (rng() - 0.5) * 6;
      const my = (ay + by) * 0.5 + (rng() - 0.5) * 6;
      for (let s = 0; s <= 24; s++) {
        const t = s / 24, u = 1 - t;
        const px = u * u * ax + 2 * u * t * mx + t * t * bx;
        const py = u * u * ay + 2 * u * t * my + t * t * by;
        carveCircle(water, gw, gh, px, py, 1.05, 0);
        carveCircle(marsh, gw, gh, px, py, 0.9, 0);
      }
    }

    // Ensure balanced dry tactical islands in Swamp (at least ~38% dry ground)
    let dryCells = 0;
    for (let i = 0; i < gw * gh; i++) if (water[i] === 0) dryCells++;
    if (dryCells < gw * gh * 0.38) {
      for (let isl = 0; isl < 3; isl++) {
        const ix = (0.2 + rng() * 0.6) * gw;
        const iy = (0.2 + rng() * 0.6) * gh;
        const rad = 3.4 + rng() * 1.4;
        for (let y = Math.max(2, Math.floor(iy - rad - 1)); y <= Math.min(gh - 3, Math.ceil(iy + rad + 1)); y++) {
          for (let x = Math.max(2, Math.floor(ix - rad - 1)); x <= Math.min(gw - 3, Math.ceil(ix + rad + 1)); x++) {
            const wob = NS.fbm2D(x * 0.22, y * 0.22, seed + 409 + isl * 17, 2) * 1.3;
            if (Math.hypot(x - ix, y - iy) < rad * 0.72 + wob) {
              water[y * gw + x] = 0;
              marsh[y * gw + x] = 0;
              elevation[y * gw + x] = 0;
            }
          }
        }
      }
    }
    // Ensure at least one spacious main dry island (>= 18 subcells) in Swamp
    const mainVis = new Uint8Array(gw * gh);
    let maxDryIsland = 0;
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const idx = y * gw + x;
        if (water[idx] !== 0 || mainVis[idx]) continue;
        const q = [idx];
        mainVis[idx] = 1;
        for (let h = 0; h < q.length; h++) {
          const c = q[h];
          for (const nb of [c - 1, c + 1, c - gw, c + gw]) {
            if (water[nb] === 0 && !mainVis[nb]) { mainVis[nb] = 1; q.push(nb); }
          }
        }
        if (q.length > maxDryIsland) maxDryIsland = q.length;
      }
    }
    if (maxDryIsland < 18) {
      const mx = (0.35 + rng() * 0.3) * gw;
      const my = (0.35 + rng() * 0.3) * gh;
      const mRad = 3.2;
      for (let y = Math.max(2, Math.floor(my - mRad - 1)); y <= Math.min(gh - 3, Math.ceil(my + mRad + 1)); y++) {
        for (let x = Math.max(2, Math.floor(mx - mRad - 1)); x <= Math.min(gw - 3, Math.ceil(mx + mRad + 1)); x++) {
          const wob = NS.fbm2D(x * 0.22, y * 0.22, seed + 577, 2) * 0.9;
          if (Math.hypot(x - mx, y - my) < mRad * 0.78 + wob) {
            water[y * gw + x] = 0;
            marsh[y * gw + x] = 0;
            elevation[y * gw + x] = 0;
          }
        }
      }
    }

    // Remove tiny unplayable 1-5 subcell dry specks surrounded by swamp water
    const dryVis = new Uint8Array(gw * gh);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const idx = y * gw + x;
        if (water[idx] !== 0 || dryVis[idx]) continue;
        const comp = [idx];
        dryVis[idx] = 1;
        for (let h = 0; h < comp.length; h++) {
          const c = comp[h];
          for (const nb of [c - 1, c + 1, c - gw, c + gw]) {
            if (water[nb] === 0 && !dryVis[nb]) { dryVis[nb] = 1; comp.push(nb); }
          }
        }
        if (comp.length < 6) {
          for (const c of comp) { water[c] = 1; marsh[c] = 0; }
        }
      }
    }
    cleanReliefGrid(elevation, solid, gw, gh, 8, 7);

    const areaScale = Math.max(0.45, Math.min(2.4, (cols * rows) / (24 * 16)));
    const trees = [];
    const treeCount = treeDensity <= 0.02 ? 0 : Math.round((3 + treeDensity * 19) * areaScale);
    for (let i = 0; i < treeCount * 3 && trees.length < treeCount; i++) {
      const tx = 0.06 + rng() * 0.88;
      const ty = 0.06 + rng() * 0.88;
      const rad = 0.028 + rng() * 0.02;
      if (trees.some((tr) => Math.hypot(tr.x - tx, tr.y - ty) < (tr.r + rad) * 0.9)) continue;
      const gx = Math.min(gw - 1, Math.floor(tx * gw));
      const gy = Math.min(gh - 1, Math.floor(ty * gh));
      const inWater = water[gy * gw + gx] === 1;
      trees.push({ x: tx, y: ty, r: rad, style: inWater ? (rng() < 0.65 ? "mangrove" : "dead") : (rng() < 0.5 ? "dead" : "oak") });
    }

    const props = [];
    const nearBridge = (px, py) => bridges.some((br) => Math.hypot(br.x - px, br.y - py) < 0.045);
    const logCount = Math.round(logDensity * 10 * areaScale);
    for (let i = 0; i < logCount * 3 && props.length < logCount; i++) {
      const lx = 0.08 + rng() * 0.84;
      const ly = 0.08 + rng() * 0.84;
      if (nearBridge(lx, ly)) continue;
      const gx = Math.min(gw - 2, Math.max(1, Math.floor(lx * gw)));
      const gy = Math.min(gh - 2, Math.max(1, Math.floor(ly * gh)));
      if (water[gy * gw + gx] === 1) continue;
      const nearShore = water[(gy - 1) * gw + gx] === 1 || water[(gy + 1) * gw + gx] === 1 || water[gy * gw + gx - 1] === 1 || water[gy * gw + gx + 1] === 1 || marsh[gy * gw + gx] === 1;
      if (!nearShore && rng() < 0.7) continue;
      props.push({ kind: "log", x: lx, y: ly, r: 0.011 + rng() * 0.007, ang: rng() * Math.PI * 2, variant: Math.floor(rng() * 4) });
    }

    const tufts = [];
    const swampTuftCount = Math.round(45 * areaScale);
    for (let i = 0; i < swampTuftCount; i++) {
      const tx = 0.05 + rng() * 0.9;
      const ty = 0.05 + rng() * 0.9;
      const gx = Math.min(gw - 1, Math.floor(tx * gw));
      const gy = Math.min(gh - 1, Math.floor(ty * gh));
      if (water[gy * gw + gx] === 0) tufts.push({ x: tx, y: ty, patch: rng() < 0.5 });
    }

    const lilyPads = [];
    const floraCount = Math.round((20 + shrubDensity * 90) * areaScale);
    for (let i = 0; i < floraCount; i++) {
      const px = 0.04 + rng() * 0.92;
      const py = 0.04 + rng() * 0.92;
      if (nearBridge(px, py)) continue;
      if (props.some((p) => Math.hypot(p.x - px, p.y - py) < 0.022)) continue;
      const gx = Math.min(gw - 1, Math.floor(px * gw));
      const gy = Math.min(gh - 1, Math.floor(py * gh));
      if (water[gy * gw + gx] === 1) {
        if (rng() < 0.58) {
          if (lilyPads.some((lp) => Math.hypot(lp.x - px, lp.y - py) < 0.018)) continue;
          lilyPads.push({ x: px, y: py, r: 0.007 + rng() * 0.008, rot: rng() * Math.PI * 2, flower: rng() < 0.28 });
        } else {
          props.push({ kind: "cattail", x: px, y: py, r: 0.015 + rng() * 0.009 });
        }
      } else {
        if (rng() < 0.55) {
          props.push({ kind: "rosette", x: px, y: py, r: 0.013 + rng() * 0.009, rot: rng() * Math.PI * 2 });
        } else if (rng() < 0.45) {
          props.push({ kind: "cattail", x: px, y: py, r: 0.014 + rng() * 0.008 });
        }
      }
    }

    return { biome: "pantano", cols, rows, gw, gh, solid, elevation, water, marsh, road: null, props, doors: [], trees, tufts, lilyPads, bridges };
  }

  function generateDesert(opts) {
    const {
      cols, rows, seed, hasRoad = true,
      desertTerrain = "misto", desertOasis = true,
      reliefIntensity = 0.55, reliefLevels = 2, reliefType = "misto",
      waterIntensity = 0.0, rockDensity = 0.4, shrubDensity = 0.35
    } = opts;
    const rng = NS.createRng(seed);
    const gw = cols * 3;
    const gh = rows * 3;
    const solid = createGrid(gw, gh, 0);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);
    const areaScale = Math.max(0.45, Math.min(2.4, (cols * rows) / (24 * 16)));

    // 1. Sandstone mesas & continuous canyon walls
    if (desertTerrain !== "dunas") {
      const canyonInt = desertTerrain === "canion" ? Math.max(0.55, reliefIntensity) : reliefIntensity * 0.75;
      const canyonLv = desertTerrain === "canion" ? Math.max(2, reliefLevels) : reliefLevels;
      applyMultiTierRelief(elevation, solid, gw, gh, seed, canyonInt, canyonLv, 0.034, reliefType, opts.hillIntensity, opts.pitIntensity);
      if (desertTerrain === "canion") {
        // Carve a varied diagonal/S-curve sandstone canyon valley (with optional Y-fork) flanked by raised canyon rims
        const cAng = rng() * Math.PI;
        const ca = Math.cos(cAng), sa = Math.sin(cAng);
        const hasFork = rng() < 0.45;
        const forkAngle = cAng + (rng() < 0.5 ? 0.75 : -0.75);
        const fca = Math.cos(forkAngle), fsa = Math.sin(forkAngle);
        const phase = rng() * Math.PI * 2;
        for (let y = 1; y < gh - 1; y++) {
          for (let x = 1; x < gw - 1; x++) {
            const nx = x / gw - 0.5, ny = y / gh - 0.5;
            const u = nx * ca + ny * sa;
            const v = -nx * sa + ny * ca;
            const curve = Math.sin(u * Math.PI * 2.2 + phase) * 0.11;
            let dist = Math.abs(v - curve);
            if (hasFork && u > 0) {
              const fv = -nx * fsa + ny * fca;
              dist = Math.min(dist, Math.abs(fv));
            }
            const wob = (NS.fbm2D(x * 0.09, y * 0.09, seed + 701, 2) - 0.5) * 0.08;
            const gorgeMod = 0.04 * Math.sin(u * Math.PI * 3.0 + phase);
            if (dist + wob < 0.13 + gorgeMod) {
              elevation[y * gw + x] = 0; // Canyon valley floor (wide basins + narrow slot-canyon gorges)
            } else if (dist + wob > 0.21 + gorgeMod * 0.5 && elevation[y * gw + x] <= 0) {
              elevation[y * gw + x] = dist + wob > 0.34 && canyonLv >= 2 ? 2 : 1; // Flanking sandstone walls
            }
          }
        }
      }
      // Concentric sandstone terraces: ensure every +2 mesa top sits on a +1 ledge
      const elSnap = elevation.slice();
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          if (elSnap[y * gw + x] < 2) continue;
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const ni = (y + oy) * gw + (x + ox);
              if (elevation[ni] <= 0) elevation[ni] = 1;
            }
          }
        }
      }
      // 1-2 isolated sandstone buttes inside wide canyon valleys
      if (desertTerrain === "canion") {
        let buttes = 0;
        for (let attempt = 0; attempt < 25 && buttes < 2; attempt++) {
          const bx = Math.floor((0.2 + rng() * 0.6) * gw);
          const by = Math.floor((0.2 + rng() * 0.6) * gh);
          let flatValley = true;
          for (let oy = -3; oy <= 3 && flatValley; oy++) {
            for (let ox = -3; ox <= 3; ox++) {
              if (elevation[(by + oy) * gw + (bx + ox)] !== 0) { flatValley = false; break; }
            }
          }
          if (!flatValley) continue;
          carveCircle(elevation, gw, gh, bx, by, 2.2, 1);
          carveCircle(elevation, gw, gh, bx, by, 1.1, 2);
          buttes++;
        }
      }
    }

    // 2. Optional river / wadi from water sliders & caravan trail (generated before oasis so oasis never gets bisected!)
    applyWaterLayer(water, elevation, solid, gw, gh, seed + 211, waterIntensity * 0.5, 0.045, opts, null, null, opts.riverContinuous !== false, null);
    const road = hasRoad ? buildWindingPath(rng) : null;
    let roadBranch = null;
    if (road && road.length >= 4 && rng() < 0.4) {
      const mid = road[Math.floor(road.length * 0.5)];
      const goTop = mid[1] > 0.5;
      const tx = Math.max(0.12, Math.min(0.88, mid[0] + (rng() - 0.5) * 0.35));
      const ty = goTop ? -0.02 : 1.02;
      roadBranch = [mid, [(mid[0] + tx) * 0.5 + (rng() - 0.5) * 0.08, (mid[1] + ty) * 0.5], [tx, ty]];
    }
    const nearRoad = (px, py, d) => road && road.some(([rx, ry]) => Math.hypot(rx - px, ry - py) < d);

    // 3. Desert Oasis (placed cleanly away from the caravan trail so the pool stays intact!)
    const trees = [];
    const oasisCenters = [];
    if (desertOasis) {
      let ox = (0.28 + rng() * 0.44) * gw;
      let oy = (0.28 + rng() * 0.44) * gh;
      for (let attempt = 0; attempt < 24; attempt++) {
        const cx = 0.2 + rng() * 0.6;
        const cy = 0.2 + rng() * 0.6;
        if (!nearRoad(cx, cy, 0.16)) { ox = cx * gw; oy = cy * gh; break; }
      }
      const rx = 3.2 + rng() * 1.4;
      const ry = 2.4 + rng() * 1.1;
      const ang = (rng() - 0.5) * 1.4;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const oasisElev = desertTerrain !== "dunas" && rng() < 0.35 ? 1 : -1;
      const oasisShape = rng() < 0.34 ? "crescent" : rng() < 0.68 ? "twin" : "oval";
      for (let y = Math.max(2, Math.floor(oy - 6)); y <= Math.min(gh - 3, Math.ceil(oy + 6)); y++) {
        for (let x = Math.max(2, Math.floor(ox - 6)); x <= Math.min(gw - 3, Math.ceil(ox + 6)); x++) {
          const dx = x - ox, dy = y - oy;
          const lx = (dx * ca - dy * sa) / rx;
          const ly = (dx * sa + dy * ca) / ry;
          const wob = NS.fbm2D(x * 0.18, y * 0.18, seed + 307, 2) * 0.45;
          const d = Math.hypot(lx, ly);
          let isWater = d < 0.78 + wob;
          if (oasisShape === "crescent" && isWater) {
            const cutD = Math.hypot((dx * ca - dy * sa - rx * 0.42) / (rx * 0.62), (dx * sa + dy * ca) / (ry * 0.62));
            if (cutD < 0.75) isWater = false;
          } else if (oasisShape === "twin") {
            const dA = Math.hypot((dx * ca - dy * sa + rx * 0.48) / (rx * 0.55), (dx * sa + dy * ca) / (ry * 0.7));
            const dB = Math.hypot((dx * ca - dy * sa - rx * 0.48) / (rx * 0.55), (dx * sa + dy * ca) / (ry * 0.7));
            const trickle = Math.abs(dx * sa + dy * ca) < 0.6 && Math.abs(dx * ca - dy * sa) < rx * 0.5;
            isWater = dA < 0.8 + wob * 0.5 || dB < 0.8 + wob * 0.5 || trickle;
          }
          if (isWater) {
            water[y * gw + x] = 1;
            elevation[y * gw + x] = oasisElev;
          } else if (d < 1.35 + wob) {
            elevation[y * gw + x] = oasisElev; // Natural sunken depression or raised terrace rim
          }
        }
      }
      oasisCenters.push({ x: ox / gw, y: oy / gh, r: Math.max(rx, ry) / Math.min(gw, gh) });
      const palmCount = 3 + Math.floor(rng() * 2);
      for (let p = 0; p < palmCount; p++) {
        const pa = (p / palmCount) * Math.PI * 2 + rng() * 0.5;
        const px = (ox + Math.cos(pa) * (rx + 1.6)) / gw;
        const py = (oy + Math.sin(pa) * (ry + 1.6)) / gh;
        const gx = Math.max(0, Math.min(gw - 1, Math.floor(px * gw)));
        const gy = Math.max(0, Math.min(gh - 1, Math.floor(py * gh)));
        if (water[gy * gw + gx] === 0 && !nearRoad(px, py, 0.05)) {
          trees.push({ x: px, y: py, r: 0.026 + rng() * 0.01, style: "palm" });
        }
      }
    }

    const dunes = [];
    if (desertTerrain !== "canion") {
      const duneCount = desertTerrain === "dunas" ? 4 : 2;
      const windAng = (rng() - 0.5) * 0.45;
      const ca = Math.cos(windAng), sa = Math.sin(windAng);
      for (let d = 0; d < duneCount; d++) {
        const baseY = (d + 0.5) / duneCount + (rng() - 0.5) * 0.08;
        const pts = [];
        const segs = 26;
        const phase = rng() * Math.PI * 2;
        const amp = 0.055 + rng() * 0.04;
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const lx = (u - 0.5) * 0.90;
          const ly = Math.sin(u * Math.PI * 2 + phase) * amp;
          const px = 0.5 + lx * ca - ly * sa;
          const py = baseY + lx * sa + ly * ca;
          if (px < 0.03 || px > 0.97 || py < 0.03 || py > 0.97) continue;
          const gx = Math.floor(px * gw), gy = Math.floor(py * gh);
          const nearOasis = oasisCenters.some((oa) => Math.hypot(px - oa.x, py - oa.y) < oa.r * 1.45);
          if (!nearOasis && elevation[gy * gw + gx] === 0 && water[gy * gw + gx] === 0) {
            pts.push([px, py]);
          } else if (pts.length >= 4) {
            dunes.push({ pts: pts.slice(), windAng });
            pts.length = 0;
          } else {
            pts.length = 0;
          }
        }
        if (pts.length >= 4) dunes.push({ pts, windAng });
      }
      // Y-fork dune bifurcation on 1-2 main ridges
      const baseCount = dunes.length;
      for (let i = 0; i < Math.min(2, baseCount); i++) {
        const src = dunes[i].pts;
        if (src.length < 8) continue;
        const forkIdx = Math.floor(src.length * (0.35 + rng() * 0.3));
        const [fx, fy] = src[forkIdx];
        const fAng = dunes[i].windAng + (rng() < 0.5 ? 0.55 : -0.55);
        const branch = [[fx, fy]];
        for (let s = 1; s <= 7; s++) {
          const px = fx + Math.cos(fAng) * s * 0.032;
          const py = fy + Math.sin(fAng) * s * 0.032;
          if (px < 0.04 || px > 0.96 || py < 0.04 || py > 0.96) break;
          const gx = Math.floor(px * gw), gy = Math.floor(py * gh);
          if (elevation[gy * gw + gx] !== 0 || water[gy * gw + gx] !== 0) break;
          branch.push([px, py]);
        }
        if (branch.length >= 4) dunes.push({ pts: branch, windAng: fAng });
      }
    }

    const bridges = [];
    if (desertTerrain === "canion") {
      // Optional natural sandstone arch crossing a narrow canyon gorge
      for (let attempt = 0; attempt < 90 && bridges.length < 1; attempt++) {
        const gx = 4 + Math.floor(rng() * (gw - 8));
        const gy = 4 + Math.floor(rng() * (gh - 8));
        if (elevation[gy * gw + gx] !== 0 || water[gy * gw + gx] !== 0 || nearRoad(gx / gw, gy / gh, 0.08)) continue;
        if (elevation[gy * gw + (gx - 2)] >= 1 && elevation[gy * gw + (gx + 2)] >= 1) {
          bridges.push({ x: gx / gw, y: gy / gh, ang: 0, lenCells: 1.3, style: "stone" });
        } else if (elevation[(gy - 2) * gw + gx] >= 1 && elevation[(gy + 2) * gw + gx] >= 1) {
          bridges.push({ x: gx / gw, y: gy / gh, ang: Math.PI / 2, lenCells: 1.3, style: "stone" });
        }
      }
    }
    if (road) {
      for (let i = 0; i < road.length - 1; i++) {
        const [ax, ay] = road[i], [bx, by] = road[i + 1];
        for (let s = 0; s <= 20; s++) {
          const t = s / 20;
          const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
          const gx = Math.min(gw - 1, Math.floor(px * gw)), gy = Math.min(gh - 1, Math.floor(py * gh));
          if (water[gy * gw + gx] === 1 && s % 6 === 0 && rng() < 0.65) {
            bridges.push({ x: px, y: py, ang: Math.atan2(by - ay, bx - ax) });
          }
          carveCircle(elevation, gw, gh, px * gw, py * gh, 2.6, 0);
          carveCircle(water, gw, gh, px * gw, py * gh, 1.5, 0);
        }
      }
    }
    cleanReliefGrid(elevation, solid, gw, gh, 8, 7);

    // Natural sandstone stepped ramps connecting canyon floor to raised mesa tops along straight cliff edges
    const rockSteps = [];
    if (desertTerrain !== "dunas") {
      for (let attempt = 0; attempt < 240 && rockSteps.length < 2; attempt++) {
        const gx = 4 + Math.floor(rng() * (gw - 8));
        const gy = 4 + Math.floor(rng() * (gh - 8));
        if (elevation[gy * gw + gx] !== 0 || water[gy * gw + gx] === 1) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const hx = gx + dx, hy = gy + dy;
          const px = -dy, py = dx;
          // Require a clean straight 3-cell cliff segment (no sharp tips/corners!)
          const valleyOk =
            elevation[gy * gw + gx] === 0 &&
            elevation[(gy + py) * gw + (gx + px)] === 0 &&
            elevation[(gy - py) * gw + (gx - px)] === 0 &&
            elevation[(gy - dy) * gw + (gx - dx)] === 0;
          const plateauOk =
            elevation[hy * gw + hx] === 1 &&
            elevation[(hy + py) * gw + (hx + px)] === 1 &&
            elevation[(hy - py) * gw + (hx - px)] === 1 &&
            elevation[(hy + dy) * gw + (hx + dx)] >= 1;
          if (!valleyOk || !plateauOk) continue;
          if (water[hy * gw + hx] === 1 || water[(gy - dy) * gw + (gx - dx)] === 1) continue;
          const mx = (gx + 0.5 + dx * 0.5) / gw;
          const my = (gy + 0.5 + dy * 0.5) / gh;
          if (nearRoad(mx, my, 0.06)) continue;
          if (rockSteps.some((st) => Math.hypot((st.ax + st.bx) * 0.5 - mx, (st.ay + st.by) * 0.5 - my) < 0.22)) continue;
          rockSteps.push({
            ax: mx - (px * 1.15) / gw,
            ay: my - (py * 1.15) / gh,
            bx: mx + (px * 1.15) / gw,
            by: my + (py * 1.15) / gh,
            dirX: -dx,
            dirY: -dy,
            count: 4
          });
          break;
        }
      }
    }

    const props = [];
    const rocksCount = Math.round(rockDensity * 9 * areaScale);
    for (let i = 0; i < rocksCount * 2; i++) {
      const bx = 0.08 + rng() * 0.84, by = 0.08 + rng() * 0.84;
      if (nearRoad(bx, by, 0.06) || !canPlacePropSafe(elevation, water, solid, gw, gh, bx, by)) continue;
      if (props.some((p) => Math.hypot(p.x - bx, p.y - by) < 0.04)) continue;
      props.push({ kind: "boulder", x: bx, y: by, r: 0.011 + rng() * 0.008, variant: Math.floor(rng() * 3) });
    }
    const scrubCount = Math.round(shrubDensity * 8 * areaScale);
    for (let i = 0; i < scrubCount * 2; i++) {
      const sx = 0.08 + rng() * 0.84, sy = 0.08 + rng() * 0.84;
      if (nearRoad(sx, sy, 0.06) || !canPlacePropSafe(elevation, water, solid, gw, gh, sx, sy)) continue;
      if (props.some((p) => Math.hypot(p.x - sx, p.y - sy) < 0.035)) continue;
      props.push({ kind: rng() < 0.48 ? "cactus" : "shrub", x: sx, y: sy, r: 0.01 + rng() * 0.005, variant: rng() < 0.5 ? 2 : 0 });
    }

    const tufts = [];
    const tuftCount = Math.round(18 * areaScale);
    for (let i = 0; i < tuftCount; i++) {
      const tx = 0.06 + rng() * 0.88, ty = 0.06 + rng() * 0.88;
      if (nearRoad(tx, ty, 0.05)) continue;
      const gx = Math.floor(tx * gw), gy = Math.floor(ty * gh);
      if (water[gy * gw + gx] === 0) tufts.push({ x: tx, y: ty, patch: false });
    }

    const dryBeds = [];
    for (let b = 0; b < 6 && dryBeds.length < 2; b++) {
      const bx = 0.16 + rng() * 0.68, by = 0.16 + rng() * 0.68;
      const gx = Math.floor(bx * gw), gy = Math.floor(by * gh);
      const nearOasis = oasisCenters.some((oa) => Math.hypot(bx - oa.x, by - oa.y) < oa.r * 1.8);
      const nearDune = dunes.some((dn) => dn.pts.some(([dx, dy]) => Math.hypot(bx - dx, by - dy) < 0.1));
      if (!nearOasis && !nearDune && elevation[gy * gw + gx] <= 0 && water[gy * gw + gx] === 0 && !nearRoad(bx, by, 0.12)) {
        dryBeds.push({ x: bx, y: by, rx: 0.055 + rng() * 0.03, ry: 0.035 + rng() * 0.02, ang: (rng() - 0.5) * 1.6 });
      }
    }

    return { biome: "deserto", cols, rows, gw, gh, solid, elevation, water, marsh, road, props, doors: [], trees, tufts, lilyPads: [], bridges, dunes, oasisCenters, dryBeds, rockSteps };
  }

  NS.generateForest = generateForest;
  NS.generatePlains = generatePlains;
  NS.generateSwamp = generateSwamp;
  NS.generateDesert = generateDesert;
})(window);
