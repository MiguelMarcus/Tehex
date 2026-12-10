/* Procedural Biome Generators: Masmorra Construida, Caverna Natural (CA), Floresta, Planicie, Pantano */
(function (global) {
  "use strict";

  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function createGrid(w, h, fill = 0) {
    const arr = new Int8Array(w * h);
    if (fill !== 0) arr.fill(fill);
    return arr;
  }

  function carveCircle(grid, w, h, cx, cy, r, val) {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(h - 1, Math.ceil(cy + r));
    const rSq = r * r;
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= rSq) grid[y * w + x] = val;
      }
    }
  }

  function buildWindingPath(rng) {
    const horizontal = rng() < 0.55;
    const pts = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      if (horizontal) pts.push([t, 0.25 + rng() * 0.5]);
      else pts.push([0.25 + rng() * 0.5, t]);
    }
    return pts;
  }

  // Concentric multi-tier stepped elevation with independent hillIntensity and pitIntensity
  function applyMultiTierRelief(elevation, solid, gw, gh, seed, reliefIntensity, reliefLevels, freq = 0.036, reliefType = "misto", hillIntensity, pitIntensity) {
    const hInt = hillIntensity !== undefined ? hillIntensity : (reliefType === "buraco" ? 0 : reliefIntensity);
    const pInt = pitIntensity !== undefined ? pitIntensity : (reliefType === "colina" ? 0 : reliefIntensity);
    if ((hInt <= 0.02 && pInt <= 0.02) || reliefType === "nenhum") return;
    const levels = Math.max(1, Math.min(4, Math.round(reliefLevels || 2)));
    const startHigh = 0.68 - hInt * 0.22;
    const maxN = 0.84;
    const span = Math.max(0.08, maxN - startHigh);
    const pitThresh = 0.26 + pInt * 0.1;

    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const idx = y * gw + x;
        if (solid[idx] === 1) continue;
        // Light domain warping creates connected ridge chains & related valleys
        const wx = x + (NS.fbm2D(x * 0.03, y * 0.03, seed + 17, 2) - 0.5) * 9;
        const wy = y + (NS.fbm2D(x * 0.03, y * 0.03, seed + 53, 2) - 0.5) * 9;
        const n = NS.fbm2D(wx * (freq * 0.8), wy * (freq * 0.8), seed + 91, 4);
        if (hInt > 0.02 && n >= startHigh) {
          const frac = Math.min(0.999, (n - startHigh) / span);
          elevation[idx] = 1 + Math.floor(frac * levels);
        } else if (pInt > 0.02 && n < pitThresh) {
          elevation[idx] = -1;
        }
      }
    }
    cleanReliefGrid(elevation, solid, gw, gh, 12, 10);
  }

  // Remove 1-cell relief spurs and tiny disconnected plateau/pit fragments
  function cleanReliefGrid(elevation, solid, gw, gh, minPos = 8, minNeg = 7) {
    for (let pass = 0; pass < 2; pass++) {
      const nextEl = elevation.slice();
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const i = y * gw + x;
          if (solid[i] === 1) continue;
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
    const prune = (isPos, minSize) => {
      const vis = new Uint8Array(gw * gh);
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const idx = y * gw + x;
          const ok = isPos ? elevation[idx] > 0 : elevation[idx] < 0;
          if (!ok || vis[idx]) continue;
          const comp = [idx];
          vis[idx] = 1;
          for (let h = 0; h < comp.length; h++) {
            const c = comp[h];
            for (const nb of [c - 1, c + 1, c - gw, c + gw]) {
              const ok2 = isPos ? elevation[nb] > 0 : elevation[nb] < 0;
              if (ok2 && !vis[nb]) { vis[nb] = 1; comp.push(nb); }
            }
          }
          if (comp.length < minSize) {
            for (const c of comp) elevation[c] = 0;
          }
        }
      }
    };
    prune(true, minPos);
    prune(false, minNeg);
  }

  // Universal water layer controlled by independent lakeIntensity, riverIntensity, marshIntensity
  function applyWaterLayer(water, elevation, solid, gw, gh, seed, waterIntensity, freq = 0.045, waterOpts = "lago", road = null, bridges = null, riverContinuous = true, marsh = null) {
    const optsObj = typeof waterOpts === "object" && waterOpts !== null ? waterOpts : null;
    const waterType = optsObj ? (optsObj.waterType || "lago") : waterOpts;
    const lakeInt = optsObj && optsObj.lakeIntensity !== undefined ? optsObj.lakeIntensity : ((optsObj?.hasLake ?? (waterType === "lago" || waterType === "misto")) ? waterIntensity : 0);
    const riverInt = optsObj && optsObj.riverIntensity !== undefined ? optsObj.riverIntensity : ((optsObj?.hasRiver ?? (waterType === "rio" || waterType === "misto")) ? waterIntensity : 0);
    const marshInt = optsObj && optsObj.marshIntensity !== undefined ? optsObj.marshIntensity : ((optsObj?.hasMarsh ?? (waterType === "charco")) ? waterIntensity : 0);
    if (lakeInt <= 0.02 && riverInt <= 0.02 && marshInt <= 0.02) return;

    if (lakeInt > 0.02) {
      const thresh = 0.22 + lakeInt * 0.44;
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const idx = y * gw + x;
          if (solid[idx] === 1 || elevation[idx] > 0) continue;
          const n = NS.fbm2D(x * freq, y * freq, seed + 313, 3);
          if (n < thresh) {
            water[idx] = 1;
            elevation[idx] = 0;
          }
        }
      }
    }
    if (marshInt > 0.02 && marsh) {
      // Marsh = clusters of small puddles & water-filled holes concentrated around larger water bodies (or boggy zones)
      let hasWater = false;
      const nearWater = createGrid(gw, gh, 0);
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          if (water[y * gw + x] === 1) {
            hasWater = true;
            for (let oy = -7; oy <= 7; oy++) {
              for (let ox = -7; ox <= 7; ox++) {
                const nx = x + ox, ny = y + oy;
                if (nx >= 0 && nx < gw && ny >= 0 && ny < gh && ox * ox + oy * oy <= 49) {
                  nearWater[ny * gw + nx] = 1;
                }
              }
            }
          }
        }
      }
      const puddleThresh = 0.60 - marshInt * 0.14;
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const idx = y * gw + x;
          if (solid[idx] === 1 || elevation[idx] > 0 || water[idx] === 1) continue;
          const inDep = elevation[idx] < 0;
          const zoneN = NS.fbm2D(x * 0.055, y * 0.055, seed + 877, 2);
          const inZone = inDep || (hasWater ? (nearWater[idx] === 1 || zoneN < 0.34 + marshInt * 0.12) : (zoneN < 0.42 + marshInt * 0.22));
          if (!inZone) continue;
          const puddleN = NS.fbm2D(x * 0.36, y * 0.36, seed + 881, 2);
          const bonus = (nearWater[idx] === 1 ? 0.04 : 0) + (inDep ? 0.10 : 0);
          if (puddleN + bonus > puddleThresh) {
            marsh[idx] = 1;
            if (!inDep) elevation[idx] = 0;
          }
        }
      }
    }
    if (riverInt > 0.02) {
      const rng = NS.createRng(seed + 419);
      const roadHoriz = road && road.length >= 2 && Math.abs(road[road.length - 1][0] - road[0][0]) >= Math.abs(road[road.length - 1][1] - road[0][1]);
      const verticalRiver = road ? roadHoriz : rng() < 0.55;

      // If lakes exist, route the river directly through a lake cluster so lakes connect to the river!
      let targetLakeX = null, targetLakeY = null;
      if (lakeInt > 0.02) {
        let sumX = 0, sumY = 0, count = 0;
        for (let y = 2; y < gh - 2; y++) {
          for (let x = 2; x < gw - 2; x++) {
            if (water[y * gw + x] === 1) {
              sumX += x / gw;
              sumY += y / gh;
              count++;
            }
          }
        }
        if (count > 0) {
          targetLakeX = sumX / count;
          targetLakeY = sumY / count;
        }
      }

      const amp = 0.11 + rng() * 0.12;
      const phase = rng() * Math.PI * 2;
      const meanderAt = (t) =>
        Math.sin(t * Math.PI * 2.2 + phase) * amp + Math.sin(t * Math.PI * 4.4 + phase * 0.6) * (amp * 0.25) + (NS.fbm2D(t * 6, 1.5, seed + 521, 2) - 0.5) * 0.08;
      let basePos = 0.25 + rng() * 0.5;
      if (targetLakeX !== null) {
        const tTarget = verticalRiver ? targetLakeY : targetLakeX;
        const posTarget = verticalRiver ? targetLakeX : targetLakeY;
        basePos = posTarget - meanderAt(tTarget);
      }

      const halfW = 1.25 + riverInt * 2.35;
      const tMin = riverContinuous ? -0.04 : 0.12;
      const tMax = riverContinuous ? 1.04 : 0.88;
      const steps = Math.max(gw, gh) * 2;
      for (let s = 0; s <= steps; s++) {
        const t = tMin + (s / steps) * (tMax - tMin);
        const meander = meanderAt(t);
        const rx = (verticalRiver ? basePos + meander : t) * gw;
        const ry = (verticalRiver ? t : basePos + meander) * gh;
        let rHere = Math.max(0.85, halfW + Math.sin(t * Math.PI * 3.5 + seed) * 0.55 + (NS.fbm2D(rx * 0.18, ry * 0.18, seed + 613, 2) - 0.5) * 1.15);
        // Natural shallow ford narrowing where a road crosses the river
        const nearRoadFord = road && road.some(([px, py]) => Math.hypot(px - rx / gw, py - ry / gh) < 0.065);
        if (nearRoadFord) rHere = Math.max(0.8, rHere * 0.82);
        const valleyR = rHere + (Math.abs(meander) > amp * 0.45 ? 2.1 : 1.5);
        const x0 = Math.max(0, Math.floor(rx - valleyR));
        const x1 = Math.min(gw - 1, Math.ceil(rx + valleyR));
        const y0 = Math.max(0, Math.floor(ry - valleyR));
        const y1 = Math.min(gh - 1, Math.ceil(ry + valleyR));
        const hasSandbar = !nearRoadFord && rHere >= 2.35 && Math.sin(t * Math.PI * 5.0 + seed * 0.3) > 0.72;
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (solid[y * gw + x] !== 0) continue;
            const d = Math.hypot(x - rx, y - ry);
            if (hasSandbar && d <= rHere * 0.34) {
              water[y * gw + x] = 0; // Small mid-stream sandbar/islet
              elevation[y * gw + x] = 0;
            } else if (d <= rHere) {
              water[y * gw + x] = 1;
              elevation[y * gw + x] = 0;
            } else if (d <= valleyR && elevation[y * gw + x] > 0) {
              elevation[y * gw + x] = 0; // Gentle flat riverbank valley before cliffs
            }
          }
        }
      }
      // If non-continuous river, terminate cleanly in a small natural terminal basin/pond
      if (!riverContinuous) {
        const endM = meanderAt(tMax);
        const ex = (verticalRiver ? basePos + endM : tMax) * gw;
        const ey = (verticalRiver ? tMax : basePos + endM) * gh;
        const basinR = halfW + 1.4;
        for (let y = Math.max(1, Math.floor(ey - basinR)); y <= Math.min(gh - 2, Math.ceil(ey + basinR)); y++) {
          for (let x = Math.max(1, Math.floor(ex - basinR)); x <= Math.min(gw - 2, Math.ceil(ex + basinR)); x++) {
            if (solid[y * gw + x] === 0 && Math.hypot(x - ex, y - ey) <= basinR) {
              water[y * gw + x] = 1;
              elevation[y * gw + x] = 0;
            }
          }
        }
      }
      // Y-tributary stream joining the main river on medium/large maps
      if (riverInt > 0.25 && gw * gh >= 1800) {
        const tJoin = 0.42 + rng() * 0.24;
        const joinPos = basePos + meanderAt(tJoin);
        const jx = (verticalRiver ? joinPos : tJoin) * gw;
        const jy = (verticalRiver ? tJoin : joinPos) * gh;
        const sideSign = joinPos > 0.5 ? -1 : 1;
        const sx = (verticalRiver ? Math.max(0.02, Math.min(0.98, joinPos + sideSign * (0.28 + rng() * 0.14))) : Math.max(0.02, tJoin - 0.32)) * gw;
        const sy = (verticalRiver ? Math.max(0.02, tJoin - 0.32) : Math.max(0.02, Math.min(0.98, joinPos + sideSign * (0.28 + rng() * 0.14)))) * gh;
        const tSteps = Math.max(24, Math.ceil(Math.hypot(jx - sx, jy - sy) * 2));
        const tribR = Math.max(0.8, halfW * 0.56);
        for (let s = 0; s <= tSteps; s++) {
          const tt = s / tSteps;
          const px = sx + (jx - sx) * tt;
          const py = sy + (jy - sy) * tt + Math.sin(tt * Math.PI) * 1.6;
          for (let y = Math.max(0, Math.floor(py - tribR - 1.5)); y <= Math.min(gh - 1, Math.ceil(py + tribR + 1.5)); y++) {
            for (let x = Math.max(0, Math.floor(px - tribR - 1.5)); x <= Math.min(gw - 1, Math.ceil(px + tribR + 1.5)); x++) {
              if (solid[y * gw + x] !== 0) continue;
              const d = Math.hypot(x - px, y - py);
              if (d <= tribR) {
                water[y * gw + x] = 1;
                elevation[y * gw + x] = 0;
              } else if (d <= tribR + 1.4 && elevation[y * gw + x] > 0) {
                elevation[y * gw + x] = 0;
              }
            }
          }
        }
      }
      // Marginal oxbow lake beside a sharp river meander on medium/large maps
      if (riverInt > 0.25 && gw * gh >= 1500 && !road) {
        const tOx = 0.32 + rng() * 0.36;
        const mOx = meanderAt(tOx);
        const sign = mOx >= 0 ? 1 : -1;
        const ox = (verticalRiver ? basePos + mOx : tOx) * gw + (verticalRiver ? sign * (halfW + 3.2) : 0);
        const oy = (verticalRiver ? tOx : basePos + mOx) * gh + (verticalRiver ? 0 : sign * (halfW + 3.2));
        for (let y = Math.max(2, Math.floor(oy - 3)); y <= Math.min(gh - 3, Math.ceil(oy + 3)); y++) {
          for (let x = Math.max(2, Math.floor(ox - 3)); x <= Math.min(gw - 3, Math.ceil(ox + 3)); x++) {
            if (solid[y * gw + x] !== 0) continue;
            const d1 = Math.hypot(x - ox, y - oy);
            const d2 = Math.hypot(x - (ox - sign * 1.4), y - oy);
            if (d1 <= 2.3 && d2 >= 1.5) {
              water[y * gw + x] = 1;
              elevation[y * gw + x] = 0;
            }
          }
        }
      }
      // Rustic wooden bridge when road crosses a wide river; shallow ford otherwise
      if (riverInt >= 0.55 && road && road.length >= 2 && bridges) {
        for (let i = 0; i < road.length - 1 && bridges.length < 1; i++) {
          const [ax, ay] = road[i], [bx, by] = road[i + 1];
          for (let s = 1; s < 16; s++) {
            const t = s / 16;
            const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
            const gx = Math.min(gw - 1, Math.max(0, Math.floor(px * gw)));
            const gy = Math.min(gh - 1, Math.max(0, Math.floor(py * gh)));
            if (water[gy * gw + gx] === 1) {
              bridges.push({ x: px, y: py, ang: Math.atan2(by - ay, bx - ax), lenCells: 1.35, style: "wood" });
              break;
            }
          }
        }
      }
    }
  }

  // Avoid placing props inside depressions (<0), water, solid walls, or on tiny/narrow relief islands
  function canPlacePropSafe(elevation, water, solid, gw, gh, nx, ny) {
    const gx = Math.max(0, Math.min(gw - 1, Math.floor(nx * gw)));
    const gy = Math.max(0, Math.min(gh - 1, Math.floor(ny * gh)));
    const idx = gy * gw + gx;
    if (solid[idx] === 1 || water[idx] === 1) return false;
    const ev = elevation[idx];
    if (ev < 0) return false;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const sx = Math.max(0, Math.min(gw - 1, gx + ox));
        const sy = Math.max(0, Math.min(gh - 1, gy + oy));
        if (elevation[sy * gw + sx] !== ev) return false;
      }
    }
    return true;
  }

  // Scatter small natural pebbles along flat riverbanks & curve point bars
  function addRiverbankGravel(props, water, elevation, solid, gw, gh, nearRoad, rng, maxCount = 12) {
    let added = 0;
    for (let y = 2; y < gh - 2 && added < maxCount; y++) {
      for (let x = 2; x < gw - 2 && added < maxCount; x++) {
        const idx = y * gw + x;
        if (solid[idx] !== 0 || water[idx] !== 0 || elevation[idx] !== 0) continue;
        if (water[idx - 1] !== 1 && water[idx + 1] !== 1 && water[idx - gw] !== 1 && water[idx + gw] !== 1) continue;
        if (rng() > 0.16) continue;
        const px = (x + 0.25 + rng() * 0.5) / gw;
        const py = (y + 0.25 + rng() * 0.5) / gh;
        if (nearRoad && nearRoad(px, py, 0.05)) continue;
        if (props.some((p) => Math.hypot(p.x - px, p.y - py) < 0.025)) continue;
        props.push({ kind: "stone", x: px, y: py, r: 0.0045 + rng() * 0.0025, variant: Math.floor(rng() * 3) });
        added++;
      }
    }
  }

  // 1. MASMORRA CONSTRUÍDA (scale=4 centered thin corridors + whole-wing elevation levels + stairs)
  NS.BiomesCommon = { createGrid, carveCircle, buildWindingPath, applyMultiTierRelief, cleanReliefGrid, applyWaterLayer, canPlacePropSafe, addRiverbankGravel };
})(window);
