/* UI Controller for Tehex Construtor de Mapas */
(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});
  const AUTOSAVE_KEY = "tehex_construtor_autosave_v1";
  const HANDOFF_KEY = "tehex_construtor_handoff_v1";

  function bresenhamLine(x0, y0, x1, y1) {
    const pts = [];
    let cx = x0, cy = y0;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      pts.push([cx, cy]);
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
    return pts;
  }

  function init() {
    const canvas = document.getElementById("map-canvas");
    const overlay = document.getElementById("overlay-canvas");
    const stackEl = document.getElementById("b-canvas-stack");
    if (!canvas || !overlay || !NS.BuilderEngine || !NS.renderShadowdarkMap) return;

    const {
      createInitialBuilderState,
      createFreeRoom,
      duplicateRoom,
      paintCorridorPoints,
      eraseCorridorCells,
      paintTerrainCells,
      eraseTerrainCells,
      connectRooms,
      serializeBuilderState,
      hydrateBuilderState,
      compileBuilderMap
    } = NS.BuilderEngine;

    let state = createInitialBuilderState({ biome: "masmorra", cols: 24, rows: 16, startType: "entrada", initRooms: 1 });
    const ui = {
      colorMode: "color",
      wallStyle: "shadowdark",
      showGrid: true,
      exportHd: false,
      clickMode: "select",
      brushWidth: 1,
      previewAng: 0,
      zoom: 1,
      hover: null,
      wallPolys: [],
      reliefPolys: [],
      wallSegments: []
    };

    // Restore handoff from Gerador de Mapas first, otherwise autosave
    let initialWarn = "";
    try {
      const handoffRaw = global.localStorage?.getItem(HANDOFF_KEY);
      if (handoffRaw) {
        global.localStorage.removeItem(HANDOFF_KEY);
        const res = hydrateBuilderState(JSON.parse(handoffRaw));
        if (res.ok) {
          state = res.state;
          if (res.ui) {
            ui.colorMode = res.ui.colorMode || ui.colorMode;
            ui.wallStyle = res.ui.wallStyle || ui.wallStyle;
            ui.showGrid = res.ui.showGrid !== false;
          }
          initialWarn = res.warning || "Mapa importado do Gerador de Mapas para edição livre.";
        }
      } else {
        const savedRaw = global.localStorage?.getItem(AUTOSAVE_KEY);
        if (savedRaw) {
          const res = hydrateBuilderState(JSON.parse(savedRaw));
          if (res.ok) {
            state = res.state;
            if (res.ui) {
              ui.colorMode = res.ui.colorMode || ui.colorMode;
              ui.wallStyle = res.ui.wallStyle || ui.wallStyle;
              ui.showGrid = res.ui.showGrid !== false;
            }
          }
        }
      }
    } catch (_) { /* ignore storage errors */ }

    const saveAutosave = () => {
      try {
        const snap = serializeBuilderState(state, ui);
        global.localStorage?.setItem(AUTOSAVE_KEY, JSON.stringify(snap));
      } catch (_) { /* ignore quota errors */ }
    };

    const undoStack = [];
    const redoStack = [];
    const cloneState = (s) => JSON.parse(JSON.stringify(s));
    const syncUndoButtons = () => {
      const undoBtn = document.getElementById("b-undo");
      const redoBtn = document.getElementById("b-redo");
      if (undoBtn) undoBtn.disabled = undoStack.length === 0;
      if (redoBtn) redoBtn.disabled = redoStack.length === 0;
    };
    const pushUndo = () => {
      undoStack.push(cloneState(state));
      if (undoStack.length > 35) undoStack.shift();
      redoStack.length = 0;
      syncUndoButtons();
    };

    const warnEl = document.getElementById("b-warn");
    const showWarn = (msg) => {
      if (!warnEl) return;
      warnEl.textContent = msg || "";
      warnEl.hidden = !msg;
    };

    const zoomBadge = document.getElementById("b-zoom-badge");
    const stageEl = document.getElementById("stage");
    const applyZoom = () => {
      const target = stackEl || canvas;
      target.style.transform = `scale(${ui.zoom})`;
      target.style.transformOrigin = "center center";
      if (zoomBadge) zoomBadge.textContent = `${Math.round(ui.zoom * 100)}%`;
    };

    const syncBaseControlsFromState = () => {
      document.querySelectorAll("[data-btype]").forEach((b) =>
        b.classList.toggle("active", b.dataset.btype === state.biome)
      );
      document.querySelectorAll("[data-bcolor]").forEach((b) =>
        b.classList.toggle("active", b.dataset.bcolor === ui.colorMode)
      );
      document.querySelectorAll("[data-bwall]").forEach((b) =>
        b.classList.toggle("active", b.dataset.bwall === ui.wallStyle)
      );
      const gridToggle = document.getElementById("b-grid-toggle");
      if (gridToggle) gridToggle.checked = ui.showGrid;
      const colsEl = document.getElementById("b-cols");
      const rowsEl = document.getElementById("b-rows");
      if (colsEl) colsEl.value = String(state.cols);
      if (rowsEl) rowsEl.value = String(state.rows);
    };

    const syncRoomEditorFields = () => {
      const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
      const wrap = document.getElementById("b-room-editor");
      if (wrap) wrap.style.display = rm ? "block" : "none";
      if (!rm) return;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
      setVal("b-edit-w", rm.w);
      setVal("b-edit-h", rm.h);
      setVal("b-edit-shape", rm.shape || "rect");
      setVal("b-edit-level", rm.level || 0);
    };

    const syncRoomSelects = () => {
      const selEdit = document.getElementById("b-room-select");
      const selA = document.getElementById("b-conn-a");
      const selB = document.getElementById("b-conn-b");
      const optsHtml = state.rooms.map((r) => `<option value="${r.id}">${r.label} (${r.w}×${r.h})</option>`).join("");
      [selEdit, selA, selB].forEach((el) => { if (el) el.innerHTML = optsHtml; });
      if (!state.rooms.some((r) => r.id === state.selectedRoomId)) {
        state.selectedRoomId = state.rooms[0]?.id ?? null;
      }
      if (selEdit && state.selectedRoomId) selEdit.value = String(state.selectedRoomId);
      if (selA && state.rooms.length >= 1) selA.value = String(state.rooms[0].id);
      if (selB && state.rooms.length >= 2) selB.value = String(state.rooms[state.rooms.length - 1].id);
      syncRoomEditorFields();
    };

    const getNewRoomConfig = () => ({
      w: Math.max(2, Math.min(12, Number(document.getElementById("b-new-w")?.value || 4))),
      h: Math.max(2, Math.min(12, Number(document.getElementById("b-new-h")?.value || 3))),
      shape: document.getElementById("b-new-shape")?.value || (state.biome === "caverna" ? "circle" : "rect"),
      level: Number(document.getElementById("b-new-level")?.value || 0),
      role: document.getElementById("b-new-role")?.value || "empty"
    });

    const getRoomHandles = (rm, cw, ch) => {
      const x0 = rm.x * cw, y0 = rm.y * ch, x1 = (rm.x + rm.w) * cw, y1 = (rm.y + rm.h) * ch;
      const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
      return [
        { id: "nw", x: x0, y: y0, cursor: "nwse-resize" },
        { id: "n", x: mx, y: y0, cursor: "ns-resize" },
        { id: "ne", x: x1, y: y0, cursor: "nesw-resize" },
        { id: "e", x: x1, y: my, cursor: "ew-resize" },
        { id: "se", x: x1, y: y1, cursor: "nwse-resize" },
        { id: "s", x: mx, y: y1, cursor: "ns-resize" },
        { id: "sw", x: x0, y: y1, cursor: "nesw-resize" },
        { id: "w", x: x0, y: my, cursor: "ew-resize" }
      ];
    };

    let interaction = null;

    const drawOverlay = () => {
      const ctx = overlay.getContext("2d");
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      const cw = overlay.width / state.cols;
      const ch = overlay.height / state.rows;

      // Active room selection + resize handles
      const sel = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (sel && ui.clickMode === "select") {
        const rx = interaction?.type === "move_room" || interaction?.type === "resize_room"
          ? interaction.previewRoom.x : sel.x;
        const ry = interaction?.type === "move_room" || interaction?.type === "resize_room"
          ? interaction.previewRoom.y : sel.y;
        const rw = interaction?.type === "move_room" || interaction?.type === "resize_room"
          ? interaction.previewRoom.w : sel.w;
        const rh = interaction?.type === "move_room" || interaction?.type === "resize_room"
          ? interaction.previewRoom.h : sel.h;

        ctx.save();
        const isDragging = interaction?.type === "move_room" || interaction?.type === "resize_room";
        if (isDragging) {
          ctx.fillStyle = "rgba(212, 173, 110, 0.20)";
          ctx.fillRect(rx * cw, ry * ch, rw * cw, rh * ch);
        }
        ctx.strokeStyle = "rgba(212, 173, 110, 0.92)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(rx * cw + 2, ry * ch + 2, rw * cw - 4, rh * ch - 4);
        ctx.setLineDash([]);

        if (!isDragging) {
          const handles = getRoomHandles(sel, cw, ch);
          for (const h of handles) {
            ctx.fillStyle = "#161310";
            ctx.strokeStyle = "#f0cf97";
            ctx.lineWidth = 2;
            ctx.fillRect(h.x - 5, h.y - 5, 10, 10);
            ctx.strokeRect(h.x - 5, h.y - 5, 10, 10);
          }
        }
        ctx.restore();
      }

      // Live stroke preview for manual corridor, terrain or erase
      const TERRAIN_PREVIEW = {
        water: { fill: "rgba(65, 145, 220, 0.36)", stroke: "#7cc2ff" },
        chasm: { fill: "rgba(120, 72, 168, 0.38)", stroke: "#cfa3ff" },
        elev_up: { fill: "rgba(218, 172, 88, 0.36)", stroke: "#ffd88a" },
        elev_down: { fill: "rgba(120, 140, 150, 0.36)", stroke: "#b7ccd6" }
      };

      if (interaction?.type === "paint_corridor" && interaction.points.length) {
        ctx.save();
        ctx.fillStyle = "rgba(212, 173, 110, 0.35)";
        ctx.strokeStyle = "rgba(240, 207, 151, 0.9)";
        ctx.lineWidth = 1.5;
        for (const [tx, ty] of interaction.points) {
          ctx.fillRect(tx * cw, ty * ch, cw, ch);
          ctx.strokeRect(tx * cw + 0.5, ty * ch + 0.5, cw - 1, ch - 1);
        }
        ctx.restore();
      } else if (interaction?.type === "paint_terrain" && interaction.points.length) {
        const pal = TERRAIN_PREVIEW[interaction.terrainKind] || TERRAIN_PREVIEW.water;
        ctx.save();
        ctx.fillStyle = pal.fill;
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = 1.5;
        for (const [tx, ty] of interaction.points) {
          ctx.fillRect(tx * cw, ty * ch, cw, ch);
          ctx.strokeRect(tx * cw + 0.5, ty * ch + 0.5, cw - 1, ch - 1);
        }
        ctx.restore();
      } else if (interaction?.type === "erase_stroke" && interaction.cells.length) {
        ctx.save();
        ctx.fillStyle = "rgba(218, 68, 58, 0.34)";
        ctx.strokeStyle = "rgba(255, 143, 133, 0.85)";
        ctx.lineWidth = 1.2;
        for (const [tx, ty] of interaction.cells) {
          ctx.fillRect(tx * cw, ty * ch, cw, ch);
          ctx.strokeRect(tx * cw + 0.5, ty * ch + 0.5, cw - 1, ch - 1);
        }
        if (ui.hover) {
          const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(ui.hover.gx)));
          const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(ui.hover.gy)));
          const br = getBrushRect(tx, ty);
          ctx.strokeStyle = "#ff8f85";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(br.x0 * cw, br.y0 * ch, br.w * cw, br.h * ch);
        }
        ctx.restore();
      }

      // Ghost preview on hover
      if (ui.hover && !interaction) {
        const { gx, gy, nx, ny } = ui.hover;
        ctx.save();
        if (ui.clickMode === "place_room") {
          const cfg = getNewRoomConfig();
          const px = Math.max(1, Math.min(state.cols - cfg.w - 1, Math.floor(gx - cfg.w * 0.5)));
          const py = Math.max(1, Math.min(state.rows - cfg.h - 1, Math.floor(gy - cfg.h * 0.5)));
          ctx.fillStyle = "rgba(212, 173, 110, 0.22)";
          ctx.strokeStyle = "#f0cf97";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.fillRect(px * cw, py * ch, cfg.w * cw, cfg.h * ch);
          ctx.strokeRect(px * cw, py * ch, cfg.w * cw, cfg.h * ch);
        } else if (ui.clickMode === "corridor" || TERRAIN_PREVIEW[ui.clickMode]) {
          const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
          const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
          const br = getBrushRect(tx, ty);
          const pal = TERRAIN_PREVIEW[ui.clickMode] || { fill: "rgba(212, 173, 110, 0.28)", stroke: "#f0cf97" };
          ctx.fillStyle = pal.fill;
          ctx.strokeStyle = pal.stroke;
          ctx.lineWidth = 1.8;
          ctx.fillRect(br.x0 * cw, br.y0 * ch, br.w * cw, br.h * ch);
          ctx.strokeRect(br.x0 * cw, br.y0 * ch, br.w * cw, br.h * ch);
        } else if (ui.clickMode === "door" || ui.clickMode === "secret") {
          const dxEdge = Math.abs(gx - Math.round(gx));
          const dyEdge = Math.abs(gy - Math.round(gy));
          const horiz = dyEdge <= dxEdge;
          const dx = (horiz ? (Math.floor(gx) + 0.5) : Math.round(gx)) * cw;
          const dy = (horiz ? Math.round(gy) : (Math.floor(gy) + 0.5)) * ch;
          ctx.strokeStyle = ui.clickMode === "secret" ? "#ff9b71" : "#f0cf97";
          ctx.lineWidth = 5;
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(dx - cw * 0.38, dy);
            ctx.lineTo(dx + cw * 0.38, dy);
          } else {
            ctx.moveTo(dx, dy - ch * 0.38);
            ctx.lineTo(dx, dy + ch * 0.38);
          }
          ctx.stroke();
        } else if (ui.clickMode === "stairs" || ui.clickMode === "entry") {
          const cx = nx * overlay.width;
          const cy = ny * overlay.height;
          ctx.translate(cx, cy);
          ctx.rotate(ui.previewAng);
          ctx.strokeStyle = "#f0cf97";
          ctx.fillStyle = "rgba(212, 173, 110, 0.25)";
          ctx.lineWidth = 2;
          ctx.fillRect(-cw * 0.35, -ch * 0.35, cw * 0.7, ch * 0.7);
          ctx.strokeRect(-cw * 0.35, -ch * 0.35, cw * 0.7, ch * 0.7);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(cw * 0.45, 0);
          ctx.stroke();
        } else if (ui.clickMode === "erase") {
          const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
          const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
          const br = getBrushRect(tx, ty);
          const rx = br.x0 * cw, ry = br.y0 * ch, rw = br.w * cw, rh = br.h * ch;
          ctx.fillStyle = "rgba(218, 68, 58, 0.28)";
          ctx.strokeStyle = "#ff8f85";
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 3]);
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.setLineDash([]);
          // Crosshair inside visible eraser brush
          const cx = rx + rw * 0.5, cy = ry + rh * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx + 6, cy + 6);
          ctx.moveTo(cx + 6, cy - 6); ctx.lineTo(cx - 6, cy + 6);
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    const render = (extraWarn = "") => {
      const { mapData, warnings } = compileBuilderMap(state);
      const res = NS.renderShadowdarkMap(canvas, mapData, {
        ...state,
        cellPx: 70,
        colorMode: ui.colorMode,
        wallStyle: ui.wallStyle,
        showGrid: ui.showGrid,
        roomShape: state.biome === "masmorra" ? "quadrado" : "arredondado"
      });
      overlay.width = canvas.width;
      overlay.height = canvas.height;
      ui.wallSegments = res.wallSegments || [];
      ui.wallPolys = res.wallPolys || [];
      ui.reliefPolys = res.reliefPolys || [];

      drawOverlay();

      const statsEl = document.getElementById("b-stats");
      if (statsEl) {
        statsEl.textContent = `${state.rooms.length} áreas • ${state.passages.length} passagens • ${state.doors.length} portas • ${state.cols}×${state.rows} sq`;
      }
      showWarn(extraWarn || warnings[0] || "");
      applyZoom();
      saveAutosave();
    };

    const setClickMode = (mode) => {
      ui.clickMode = mode;
      document.querySelectorAll("[data-clickmode]").forEach((b) =>
        b.classList.toggle("active", b.dataset.clickmode === mode)
      );
      canvas.style.cursor = mode === "select" ? "default" : "crosshair";
      drawOverlay();
    };

    // 1. Configure & Generate Room
    document.querySelectorAll("[data-newsize]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const sz = btn.dataset.newsize;
        const dims = sz === "pequena" ? [2, 2] : sz === "grande" ? [6, 4] : [4, 3];
        const wEl = document.getElementById("b-new-w");
        const hEl = document.getElementById("b-new-h");
        if (wEl) wEl.value = String(dims[0]);
        if (hEl) hEl.value = String(dims[1]);
        document.querySelectorAll("[data-newsize]").forEach((b) => b.classList.toggle("active", b === btn));
      })
    );

    document.getElementById("b-create-room")?.addEventListener("click", () => {
      pushUndo();
      const cfg = getNewRoomConfig();
      const offset = (state.rooms.length % 4) - 1;
      createFreeRoom(state, {
        ...cfg,
        x: Math.floor((state.cols - cfg.w) * 0.5) + offset,
        y: Math.floor((state.rows - cfg.h) * 0.5) + offset
      });
      setClickMode("select");
      syncRoomSelects();
      render();
    });

    document.getElementById("b-place-room-btn")?.addEventListener("click", () => {
      setClickMode("place_room");
    });

    // 2. Corridors, Terrain & Eraser
    document.querySelectorAll("[data-brushw]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const bw = Number(btn.dataset.brushw || 1);
        ui.brushWidth = bw === 3 ? 3 : bw === 2 ? 2 : 1;
        document.querySelectorAll("[data-brushw]").forEach((b) => b.classList.toggle("active", b === btn));
        drawOverlay();
      })
    );

    document.getElementById("b-draw-corridor-btn")?.addEventListener("click", () => {
      setClickMode("corridor");
    });
    document.getElementById("b-erase-btn")?.addEventListener("click", () => {
      setClickMode("erase");
    });

    document.getElementById("b-connect-btn")?.addEventListener("click", () => {
      pushUndo();
      const res = connectRooms(
        state,
        Number(document.getElementById("b-conn-a")?.value),
        Number(document.getElementById("b-conn-b")?.value),
        ui.brushWidth,
        state.biome === "masmorra"
      );
      if (!res.ok) {
        undoStack.pop();
        syncUndoButtons();
        showWarn(res.warning);
        return;
      }
      render();
    });

    // 3. Selected Area & Props
    document.getElementById("b-room-select")?.addEventListener("change", (ev) => {
      state.selectedRoomId = Number(ev.target.value);
      syncRoomEditorFields();
      drawOverlay();
    });

    const applyRoomEdit = () => {
      const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (!rm) return;
      pushUndo();
      rm.w = Math.max(2, Math.min(12, Number(document.getElementById("b-edit-w")?.value || rm.w)));
      rm.h = Math.max(2, Math.min(12, Number(document.getElementById("b-edit-h")?.value || rm.h)));
      rm.x = Math.max(1, Math.min(state.cols - rm.w - 1, rm.x));
      rm.y = Math.max(1, Math.min(state.rows - rm.h - 1, rm.y));
      rm.shape = document.getElementById("b-edit-shape")?.value || rm.shape;
      rm.level = Number(document.getElementById("b-edit-level")?.value || 0);
      syncRoomSelects();
      render();
    };
    ["b-edit-w", "b-edit-h", "b-edit-shape", "b-edit-level"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", applyRoomEdit);
    });

    document.getElementById("b-dup-room")?.addEventListener("click", () => {
      pushUndo();
      const res = duplicateRoom(state, state.selectedRoomId);
      if (!res.ok) {
        undoStack.pop();
        syncUndoButtons();
        showWarn(res.warning);
        return;
      }
      syncRoomSelects();
      render();
    });

    const deleteSelectedRoom = () => {
      if (state.rooms.length <= 1) {
        showWarn("Mantenha pelo menos 1 área no mapa.");
        return;
      }
      pushUndo();
      const id = state.selectedRoomId;
      state.rooms = state.rooms.filter((r) => r.id !== id);
      state.passages = state.passages.filter((p) => p.fromId !== id && p.toId !== id);
      state.waterRooms = state.waterRooms.filter((w) => w !== id);
      state.selectedRoomId = state.rooms[0]?.id ?? null;
      syncRoomSelects();
      render();
    };
    document.getElementById("b-del-room")?.addEventListener("click", deleteSelectedRoom);

    const addPropToSelected = (kind) => {
      const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (!rm) return;
      pushUndo();
      state.props.push({
        kind,
        round: kind === "pillar",
        x: (rm.x + rm.w * 0.5) / state.cols,
        y: (rm.y + rm.h * 0.5) / state.rows,
        r: kind === "pillar" ? 0.008 : 0.014,
        ang: 0
      });
      render();
    };
    document.getElementById("b-add-pillar")?.addEventListener("click", () => addPropToSelected("pillar"));
    document.getElementById("b-add-altar")?.addEventListener("click", () => addPropToSelected("altar"));
    document.getElementById("b-add-table")?.addEventListener("click", () => addPropToSelected("table"));
    document.getElementById("b-add-crates")?.addEventListener("click", () => addPropToSelected("crates"));
    document.getElementById("b-add-rubble")?.addEventListener("click", () => addPropToSelected("rubble"));
    document.getElementById("b-add-water")?.addEventListener("click", () => {
      const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (!rm) return;
      pushUndo();
      const idx = state.waterRooms.indexOf(rm.id);
      if (idx >= 0) state.waterRooms.splice(idx, 1);
      else state.waterRooms.push(rm.id);
      render();
    });

    // 4. Base Map Config
    let initStart = state.startType || "entrada";
    document.querySelectorAll("[data-btype]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const btype = btn.dataset.btype || "masmorra";
        document.querySelectorAll("[data-btype]").forEach((b) => b.classList.toggle("active", b === btn));
        state.biome = btype;
        render();
      })
    );
    document.querySelectorAll("[data-bstart]").forEach((btn) =>
      btn.addEventListener("click", () => {
        initStart = btn.dataset.bstart || "entrada";
        document.querySelectorAll("[data-bstart]").forEach((b) => b.classList.toggle("active", b === btn));
      })
    );
    document.getElementById("b-reset-map")?.addEventListener("click", () => {
      pushUndo();
      const cols = Math.max(12, Math.min(44, Number(document.getElementById("b-cols")?.value || 24)));
      const rows = Math.max(10, Math.min(34, Number(document.getElementById("b-rows")?.value || 16)));
      const initRooms = Math.max(1, Math.min(12, Number(document.getElementById("b-init-rooms")?.value || 1)));
      state = createInitialBuilderState({ biome: state.biome, cols, rows, startType: initStart, initRooms });
      syncRoomSelects();
      render();
    });

    // 5. Toolbar & Canvas Interactions
    document.querySelectorAll("[data-clickmode]").forEach((btn) =>
      btn.addEventListener("click", () => setClickMode(btn.dataset.clickmode || "select"))
    );

    const getCanvasPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      return {
        nx,
        ny,
        gx: nx * state.cols,
        gy: ny * state.rows,
        px: nx * canvas.width,
        py: ny * canvas.height
      };
    };

    const getBrushRect = (tx, ty) => {
      if (ui.brushWidth === 3) {
        const x0 = Math.max(0, tx - 1), y0 = Math.max(0, ty - 1);
        const x1 = Math.min(state.cols - 1, tx + 1), y1 = Math.min(state.rows - 1, ty + 1);
        return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      }
      if (ui.brushWidth === 2) {
        const w = tx + 1 < state.cols ? 2 : 1;
        const h = ty + 1 < state.rows ? 2 : 1;
        return { x0: tx, y0: ty, w, h };
      }
      return { x0: tx, y0: ty, w: 1, h: 1 };
    };

    const expandBrushCells = (tx, ty) => {
      const br = getBrushRect(tx, ty);
      const out = [];
      for (let yy = br.y0; yy < br.y0 + br.h; yy++) {
        for (let xx = br.x0; xx < br.x0 + br.w; xx++) out.push([xx, yy]);
      }
      return out;
    };

    const eraseItemsNear = (nx, ny) => {
      const spanScale = ui.brushWidth >= 3 ? 1.85 : ui.brushWidth === 2 ? 1.35 : 1.0;
      const before = state.doors.length + state.stairs.length + state.entries.length + state.props.length;
      state.doors = state.doors.filter((d) => Math.hypot(d.x - nx, d.y - ny) > 0.03 * spanScale);
      state.stairs = state.stairs.filter((s) => Math.hypot(s.x - nx, s.y - ny) > 0.032 * spanScale);
      state.entries = state.entries.filter((e) => Math.hypot(e.x - nx, e.y - ny) > 0.04 * spanScale);
      state.props = state.props.filter((p) => Math.hypot(p.x - nx, p.y - ny) > 0.03 * spanScale);
      return (state.doors.length + state.stairs.length + state.entries.length + state.props.length) !== before;
    };

    const findDraggableEntity = (nx, ny) => {
      const lists = [
        { arr: state.doors, type: "door", rad: 0.025 },
        { arr: state.stairs, type: "stair", rad: 0.028 },
        { arr: state.entries, type: "entry", rad: 0.032 },
        { arr: state.props, type: "prop", rad: 0.025 }
      ];
      for (const { arr, type, rad } of lists) {
        for (const item of arr) {
          if (Math.hypot(item.x - nx, item.y - ny) <= rad) return { type, item };
        }
      }
      return null;
    };

    canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

    canvas.addEventListener("pointerdown", (ev) => {
      const pos = getCanvasPos(ev);
      const { nx, ny, gx, gy, px, py } = pos;
      const cw = canvas.width / state.cols;
      const ch = canvas.height / state.rows;

      // Right-click always erases corridor/terrain cells & nearby items quickly
      if (ev.button === 2) {
        const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
        const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
        interaction = { type: "erase_stroke", lastTile: [tx, ty], cells: expandBrushCells(tx, ty), nxList: [[nx, ny]] };
        drawOverlay();
        return;
      }

      if (ui.clickMode === "select") {
        // 1) Check resize handles of selected room first
        const sel = state.rooms.find((r) => r.id === state.selectedRoomId);
        if (sel) {
          const hitHandle = getRoomHandles(sel, cw, ch).find((h) => Math.hypot(px - h.x, py - h.y) <= 10);
          if (hitHandle) {
            interaction = {
              type: "resize_room",
              room: sel,
              handle: hitHandle.id,
              orig: { x: sel.x, y: sel.y, w: sel.w, h: sel.h },
              previewRoom: { x: sel.x, y: sel.y, w: sel.w, h: sel.h },
              changed: false
            };
            drawOverlay();
            return;
          }
        }

        // 2) Check movable door / stair / entry / prop
        const entity = findDraggableEntity(nx, ny);
        if (entity) {
          pushUndo();
          interaction = { type: "move_entity", entity };
          return;
        }

        // 3) Check room hit
        const hit = [...state.rooms].reverse().find((r) => gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h);
        if (hit) {
          state.selectedRoomId = hit.id;
          syncRoomSelects();
          interaction = {
            type: "move_room",
            room: hit,
            offsetX: Math.floor(gx) - hit.x,
            offsetY: Math.floor(gy) - hit.y,
            previewRoom: { x: hit.x, y: hit.y, w: hit.w, h: hit.h },
            changed: false
          };
          drawOverlay();
        }
        return;
      }

      if (ui.clickMode === "place_room") {
        pushUndo();
        const cfg = getNewRoomConfig();
        const pxTile = Math.floor(gx - cfg.w * 0.5);
        const pyTile = Math.floor(gy - cfg.h * 0.5);
        createFreeRoom(state, { ...cfg, x: pxTile, y: pyTile });
        syncRoomSelects();
        setClickMode("select");
        render();
        return;
      }

      if (ui.clickMode === "corridor") {
        const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
        const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
        interaction = {
          type: "paint_corridor",
          lastTile: [tx, ty],
          points: expandBrushCells(tx, ty)
        };
        drawOverlay();
        return;
      }

      if (ui.clickMode === "water" || ui.clickMode === "chasm" || ui.clickMode === "elev_up" || ui.clickMode === "elev_down") {
        const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
        const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
        interaction = {
          type: "paint_terrain",
          terrainKind: ui.clickMode,
          lastTile: [tx, ty],
          points: expandBrushCells(tx, ty)
        };
        drawOverlay();
        return;
      }

      if (ui.clickMode === "erase") {
        const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
        const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
        interaction = { type: "erase_stroke", lastTile: [tx, ty], cells: expandBrushCells(tx, ty), nxList: [[nx, ny]] };
        drawOverlay();
        return;
      }

      // Single-click item placement (door / secret / stairs / entry)
      pushUndo();
      if (ui.clickMode === "door" || ui.clickMode === "secret") {
        const dxEdge = Math.abs(gx - Math.round(gx));
        const dyEdge = Math.abs(gy - Math.round(gy));
        const horiz = dyEdge <= dxEdge;
        state.doors.push({
          x: horiz ? (Math.floor(gx) + 0.5) / state.cols : Math.round(gx) / state.cols,
          y: horiz ? Math.round(gy) / state.rows : (Math.floor(gy) + 0.5) / state.rows,
          horiz,
          secret: ui.clickMode === "secret"
        });
      } else if (ui.clickMode === "stairs") {
        state.stairs.push({ x: nx, y: ny, ang: ui.previewAng });
      } else if (ui.clickMode === "entry") {
        state.entries.push({ x: nx, y: ny, ang: ui.previewAng });
      }
      render();
    });

    canvas.addEventListener("pointermove", (ev) => {
      const pos = getCanvasPos(ev);
      ui.hover = pos;
      const { nx, ny, gx, gy, px, py } = pos;
      const cw = canvas.width / state.cols;
      const ch = canvas.height / state.rows;

      if (!interaction) {
        if (ui.clickMode === "select") {
          const sel = state.rooms.find((r) => r.id === state.selectedRoomId);
          const h = sel ? getRoomHandles(sel, cw, ch).find((it) => Math.hypot(px - it.x, py - it.y) <= 10) : null;
          if (h) canvas.style.cursor = h.cursor;
          else if (findDraggableEntity(nx, ny)) canvas.style.cursor = "grab";
          else if (state.rooms.some((r) => gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h)) canvas.style.cursor = "move";
          else canvas.style.cursor = "default";
        }
        drawOverlay();
        return;
      }

      if (interaction.type === "move_room") {
        const rm = interaction.room;
        const tx = Math.max(1, Math.min(state.cols - rm.w - 1, Math.floor(gx) - interaction.offsetX));
        const ty = Math.max(1, Math.min(state.rows - rm.h - 1, Math.floor(gy) - interaction.offsetY));
        if (tx !== interaction.previewRoom.x || ty !== interaction.previewRoom.y) {
          interaction.previewRoom.x = tx;
          interaction.previewRoom.y = ty;
          interaction.changed = true;
          drawOverlay();
        }
      } else if (interaction.type === "resize_room") {
        const o = interaction.orig;
        const h = interaction.handle;
        let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
        const tgX = Math.max(1, Math.min(state.cols - 1, Math.round(gx)));
        const tgY = Math.max(1, Math.min(state.rows - 1, Math.round(gy)));
        if (h.includes("w")) x0 = Math.min(x1 - 2, Math.max(1, tgX));
        if (h.includes("e")) x1 = Math.max(x0 + 2, Math.min(state.cols - 1, tgX));
        if (h.includes("n")) y0 = Math.min(y1 - 2, Math.max(1, tgY));
        if (h.includes("s")) y1 = Math.max(y0 + 2, Math.min(state.rows - 1, tgY));
        const nw = Math.min(12, x1 - x0);
        const nh = Math.min(12, y1 - y0);
        if (x0 !== interaction.previewRoom.x || y0 !== interaction.previewRoom.y || nw !== interaction.previewRoom.w || nh !== interaction.previewRoom.h) {
          interaction.previewRoom = { x: x0, y: y0, w: nw, h: nh };
          interaction.changed = true;
          drawOverlay();
        }
      } else if (interaction.type === "move_entity") {
        const ent = interaction.entity;
        if (ent.type === "door") {
          const dxEdge = Math.abs(gx - Math.round(gx));
          const dyEdge = Math.abs(gy - Math.round(gy));
          const horiz = dyEdge <= dxEdge;
          ent.item.horiz = horiz;
          ent.item.x = horiz ? (Math.floor(gx) + 0.5) / state.cols : Math.round(gx) / state.cols;
          ent.item.y = horiz ? Math.round(gy) / state.rows : (Math.floor(gy) + 0.5) / state.rows;
        } else {
          ent.item.x = nx;
          ent.item.y = ny;
        }
        render();
      } else if (interaction.type === "paint_corridor" || interaction.type === "paint_terrain") {
        const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
        const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
        const [lx, ly] = interaction.lastTile;
        if (tx !== lx || ty !== ly) {
          const line = bresenhamLine(lx, ly, tx, ty);
          for (const [cx, cy] of line) {
            for (const cell of expandBrushCells(cx, cy)) interaction.points.push(cell);
          }
          interaction.lastTile = [tx, ty];
          drawOverlay();
        }
      } else if (interaction.type === "erase_stroke") {
        const tx = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
        const ty = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
        const [lx, ly] = interaction.lastTile;
        if (tx !== lx || ty !== ly) {
          const line = bresenhamLine(lx, ly, tx, ty);
          for (const [cx, cy] of line) {
            for (const cell of expandBrushCells(cx, cy)) interaction.cells.push(cell);
          }
          interaction.lastTile = [tx, ty];
        }
        interaction.nxList.push([nx, ny]);
        drawOverlay();
      }
    });

    canvas.addEventListener("pointerleave", () => {
      ui.hover = null;
      if (!interaction) drawOverlay();
    });

    window.addEventListener("pointerup", () => {
      if (!interaction) return;
      const act = interaction;
      interaction = null;

      if ((act.type === "move_room" || act.type === "resize_room") && act.changed) {
        pushUndo();
        act.room.x = act.previewRoom.x;
        act.room.y = act.previewRoom.y;
        act.room.w = act.previewRoom.w;
        act.room.h = act.previewRoom.h;
        syncRoomSelects();
        render();
        return;
      }
      if (act.type === "paint_corridor" && act.points.length) {
        pushUndo();
        paintCorridorPoints(state, act.points, ui.brushWidth);
        render();
        return;
      }
      if (act.type === "paint_terrain" && act.points.length) {
        pushUndo();
        paintTerrainCells(state, act.points, act.terrainKind);
        render();
        return;
      }
      if (act.type === "erase_stroke") {
        pushUndo();
        let changed = eraseCorridorCells(state, act.cells);
        if (eraseTerrainCells(state, act.cells)) changed = true;
        for (const [nx, ny] of act.nxList) {
          if (eraseItemsNear(nx, ny)) changed = true;
        }
        if (!changed) {
          undoStack.pop();
          syncUndoButtons();
        }
        render();
        return;
      }
      drawOverlay();
    });

    // Undo / Redo & Keyboard Shortcuts
    const doUndo = () => {
      if (!undoStack.length) return;
      redoStack.push(cloneState(state));
      state = undoStack.pop();
      syncUndoButtons();
      syncBaseControlsFromState();
      syncRoomSelects();
      render();
    };
    const doRedo = () => {
      if (!redoStack.length) return;
      undoStack.push(cloneState(state));
      state = redoStack.pop();
      syncUndoButtons();
      syncBaseControlsFromState();
      syncRoomSelects();
      render();
    };
    document.getElementById("b-undo")?.addEventListener("click", doUndo);
    document.getElementById("b-redo")?.addEventListener("click", doRedo);

    window.addEventListener("keydown", (ev) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        if (ev.shiftKey) doRedo();
        else doUndo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
        ev.preventDefault();
        doRedo();
        return;
      }
      const k = ev.key.toLowerCase();
      if (k === "v") setClickMode("select");
      else if (k === "s") setClickMode("place_room");
      else if (k === "c") setClickMode("corridor");
      else if (k === "d") setClickMode("door");
      else if (k === "x") setClickMode("secret");
      else if (k === "e") setClickMode("stairs");
      else if (k === "n") setClickMode("entry");
      else if (k === "b") setClickMode("erase");
      else if (k === "r") {
        ui.previewAng = (ui.previewAng + Math.PI / 2) % (Math.PI * 2);
        drawOverlay();
      } else if ((ev.key === "Delete" || ev.key === "Backspace") && ui.clickMode === "select") {
        ev.preventDefault();
        deleteSelectedRoom();
      }
    });

    // Visual Style & Zoom
    document.querySelectorAll("[data-bcolor]").forEach((btn) =>
      btn.addEventListener("click", () => {
        ui.colorMode = btn.dataset.bcolor || "color";
        document.querySelectorAll("[data-bcolor]").forEach((b) => b.classList.toggle("active", b === btn));
        render();
      })
    );
    document.querySelectorAll("[data-bwall]").forEach((btn) =>
      btn.addEventListener("click", () => {
        ui.wallStyle = btn.dataset.bwall || "shadowdark";
        document.querySelectorAll("[data-bwall]").forEach((b) => b.classList.toggle("active", b === btn));
        render();
      })
    );
    document.getElementById("b-grid-toggle")?.addEventListener("change", (ev) => {
      ui.showGrid = ev.target.checked;
      render();
    });
    document.getElementById("b-hd-toggle")?.addEventListener("change", (ev) => {
      ui.exportHd = ev.target.checked;
    });

    document.getElementById("b-zoom-in")?.addEventListener("click", () => {
      ui.zoom = Math.min(2.5, Number((ui.zoom + 0.15).toFixed(2)));
      applyZoom();
    });
    document.getElementById("b-zoom-out")?.addEventListener("click", () => {
      ui.zoom = Math.max(0.4, Number((ui.zoom - 0.15).toFixed(2)));
      applyZoom();
    });
    document.getElementById("b-zoom-fit")?.addEventListener("click", () => {
      ui.zoom = 1;
      applyZoom();
      if (stageEl) { stageEl.scrollLeft = 0; stageEl.scrollTop = 0; }
    });
    stageEl?.addEventListener("wheel", (ev) => {
      if (!ev.ctrlKey) return;
      ev.preventDefault();
      ui.zoom = ev.deltaY < 0 ? Math.min(2.5, ui.zoom + 0.1) : Math.max(0.4, ui.zoom - 0.1);
      applyZoom();
    }, { passive: false });

    // Load & Export JSON / PNG
    const loadInput = document.getElementById("b-load-json-input");
    document.getElementById("b-load-json")?.addEventListener("click", () => {
      loadInput?.click();
    });
    loadInput?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const res = hydrateBuilderState(parsed);
        if (!res.ok) {
          showWarn(res.warning);
          return;
        }
        pushUndo();
        state = res.state;
        if (res.ui) {
          ui.colorMode = res.ui.colorMode || ui.colorMode;
          ui.wallStyle = res.ui.wallStyle || ui.wallStyle;
          ui.showGrid = res.ui.showGrid !== false;
        }
        syncBaseControlsFromState();
        syncRoomSelects();
        render(res.warning);
      } catch (err) {
        showWarn(`Erro ao ler JSON: ${err?.message || "arquivo inválido"}`);
      }
    });

    const getExportCanvas = () => {
      const px = ui.exportHd ? 140 : 70;
      const off = document.createElement("canvas");
      const { mapData } = compileBuilderMap(state);
      NS.renderShadowdarkMap(off, mapData, {
        ...state,
        cellPx: px,
        colorMode: ui.colorMode,
        wallStyle: ui.wallStyle,
        showGrid: ui.showGrid,
        roomShape: state.biome === "masmorra" ? "quadrado" : "arredondado"
      });
      return { off, px };
    };

    document.getElementById("b-export-png")?.addEventListener("click", () => {
      const { off } = getExportCanvas();
      off.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `tehex-construtor-${state.biome}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    });

    document.getElementById("b-export-json")?.addEventListener("click", () => {
      const { off, px } = getExportCanvas();
      const round4 = (n) => Number(n.toFixed(4));
      const toGridPolys = (polys) => (polys || []).map((poly) =>
        poly.map(([nx, ny]) => ({ x: round4(nx * state.cols), y: round4(ny * state.rows) }))
      ).filter((p) => p.length >= 2);

      const includeWalls = document.getElementById("b-export-walls")?.checked !== false;
      const includeDoors = document.getElementById("b-export-doors")?.checked !== false;
      const includeTerrain = document.getElementById("b-export-terrain")?.checked !== false;

      const portals = includeDoors ? state.doors.map((d) => {
        const cx = d.x * state.cols, cy = d.y * state.rows;
        const bounds = d.horiz
          ? [{ x: round4(cx - 0.5), y: round4(cy) }, { x: round4(cx + 0.5), y: round4(cy) }]
          : [{ x: round4(cx), y: round4(cy - 0.5) }, { x: round4(cx), y: round4(cy + 0.5) }];
        return { bounds, closed: true, isSecret: Boolean(d.secret) };
      }) : [];

      const payload = {
        format: 0.3,
        generator: "Tehex Construtor de Mapas",
        resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: state.cols, y: state.rows }, pixels_per_grid: px },
        line_of_sight: includeWalls ? toGridPolys(ui.wallPolys) : [],
        objects_line_of_sight: includeTerrain ? toGridPolys(ui.reliefPolys) : [],
        portals,
        lights: [],
        tehex_builder: serializeBuilderState(state, ui),
        image: off.toDataURL("image/png").replace(/^data:image\/png;base64,/, "")
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tehex-construtor-${state.biome}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    syncBaseControlsFromState();
    syncRoomSelects();
    syncUndoButtons();
    render(initialWarn);
  }

  global.addEventListener("DOMContentLoaded", init);
})(window);
