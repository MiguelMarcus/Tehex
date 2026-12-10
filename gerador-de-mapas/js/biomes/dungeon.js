(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});
  const { createGrid, carveCircle, buildWindingPath, applyMultiTierRelief, cleanReliefGrid, applyWaterLayer, canPlacePropSafe, addRiverbankGravel } = NS.BiomesCommon;

  function generateConstructedDungeon(opts) {
    const {
      cols, rows, seed, dungeonSize = "media", dungeonLayout = "equilibrada", dungeonDecay = "intacta",
      dungeonEntries = 0, dungeonSpecialRooms = true, dungeonChasm = true,
      obstacleDensity = 0.5, openSpace = 0.5, detailLevel = "padrao",
      reliefIntensity = 0.5, reliefLevels = 2, reliefType = "misto", waterIntensity = 0.15, waterType = "lago"
    } = opts;
    const rng = NS.createRng(seed);
    const scale = 4;
    const gw = cols * scale;
    const gh = rows * scale;
    const solid = createGrid(gw, gh, 1);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);
    const chasm = createGrid(gw, gh, 0);
    const bridges = [];
    const entries = [];

    const tileFloor = createGrid(cols, rows, 0); // 1 = room, 2 = corridor
    const rooms = [];
    const links = [];
    const areaScale = Math.max(0.55, Math.min(1.65, (cols * rows) / (24 * 16)));
    const baseRooms = dungeonSize === "pequena" ? 5 : dungeonSize === "grande" ? 13 : 9;
    const targetRooms = Math.max(3, Math.round(baseRooms * areaScale));
    const smallMap = cols * rows <= 200;
    const largeMap = cols * rows >= 650;
    const padGap = (smallMap || dungeonLayout === "compacta") ? 1 : 2;

    const fitsRoom = (x, y, w, h) => {
      if (x < 1 || y < 1 || x + w > cols - 1 || y + h > rows - 1) return false;
      return !rooms.some(
        (r) => x < r.x + r.w + padGap && x + w + padGap > r.x && y < r.y + r.h + padGap && y + h + padGap > r.y
      );
    };

    const pickRoomSize = (role) => {
      const r = rng();
      if (role === "root") return smallMap ? [2, 2] : [3, 2 + Math.floor(rng() * 2)];
      if (smallMap) {
        if (r < 0.45) return [2, 2];
        if (r < 0.85) return [3, 2 + Math.floor(rng() * 2)];
        return [4, 3];
      }
      if (r < 0.34) return [2 + Math.floor(rng() * 2), 2];
      if (openSpace > 0.68 || r < 0.76) return [3 + Math.floor(rng() * 2) + (openSpace > 0.72 ? 1 : 0), 3 + Math.floor(rng() * 2)];
      return largeMap ? [5 + Math.floor(rng() * 3), 4 + Math.floor(rng() * 2)] : [5 + Math.floor(rng() * 2), 4 + Math.floor(rng() * 2)];
    };

    const pickSpecialShape = (cw, ch) => {
      if (!dungeonSpecialRooms) return "rect";
      const r = rng();
      if (cw >= 3 && ch >= 3 && Math.abs(cw - ch) <= 1 && r < 0.16) return "circle";
      if (cw >= 3 && ch >= 3 && r < 0.30) return "octagon";
      if (cw >= 4 && ch >= 4 && r < 0.42) return "cross";
      if (cw >= 3 && ch >= 3 && r < 0.56) return "L";
      return "rect";
    };

    const addRoom = (x, y, w, h, shape, depth, parent, secret = false) => {
      const rm = {
        id: rooms.length,
        x,
        y,
        w,
        h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2),
        shape: shape || "rect",
        depth,
        secret
      };
      rooms.push(rm);
      for (let ry = y; ry < y + h; ry++) {
        for (let rx = x; rx < x + w; rx++) tileFloor[ry * cols + rx] = 1;
      }
      if (parent && !secret) links.push([parent, rm]);
      return rm;
    };

    // Varied root anchor across the map (not always bottom-center!)
    const [rootW, rootH] = pickRoomSize("root");
    const anchorRoll = rng();
    let rootX = Math.floor(cols * 0.5 - rootW * 0.5);
    let rootY = Math.floor(rows * 0.5 - rootH * 0.5);
    let entrySide = "south";
    if (anchorRoll < 0.28) {
      rootY = rows - rootH - 1;
      entrySide = "south";
    } else if (anchorRoll < 0.54) {
      rootX = 1;
      entrySide = "west";
    } else if (anchorRoll < 0.78) {
      rootY = 1;
      entrySide = "north";
    } else {
      rootX = Math.max(2, Math.min(cols - rootW - 2, Math.floor(cols * (0.35 + rng() * 0.3))));
      rootY = Math.max(2, Math.min(rows - rootH - 2, Math.floor(rows * (0.35 + rng() * 0.3))));
      entrySide = "center";
    }
    const root = addRoom(rootX, rootY, rootW, rootH, "rect", 0, null);

    // Tree growth with varied corridor lengths (1..4) and symmetrical/asymmetrical wings
    const queue = [root];
    const dirs = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0]
    ];
    while (queue.length && rooms.length < targetRooms) {
      const parent = dungeonLayout === "linear" ? queue.pop() : queue.shift();
      const shuffledDirs = dirs.slice().sort(() => rng() - 0.5);

      for (const [dx, dy] of shuffledDirs) {
        if (rooms.length >= targetRooms) break;
        // Never grow a corridor out of the root room's entrance wall!
        if (parent.id === 0) {
          if (entrySide === "south" && dy > 0) continue;
          if (entrySide === "north" && dy < 0) continue;
          if (entrySide === "west" && dx < 0) continue;
        }
        if (dungeonLayout !== "linear" && rng() < 0.25 && queue.length > 0) continue;

        const gap = dungeonLayout === "compacta"
          ? (1 + Math.floor(rng() * 2))
          : dungeonLayout === "extensa"
            ? (3 + Math.floor(rng() * 4))
            : (rng() < 0.2 ? 2 : rng() < 0.65 ? 3 + Math.floor(rng() * 3) : 5 + Math.floor(rng() * 3));
        const [cw, ch] = pickRoomSize("child");
        const childShape = pickSpecialShape(cw, ch);

        let cx = parent.cx - Math.floor(cw / 2);
        let cy = parent.cy - Math.floor(ch / 2);
        if (dx > 0) cx = parent.x + parent.w + gap;
        else if (dx < 0) cx = parent.x - gap - cw;
        if (dy > 0) cy = parent.y + parent.h + gap;
        else if (dy < 0) cy = parent.y - gap - ch;

        // Slight perpendicular offset so corridors aren't always dead-center
        if (dx !== 0) cy += Math.floor((rng() - 0.5) * 2);
        if (dy !== 0) cx += Math.floor((rng() - 0.5) * 2);

        if (fitsRoom(cx, cy, cw, ch)) {
          const child = addRoom(cx, cy, cw, ch, childShape, parent.depth + 1, parent);
          queue.push(child);
          if (dungeonLayout === "linear") break;

          // Occasional symmetrical mirror twin
          if (rooms.length < targetRooms && rng() < 0.42) {
            const mx = dx !== 0 ? parent.x - gap - cw : cx;
            const my = dy !== 0 ? parent.y - gap - ch : cy;
            if ((mx !== cx || my !== cy) && fitsRoom(mx, my, cw, ch)) {
              queue.push(addRoom(mx, my, cw, ch, childShape, parent.depth + 1, parent));
            }
          }
        }
      }
    }

    // Fallback scatter if grid is large and still needs rooms
    for (let attempt = 0; attempt < 120 && rooms.length < targetRooms; attempt++) {
      const parent = rooms[Math.floor(rng() * rooms.length)];
      const [cw, ch] = pickRoomSize("child");
      const [dx, dy] = dirs[Math.floor(rng() * 4)];
      const gap = 2 + Math.floor(rng() * 5);
      let cx = parent.cx - Math.floor(cw / 2);
      let cy = parent.cy - Math.floor(ch / 2);
      if (dx > 0) cx = parent.x + parent.w + gap;
      else if (dx < 0) cx = parent.x - gap - cw;
      if (dy > 0) cy = parent.y + parent.h + gap;
      else if (dy < 0) cy = parent.y - gap - ch;
      if (fitsRoom(cx, cy, cw, ch)) {
        addRoom(cx, cy, cw, ch, pickSpecialShape(cw, ch), parent.depth + 1, parent);
      }
    }

    // Add 1-2 secret/hidden rooms (separated by a 1-tile wall with 'S' passage!)
    const secretDoors = [];
    const secretTarget = dungeonSize === "pequena" ? 1 : 2;
    let secretsPlaced = 0;
    for (let attempt = 0; attempt < 80 && secretsPlaced < secretTarget; attempt++) {
      const parent = rooms[Math.floor(rng() * rooms.length)];
      if (parent.secret) continue;
      const [dx, dy] = dirs[Math.floor(rng() * 4)];
      if (parent.id === 0) {
        if (entrySide === "south" && dy > 0) continue;
        if (entrySide === "north" && dy < 0) continue;
        if (entrySide === "west" && dx < 0) continue;
      }
      const sw = 2 + Math.floor(rng() * 2);
      const sh = 2 + Math.floor(rng() * 2);
      let sx = parent.cx - Math.floor(sw / 2);
      let sy = parent.cy - Math.floor(sh / 2);
      let doorX = parent.cx;
      let doorY = parent.cy;
      if (dx > 0) { sx = parent.x + parent.w + 1; doorX = parent.x + parent.w; }
      else if (dx < 0) { sx = parent.x - 1 - sw; doorX = parent.x - 1; }
      if (dy > 0) { sy = parent.y + parent.h + 1; doorY = parent.y + parent.h; }
      else if (dy < 0) { sy = parent.y - 1 - sh; doorY = parent.y - 1; }
      if (fitsRoom(sx, sy, sw, sh)) {
        const tooCloseSecret = secretDoors.some((sd) => Math.hypot(sd.x * cols - (doorX + 0.5), sd.y * rows - (doorY + 0.5)) < 2.2);
        if (!tooCloseSecret) {
          addRoom(sx, sy, sw, sh, "rect", parent.depth + 1, parent, true);
          secretDoors.push({ x: (doorX + 0.5) / cols, y: (doorY + 0.5) / rows, horiz: dy !== 0, secret: true });
          secretsPlaced++;
        }
      }
    }

    // Tactical loops controlled by dungeonLayout
    const linkedSet = new Set(links.map(([a, b]) => `${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`));
    const loopRatio = dungeonLayout === "linear" ? 0 : dungeonLayout === "interligada" ? 0.45 : dungeonLayout === "extensa" ? 0.25 : 0.15;
    const maxLoops = dungeonLayout === "linear" ? 0 : Math.max(1, Math.round(rooms.length * loopRatio));
    let loopsAdded = 0;
    for (let i = 0; i < rooms.length && loopsAdded < maxLoops; i++) {
      for (let j = i + 1; j < rooms.length && loopsAdded < maxLoops; j++) {
        const a = rooms[i], b = rooms[j];
        if (a.secret || b.secret) continue;
        const key = `${a.id}-${b.id}`;
        if (linkedSet.has(key)) continue;
        const dist = Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
        const maxDist = dungeonLayout === "interligada" ? 13 : 9;
        if (dist <= maxDist && Math.abs(a.depth - b.depth) <= 4 && rng() < (dungeonLayout === "interligada" ? 0.65 : 0.4)) {
          links.push([a, b]);
          linkedSet.add(key);
          loopsAdded++;
        }
      }
    }

    // Carve clean 1-tile corridors between linked rooms (picking the L-bend with fewer parallel wall grazes)
    const linkCells = [];
    const carveCorridor = (a, b, isMainGallery = false) => {
      const traceL = (horizFirst) => {
        const path = [];
        let x = a.cx, y = a.cy;
        const stepX = () => { while (x !== b.cx) { path.push([x, y]); x += x < b.cx ? 1 : -1; } };
        const stepY = () => { while (y !== b.cy) { path.push([x, y]); y += y < b.cy ? 1 : -1; } };
        if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
        path.push([x, y]);
        return path;
      };
      const scorePath = (path) => {
        let grazes = 0;
        for (const [cx, cy] of path) {
          if (cx <= 0 || cx >= cols - 1 || cy <= 0 || cy >= rows - 1) continue;
          if (tileFloor[cy * cols + cx] !== 0) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy;
            if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && tileFloor[ny * cols + nx] > 0) grazes++;
          }
        }
        return grazes;
      };
      const pH = traceL(true), pV = traceL(false);
      const chosen = scorePath(pH) <= scorePath(pV) ? pH : pV;
      const cells = [];
      for (const [cx, cy] of chosen) {
        if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
          if (tileFloor[cy * cols + cx] === 0) tileFloor[cy * cols + cx] = 2;
          cells.push([cx, cy]);
        }
      }
      linkCells.push({ a, b, cells, wide: isMainGallery });
    };
    links.forEach(([a, b], idx) => carveCorridor(a, b, idx === 0));

    // Guarantee 1-2 whole-wing level transitions (-1 lower) via graph cut so ALL rooms/dead-ends behind the stair share the exact same level!
    for (const rm of rooms) rm.level = 0;
    const adjRooms = new Map(rooms.map((r) => [r.id, []]));
    for (const [a, b] of links) {
      adjRooms.get(a.id).push(b);
      adjRooms.get(b.id).push(a);
    }
    const findCutWing = (cutA, cutB) => {
      const visited = new Set([cutB.id]);
      const stack = [cutB];
      while (stack.length) {
        const cur = stack.pop();
        if (cur.id === root.id) return null; // reached root via a loop -> not an isolated wing!
        for (const nb of adjRooms.get(cur.id) || []) {
          if ((cur.id === cutB.id && nb.id === cutA.id) || (cur.id === cutA.id && nb.id === cutB.id)) continue;
          if (!visited.has(nb.id)) {
            visited.add(nb.id);
            stack.push(nb);
          }
        }
      }
      return visited;
    };

    const validCutWings = [];
    for (const lc of linkCells) {
      const cCount = lc.cells.filter(([cx, cy]) => cx >= 0 && cx < cols && cy >= 0 && cy < rows && tileFloor[cy * cols + cx] === 2).length;
      if (cCount < 2 || lc.b.secret) continue;
      const wingIds = findCutWing(lc.a, lc.b);
      if (wingIds && wingIds.size >= 1) validCutWings.push({ lc, wingIds });
    }
    const desiredLevelWings = dungeonSize === "pequena" ? 1 : 2;
    for (let w = 0; w < desiredLevelWings && validCutWings.length; w++) {
      const idx = Math.floor(rng() * validCutWings.length);
      const { wingIds } = validCutWings.splice(idx, 1)[0];
      const wingLvl = desiredLevelWings === 1 ? (rng() < 0.45 ? 1 : -1) : (w === 0 ? -1 : 1);
      for (const id of wingIds) rooms[id].level = wingLvl;
    }
    if (dungeonSize === "grande") {
      const loopRoom = rooms.find((r) => r.id !== 0 && !r.secret && r.level === 0 && (adjRooms.get(r.id)?.length || 0) >= 2);
      if (loopRoom) loopRoom.level = rng() < 0.5 ? -1 : 1;
    }

    // Add 1-2 small 1x1 tactical alcoves along long corridors for ambush/cover niches
    let alcovesAdded = 0;
    for (const lc of linkCells) {
      if (alcovesAdded >= 2) break;
      const corrOnly = lc.cells.filter(([cx, cy]) => cx > 1 && cx < cols - 2 && cy > 1 && cy < rows - 2 && tileFloor[cy * cols + cx] === 2);
      if (corrOnly.length < 5) continue;
      const [mx, my] = corrOnly[Math.floor(corrOnly.length * 0.5)];
      const tryOffsets = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      for (const [ox, oy] of tryOffsets) {
        const ax = mx + ox, ay = my + oy;
        if (ax <= 1 || ax >= cols - 2 || ay <= 1 || ay >= rows - 2 || tileFloor[ay * cols + ax] !== 0) continue;
        // Ensure alcove stays surrounded by rock on the other 3 sides
        let rockSides = 0;
        for (const [sx, sy] of tryOffsets) {
          if (tileFloor[(ay + sy) * cols + (ax + sx)] === 0) rockSides++;
        }
        if (rockSides >= 3) {
          tileFloor[ay * cols + ax] = 2;
          alcovesAdded++;
          break;
        }
      }
    }

    // Add 1-3 dead-end corridors branching out from rooms into empty rock (inheriting parent room's level!)
    const deadEndCells = [];
    const deadEndTarget = dungeonSize === "pequena" ? 1 : 3;
    let deadEnds = 0;
    for (let attempt = 0; attempt < 50 && deadEnds < deadEndTarget; attempt++) {
      const rm = rooms[Math.floor(rng() * rooms.length)];
      if (rm.secret) continue;
      const [dx, dy] = dirs[Math.floor(rng() * 4)];
      if (rm.id === 0) {
        if (entrySide === "south" && dy > 0) continue;
        if (entrySide === "north" && dy < 0) continue;
        if (entrySide === "west" && dx < 0) continue;
      }
      let sx = dx > 0 ? rm.x + rm.w : dx < 0 ? rm.x - 1 : rm.cx;
      let sy = dy > 0 ? rm.y + rm.h : dy < 0 ? rm.y - 1 : rm.cy;
      const len = 2 + Math.floor(rng() * 4);
      const cells = [];
      let ok = true;
      for (let k = 0; k < len; k++) {
        const nx = sx + dx * k;
        const ny = sy + dy * k;
        if (nx < 1 || nx >= cols - 1 || ny < 1 || ny >= rows - 1 || tileFloor[ny * cols + nx] !== 0) {
          ok = false;
          break;
        }
        // Keep 1 solid wall around dead-end
        const adj = [
          [nx + dy, ny + dx],
          [nx - dy, ny - dx]
        ];
        if (adj.some(([ax, ay]) => tileFloor[ay * cols + ax] !== 0)) {
          ok = false;
          break;
        }
        cells.push([nx, ny]);
      }
      if (ok && cells.length >= 2) {
        const end = cells[cells.length - 1];
        const nx = end[0] + dx, ny = end[1] + dy;
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && tileFloor[ny * cols + nx] === 0) {
          for (const [cx, cy] of cells) tileFloor[cy * cols + cx] = 2;
          deadEndCells.push({ rm, cells });
          deadEnds++;
        }
      }
    }

    // Re-center the entire dungeon bounding box inside (cols x rows) so it never hugs one corner!
    let minX = cols, minY = rows, maxX = 0, maxY = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!tileFloor[y * cols + x]) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    const rawShiftX = Math.floor((cols - (maxX - minX + 1)) * 0.5) - minX;
    const rawShiftY = Math.floor((rows - (maxY - minY + 1)) * 0.5) - minY;
    const shiftX = Math.max(1 - minX, Math.min((cols - 2) - maxX, rawShiftX));
    const shiftY = Math.max(1 - minY, Math.min((rows - 2) - maxY, rawShiftY));
    if (shiftX !== 0 || shiftY !== 0) {
      const shifted = createGrid(cols, rows, 0);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const val = tileFloor[y * cols + x];
          if (!val) continue;
          const nx = x + shiftX, ny = y + shiftY;
          if (nx >= 1 && nx < cols - 1 && ny >= 1 && ny < rows - 1) shifted[ny * cols + nx] = val;
        }
      }
      tileFloor.set(shifted);
      for (const rm of rooms) { rm.x += shiftX; rm.y += shiftY; rm.cx += shiftX; rm.cy += shiftY; }
      for (const lc of linkCells) {
        lc.cells = lc.cells.map(([cx, cy]) => [cx + shiftX, cy + shiftY]);
      }
      for (const de of deadEndCells) {
        de.cells = de.cells.map(([cx, cy]) => [cx + shiftX, cy + shiftY]);
      }
      for (const sd of secretDoors) { sd.x += shiftX / cols; sd.y += shiftY / rows; }
    }

    // Mark grand gallery cells (wide 4-subcell main axis from vestibule) + twin-chamber archways
    const wideGallerySet = new Set();
    if (linkCells[0]?.wide) {
      for (const [cx, cy] of linkCells[0].cells) {
        if (tileFloor[cy * cols + cx] === 2) wideGallerySet.add(`${cx},${cy}`);
      }
    }
    for (const lc of linkCells) {
      const corrOnly = lc.cells.filter(([cx, cy]) => cx >= 0 && cx < cols && cy >= 0 && cy < rows && tileFloor[cy * cols + cx] === 2);
      if (corrOnly.length >= 1 && corrOnly.length <= 2 && lc.a.level === lc.b.level && !lc.a.secret && !lc.b.secret && rng() < 0.55) {
        lc.arch = true;
        for (const [cx, cy] of corrOnly) wideGallerySet.add(`${cx},${cy}`);
      }
    }

    // Carve rooms (full 4x4) and clean centered 50%-width corridors (or 4-subcell grand gallery) into `solid`
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const tf = tileFloor[ty * cols + tx];
        if (!tf) continue;
        const isWide = tf === 2 && wideGallerySet.has(`${tx},${ty}`);
        if (tf === 1 || isWide) {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              solid[(ty * scale + sy) * gw + (tx * scale + sx)] = 0;
            }
          }
        } else {
          const openRect = (x0, y0, x1, y1) => {
            for (let sy = y0; sy <= y1; sy++) {
              for (let sx = x0; sx <= x1; sx++) {
                solid[(ty * scale + sy) * gw + (tx * scale + sx)] = 0;
              }
            }
          };
          // Center 2x2 channel (always open, never disconnected!)
          openRect(1, 1, 2, 2);
          const deg =
            (tx > 0 && tileFloor[ty * cols + tx - 1] > 0 ? 1 : 0) +
            (tx < cols - 1 && tileFloor[ty * cols + tx + 1] > 0 ? 1 : 0) +
            (ty > 0 && tileFloor[(ty - 1) * cols + tx] > 0 ? 1 : 0) +
            (ty < rows - 1 && tileFloor[(ty + 1) * cols + tx] > 0 ? 1 : 0);
          if (deg >= 3) {
            // Crisp octagonal rotunda at 3-way / 4-way corridor junctions
            openRect(0, 1, 3, 2);
            openRect(1, 0, 2, 3);
            solid[(ty * scale + 1) * gw + (tx * scale + 1)] = 0;
          }
          if (tx > 0 && tileFloor[ty * cols + tx - 1] > 0) openRect(0, 1, 1, 2); // left arm
          if (tx < cols - 1 && tileFloor[ty * cols + tx + 1] > 0) openRect(2, 1, 3, 2); // right arm
          if (ty > 0 && tileFloor[(ty - 1) * cols + tx] > 0) openRect(1, 0, 2, 1); // up arm
          if (ty < rows - 1 && tileFloor[(ty + 1) * cols + tx] > 0) openRect(1, 2, 2, 3); // down arm
        }
      }
    }

    // Re-shape circular, octagonal, and cross rooms in `solid` while preserving all corridor connections
    for (const rm of rooms) {
      if (rm.shape === "rect" || rm.secret) continue;
      const x0 = rm.x * scale, x1 = (rm.x + rm.w) * scale;
      const y0 = rm.y * scale, y1 = (rm.y + rm.h) * scale;
      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5;
      if (rm.shape === "circle") {
        const rad = Math.min(x1 - x0, y1 - y0) * 0.5;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > rad + 0.25) solid[y * gw + x] = 1;
          }
        }
      } else if (rm.shape === "octagon") {
        const cut = Math.min(scale, Math.floor(Math.min(x1 - x0, y1 - y0) * 0.25));
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const dx = Math.min(x - x0, x1 - 1 - x);
            const dy = Math.min(y - y0, y1 - 1 - y);
            if (dx + dy < cut) solid[y * gw + x] = 1;
          }
        }
      } else if (rm.shape === "cross") {
        const cw = Math.max(2, Math.floor((x1 - x0) * 0.25));
        const ch = Math.max(2, Math.floor((y1 - y0) * 0.25));
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const inCornerX = x < x0 + cw || x >= x1 - cw;
            const inCornerY = y < y0 + ch || y >= y1 - ch;
            if (inCornerX && inCornerY) solid[y * gw + x] = 1;
          }
        }
      } else if (rm.shape === "L") {
        const lw = Math.max(4, Math.floor((x1 - x0) * 0.45));
        const lh = Math.max(4, Math.floor((y1 - y0) * 0.45));
        const qx = rm.id % 2 === 0 ? x0 : x1 - lw;
        const qy = Math.floor(rm.id / 2) % 2 === 0 ? y0 : y1 - lh;
        for (let y = qy; y < qy + lh; y++) {
          for (let x = qx; x < qx + lw; x++) solid[y * gw + x] = 1;
        }
      }
      // Guarantee every corridor touching this room remains connected to the room's center
      const openChannel = (tx, ty) => {
        const sx = tx * scale + 1, sy = ty * scale + 1;
        const rcx = Math.floor(cx), rcy = Math.floor(cy);
        let px = sx, py = sy;
        while (px !== rcx) {
          for (let oy = 0; oy <= 1; oy++) for (let ox = 0; ox <= 1; ox++) solid[(py + oy) * gw + (px + ox)] = 0;
          px += px < rcx ? 1 : -1;
        }
        while (py !== rcy) {
          for (let oy = 0; oy <= 1; oy++) for (let ox = 0; ox <= 1; ox++) solid[(py + oy) * gw + (px + ox)] = 0;
          py += py < rcy ? 1 : -1;
        }
      };
      for (let tx = rm.x; tx < rm.x + rm.w; tx++) {
        if (rm.y > 0 && tileFloor[(rm.y - 1) * cols + tx] > 0) openChannel(tx, rm.y);
        if (rm.y + rm.h < rows && tileFloor[(rm.y + rm.h) * cols + tx] > 0) openChannel(tx, rm.y + rm.h - 1);
      }
      for (let ty = rm.y; ty < rm.y + rm.h; ty++) {
        if (rm.x > 0 && tileFloor[ty * cols + (rm.x - 1)] > 0) openChannel(rm.x, ty);
        if (rm.x + rm.w < cols && tileFloor[ty * cols + (rm.x + rm.w)] > 0) openChannel(rm.x + rm.w - 1, ty);
      }
    }

    // Optional border entrances (1 or 2 edges)
    const desiredEntries = Math.max(0, Math.min(2, Number(dungeonEntries) || 0));
    if (desiredEntries >= 1) {
      const carveBorderEntry = (rm, side) => {
        if (side === "south") {
          const tx = Math.min(cols - 2, Math.max(1, rm.cx));
          for (let y = (rm.y + rm.h) * scale; y < gh; y++) {
            solid[y * gw + tx * scale + 1] = 0;
            solid[y * gw + tx * scale + 2] = 0;
          }
          entries.push({ x: (tx + 0.5) / cols, y: (gh - 1) / gh, ang: -Math.PI / 2 });
        } else if (side === "north") {
          const tx = Math.min(cols - 2, Math.max(1, rm.cx));
          for (let y = 0; y < rm.y * scale; y++) {
            solid[y * gw + tx * scale + 1] = 0;
            solid[y * gw + tx * scale + 2] = 0;
          }
          entries.push({ x: (tx + 0.5) / cols, y: 1 / gh, ang: Math.PI / 2 });
        } else if (side === "west") {
          const ty = Math.min(rows - 2, Math.max(1, rm.cy));
          for (let x = 0; x < rm.x * scale; x++) {
            solid[(ty * scale + 1) * gw + x] = 0;
            solid[(ty * scale + 2) * gw + x] = 0;
          }
          entries.push({ x: 1 / gw, y: (ty + 0.5) / rows, ang: 0 });
        } else {
          const ty = Math.min(rows - 2, Math.max(1, rm.cy));
          for (let x = (rm.x + rm.w) * scale; x < gw; x++) {
            solid[(ty * scale + 1) * gw + x] = 0;
            solid[(ty * scale + 2) * gw + x] = 0;
          }
          entries.push({ x: (gw - 1) / gw, y: (ty + 0.5) / rows, ang: Math.PI });
        }
      };

      const nonSecret = rooms.filter((r) => !r.secret);
      const bestForSide = (side) => {
        let best = root, bestDist = Infinity;
        for (const r of nonSecret) {
          const d = side === "north" ? r.y : side === "south" ? rows - (r.y + r.h) : side === "west" ? r.x : cols - (r.x + r.w);
          if (d < bestDist) { bestDist = d; best = r; }
        }
        return { rm: best, side, dist: bestDist };
      };
      const sideOrder = ["south", "west", "north", "east"].map(bestForSide).sort((a, b) => a.dist - b.dist);
      const first = sideOrder[0];
      carveBorderEntry(first.rm, first.side);
      if (desiredEntries >= 2) {
        const opp = { south: "north", north: "south", west: "east", east: "west" }[first.side];
        const second = sideOrder.find((s) => s.side === opp) || sideOrder.find((s) => s.side !== first.side);
        if (second) carveBorderEntry(second.rm, second.side);
      }
    }

    // Guarantee 100% single-component connectivity of all non-secret floor cells in `solid`
    {
      const isSecretCell = (gx, gy) => {
        const tx = Math.floor(gx / scale), ty = Math.floor(gy / scale);
        return rooms.some((r) => r.secret && tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
      };
      const bfsFrom = (startIdx) => {
        const vis = new Uint8Array(gw * gh);
        const q = [startIdx];
        vis[startIdx] = 1;
        while (q.length) {
          const cur = q.pop();
          const x = cur % gw, y = Math.floor(cur / gw);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) continue;
            const nk = ny * gw + nx;
            if (!vis[nk] && solid[nk] === 0 && !isSecretCell(nx, ny)) {
              vis[nk] = 1;
              q.push(nk);
            }
          }
        }
        return vis;
      };
      const rootStart = Math.min(gh - 2, Math.max(1, root.cy * scale + 1)) * gw + Math.min(gw - 2, Math.max(1, root.cx * scale + 1));
      if (solid[rootStart] === 0) {
        for (let guard = 0; guard < 12; guard++) {
          const vis = bfsFrom(rootStart);
          let discX = -1, discY = -1;
          for (let k = 0; k < gw * gh; k++) {
            const gx = k % gw, gy = Math.floor(k / gw);
            if (solid[k] === 0 && !isSecretCell(gx, gy) && !vis[k]) {
              discX = gx; discY = gy; break;
            }
          }
          if (discX < 0) break;
          let bestX = root.cx * scale + 1, bestY = root.cy * scale + 1, bestD = Infinity;
          for (let k = 0; k < gw * gh; k++) {
            if (!vis[k]) continue;
            const gx = k % gw, gy = Math.floor(k / gw);
            const d = Math.abs(gx - discX) + Math.abs(gy - discY);
            if (d < bestD) { bestD = d; bestX = gx; bestY = gy; }
          }
          let px = discX, py = discY;
          while (px !== bestX) {
            solid[py * gw + px] = 0;
            if (py + 1 < gh - 1) solid[(py + 1) * gw + px] = 0;
            px += px < bestX ? 1 : -1;
          }
          while (py !== bestY) {
            solid[py * gw + px] = 0;
            if (px + 1 < gw - 1) solid[py * gw + (px + 1)] = 0;
            py += py < bestY ? 1 : -1;
          }
        }
      }
    }

    // Paint whole-wing elevation levels & compute levelStairs BEFORE placing doors (avoids TDZ!)
    const levelStairs = [];
    for (const rm of rooms) {
      if (!rm.level) continue;
      for (let ry = rm.y * scale; ry < (rm.y + rm.h) * scale; ry++) {
        for (let rx = rm.x * scale; rx < (rm.x + rm.w) * scale; rx++) {
          if (solid[ry * gw + rx] === 0) elevation[ry * gw + rx] = rm.level;
        }
      }
    }
    for (const de of deadEndCells) {
      if (!de.rm.level) continue;
      for (const [cx, cy] of de.cells) {
        for (let py = cy * scale; py < (cy + 1) * scale; py++) {
          for (let px = cx * scale; px < (cx + 1) * scale; px++) {
            if (solid[py * gw + px] === 0) elevation[py * gw + px] = de.rm.level;
          }
        }
      }
    }
    for (const lc of linkCells) {
      if (lc.a.level === lc.b.level) {
        if (lc.a.level !== 0) {
          for (const [cx, cy] of lc.cells) {
            for (let py = cy * scale; py < (cy + 1) * scale; py++) {
              for (let px = cx * scale; px < (cx + 1) * scale; px++) {
                if (solid[py * gw + px] === 0) elevation[py * gw + px] = lc.a.level;
              }
            }
          }
        }
        continue;
      }
      const targetLvl = lc.b.level !== 0 ? lc.b.level : lc.a.level;
      const corrOnly = lc.cells.filter(([cx, cy]) => cx >= 0 && cx < cols && cy >= 0 && cy < rows && tileFloor[cy * cols + cx] === 2);
      if (!corrOnly.length) continue;
      // Prefer a straight (non-corner) corridor cell so stair treads align cleanly with walls
      let stairIdx = Math.min(1, corrOnly.length - 1);
      for (let k = 0; k < corrOnly.length; k++) {
        const p = corrOnly[Math.max(0, k - 1)];
        const n = corrOnly[Math.min(corrOnly.length - 1, k + 1)];
        if ((p[0] === n[0] || p[1] === n[1]) && (p[0] !== n[0] || p[1] !== n[1])) {
          stairIdx = k;
          break;
        }
      }
      const [sx, sy] = corrOnly[stairIdx];
      const next = corrOnly[Math.min(corrOnly.length - 1, stairIdx + 1)];
      const prev = corrOnly[Math.max(0, stairIdx - 1)];
      const ang = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
      const taperAng = targetLvl < lc.a.level ? ang : ang + Math.PI;
      levelStairs.push({ kind: "stairs", x: (sx + 0.5) / cols, y: (sy + 0.5) / rows, r: 0.013, ang: taperAng });
      for (let k = stairIdx; k < corrOnly.length; k++) {
        const [cx, cy] = corrOnly[k];
        for (let py = cy * scale; py < (cy + 1) * scale; py++) {
          for (let px = cx * scale; px < (cx + 1) * scale; px++) {
            if (solid[py * gw + px] === 0) elevation[py * gw + px] = targetLvl;
          }
        }
      }
    }

    // Place 0-1 doors per corridor (never 2 doors on a short corridor, and never on a stair cell!)
    const doors = [...secretDoors];
    const seenDoors = new Set();
    const hasStairAt = (tx, ty) =>
      levelStairs.some((st) => Math.floor(st.x * cols) === tx && Math.floor(st.y * rows) === ty);
    const isFloor = (x, y) => x >= 0 && x < cols && y >= 0 && y < rows && tileFloor[y * cols + x] > 0;
    const isDoorCandidate = (tx, ty) => {
      if (tx <= 0 || ty <= 0 || tx >= cols - 1 || ty >= rows - 1) return null;
      if (tileFloor[ty * cols + tx] !== 2 || hasStairAt(tx, ty)) return null;
      if (!isFloor(tx - 1, ty) && !isFloor(tx + 1, ty)) {
        if (tileFloor[(ty - 1) * cols + tx] === 1 || tileFloor[(ty + 1) * cols + tx] === 1) return { horiz: true };
      }
      if (!isFloor(tx, ty - 1) && !isFloor(tx, ty + 1)) {
        if (tileFloor[ty * cols + (tx - 1)] === 1 || tileFloor[ty * cols + (tx + 1)] === 1) return { horiz: false };
      }
      return null;
    };

    for (const lc of linkCells) {
      if (lc.arch) continue; // Open twin-chamber archway without door
      const corrOnly = lc.cells.filter(([cx, cy]) => cx > 0 && cx < cols - 1 && cy > 0 && cy < rows - 1 && tileFloor[cy * cols + cx] === 2);
      if (!corrOnly.length) continue;
      if (rng() < 0.25) continue;
      const candidates = [];
      for (const [cx, cy] of corrOnly) {
        const cand = isDoorCandidate(cx, cy);
        if (cand) candidates.push({ cx, cy, horiz: cand.horiz });
      }
      if (!candidates.length) continue;
      const pick = candidates[Math.floor(rng() * candidates.length)];
      const tooClose = doors.some((d) => Math.hypot(d.x * cols - (pick.cx + 0.5), d.y * rows - (pick.cy + 0.5)) < 2.2);
      const key = `${pick.cx},${pick.cy}`;
      if (!tooClose && !seenDoors.has(key)) {
        seenDoors.add(key);
        const isWide = wideGallerySet.has(key);
        doors.push({ x: (pick.cx + 0.5) / cols, y: (pick.cy + 0.5) / rows, horiz: pick.horiz, double: isWide, portcullis: isWide && rng() < 0.45 });
      }
    }

    // Optional flooded dungeon pools + internal water channel in a lowered (-1) wing room
    applyWaterLayer(water, elevation, solid, gw, gh, seed, waterIntensity * 0.7, 0.055, waterType);
    if (waterIntensity > 0.05) {
      const canalRm = rooms.find((r) => r.level === -1 && !r.secret && r.shape === "rect" && r.w >= 3 && r.h >= 3);
      if (canalRm) {
        const y0 = canalRm.y * scale + 2, y1 = (canalRm.y + canalRm.h) * scale - 2;
        const cxMid = Math.floor((canalRm.x + canalRm.w * 0.5) * scale);
        for (let y = y0; y < y1; y++) {
          for (let x = cxMid - 1; x <= cxMid; x++) {
            if (solid[y * gw + x] === 0) water[y * gw + x] = 1;
          }
        }
        bridges.push({
          x: (canalRm.x + canalRm.w * 0.5) / cols,
          y: (canalRm.y + canalRm.h * 0.5) / rows,
          ang: 0,
          lenCells: 0.9,
          style: "wood"
        });
      }
    }

    // Optional chasm / abyss dividing one large non-root room (vertical or horizontal) with a narrow bridge
    let chasmRoomId = -1;
    if (dungeonChasm) {
      const chasmCandidates = rooms.filter((r) => r.id !== 0 && !r.secret && r.shape !== "circle" && r.shape !== "cross" && (r.w >= 4 || r.h >= 4));
      for (const rm of chasmCandidates) {
        if (rm.w >= 4 && rm.h >= 4 && rng() < 0.45) {
          // Moat-style perimeter chasm surrounding a dry central island + 1 bridge
          const rx0 = rm.x * scale + 2, rx1 = (rm.x + rm.w) * scale - 2;
          const ry0 = rm.y * scale + 2, ry1 = (rm.y + rm.h) * scale - 2;
          const ix0 = rx0 + 3, ix1 = rx1 - 3;
          const iy0 = ry0 + 3, iy1 = ry1 - 3;
          for (let y = ry0; y < ry1; y++) {
            for (let x = rx0; x < rx1; x++) {
              const inIsland = x >= ix0 && x < ix1 && y >= iy0 && y < iy1;
              if (!inIsland && solid[y * gw + x] === 0) {
                chasm[y * gw + x] = 1;
                water[y * gw + x] = 0;
              }
            }
          }
          bridges.push({
            x: (rm.x * scale + 3.5) / gw,
            y: (rm.y + rm.h * 0.5) / rows,
            ang: 0,
            lenCells: 1.0,
            style: rng() < 0.65 ? "stone" : "wood"
          });
          chasmRoomId = rm.id;
          break;
        }
        if (rm.w >= 4 && rm.h >= 2) {
          const cxTile = rm.cx;
          const topBlocked = rm.y > 0 && tileFloor[(rm.y - 1) * cols + cxTile] === 0;
          const botBlocked = rm.y + rm.h < rows && tileFloor[(rm.y + rm.h) * cols + cxTile] === 0;
          if (topBlocked && botBlocked) {
            for (let y = rm.y * scale; y < (rm.y + rm.h) * scale; y++) {
              for (let x = cxTile * scale; x < (cxTile + 1) * scale; x++) {
                if (solid[y * gw + x] === 0) {
                  chasm[y * gw + x] = 1;
                  water[y * gw + x] = 0;
                }
              }
            }
            bridges.push({
              x: (cxTile + 0.5) / cols,
              y: (rm.y + rm.h * 0.5) / rows,
              ang: 0,
              lenCells: 1.15,
              style: rng() < 0.65 ? "stone" : "wood"
            });
            chasmRoomId = rm.id;
            break;
          }
        }
        if (rm.h >= 4 && rm.w >= 2) {
          const cyTile = rm.cy;
          const leftBlocked = rm.x > 0 && tileFloor[cyTile * cols + (rm.x - 1)] === 0;
          const rightBlocked = rm.x + rm.w < cols && tileFloor[cyTile * cols + (rm.x + rm.w)] === 0;
          if (leftBlocked && rightBlocked) {
            for (let y = cyTile * scale; y < (cyTile + 1) * scale; y++) {
              for (let x = rm.x * scale; x < (rm.x + rm.w) * scale; x++) {
                if (solid[y * gw + x] === 0) {
                  chasm[y * gw + x] = 1;
                  water[y * gw + x] = 0;
                }
              }
            }
            bridges.push({
              x: (rm.x + rm.w * 0.5) / cols,
              y: (cyTile + 0.5) / rows,
              ang: Math.PI / 2,
              lenCells: 1.15,
              style: rng() < 0.65 ? "stone" : "wood"
            });
            chasmRoomId = rm.id;
            break;
          }
        }
      }
    }

    // Optional sunken arena pit (-1 center) inside 1 large circular or octagonal room
    const arenaRm = rooms.find((r) => !r.secret && r.id !== chasmRoomId && r.level === 0 && (r.shape === "circle" || r.shape === "octagon") && r.w >= 4 && r.h >= 4);
    if (arenaRm) {
      for (let y = arenaRm.y * scale + 3; y < (arenaRm.y + arenaRm.h) * scale - 3; y++) {
        for (let x = arenaRm.x * scale + 3; x < (arenaRm.x + arenaRm.w) * scale - 3; x++) {
          if (solid[y * gw + x] === 0) elevation[y * gw + x] = -1;
        }
      }
    }

    // Crypt wall niches: symmetric 2x1 alcoves in 1 medium/large rect room
    const cryptRm = rooms.find((r) => !r.secret && r.id !== 0 && r.id !== chasmRoomId && r.shape === "rect" && r.w >= 4 && r.h >= 3);
    if (cryptRm) {
      const ny = cryptRm.y * scale - 1;
      const sy = (cryptRm.y + cryptRm.h) * scale;
      if (ny >= 2 && sy <= gh - 3) {
        for (const off of [1, cryptRm.w - 2]) {
          const nx0 = (cryptRm.x + off) * scale + 1;
          if (solid[(ny - 1) * gw + nx0] === 1 && solid[(ny - 1) * gw + nx0 + 1] === 1) {
            solid[ny * gw + nx0] = 0;
            solid[ny * gw + nx0 + 1] = 0;
          }
          if (solid[(sy + 1) * gw + nx0] === 1 && solid[(sy + 1) * gw + nx0 + 1] === 1) {
            solid[sy * gw + nx0] = 0;
            solid[sy * gw + nx0 + 1] = 0;
          }
        }
      }
    }

    // Architectural props: entrance stairs (when no border entry) + level stairs + internal dais + pillars
    const props = [...levelStairs];

    // Optional internal raised dais (+1 platform) inside 1 large rect room
    const daisRm = rooms.find((r) => r.id !== 0 && !r.secret && r.id !== chasmRoomId && r.level === 0 && r.shape === "rect" && r.w >= 4 && r.h >= 4);
    if (daisRm) {
      const stripX = daisRm.x + daisRm.w - 1;
      const corrTouchesStrip =
        (daisRm.y > 0 && tileFloor[(daisRm.y - 1) * cols + stripX] === 2) ||
        (daisRm.y + daisRm.h < rows && tileFloor[(daisRm.y + daisRm.h) * cols + stripX] === 2) ||
        (stripX + 1 < cols && Array.from({ length: daisRm.h }, (_, k) => tileFloor[(daisRm.y + k) * cols + (stripX + 1)]).some((v) => v === 2));
      if (!corrTouchesStrip) {
        for (let y = daisRm.y * scale; y < (daisRm.y + daisRm.h) * scale; y++) {
          for (let x = stripX * scale; x < (stripX + 1) * scale; x++) {
            if (solid[y * gw + x] === 0) elevation[y * gw + x] = 1;
          }
        }
        props.push({ kind: "stairs", x: stripX / cols, y: (daisRm.y + daisRm.h * 0.5) / rows, r: 0.011, ang: Math.PI });
      }
    }
    const hasSolidWall = (side) => {
      if (side === "south") {
        const wy = root.y + root.h;
        if (wy >= rows) return true;
        for (let x = root.x; x < root.x + root.w; x++) if (tileFloor[wy * cols + x] !== 0) return false;
        return true;
      }
      if (side === "north") {
        const wy = root.y - 1;
        if (wy < 0) return true;
        for (let x = root.x; x < root.x + root.w; x++) if (tileFloor[wy * cols + x] !== 0) return false;
        return true;
      }
      if (side === "west") {
        const wx = root.x - 1;
        if (wx < 0) return true;
        for (let y = root.y; y < root.y + root.h; y++) if (tileFloor[y * cols + wx] !== 0) return false;
        return true;
      }
      const wx = root.x + root.w;
      if (wx >= cols) return true;
      for (let y = root.y; y < root.y + root.h; y++) if (tileFloor[y * cols + wx] !== 0) return false;
      return true;
    };

    if (entries.length === 0) {
      const chosenSide = [entrySide === "center" ? "south" : entrySide, "south", "north", "west", "east"].find(hasSolidWall) || "south";
      let stairX = (root.x + root.w * 0.5) / cols;
      let stairY = (root.y + root.h) / rows;
      let stairAng = -Math.PI / 2;
      if (chosenSide === "north") {
        stairY = root.y / rows;
        stairAng = Math.PI / 2;
      } else if (chosenSide === "west") {
        stairX = root.x / cols;
        stairY = (root.y + root.h * 0.5) / rows;
        stairAng = 0;
      } else if (chosenSide === "east") {
        stairX = (root.x + root.w) / cols;
        stairY = (root.y + root.h * 0.5) / rows;
        stairAng = Math.PI;
      }
      props.push({
        kind: "stairs",
        x: stairX,
        y: stairY,
        r: 0.012,
        ang: stairAng
      });
    }

    for (const rm of rooms) {
      if (rm.id === chasmRoomId) continue;
      if (rm.shape === "circle" && rm.w >= 4) {
        props.push({ kind: "pillar", round: true, x: (rm.x + rm.w * 0.5) / cols, y: (rm.y + rm.h * 0.5) / rows, r: 0.008 });
      } else if (rm.w >= 5 && rm.h >= 4 && !rm.secret && rm.shape !== "cross" && openSpace < 0.78) {
        // Watabou colonnade: 2 neat rows of small round columns!
        const colsCount = Math.min(4, rm.w - 1);
        for (let c = 0; c < colsCount; c++) {
          const px = rm.x + 1.0 + (c / Math.max(1, colsCount - 1)) * (rm.w - 2.0);
          props.push({ kind: "pillar", round: true, x: px / cols, y: (rm.y + 1.1) / rows, r: 0.007 });
          props.push({ kind: "pillar", round: true, x: px / cols, y: (rm.y + rm.h - 1.1) / rows, r: 0.007 });
        }
      }
    }

    // Assign recognizable tactical room roles & furnishings (safe clearance from doors, stairs, chasm & water)
    const isSafeRoomProp = (nx, ny) => {
      const gx = Math.max(1, Math.min(gw - 2, Math.floor(nx * gw)));
      const gy = Math.max(1, Math.min(gh - 2, Math.floor(ny * gh)));
      if (solid[gy * gw + gx] === 1 || chasm[gy * gw + gx] === 1 || water[gy * gw + gx] === 1) return false;
      for (const d of doors) if (Math.hypot(d.x * cols - nx * cols, d.y * rows - ny * rows) < 1.05) return false;
      for (const p of props) if (Math.hypot(p.x * cols - nx * cols, p.y * rows - ny * rows) < 0.65) return false;
      return true;
    };

    const rolePool = ["salao", "prisao", "capela", "armazem", "biblioteca", "tumulo"];
    const obsMult = obstacleDensity;
    if (detailLevel !== "limpo" && obsMult > 0.08) {
      let roleIdx = 0;
      for (const rm of rooms) {
        if (rm.id === 0) { rm.role = "vestibulo"; continue; }
        if (rm.secret) { rm.role = "tesouro"; continue; }
        if (rm.id === chasmRoomId) { rm.role = "abismo"; continue; }
        const role = rolePool[(roleIdx + Math.floor(rng() * 2)) % rolePool.length];
        roleIdx++;
        rm.role = role;
        const cx = (rm.x + rm.w * 0.5) / cols;
        const cy = (rm.y + rm.h * 0.5) / rows;
        const allowCenter = openSpace < 0.72;
        if (role === "capela" && allowCenter && isSafeRoomProp(cx, cy)) {
          props.push({ kind: "altar", x: cx, y: cy, r: 0.014, ang: rm.w >= rm.h ? 0 : Math.PI * 0.5 });
        } else if (role === "salao" && rm.w >= 3 && rm.h >= 3 && allowCenter && isSafeRoomProp(cx, cy)) {
          props.push({ kind: "table", x: cx, y: cy, r: 0.015, ang: rm.w >= rm.h ? 0 : Math.PI * 0.5 });
        } else if (role === "tumulo" && allowCenter && isSafeRoomProp(cx, cy)) {
          props.push({ kind: "sarcophagus", x: cx, y: cy, r: 0.014, ang: rm.w >= rm.h ? 0 : Math.PI * 0.5 });
          if (obsMult > 0.35 && isSafeRoomProp((rm.x + 0.6) / cols, (rm.y + 0.6) / rows)) {
            props.push({ kind: "bones", x: (rm.x + 0.6) / cols, y: (rm.y + 0.6) / rows, r: 0.009, ang: rng() * Math.PI });
          }
        } else if (role === "biblioteca" && rm.w >= 3 && rm.h >= 3) {
          const bx = (rm.x + 0.45) / cols, by = (rm.y + rm.h * 0.5) / rows;
          if (isSafeRoomProp(bx, by)) props.push({ kind: "bookshelf", x: bx, y: by, r: 0.014, ang: Math.PI * 0.5 });
          if (allowCenter && obsMult > 0.4 && isSafeRoomProp(cx, cy)) props.push({ kind: "table", x: cx, y: cy, r: 0.012, ang: 0 });
        } else if (role === "armazem") {
          const pts = [[rm.x + 0.55, rm.y + 0.55], [rm.x + rm.w - 0.55, rm.y + rm.h - 0.55]];
          for (let k = 0; k < pts.length && (k === 0 || obsMult > 0.4); k++) {
            const px = pts[k][0] / cols, py = pts[k][1] / rows;
            if (isSafeRoomProp(px, py)) props.push({ kind: k === 0 ? "crates" : "barrel", x: px, y: py, r: 0.01, ang: rng() * Math.PI });
          }
        } else if (role === "prisao") {
          const px = (rm.x + 0.55) / cols, py = (rm.y + 0.55) / rows;
          if (isSafeRoomProp(px, py)) props.push({ kind: "bones", x: px, y: py, r: 0.009, ang: rng() * Math.PI });
          const px2 = (rm.x + rm.w - 0.55) / cols, py2 = (rm.y + rm.h - 0.55) / rows;
          if (obsMult > 0.4 && isSafeRoomProp(px2, py2)) props.push({ kind: "crates", x: px2, y: py2, r: 0.009, ang: 0 });
        }
      }
    }

    // Dungeon decay: rubble, cobwebs & debris depending on dungeonDecay
    if (dungeonDecay !== "intacta") {
      const decayCount = dungeonDecay === "arruinada" ? 8 : 3;
      for (let i = 0; i < decayCount * 2; i++) {
        const rm = rooms[Math.floor(rng() * rooms.length)];
        const rx = (rm.x + 0.45 + rng() * Math.max(0.4, rm.w - 0.9)) / cols;
        const ry = (rm.y + 0.45 + rng() * Math.max(0.4, rm.h - 0.9)) / rows;
        if (!isSafeRoomProp(rx, ry)) continue;
        const kind = dungeonDecay === "arruinada" && rng() < 0.35 ? "web" : "rubble";
        props.push({ kind, x: rx, y: ry, r: 0.01 + rng() * 0.005, ang: rng() * Math.PI * 2 });
      }
    }

    return { biome: "masmorra", cols, rows, gw, gh, solid, elevation, water, chasm, road: null, rooms, props, doors, trees: [], tufts: [], lilyPads: [], bridges, entries };
  }

  // 2. CAVERNA NATURAL (Watabou-style: Clustered Organic Lobes + Craggy Rock Ribs + Stalagmites + Natural Stairs)
  NS.generateConstructedDungeon = generateConstructedDungeon;
})(window);
