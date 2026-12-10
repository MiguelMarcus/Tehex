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
      waterRooms,
      waterCells: [],
      chasmCells: [],
      elevCells: []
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
    return {
      ok: true,
      warning: ""
    };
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
    return {
      ok: true,
      warning: ""
    };
  }

  const ROOM_ROLE_LABELS = {
    empty: "",
    hall: "Salão",
    chapel: "Capela",
    library: "Biblioteca",
    storage: "Armazém",
    tomb: "Túmulo",
    prison: "Prisão",
    barracks: "Quartel"
  };

  function applyRoomRoleProps(state, room, role) {
    if (!room || !role || role === "empty") return;
    const add = (kind, fx, fy, r = 0.012, ang = 0) => {
      state.props.push({
        kind,
        round: kind === "pillar",
        x: (room.x + room.w * fx) / state.cols,
        y: (room.y + room.h * fy) / state.rows,
        r,
        ang
      });
    };
    if (role === "hall") {
      add("table", 0.5, 0.5, 0.016, 0);
      add("pillar", 0.2, 0.25, 0.008, 0);
      add("pillar", 0.8, 0.25, 0.008, 0);
      add("pillar", 0.2, 0.75, 0.008, 0);
      add("pillar", 0.8, 0.75, 0.008, 0);
    } else if (role === "chapel") {
      add("altar", 0.5, 0.26, 0.015, 0);
      add("pillar", 0.22, 0.55, 0.008, 0);
      add("pillar", 0.78, 0.55, 0.008, 0);
      add("pillar", 0.22, 0.8, 0.008, 0);
      add("pillar", 0.78, 0.8, 0.008, 0);
    } else if (role === "library") {
      add("bookshelf", 0.25, 0.2, 0.014, 0);
      add("bookshelf", 0.75, 0.2, 0.014, 0);
      add("table", 0.5, 0.58, 0.014, 0);
      add("bookshelf", 0.25, 0.82, 0.014, 0);
    } else if (role === "storage") {
      add("crates", 0.25, 0.28, 0.013, 0);
      add("crates", 0.72, 0.3, 0.013, 0.4);
      add("barrel", 0.28, 0.72, 0.01, 0);
      add("barrel", 0.42, 0.76, 0.01, 0);
      add("crates", 0.75, 0.72, 0.013, 0);
    } else if (role === "tomb") {
      add("sarcophagus", 0.5, 0.45, 0.016, 0);
      add("bones", 0.24, 0.28, 0.011, 0.3);
      add("rubble", 0.76, 0.74, 0.012, 0);
    } else if (role === "prison") {
      add("bones", 0.26, 0.3, 0.011, 0);
      add("rubble", 0.74, 0.28, 0.012, 0);
      add("barrel", 0.26, 0.74, 0.01, 0);
      add("bones", 0.72, 0.72, 0.011, 1.1);
    } else if (role === "barracks") {
      add("table", 0.32, 0.35, 0.013, 0);
      add("table", 0.68, 0.35, 0.013, 0);
      add("campfire", 0.5, 0.68, 0.012, 0);
      add("barrel", 0.24, 0.76, 0.01, 0);
    }
  }

  function createFreeRoom(state, cfg = {}) {
    const nw = Math.max(2, Math.min(12, Number(cfg.w || 4)));
    const nh = Math.max(2, Math.min(12, Number(cfg.h || 3)));
    const shape = cfg.shape || (state.biome === "caverna" ? "circle" : "rect");
    const level = Number(cfg.level || 0);
    const role = cfg.role || "empty";
    const roleLabel = ROOM_ROLE_LABELS[role] ? ` (${ROOM_ROLE_LABELS[role]})` : "";

    let nx = Number.isFinite(Number(cfg.x)) ? Number(cfg.x) : Math.floor((state.cols - nw) * 0.5);
    let ny = Number.isFinite(Number(cfg.y)) ? Number(cfg.y) : Math.floor((state.rows - nh) * 0.5);
    nx = Math.max(1, Math.min(state.cols - nw - 1, nx));
    ny = Math.max(1, Math.min(state.rows - nh - 1, ny));

    const newRoom = {
      id: state.nextRoomId++,
      label: `Área ${state.nextRoomId - 1}${roleLabel}`,
      x: nx,
      y: ny,
      w: nw,
      h: nh,
      shape,
      level,
      role
    };
    state.rooms.push(newRoom);
    state.selectedRoomId = newRoom.id;
    applyRoomRoleProps(state, newRoom, role);
    return { ok: true, room: newRoom, warning: "" };
  }

  function duplicateRoom(state, roomId) {
    const src = state.rooms.find((r) => r.id === Number(roomId));
    if (!src) return { ok: false, warning: "Selecione uma área para duplicar." };
    const nx = Math.max(1, Math.min(state.cols - src.w - 1, src.x + 2));
    const ny = Math.max(1, Math.min(state.rows - src.h - 1, src.y + 2));
    return createFreeRoom(state, {
      x: nx,
      y: ny,
      w: src.w,
      h: src.h,
      shape: src.shape,
      level: src.level
    });
  }

  function paintCorridorPoints(state, points, width = 1) {
    if (!Array.isArray(points) || points.length === 0) return false;
    const valid = [];
    const seen = new Set();
    for (const [px, py] of points) {
      const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(px)));
      const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(py)));
      const key = `${tx},${ty}`;
      if (!seen.has(key)) {
        seen.add(key);
        valid.push([tx, ty]);
      }
    }
    if (!valid.length) return false;
    state.passages.push({
      id: state.nextPassageId++,
      fromId: null,
      toId: null,
      points: valid,
      width: Number(width) === 2 ? 2 : 1,
      manual: true
    });
    return true;
  }

  function eraseCorridorCells(state, cells) {
    if (!Array.isArray(cells) || cells.length === 0) return false;
    const eraseSet = new Set(cells.map(([cx, cy]) => `${Math.floor(cx)},${Math.floor(cy)}`));
    let changed = false;
    const nextPassages = [];
    for (const p of state.passages) {
      const filtered = p.points.filter(([px, py]) => {
        const hit = eraseSet.has(`${px},${py}`);
        if (hit) changed = true;
        return !hit;
      });
      if (filtered.length > 0) {
        p.points = filtered;
        nextPassages.push(p);
      }
    }
    state.passages = nextPassages;
    return changed;
  }

  function paintTerrainCells(state, points, kind) {
    if (!Array.isArray(points) || !points.length) return false;
    state.waterCells = state.waterCells || [];
    state.chasmCells = state.chasmCells || [];
    state.elevCells = state.elevCells || [];
    let changed = false;

    for (const [px, py] of points) {
      const tx = Math.max(1, Math.min(state.cols - 2, Math.floor(px)));
      const ty = Math.max(1, Math.min(state.rows - 2, Math.floor(py)));
      if (kind === "water") {
        state.chasmCells = state.chasmCells.filter(([x, y]) => x !== tx || y !== ty);
        if (!state.waterCells.some(([x, y]) => x === tx && y === ty)) {
          state.waterCells.push([tx, ty]);
          changed = true;
        }
      } else if (kind === "chasm") {
        state.waterCells = state.waterCells.filter(([x, y]) => x !== tx || y !== ty);
        if (!state.chasmCells.some(([x, y]) => x === tx && y === ty)) {
          state.chasmCells.push([tx, ty]);
          changed = true;
        }
      } else if (kind === "elev_up" || kind === "elev_down") {
        const level = kind === "elev_up" ? 1 : -1;
        const existing = state.elevCells.find((e) => e.x === tx && e.y === ty);
        if (!existing) {
          state.elevCells.push({ x: tx, y: ty, level });
          changed = true;
        } else if (existing.level !== level) {
          existing.level = level;
          changed = true;
        }
      }
    }
    return changed;
  }

  function eraseTerrainCells(state, cells) {
    if (!Array.isArray(cells) || !cells.length) return false;
    const set = new Set(cells.map(([cx, cy]) => `${Math.floor(cx)},${Math.floor(cy)}`));
    const w0 = (state.waterCells || []).length;
    const c0 = (state.chasmCells || []).length;
    const e0 = (state.elevCells || []).length;
    state.waterCells = (state.waterCells || []).filter(([x, y]) => !set.has(`${x},${y}`));
    state.chasmCells = (state.chasmCells || []).filter(([x, y]) => !set.has(`${x},${y}`));
    state.elevCells = (state.elevCells || []).filter((e) => !set.has(`${e.x},${e.y}`));
    return state.waterCells.length !== w0 || state.chasmCells.length !== c0 || state.elevCells.length !== e0;
  }

  function serializeBuilderState(state, uiOpts = {}) {
    return {
      version: 1,
      biome: state.biome,
      cols: state.cols,
      rows: state.rows,
      seed: state.seed,
      startType: state.startType,
      nextRoomId: state.nextRoomId,
      nextPassageId: state.nextPassageId,
      selectedRoomId: state.selectedRoomId,
      rooms: state.rooms,
      passages: state.passages,
      doors: state.doors,
      stairs: state.stairs,
      entries: state.entries,
      props: state.props,
      waterRooms: state.waterRooms,
      waterCells: state.waterCells || [],
      chasmCells: state.chasmCells || [],
      elevCells: state.elevCells || [],
      ui: {
        colorMode: uiOpts.colorMode || "color",
        wallStyle: uiOpts.wallStyle || "shadowdark",
        showGrid: uiOpts.showGrid !== false
      }
    };
  }

  function hydrateBuilderState(rawJson) {
    if (!rawJson || typeof rawJson !== "object") {
      return { ok: false, warning: "Arquivo JSON inválido." };
    }

    const src = rawJson.tehex_builder && typeof rawJson.tehex_builder === "object"
      ? rawJson.tehex_builder
      : (Array.isArray(rawJson.rooms) && Number.isFinite(Number(rawJson.cols)) ? rawJson : null);

    if (src) {
      const biome = src.biome === "caverna" ? "caverna" : "masmorra";
      const cols = Math.max(12, Math.min(44, Number(src.cols || 24)));
      const rows = Math.max(10, Math.min(34, Number(src.rows || 16)));
      const rooms = Array.isArray(src.rooms) ? src.rooms.map((r, i) => ({
        id: Number(r.id || i + 1),
        label: String(r.label || `Área ${i + 1}`),
        x: Number(r.x || 2),
        y: Number(r.y || 2),
        w: Math.max(2, Math.min(12, Number(r.w || 3))),
        h: Math.max(2, Math.min(12, Number(r.h || 3))),
        shape: r.shape || (biome === "caverna" ? "circle" : "rect"),
        level: Number(r.level || 0)
      })) : [];
      const passages = Array.isArray(src.passages) ? src.passages.map((p, i) => ({
        id: Number(p.id || i + 1),
        fromId: p.fromId ?? null,
        toId: p.toId ?? null,
        points: Array.isArray(p.points) ? p.points.map(([x, y]) => [Number(x), Number(y)]) : [],
        width: Number(p.width) === 2 ? 2 : 1,
        isEntry: Boolean(p.isEntry),
        manual: Boolean(p.manual)
      })).filter((p) => p.points.length > 0) : [];

      const maxRoomId = rooms.reduce((m, r) => Math.max(m, r.id), 0);
      const maxPassId = passages.reduce((m, p) => Math.max(m, p.id), 0);

      return {
        ok: true,
        state: {
          biome,
          cols,
          rows,
          seed: Number(src.seed || 104729),
          startType: src.startType || "entrada",
          nextRoomId: Math.max(Number(src.nextRoomId || 1), maxRoomId + 1),
          nextPassageId: Math.max(Number(src.nextPassageId || 1), maxPassId + 1),
          selectedRoomId: rooms.some((r) => r.id === Number(src.selectedRoomId))
            ? Number(src.selectedRoomId)
            : (rooms[0]?.id ?? null),
          rooms,
          passages,
          doors: Array.isArray(src.doors) ? src.doors : [],
          stairs: Array.isArray(src.stairs) ? src.stairs : [],
          entries: Array.isArray(src.entries) ? src.entries : [],
          props: Array.isArray(src.props) ? src.props : [],
          waterRooms: Array.isArray(src.waterRooms) ? src.waterRooms : [],
          waterCells: Array.isArray(src.waterCells) ? src.waterCells : [],
          chasmCells: Array.isArray(src.chasmCells) ? src.chasmCells : [],
          elevCells: Array.isArray(src.elevCells) ? src.elevCells : []
        },
        ui: src.ui || null,
        warning: ""
      };
    }

    // Fallback: UVTT JSON sem metadados tehex_builder (importa dimensões, portas e cria sala base)
    if (rawJson.resolution && rawJson.resolution.map_size) {
      const cols = Math.max(12, Math.min(44, Math.round(Number(rawJson.resolution.map_size.x || 24))));
      const rows = Math.max(10, Math.min(34, Math.round(Number(rawJson.resolution.map_size.y || 16))));
      const base = createInitialBuilderState({ biome: "masmorra", cols, rows, startType: "sala", initRooms: 1 });
      if (Array.isArray(rawJson.portals)) {
        base.doors = rawJson.portals.map((pt) => {
          const b0 = pt.bounds?.[0];
          const b1 = pt.bounds?.[1];
          if (!b0 || !b1) return null;
          const cx = (Number(b0.x) + Number(b1.x)) * 0.5 / cols;
          const cy = (Number(b0.y) + Number(b1.y)) * 0.5 / rows;
          const horiz = Math.abs(Number(b0.y) - Number(b1.y)) <= Math.abs(Number(b0.x) - Number(b1.x));
          return { x: cx, y: cy, horiz, secret: Boolean(pt.isSecret) };
        }).filter(Boolean);
      }
      return {
        ok: true,
        state: base,
        ui: null,
        warning: "JSON UVTT externo carregado (sem metadados do Construtor): dimensões e portas importadas como base editável."
      };
    }

    return { ok: false, warning: "JSON não reconhecido. Use um arquivo JSON exportado pelo Construtor." };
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

    for (const [tx, ty] of state.waterCells || []) {
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const gx = tx * scale + sx, gy = ty * scale + sy;
          if (gx >= 1 && gx < gw - 1 && gy >= 1 && gy < gh - 1) {
            solid[gy * gw + gx] = 0;
            water[gy * gw + gx] = 1;
          }
        }
      }
    }

    for (const [tx, ty] of state.chasmCells || []) {
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const gx = tx * scale + sx, gy = ty * scale + sy;
          if (gx >= 1 && gx < gw - 1 && gy >= 1 && gy < gh - 1) {
            solid[gy * gw + gx] = 0;
            chasm[gy * gw + gx] = 1;
          }
        }
      }
    }

    for (const ec of state.elevCells || []) {
      const tx = ec.x, ty = ec.y, lv = Number(ec.level || 0);
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const gx = tx * scale + sx, gy = ty * scale + sy;
          if (gx >= 1 && gx < gw - 1 && gy >= 1 && gy < gh - 1 && solid[gy * gw + gx] === 0) {
            elevation[gy * gw + gx] = lv;
          }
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
    createFreeRoom,
    duplicateRoom,
    applyRoomRoleProps,
    paintCorridorPoints,
    eraseCorridorCells,
    paintTerrainCells,
    eraseTerrainCells,
    connectRooms,
    serializeBuilderState,
    hydrateBuilderState,
    compileBuilderMap
  };
})(window);
