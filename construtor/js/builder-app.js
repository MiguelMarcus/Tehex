/* UI Controller for Tehex Construtor de Mapas */
(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function init() {
    const canvas = document.getElementById("map-canvas");
    if (!canvas || !NS.BuilderEngine || !NS.renderShadowdarkMap) return;

    const { createInitialBuilderState, addGuidedPassage, connectRooms, compileBuilderMap } = NS.BuilderEngine;

    let state = createInitialBuilderState({ biome: "masmorra", cols: 24, rows: 16, startType: "entrada", initRooms: 1 });
    const ui = {
      colorMode: "color",
      wallStyle: "shadowdark",
      showGrid: true,
      exportHd: false,
      clickMode: "select",
      passDir: "L",
      zoom: 1,
      wallPolys: [],
      reliefPolys: [],
      wallSegments: []
    };

    const undoStack = [];
    const redoStack = [];
    const cloneState = (s) => JSON.parse(JSON.stringify(s));
    const pushUndo = () => {
      undoStack.push(cloneState(state));
      if (undoStack.length > 35) undoStack.shift();
      redoStack.length = 0;
      syncUndoButtons();
    };

    const undoBtn = document.getElementById("b-undo");
    const redoBtn = document.getElementById("b-redo");
    const syncUndoButtons = () => {
      if (undoBtn) undoBtn.disabled = undoStack.length === 0;
      if (redoBtn) redoBtn.disabled = redoStack.length === 0;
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
      canvas.style.transform = `scale(${ui.zoom})`;
      canvas.style.transformOrigin = "center center";
      if (zoomBadge) zoomBadge.textContent = `${Math.round(ui.zoom * 100)}%`;
    };

    const syncRoomSelects = () => {
      const selFrom = document.getElementById("b-pass-from");
      const selEdit = document.getElementById("b-room-select");
      const selA = document.getElementById("b-conn-a");
      const selB = document.getElementById("b-conn-b");
      const optsHtml = state.rooms.map((r) => `<option value="${r.id}">${r.label} (${r.w}×${r.h})</option>`).join("");
      [selFrom, selEdit, selA, selB].forEach((el) => { if (el) el.innerHTML = optsHtml; });
      if (!state.rooms.some((r) => r.id === state.selectedRoomId)) {
        state.selectedRoomId = state.rooms[0]?.id ?? null;
      }
      if (selFrom && state.selectedRoomId) selFrom.value = String(state.selectedRoomId);
      if (selEdit && state.selectedRoomId) selEdit.value = String(state.selectedRoomId);
      if (selA && state.rooms.length >= 1) selA.value = String(state.rooms[0].id);
      if (selB && state.rooms.length >= 2) selB.value = String(state.rooms[state.rooms.length - 1].id);
      syncRoomEditorFields();
    };

    const syncRoomEditorFields = () => {
      const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
      const wrap = document.getElementById("b-room-editor");
      if (wrap) wrap.style.display = rm ? "block" : "none";
      if (!rm) return;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
      setVal("b-edit-x", rm.x);
      setVal("b-edit-y", rm.y);
      setVal("b-edit-w", rm.w);
      setVal("b-edit-h", rm.h);
      setVal("b-edit-shape", rm.shape || "rect");
      setVal("b-edit-level", rm.level || 0);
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
      ui.wallSegments = res.wallSegments || [];
      ui.wallPolys = res.wallPolys || [];
      ui.reliefPolys = res.reliefPolys || [];

      // Subtle selection highlight around the currently selected room
      const sel = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (sel) {
        const ctx = canvas.getContext("2d");
        const cw = canvas.width / state.cols;
        const ch = canvas.height / state.rows;
        ctx.save();
        ctx.strokeStyle = "rgba(212, 173, 110, 0.85)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(sel.x * cw + 2, sel.y * ch + 2, sel.w * cw - 4, sel.h * ch - 4);
        ctx.restore();
      }

      const statsEl = document.getElementById("b-stats");
      if (statsEl) {
        statsEl.textContent = `${state.rooms.length} áreas • ${state.passages.length} passagens • ${state.doors.length} portas • ${state.cols}×${state.rows} sq`;
      }
      showWarn(extraWarn || warnings[0] || "");
      applyZoom();
    };

    // 1. Initial configuration controls
    let initBiome = "masmorra";
    let initStart = "entrada";
    document.querySelectorAll("[data-btype]").forEach((btn) =>
      btn.addEventListener("click", () => {
        initBiome = btn.dataset.btype || "masmorra";
        document.querySelectorAll("[data-btype]").forEach((b) => b.classList.toggle("active", b === btn));
        state.biome = initBiome;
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
      state = createInitialBuilderState({ biome: initBiome, cols, rows, startType: initStart, initRooms });
      syncRoomSelects();
      render();
    });

    // 2. Guided Passage Builder
    document.querySelectorAll("[data-pdir]").forEach((btn) =>
      btn.addEventListener("click", () => {
        ui.passDir = btn.dataset.pdir || "L";
        document.querySelectorAll("[data-pdir]").forEach((b) => b.classList.toggle("active", b === btn));
      })
    );
    const passEndSel = document.getElementById("b-pass-end");
    const endRoomOpts = document.getElementById("b-end-room-opts");
    passEndSel?.addEventListener("change", () => {
      if (endRoomOpts) endRoomOpts.style.display = passEndSel.value === "sala" ? "block" : "none";
    });
    document.querySelectorAll("[data-newsize]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const sz = btn.dataset.newsize;
        const dims = sz === "pequena" ? [2, 2] : sz === "grande" ? [5, 4] : [4, 3];
        const wEl = document.getElementById("b-new-w");
        const hEl = document.getElementById("b-new-h");
        if (wEl) wEl.value = String(dims[0]);
        if (hEl) hEl.value = String(dims[1]);
        document.querySelectorAll("[data-newsize]").forEach((b) => b.classList.toggle("active", b === btn));
      })
    );
    document.getElementById("b-add-guided")?.addEventListener("click", () => {
      pushUndo();
      const res = addGuidedPassage(state, {
        fromId: Number(document.getElementById("b-pass-from")?.value || state.selectedRoomId),
        dir: ui.passDir,
        length: Number(document.getElementById("b-pass-len")?.value || 3),
        width: Number(document.getElementById("b-pass-width")?.value || 1),
        endType: passEndSel?.value || "sala",
        newW: Number(document.getElementById("b-new-w")?.value || 4),
        newH: Number(document.getElementById("b-new-h")?.value || 3),
        newShape: document.getElementById("b-new-shape")?.value || "rect",
        addDoor: Boolean(document.getElementById("b-pass-door")?.checked),
        allowOverlap: true
      });
      if (!res.ok) {
        undoStack.pop();
        syncUndoButtons();
        showWarn(res.warning);
        return;
      }
      syncRoomSelects();
      render(res.warning);
    });

    // 3. Room editing & manual connection
    document.getElementById("b-room-select")?.addEventListener("change", (ev) => {
      state.selectedRoomId = Number(ev.target.value);
      const fromEl = document.getElementById("b-pass-from");
      if (fromEl) fromEl.value = String(state.selectedRoomId);
      syncRoomEditorFields();
      render();
    });

    const applyRoomEdit = () => {
      const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (!rm) return;
      pushUndo();
      rm.x = Math.max(1, Math.min(state.cols - rm.w - 1, Number(document.getElementById("b-edit-x")?.value || rm.x)));
      rm.y = Math.max(1, Math.min(state.rows - rm.h - 1, Number(document.getElementById("b-edit-y")?.value || rm.y)));
      rm.w = Math.max(2, Math.min(12, Number(document.getElementById("b-edit-w")?.value || rm.w)));
      rm.h = Math.max(2, Math.min(12, Number(document.getElementById("b-edit-h")?.value || rm.h)));
      rm.shape = document.getElementById("b-edit-shape")?.value || rm.shape;
      rm.level = Number(document.getElementById("b-edit-level")?.value || 0);
      syncRoomSelects();
      render();
    };
    ["b-edit-x", "b-edit-y", "b-edit-w", "b-edit-h", "b-edit-shape", "b-edit-level"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", applyRoomEdit);
    });

    document.querySelectorAll("[data-nudge]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const rm = state.rooms.find((r) => r.id === state.selectedRoomId);
        if (!rm) return;
        const [dx, dy] = btn.dataset.nudge.split(",").map(Number);
        const nx = Math.max(1, Math.min(state.cols - rm.w - 1, rm.x + dx));
        const ny = Math.max(1, Math.min(state.rows - rm.h - 1, rm.y + dy));
        if (nx === rm.x && ny === rm.y) return;
        pushUndo();
        rm.x = nx;
        rm.y = ny;
        syncRoomEditorFields();
        render();
      })
    );

    document.getElementById("b-del-room")?.addEventListener("click", () => {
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
    });

    document.getElementById("b-connect-btn")?.addEventListener("click", () => {
      pushUndo();
      const res = connectRooms(
        state,
        Number(document.getElementById("b-conn-a")?.value),
        Number(document.getElementById("b-conn-b")?.value),
        Number(document.getElementById("b-pass-width")?.value || 1),
        true
      );
      if (!res.ok) {
        undoStack.pop();
        syncUndoButtons();
        showWarn(res.warning);
        return;
      }
      render();
    });

    // 4. Canvas interaction (select/drag room, add door/secret/stairs/entry, erase item)
    document.querySelectorAll("[data-clickmode]").forEach((btn) =>
      btn.addEventListener("click", () => {
        ui.clickMode = btn.dataset.clickmode || "select";
        document.querySelectorAll("[data-clickmode]").forEach((b) => b.classList.toggle("active", b === btn));
      })
    );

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

    const getCanvasGridPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      return { nx, ny, gx: nx * state.cols, gy: ny * state.rows };
    };

    let dragRoom = null;
    let dragStartTile = null;
    let dragMoved = false;

    canvas.addEventListener("pointerdown", (ev) => {
      const { nx, ny, gx, gy } = getCanvasGridPos(ev);
      if (ui.clickMode === "select") {
        const hit = state.rooms.find((r) => gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h);
        if (hit) {
          state.selectedRoomId = hit.id;
          dragRoom = hit;
          dragStartTile = [Math.floor(gx) - hit.x, Math.floor(gy) - hit.y];
          dragMoved = false;
          syncRoomSelects();
          render();
        }
        return;
      }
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
        state.stairs.push({ x: nx, y: ny, ang: 0 });
      } else if (ui.clickMode === "entry") {
        const ang = nx < 0.2 ? 0 : nx > 0.8 ? Math.PI : ny < 0.5 ? Math.PI / 2 : -Math.PI / 2;
        state.entries.push({ x: nx, y: ny, ang });
      } else if (ui.clickMode === "erase") {
        state.doors = state.doors.filter((d) => Math.hypot(d.x - nx, d.y - ny) > 0.035);
        state.stairs = state.stairs.filter((s) => Math.hypot(s.x - nx, s.y - ny) > 0.035);
        state.entries = state.entries.filter((e) => Math.hypot(e.x - nx, e.y - ny) > 0.045);
        state.props = state.props.filter((p) => Math.hypot(p.x - nx, p.y - ny) > 0.035);
      }
      render();
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (!dragRoom || ui.clickMode !== "select") return;
      const { gx, gy } = getCanvasGridPos(ev);
      const nx = Math.max(1, Math.min(state.cols - dragRoom.w - 1, Math.floor(gx) - dragStartTile[0]));
      const ny = Math.max(1, Math.min(state.rows - dragRoom.h - 1, Math.floor(gy) - dragStartTile[1]));
      if (nx !== dragRoom.x || ny !== dragRoom.y) {
        if (!dragMoved) {
          pushUndo();
          dragMoved = true;
        }
        dragRoom.x = nx;
        dragRoom.y = ny;
        syncRoomEditorFields();
        render();
      }
    });

    window.addEventListener("pointerup", () => {
      dragRoom = null;
      dragStartTile = null;
    });

    // 5. Undo/Redo, Visual Style, Zoom & Exports
    const doUndo = () => {
      if (!undoStack.length) return;
      redoStack.push(cloneState(state));
      state = undoStack.pop();
      syncUndoButtons();
      syncRoomSelects();
      render();
    };
    const doRedo = () => {
      if (!redoStack.length) return;
      undoStack.push(cloneState(state));
      state = redoStack.pop();
      syncUndoButtons();
      syncRoomSelects();
      render();
    };
    undoBtn?.addEventListener("click", doUndo);
    redoBtn?.addEventListener("click", doRedo);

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

    syncRoomSelects();
    syncUndoButtons();
    render();
  }

  global.addEventListener("DOMContentLoaded", init);
})(window);
