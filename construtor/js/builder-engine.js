/* Pure state compiler & guided builder engine for Tehex Construtor */
(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function createGrid(w, h, fill = 0) {
    const g = new Int8Array(w * h);
    if (fill !== 0) g.fill(fill);
    return g;
  }

  function carveCircle(grid, w, h, cx, cy, r, val) {
    const x0 = Math.max(1, Math.floor(cx - r));
    const x1 = Math.min(w - 2, Math.ceil(cx + r));
    const y0 = Math.max(1, Math.floor(cy - r));
    const y1 = Math.min(h - 2, Math.ceil(cy + r));
    const r2 = r * r;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) grid[y * w + x] = val;
      }
    }
  }

  function createInitialBuilderState(opts = {}) {
    const biome = opts.biome === "caverna" ? "caverna" : "masmorra";
    const cols = Math.max(12, Math.min(44, Number(opts.cols || 24)));
    const rows = Math.max(10, Math.min(34, Number(opts.rows || 16)));
    const startType = opts.startType || "entrada";
    const initRooms = Math.max(1, Math.min(12, Number(opts.initRooms || 1)));
    const seed = Number(opts.seed || 104729);

    const rooms = [];
    const passages = [];
    const doors = [];
    const stairs = [];
    const entries = [];
    const props = [];
    const waterRooms = [];

    const rx = startType === "entrada" ? 2 : Math.max(2, Math.floor(cols * 0.5 - 2));
    const ry = Math.max(2, Math.floor(rows * 0.5 - 2));
    const root = {
      id: 1,
      label: startType === "entrada" ? "Área 1 (Entrada)" : "Área 1 (Inicial)",
      x: rx,
      y: ry,
      w: 3,
      h: 3,
      shape: biome === "caverna" ? "circle" : "rect",
      level: 0
    };
    rooms.push(root);

    if (startType === "entrada") {
      const cy = root.y + Math.floor(root.h / 2);
      const entryPts = [];
      for (let ex = 0; ex < root.x; ex++) entryPts.push([ex, cy]);
      passages.push({
        id: 1,
        fromId: 1,
        toId: null,
        points: entryPts,
        width: 1,
        isEntry: true
      });
      entries.push({ x: 0.02, y: (cy + 0.5) / rows, ang: 0 });
    } else if (startType === "escadaria") {
      stairs.push({ x: (root.x + root.w * 0.5) / cols, y: (root.y + 0.35) / rows, ang: Math.PI / 2 });
    }

    const state = {
      biome,
      cols,
      rows,
      seed,
      startType,
      nextRoomId: 2,
      nextPassageId: 2,
      selectedRoomId: 1,
      rooms,
      passages,
      doors,
      stairs,
      entries,
      props,
      waterRooms
    };

    const dirs = ["L", "S", "N", "O"];
    for (let i = 1; i < initRooms; i++) {
      const from = rooms[rooms.length - 1];
      let added = false;
      for (const d of dirs) {
        const res = addGuidedPassage(state, {
          fromId: from.id,
          dir: d,
          length: 2,
          width: 1,
          endType: "sala",
          newW: 3,
          newH: 3,
          newShape: biome === "caverna" ? "circle" : "rect",
          addDoor: biome === "masmorra",
          allowOverlap: false
        });
        if (res.ok) { added = true; break; }
      }
      if (!added) break;
    }

    return state;
  }

  function overlapsAnyRoom(rooms, x, y, w, h, ignoreId = -1) {
    return rooms.some(
      (r) => r.id !== ignoreId && x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y
    );
  }

  function addGuidedPassage(state, cfg) {
    const from = state.rooms.find((r) => r.id === Number(cfg.fromId));
    if (!from) return { ok: false, warning: "Selecione uma área de origem válida." };

    const dir = cfg.dir || "L";
    const len = Math.max(1, Math.min(12, Number(cfg.length || 3)));
    const width = Number(cfg.width || 1) === 2 ? 2 : 1;
    const endType = cfg.endType || "sala";

    const dx = dir === "L" ? 1 : dir === "O" ? -1 : 0;
    const dy = dir === "S" ? 1 : dir === "N" ? -1 : 0;

    const sx = dx > 0 ? from.x + from.w : dx < 0 ? from.x - 1 : from.x + Math.floor(from.w / 2);
    const sy = dy > 0 ? from.y + from.h : dy < 0 ? from.y - 1 : from.y + Math.floor(from.h / 2);

    const pts = [];
    for (let k = 0; k < len; k++) {
      pts.push([sx + dx * k, sy + dy * k]);
    }
    const endCell = pts[pts.length - 1];
    const outOfBounds = pts.some(([px, py]) => px < 1 || px >= state.cols - 1 || py < 1 || py >= state.rows - 1);
    if (outOfBounds) {
      return { ok: false, warning: "A passagem ultrapassa os limites da grade. Reduza o comprimento ou mude a direção." };
    }

    let newRoom = null;
    if (endType === "sala") {
      const nw = Math.max(2, Math.min(10, Number(cfg.newW || 4)));
      const nh = Math.max(2, Math.min(10, Number(cfg.newH || 3)));
      let nx = endCell[0] + dx - (dx < 0 ? nw - 1 : dx === 0 ? Math.floor(nw / 2) : 0);
      let ny = endCell[1] + dy - (dy < 0 ? nh - 1 : dy === 0 ? Math.floor(nh / 2) : 0);
      if (nx < 1 || ny < 1 || nx + nw > state.cols - 1 || ny + nh > state.rows - 1) {
        return { ok: false, warning: `A nova sala (${nw}×${nh}) não cabe nesta direção. Tente uma sala menor ou outra direção.` };
      }
      if (cfg.allowOverlap === false && overlapsAnyRoom(state.rooms, nx, ny, nw, nh)) {
        return { ok: false, warning: "A nova sala sobrepõe outra área já existente." };
      }
      const warnOverlap = overlapsAnyRoom(state.rooms, nx, ny, nw, nh);
      newRoom = {
        id: state.nextRoomId++,
        label: `Área ${state.nextRoomId - 1}`,
        x: nx,
        y: ny,
        w: nw,
        h: nh,
        shape: cfg.newShape || (state.biome === "caverna" ? "circle" : "rect"),
        level: from.level || 0
      };
      state.rooms.push(newRoom);
      state.selectedRoomId = newRoom.id;

      if (cfg.addDoor && state.biome === "masmorra") {
        state.doors.push({
          x: (endCell[0] + 0.5) / state.cols,
          y: (endCell[1] + 0.5) / state.rows,
          horiz: dy !== 0,
          secret: false,
          double: width === 2
        });
      }
      state.passages.push({
        id: state.nextPassageId++,
        fromId: from.id,
        toId: newRoom.id,
        points: pts,
        width
      });
      return {
        ok: true,
        warning: warnOverlap ? "Aviso: a nova sala ficou colada/sobreposta a outra área; você pode arrastá-la ou movê-la." : ""
      };
    }

    state.passages.push({
      id: state.nextPassageId++,
      fromId: from.id,
      toId: null,
      points: pts,
      width
    });
    if (endType === "porta" || endType === "secreta") {
      state.doors.push({
        x: (endCell[0] + 0.5) / state.cols,
        y: (endCell[1] + 0.5) / state.rows,
        horiz: dy !== 0,
        secret: endType === "secreta",
        double: width === 2
      });
    } else if (endType === "escada") {
      state.stairs.push({
        x: (endCell[0] + 0.5) / state.cols,
        y: (endCell[1] + 0.5) / state.rows,
        ang: Math.atan2(dy, dx)
      });
    }
    return { ok: true, warning: "" };
  }

  function connectRooms(state, idA, idB, width = 1, addDoor = true) {
    const a = state.rooms.find((r) => r.id === Number(idA));
    const b = state.rooms.find((r) => r.id === Number(idB));
    if (!a || !b || a.id === b.id) return { ok: false, warning: "Escolha duas áreas diferentes para conectar." };

    const pts = [];
    let x = a.x + Math.floor(a.w / 2);
    let y = a.y + Math.floor(a.h / 2);
    const tx = b.x + Math.floor(b.w / 2);
    const ty = b.y + Math.floor(b.h / 2);
    while (x !== tx) { pts.push([x, y]); x += x < tx ? 1 : -1; }
    while (y !== ty) { pts.push([x, y]); y += y < ty ? 1 : -1; }
    pts.push([tx, ty]);

    state.passages.push({
      id: state.nextPassageId++,
      fromId: a.id,
      toId: b.id,
      points: pts,
      width: Number(width) === 2 ? 2 : 1
    });

    if (addDoor && state.biome === "masmorra") {
      const outside = pts.find(([px, py]) => px < a.x || px >= a.x + a.w || py < a.y || py >= a.y + a.h);
      if (outside) {
        state.doors.push({
          x: (outside[0] + 0.5) / state.cols,
          y: (outside[1] + 0.5) / state.rows,
          horiz: Math.abs(outside[1] - (a.y + Math.floor(a.h / 2))) > 0,
          secret: false,
          double: Number(width) === 2
        });
      }
    }
    return { ok: true, warning: "" };
  }

  function compileBuilderMap(state) {
    const { biome, cols, rows, seed, rooms, passages, doors, stairs, entries, props, waterRooms } = state;
    const isDungeon = biome === "masmorra";
    const scale = isDungeon ? 4 : 3;
    const gw = cols * scale;
    const gh = rows * scale;
    const solid = createGrid(gw, gh, 1);
    const elevation = createGrid(gw, gh, 0);
    const water = createGrid(gw, gh, 0);
    const marsh = createGrid(gw, gh, 0);
    const chasm = createGrid(gw, gh, 0);
    const tileFloor = createGrid(cols, rows, 0);
    const warnings = [];

    if (isDungeon) {
      for (const rm of rooms) {
        const x0 = rm.x * scale, x1 = (rm.x + rm.w) * scale;
        const y0 = rm.y * scale, y1 = (rm.y + rm.h) * scale;
        const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
        for (let ty = Math.max(0, rm.y); ty < Math.min(rows, rm.y + rm.h); ty++) {
          for (let tx = Math.max(0, rm.x); tx < Math.min(cols, rm.x + rm.w); tx++) {
            tileFloor[ty * cols + tx] = 1;
          }
        }
        for (let y = Math.max(1, y0); y < Math.min(gh - 1, y1); y++) {
          for (let x = Math.max(1, x0); x < Math.min(gw - 1, x1); x++) {
            let inside = true;
            if (rm.shape === "circle") {
              const rad = Math.min(x1 - x0, y1 - y0) * 0.5;
              inside = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad + 0.25;
            } else if (rm.shape === "octagon") {
              const cut = Math.min(scale, Math.floor(Math.min(x1 - x0, y1 - y0) * 0.25));
              inside = Math.min(x - x0, x1 - 1 - x) + Math.min(y - y0, y1 - 1 - y) >= cut;
            } else if (rm.shape === "cross") {
              const cw = Math.max(2, Math.floor((x1 - x0) * 0.25));
              const ch = Math.max(2, Math.floor((y1 - y0) * 0.25));
              inside = !((x < x0 + cw || x >= x1 - cw) && (y < y0 + ch || y >= y1 - ch));
            } else if (rm.shape === "L") {
              const lw = Math.max(4, Math.floor((x1 - x0) * 0.45));
              const lh = Math.max(4, Math.floor((y1 - y0) * 0.45));
              inside = !(x >= x1 - lw && y < y0 + lh);
            }
            if (inside) {
              solid[y * gw + x] = 0;
              if (rm.level) elevation[y * gw + x] = rm.level;
            }
          }
        }
      }

      const wideSet = new Set();
      for (const p of passages) {
        for (const [tx, ty] of p.points) {
          if (tx < 0 || tx >= cols || ty < 0 || ty >= rows) continue;
          if (tileFloor[ty * cols + tx] === 0) tileFloor[ty * cols + tx] = 2;
          if (p.width === 2) wideSet.add(`${tx},${ty}`);
        }
      }
      for (let ty = 0; ty < rows; ty++) {
        for (let tx = 0; tx < cols; tx++) {
          if (tileFloor[ty * cols + tx] !== 2) continue;
          const isWide = wideSet.has(`${tx},${ty}`);
          const openRect = (x0, y0, x1, y1) => {
            for (let sy = y0; sy <= y1; sy++) {
              for (let sx = x0; sx <= x1; sx++) {
                const gx = tx * scale + sx, gy = ty * scale + sy;
                if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) solid[gy * gw + gx] = 0;
              }
            }
          };
          if (isWide) {
            openRect(0, 0, 3, 3);
          } else {
            openRect(1, 1, 2, 2);
            if (tx > 0 && tileFloor[ty * cols + tx - 1] > 0) openRect(0, 1, 1, 2);
            if (tx < cols - 1 && tileFloor[ty * cols + tx + 1] > 0) openRect(2, 1, 3, 2);
            if (ty > 0 && tileFloor[(ty - 1) * cols + tx] > 0) openRect(1, 0, 2, 1);
            if (ty < rows - 1 && tileFloor[(ty + 1) * cols + tx] > 0) openRect(1, 2, 2, 3);
            if (tx === 0) openRect(0, 1, 1, 2);
            if (tx === cols - 1) openRect(2, 1, 3, 2);
            if (ty === 0) openRect(1, 0, 2, 1);
            if (ty === rows - 1) openRect(1, 2, 2, 3);
          }
        }
      }
    } else {
      // Cavern: organic fbm pockets & craggy tunnels
      for (const rm of rooms) {
        const cx = (rm.x + rm.w * 0.5) * scale;
        const cy = (rm.y + rm.h * 0.5) * scale;
        const rx = Math.max(2.0, rm.w * scale * 0.52);
        const ry = Math.max(2.0, rm.h * scale * 0.52);
        const x0 = Math.max(1, Math.floor(cx - rx * 1.4));
        const x1 = Math.min(gw - 2, Math.ceil(cx + rx * 1.4));
        const y0 = Math.max(1, Math.floor(cy - ry * 1.4));
        const y1 = Math.min(gh - 2, Math.ceil(cy + ry * 1.4));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const dx = (x - cx) / rx, dy = (y - cy) / ry;
            const n = NS.fbm2D(x * 0.16, y * 0.16, seed + rm.id * 37, 3);
            if (Math.hypot(dx, dy) <= 0.72 + n * 0.42) {
              solid[y * gw + x] = 0;
              if (rm.level) elevation[y * gw + x] = rm.level;
            }
          }
        }
      }
      for (const p of passages) {
        const rad = p.width === 2 ? 1.85 : 1.15;
        for (let i = 0; i < p.points.length; i++) {
          const [tx, ty] = p.points[i];
          const px = (tx + 0.5) * scale, py = (ty + 0.5) * scale;
          const n = NS.fbm2D(px * 0.25, py * 0.25, seed + p.id * 19, 2);
          carveCircle(solid, gw, gh, px, py, Math.max(0.95, rad + (n - 0.5) * 0.7), 0);
          if (i < p.points.length - 1) {
            const [nx, ny] = p.points[i + 1];
            carveCircle(solid, gw, gh, (tx + nx + 1) * 0.5 * scale, (ty + ny + 1) * 0.5 * scale, rad, 0);
          }
        }
      }
    }

    for (const wid of waterRooms || []) {
      const rm = rooms.find((r) => r.id === wid);
      if (!rm) continue;
      for (let y = rm.y * scale + 1; y < (rm.y + rm.h) * scale - 1; y++) {
        for (let x = rm.x * scale + 1; x < (rm.x + rm.w) * scale - 1; x++) {
          if (x >= 1 && x < gw - 1 && y >= 1 && y < gh - 1 && solid[y * gw + x] === 0) water[y * gw + x] = 1;
        }
      }
    }

    // Check connectivity across solid === 0
    let startIdx = -1;
    for (let k = 0; k < gw * gh; k++) if (solid[k] === 0) { startIdx = k; break; }
    if (startIdx >= 0) {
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
      for (let k = 0; k < gw * gh; k++) {
        if (solid[k] === 0 && !vis[k]) {
          warnings.push("Há áreas desconectadas no mapa. Use 'Conectar Áreas' ou uma passagem para ligá-las.");
          break;
        }
      }
    }

    const allProps = [
      ...stairs.map((st) => ({ kind: "stairs", natural: !isDungeon, x: st.x, y: st.y, r: 0.012, ang: st.ang || 0 })),
      ...props
    ];

    return {
      mapData: {
        biome,
        cols,
        rows,
        gw,
        gh,
        solid,
        elevation,
        water,
        marsh,
        chasm,
        road: null,
        rooms,
        props: allProps,
        doors,
        trees: [],
        tufts: [],
        lilyPads: [],
        bridges: [],
        entries
      },
      warnings
    };
  }

  NS.BuilderEngine = {
    createInitialBuilderState,
    addGuidedPassage,
    connectRooms,
    compileBuilderMap
  };
})(window);
