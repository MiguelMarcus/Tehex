/* UI Controller for MGL Shadowdark Map Generator Web */
(function (global) {
  "use strict";

  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function init() {
    const canvas = document.getElementById("map-canvas");
    if (!canvas) return;

    const state = {
      biome: "masmorra",
      dungeonSize: "media",
      dungeonLayout: "equilibrada",
      dungeonDecay: "intacta",
      roomShape: "quadrado",
      dungeonEntries: 0,
      dungeonSpecialRooms: true,
      dungeonChasm: true,
      cavernProfile: "personalizado",
      obstacleDensity: 0.5,
      openSpace: 0.5,
      detailLevel: "padrao",
      cavernRooms: "media",
      cavernSize: "media",
      cavernEntries: 1,
      cavernLayout: "ramificada",
      cavernWalls: "suave",
      cavernTheme: "comum",
      cavernChasm: "ponte",
      cavernBridgeStyle: "madeira",
      cavernSteps: true,
      cavernMinimal: false,
      cavernRiver: false,
      cavernLair: false,
      cavernMonsterLair: false,
      cavernMine: false,
      cavernRuin: false,
      cavernCollapsed: true,
      cavernSkylight: false,
      desertTerrain: "misto",
      desertOasis: true,
      colorMode: "color",
      wallStyle: "shadowdark",
      printClean: false,
      showCompass: false,
      showScale: false,
      eraserActive: false,
      eraserSize: 2,
      seed: Math.floor(Math.random() * 999999) + 1,
      cols: 24,
      rows: 16,
      cellPx: 70,
      showGrid: true,
      hasRoad: true,
      reliefIntensity: 0.55,
      hillIntensity: 0.55,
      pitIntensity: 0.35,
      reliefLevels: 2,
      reliefType: "misto",
      waterIntensity: 0.2,
      lakeIntensity: 0.2,
      riverIntensity: 0,
      marshIntensity: 0,
      waterType: "lago",
      hasLake: true,
      hasRiver: false,
      hasMarsh: false,
      riverContinuous: true,
      featureDensity: 0.5,
      treeDensity: 0.5,
      shrubDensity: 0.5,
      rockDensity: 0.5,
      logDensity: 0.5,
      wallDensity: 0.45,
      mapData: null,
      wallSegments: [],
      wallPolys: [],
      reliefPolys: []
    };

    const seedInput = document.getElementById("seed-input");
    const prevSeedBtn = document.getElementById("btn-prev-seed");
    const seedHistory = [];
    const colsInput = document.getElementById("cols-input");
    const rowsInput = document.getElementById("rows-input");
    const cellInput = document.getElementById("cell-input");
    const gridToggle = document.getElementById("grid-toggle");
    const printCleanToggle = document.getElementById("print-clean-toggle");
    const compassToggle = document.getElementById("compass-toggle");
    const scaleToggle = document.getElementById("scale-toggle");
    const eraserBtn = document.getElementById("btn-eraser");
    const eraserUndoBtn = document.getElementById("btn-eraser-undo");
    const eraserSizeWrap = document.getElementById("eraser-size-wrap");
    const eraserSizeInput = document.getElementById("eraser-size-input");
    const eraserSizeLbl = document.getElementById("eraser-size-lbl");
    const undoStack = [];
    const updateUndoBtn = () => {
      if (eraserUndoBtn) eraserUndoBtn.disabled = undoStack.length === 0;
    };
    const osrPresetBtn = document.getElementById("btn-osr-preset");
    const roadToggle = document.getElementById("road-toggle");
    const roadToggleWrap = document.getElementById("road-toggle-wrap");
    const hillInput = document.getElementById("hill-input");
    const pitInput = document.getElementById("pit-input");
    const rlevelsInput = document.getElementById("rlevels-input");
    const lakeInput = document.getElementById("lake-input");
    const riverInput = document.getElementById("river-input");
    const marshInput = document.getElementById("marsh-input");
    const dwaterInput = document.getElementById("dwater-input");
    const cstepsToggle = document.getElementById("csteps-toggle");
    const cminimalToggle = document.getElementById("cminimal-toggle");
    const criverToggle = document.getElementById("criver-toggle");
    const clairToggle = document.getElementById("clair-toggle");
    const cmonsterToggle = document.getElementById("cmonster-toggle");
    const cmineToggle = document.getElementById("cmine-toggle");
    const cruinToggle = document.getElementById("cruin-toggle");
    const ccollapsedToggle = document.getElementById("ccollapsed-toggle");
    const cskylightToggle = document.getElementById("cskylight-toggle");
    const riverContToggle = document.getElementById("river-cont-toggle");
    const riverContWrap = document.getElementById("river-cont-wrap");
    const treeInput = document.getElementById("tree-input");
    const shrubInput = document.getElementById("shrub-input");
    const rockInput = document.getElementById("rock-input");
    const logInput = document.getElementById("log-input");
    const dungeonSizeWrap = document.getElementById("dungeon-size-wrap");
    const biomePresetsGrid = document.getElementById("biome-presets-grid");
    const dspecialToggle = document.getElementById("dspecial-toggle");
    const dchasmToggle = document.getElementById("dchasm-toggle");
    const cavernOptsWrap = document.getElementById("cavern-opts-wrap");
    const desertOptsWrap = document.getElementById("desert-opts-wrap");
    const doasisToggle = document.getElementById("doasis-toggle");
    const wallStyleWrap = document.getElementById("wallstyle-wrap");
    const terrainOptsWrap = document.getElementById("terrain-opts-wrap");
    const waterOptsWrap = document.getElementById("water-opts-wrap");
    const propsOptsWrap = document.getElementById("props-opts-wrap");
    const treeField = document.getElementById("tree-field");
    const shrubField = document.getElementById("shrub-field");
    const logField = document.getElementById("log-field");
    const statsEl = document.getElementById("map-stats");
    const stageHintEl = document.getElementById("stage-hint");
    const stageEl = document.getElementById("stage");
    const terrainPanel = document.getElementById("terrain-panel");
    const scenarioPanel = document.getElementById("scenario-panel");
    const zoomBadge = document.getElementById("zoom-badge");
    let zoom = 1;

    const applyZoom = () => {
      canvas.style.transform = `scale(${zoom})`;
      canvas.style.transformOrigin = "center center";
      if (zoomBadge) zoomBadge.textContent = `${Math.round(zoom * 100)}%`;
    };

    document.getElementById("btn-zoom-in")?.addEventListener("click", () => {
      zoom = Math.min(2.5, Number((zoom + 0.15).toFixed(2)));
      applyZoom();
    });
    document.getElementById("btn-zoom-out")?.addEventListener("click", () => {
      zoom = Math.max(0.4, Number((zoom - 0.15).toFixed(2)));
      applyZoom();
    });
    document.getElementById("btn-zoom-fit")?.addEventListener("click", () => {
      zoom = 1;
      applyZoom();
      if (stageEl) {
        stageEl.scrollLeft = 0;
        stageEl.scrollTop = 0;
      }
    });

    const renderOnly = () => {
      if (!state.mapData) return;
      const res = NS.renderShadowdarkMap(canvas, state.mapData, state);
      state.wallSegments = res.wallSegments || [];
      state.wallPolys = res.wallPolys || [];
      state.reliefPolys = res.reliefPolys || [];
      if (seedInput) seedInput.value = String(state.seed);
      const doorsCount = state.mapData.doors?.length || 0;
      if (statsEl) {
        statsEl.textContent = `${canvas.width}×${canvas.height}px • ${state.cols}×${state.rows} sq • ${state.wallSegments.length} paredes${doorsCount ? ` • ${doorsCount} portas` : ""}`;
      }
      const openConstrutorBtn = document.getElementById("btn-open-construtor");
      if (openConstrutorBtn) {
        const supported = state.biome === "masmorra" || state.biome === "caverna";
        openConstrutorBtn.disabled = !supported;
        openConstrutorBtn.title = supported
          ? "Abrir este mapa no Construtor para editar salas, corredores e terreno"
          : "Disponível para Masmorra e Caverna";
      }
      applyZoom();
    };

    const generate = () => {
      undoStack.length = 0;
      updateUndoBtn();
      state.mapData = NS.generateMapData(state);
      renderOnly();
    };

    // Click on a door to remove it; Shift+Click to add a door (disabled while Eraser is active)
    canvas.addEventListener("click", (ev) => {
      if (state.eraserActive || !state.mapData) return;
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      const doors = state.mapData.doors || (state.mapData.doors = []);

      if (ev.shiftKey) {
        // Snap to nearest grid edge for a clean door
        const gx = nx * state.cols;
        const gy = ny * state.rows;
        const dx = Math.abs(gx - Math.round(gx));
        const dy = Math.abs(gy - Math.round(gy));
        const horiz = dy < dx;
        const door = horiz
          ? { x: (Math.floor(gx) + 0.5) / state.cols, y: Math.round(gy) / state.rows, horiz: true }
          : { x: Math.round(gx) / state.cols, y: (Math.floor(gy) + 0.5) / state.rows, horiz: false };
        doors.push(door);
        renderOnly();
        return;
      }

      let bestIdx = -1;
      let bestDist = 0.028;
      for (let i = 0; i < doors.length; i++) {
        const d = Math.hypot(doors[i].x - nx, doors[i].y - ny);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        doors.splice(bestIdx, 1);
        renderOnly();
      }
    });

    const BIOME_PRESETS = {
      masmorra: [
        { label: "Cripta", cfg: { dungeonSize: "pequena", roomShape: "quadrado", dungeonEntries: 0, dungeonSpecialRooms: true, dungeonChasm: false, waterIntensity: 0.05 } },
        { label: "Alagada", cfg: { dungeonSize: "media", roomShape: "semiquadrado", dungeonEntries: 1, dungeonSpecialRooms: true, dungeonChasm: true, waterIntensity: 0.35 } },
        { label: "Fortaleza", cfg: { dungeonSize: "grande", roomShape: "quadrado", dungeonEntries: 2, dungeonSpecialRooms: true, dungeonChasm: true, waterIntensity: 0.1 } }
      ],
      caverna: [
        { label: "Gruta", cfg: { cavernRooms: "poucas", cavernSize: "pequena", cavernEntries: 1, cavernLayout: "linear", cavernWalls: "suave", cavernTheme: "comum", cavernChasm: "nao", cavernRiver: false, cavernMine: false, waterIntensity: 0.1, lakeIntensity: 0.1, riverIntensity: 0, marshIntensity: 0 } },
        { label: "Com Rio", cfg: { cavernRooms: "media", cavernSize: "media", cavernEntries: 2, cavernLayout: "ramificada", cavernWalls: "sinuosa", cavernTheme: "comum", cavernChasm: "ponte", cavernRiver: true, cavernMine: false, waterIntensity: 0.35, lakeIntensity: 0.25, riverIntensity: 0, marshIntensity: 0 } },
        { label: "Abismo/Mina", cfg: { cavernRooms: "muitas", cavernSize: "grande", cavernEntries: 1, cavernLayout: "ramificada", cavernWalls: "sinuosa", cavernTheme: "comum", cavernChasm: "ponte", cavernRiver: false, cavernMine: true, waterIntensity: 0.15, lakeIntensity: 0.15, riverIntensity: 0, marshIntensity: 0 } }
      ],
      floresta: [
        { label: "Trilha Densa", cfg: { hasRoad: true, hillIntensity: 0.3, pitIntensity: 0.1, reliefLevels: 2, lakeIntensity: 0, riverIntensity: 0, marshIntensity: 0, treeDensity: 0.8, shrubDensity: 0.6, rockDensity: 0.3, logDensity: 0.5 } },
        { label: "Bosque & Rio", cfg: { hasRoad: true, hillIntensity: 0.45, pitIntensity: 0.15, reliefLevels: 2, lakeIntensity: 0.15, riverIntensity: 0.6, marshIntensity: 0, treeDensity: 0.55, shrubDensity: 0.45, rockDensity: 0.4, logDensity: 0.4 } },
        { label: "Clareira", cfg: { hasRoad: false, hillIntensity: 0.5, pitIntensity: 0.25, reliefLevels: 2, lakeIntensity: 0.35, riverIntensity: 0, marshIntensity: 0, treeDensity: 0.65, shrubDensity: 0.5, rockDensity: 0.5, logDensity: 0.5 } }
      ],
      planicie: [
        { label: "Estrada", cfg: { hasRoad: true, hillIntensity: 0.35, pitIntensity: 0.1, reliefLevels: 2, lakeIntensity: 0, riverIntensity: 0, marshIntensity: 0, treeDensity: 0.2, shrubDensity: 0.35, rockDensity: 0.35, logDensity: 0.15 } },
        { label: "Acidentado", cfg: { hasRoad: true, hillIntensity: 0.78, pitIntensity: 0.4, reliefLevels: 3, lakeIntensity: 0.1, riverIntensity: 0, marshIntensity: 0, treeDensity: 0.25, shrubDensity: 0.4, rockDensity: 0.6, logDensity: 0.2 } },
        { label: "Várzea & Rio", cfg: { hasRoad: true, hillIntensity: 0.4, pitIntensity: 0.15, reliefLevels: 2, lakeIntensity: 0.2, riverIntensity: 0.65, marshIntensity: 0, treeDensity: 0.3, shrubDensity: 0.45, rockDensity: 0.35, logDensity: 0.25 } }
      ],
      pantano: [
        { label: "Charco Raso", cfg: { hillIntensity: 0.2, pitIntensity: 0.25, reliefLevels: 2, lakeIntensity: 0.4, riverIntensity: 0, marshIntensity: 0.65, treeDensity: 0.4, shrubDensity: 0.5, rockDensity: 0.2, logDensity: 0.55 } },
        { label: "Brejo Fundo", cfg: { hillIntensity: 0.15, pitIntensity: 0.3, reliefLevels: 2, lakeIntensity: 0.7, riverIntensity: 0, marshIntensity: 0.55, treeDensity: 0.35, shrubDensity: 0.45, rockDensity: 0.25, logDensity: 0.6 } },
        { label: "Rio Turvo", cfg: { hillIntensity: 0.25, pitIntensity: 0.2, reliefLevels: 2, lakeIntensity: 0.45, riverIntensity: 0.55, marshIntensity: 0.5, treeDensity: 0.45, shrubDensity: 0.5, rockDensity: 0.25, logDensity: 0.5 } }
      ],
      deserto: [
        { label: "Dunas", cfg: { desertTerrain: "dunas", desertOasis: false, hasRoad: true, hillIntensity: 0.2, pitIntensity: 0.15, reliefLevels: 2, lakeIntensity: 0, riverIntensity: 0, marshIntensity: 0, rockDensity: 0.25, shrubDensity: 0.2 } },
        { label: "Oásis", cfg: { desertTerrain: "misto", desertOasis: true, hasRoad: true, hillIntensity: 0.4, pitIntensity: 0.2, reliefLevels: 2, lakeIntensity: 0, riverIntensity: 0, marshIntensity: 0, rockDensity: 0.35, shrubDensity: 0.4 } },
        { label: "Cânion", cfg: { desertTerrain: "canion", desertOasis: false, hasRoad: true, hillIntensity: 0.75, pitIntensity: 0.25, reliefLevels: 2, lakeIntensity: 0, riverIntensity: 0, marshIntensity: 0, rockDensity: 0.55, shrubDensity: 0.3 } }
      ]
    };

    const syncControlsFromState = () => {
      const setBtns = (attr, val) =>
        document.querySelectorAll(`[${attr}]`).forEach((b) => b.classList.toggle("active", b.getAttribute(attr) === String(val)));
      setBtns("data-dsize", state.dungeonSize);
      setBtns("data-rshape", state.roomShape);
      setBtns("data-dentries", state.dungeonEntries);
      setBtns("data-crooms", state.cavernRooms);
      setBtns("data-csize", state.cavernSize);
      setBtns("data-centries", state.cavernEntries);
      setBtns("data-clayout", state.cavernLayout);
      setBtns("data-cwalls", state.cavernWalls);
      setBtns("data-ctheme", state.cavernTheme);
      setBtns("data-cchasm", state.cavernChasm);
      setBtns("data-dterrain", state.desertTerrain);

      if (dspecialToggle) dspecialToggle.checked = state.dungeonSpecialRooms;
      if (dchasmToggle) dchasmToggle.checked = state.dungeonChasm;
      if (criverToggle) criverToggle.checked = state.cavernRiver;
      if (cmineToggle) cmineToggle.checked = state.cavernMine;
      if (doasisToggle) doasisToggle.checked = state.desertOasis;
      if (roadToggle) roadToggle.checked = state.hasRoad;

      const setRange = (id, lblId, val, pct = true) => {
        const el = document.getElementById(id);
        const lb = document.getElementById(lblId);
        if (el) el.value = String(pct ? Math.round(val * 100) : val);
        if (lb) lb.textContent = pct ? `${Math.round(val * 100)}%` : String(val);
      };
      setRange("dwater-input", "dwater-lbl", state.waterIntensity, true);
      setRange("hill-input", "hill-lbl", state.hillIntensity, true);
      setRange("pit-input", "pit-lbl", state.pitIntensity, true);
      setRange("rlevels-input", "rlevels-lbl", state.reliefLevels, false);
      setRange("lake-input", "lake-lbl", state.lakeIntensity, true);
      setRange("river-input", "river-lbl", state.riverIntensity, true);
      setRange("marsh-input", "marsh-lbl", state.marshIntensity, true);
      setRange("tree-input", "tree-lbl", state.treeDensity, true);
      setRange("shrub-input", "shrub-lbl", state.shrubDensity, true);
      setRange("rock-input", "rock-lbl", state.rockDensity, true);
      setRange("log-input", "log-lbl", state.logDensity, true);
    };

    const renderBiomePresets = () => {
      if (!biomePresetsGrid) return;
      const list = BIOME_PRESETS[state.biome] || [];
      biomePresetsGrid.innerHTML = "";
      list.forEach((p) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = p.label;
        btn.addEventListener("click", () => {
          Object.assign(state, p.cfg);
          state.reliefIntensity = Math.max(state.hillIntensity, state.pitIntensity);
          state.reliefType = state.hillIntensity > 0.02 && state.pitIntensity > 0.02 ? "misto" : state.hillIntensity > 0.02 ? "colina" : state.pitIntensity > 0.02 ? "buraco" : "nenhum";
          if (state.biome !== "masmorra") {
            state.hasLake = state.lakeIntensity > 0.02;
            state.hasRiver = state.riverIntensity > 0.02;
            state.hasMarsh = state.marshIntensity > 0.02;
            state.waterType = state.hasLake && state.hasRiver ? "misto" : state.hasRiver ? "rio" : state.hasLake ? "lago" : state.hasMarsh ? "charco" : "nenhum";
            state.waterIntensity = Math.max(state.lakeIntensity, state.riverIntensity, state.marshIntensity);
            if (riverContWrap) riverContWrap.style.display = state.hasRiver ? "flex" : "none";
          } else {
            state.lakeIntensity = state.waterIntensity;
            state.hasLake = state.waterIntensity > 0.02;
          }
          syncControlsFromState();
          biomePresetsGrid.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
          generate();
        });
        biomePresetsGrid.appendChild(btn);
      });
    };

    const syncBiomeVisibility = () => {
      const isDungeon = state.biome === "masmorra";
      const isCavern = state.biome === "caverna";
      const isDesert = state.biome === "deserto";
      const hasRoadBiome = state.biome === "floresta" || state.biome === "planicie" || isDesert;
      const hasScenarioOpts = isDungeon || isCavern || isDesert || hasRoadBiome;
      if (scenarioPanel) scenarioPanel.style.display = hasScenarioOpts ? "block" : "none";
      if (terrainPanel) {
        terrainPanel.style.display = isDungeon ? "none" : "block";
        if (!hasScenarioOpts) terrainPanel.open = true;
      }
      if (dungeonSizeWrap) dungeonSizeWrap.style.display = isDungeon ? "block" : "none";
      if (cavernOptsWrap) cavernOptsWrap.style.display = isCavern ? "block" : "none";
      if (desertOptsWrap) desertOptsWrap.style.display = isDesert ? "block" : "none";
      if (wallStyleWrap) wallStyleWrap.style.display = (isDungeon || isCavern) ? "block" : "none";
      if (terrainOptsWrap) terrainOptsWrap.style.display = isDungeon ? "none" : "block";
      if (waterOptsWrap) waterOptsWrap.style.display = isDungeon ? "none" : "block";
      if (propsOptsWrap) propsOptsWrap.style.display = isDungeon ? "none" : "block";
      if (treeField) treeField.style.display = (isCavern || isDesert) ? "none" : "block";
      if (shrubField) shrubField.style.display = isCavern ? "none" : "block";
      if (logField) logField.style.display = (isCavern || isDesert) ? "none" : "block";
      if (roadToggleWrap) roadToggleWrap.style.display = hasRoadBiome ? "flex" : "none";
      if (stageHintEl) {
        stageHintEl.textContent = isDungeon
          ? "Ctrl + roda para zoom · Clique na porta para removê-la · Shift + clique adiciona porta"
          : "Ctrl + roda para zoom · Use a Borracha em Ferramentas para apagar água, relevo ou props";
      }
      renderBiomePresets();
    };

    document.querySelectorAll("[data-biome]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.biome = btn.dataset.biome;
        document.querySelectorAll("[data-biome]").forEach((b) => b.classList.toggle("active", b === btn));
        syncBiomeVisibility();
        if (state.biome === "pantano" && state.lakeIntensity < 0.45 && lakeInput) {
          state.lakeIntensity = 0.6;
          state.marshIntensity = Math.max(state.marshIntensity, 0.5);
          state.hasLake = true;
          state.hasMarsh = true;
          state.waterIntensity = 0.6;
          lakeInput.value = "60";
          if (marshInput) marshInput.value = "50";
          const ll = document.getElementById("lake-lbl");
          const ml = document.getElementById("marsh-lbl");
          if (ll) ll.textContent = "60%";
          if (ml) ml.textContent = "50%";
        }
        generate();
      })
    );
    syncBiomeVisibility();

    doasisToggle?.addEventListener("change", () => {
      state.desertOasis = doasisToggle.checked;
      generate();
    });

    document.querySelectorAll("[data-dterrain]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.desertTerrain = btn.dataset.dterrain || "misto";
        document.querySelectorAll("[data-dterrain]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    const applySizeToGrid = (sz) => {
      const dims = sz === "pequena" ? [18, 12] : sz === "grande" ? [34, 24] : [24, 16];
      state.cols = dims[0];
      state.rows = dims[1];
      if (colsInput) colsInput.value = String(state.cols);
      if (rowsInput) rowsInput.value = String(state.rows);
      const cl = document.getElementById("cols-lbl");
      const rl = document.getElementById("rows-lbl");
      if (cl) cl.textContent = String(state.cols);
      if (rl) rl.textContent = String(state.rows);
    };

    document.querySelectorAll("[data-dsize]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.dungeonSize = btn.dataset.dsize || "media";
        document.querySelectorAll("[data-dsize]").forEach((b) => b.classList.toggle("active", b === btn));
        applySizeToGrid(state.dungeonSize);
        generate();
      })
    );

    document.querySelectorAll("[data-dlayout]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.dungeonLayout = btn.dataset.dlayout || "equilibrada";
        document.querySelectorAll("[data-dlayout]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-ddecay]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.dungeonDecay = btn.dataset.ddecay || "intacta";
        document.querySelectorAll("[data-ddecay]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-cprofile]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernProfile = btn.dataset.cprofile || "personalizado";
        document.querySelectorAll("[data-cprofile]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-detail]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.detailLevel = btn.dataset.detail || "padrao";
        document.querySelectorAll("[data-detail]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    const obstacleInput = document.getElementById("obstacle-input");
    const openspaceInput = document.getElementById("openspace-input");
    obstacleInput?.addEventListener("input", () => {
      state.obstacleDensity = Number(obstacleInput.value || 50) / 100;
      const lbl = document.getElementById("obstacle-lbl");
      if (lbl) lbl.textContent = `${Math.round(state.obstacleDensity * 100)}%`;
      generate();
    });
    openspaceInput?.addEventListener("input", () => {
      state.openSpace = Number(openspaceInput.value || 50) / 100;
      const lbl = document.getElementById("openspace-lbl");
      if (lbl) lbl.textContent = `${Math.round(state.openSpace * 100)}%`;
      generate();
    });

    document.querySelectorAll("[data-rshape]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.roomShape = btn.dataset.rshape || "quadrado";
        document.querySelectorAll("[data-rshape]").forEach((b) => b.classList.toggle("active", b === btn));
        renderOnly();
      })
    );

    document.querySelectorAll("[data-dentries]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.dungeonEntries = Number(btn.dataset.dentries || 0);
        document.querySelectorAll("[data-dentries]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    dspecialToggle?.addEventListener("change", () => {
      state.dungeonSpecialRooms = dspecialToggle.checked;
      generate();
    });

    dchasmToggle?.addEventListener("change", () => {
      state.dungeonChasm = dchasmToggle.checked;
      generate();
    });

    document.querySelectorAll("[data-crooms]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernRooms = btn.dataset.crooms || "media";
        document.querySelectorAll("[data-crooms]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-csize]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernSize = btn.dataset.csize || "media";
        document.querySelectorAll("[data-csize]").forEach((b) => b.classList.toggle("active", b === btn));
        applySizeToGrid(state.cavernSize);
        generate();
      })
    );

    document.querySelectorAll("[data-centries]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernEntries = Number(btn.dataset.centries ?? 1);
        document.querySelectorAll("[data-centries]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-clayout]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernLayout = btn.dataset.clayout || "ramificada";
        document.querySelectorAll("[data-clayout]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-cwalls]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernWalls = btn.dataset.cwalls || "suave";
        document.querySelectorAll("[data-cwalls]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-ctheme]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernTheme = btn.dataset.ctheme || "comum";
        document.querySelectorAll("[data-ctheme]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-cchasm]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernChasm = btn.dataset.cchasm || "ponte";
        document.querySelectorAll("[data-cchasm]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-cbridge]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.cavernBridgeStyle = btn.dataset.cbridge || "madeira";
        document.querySelectorAll("[data-cbridge]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    cstepsToggle?.addEventListener("change", () => {
      state.cavernSteps = cstepsToggle.checked;
      generate();
    });

    cminimalToggle?.addEventListener("change", () => {
      state.cavernMinimal = cminimalToggle.checked;
      generate();
    });

    criverToggle?.addEventListener("change", () => {
      state.cavernRiver = criverToggle.checked;
      generate();
    });

    clairToggle?.addEventListener("change", () => {
      state.cavernLair = clairToggle.checked;
      generate();
    });

    cmonsterToggle?.addEventListener("change", () => {
      state.cavernMonsterLair = cmonsterToggle.checked;
      generate();
    });

    cmineToggle?.addEventListener("change", () => {
      state.cavernMine = cmineToggle.checked;
      generate();
    });

    cruinToggle?.addEventListener("change", () => {
      state.cavernRuin = cruinToggle.checked;
      generate();
    });

    ccollapsedToggle?.addEventListener("change", () => {
      state.cavernCollapsed = ccollapsedToggle.checked;
      generate();
    });

    cskylightToggle?.addEventListener("change", () => {
      state.cavernSkylight = cskylightToggle.checked;
      generate();
    });

    document.querySelectorAll("[data-colormode]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.colorMode = btn.dataset.colormode || "color";
        document.querySelectorAll("[data-colormode]").forEach((b) => b.classList.toggle("active", b === btn));
        renderOnly();
      })
    );

    document.querySelectorAll("[data-wallstyle]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.wallStyle = btn.dataset.wallstyle || "shadowdark";
        document.querySelectorAll("[data-wallstyle]").forEach((b) => b.classList.toggle("active", b === btn));
        renderOnly();
      })
    );

    printCleanToggle?.addEventListener("change", () => {
      state.printClean = printCleanToggle.checked;
      renderOnly();
    });

    compassToggle?.addEventListener("change", () => {
      state.showCompass = compassToggle.checked;
      renderOnly();
    });

    scaleToggle?.addEventListener("change", () => {
      state.showScale = scaleToggle.checked;
      renderOnly();
    });

    osrPresetBtn?.addEventListener("click", () => {
      state.colorMode = "bw";
      state.wallStyle = "watabou";
      state.cavernMinimal = true;
      state.showGrid = true;
      state.printClean = true;
      document.querySelectorAll("[data-colormode]").forEach((b) => b.classList.toggle("active", b.dataset.colormode === "bw"));
      document.querySelectorAll("[data-wallstyle]").forEach((b) => b.classList.toggle("active", b.dataset.wallstyle === "watabou"));
      if (cminimalToggle) cminimalToggle.checked = true;
      if (gridToggle) gridToggle.checked = true;
      if (printCleanToggle) printCleanToggle.checked = true;
      generate();
    });

    dwaterInput?.addEventListener("input", () => {
      const v = Number(dwaterInput.value || 0) / 100;
      state.waterIntensity = v;
      state.lakeIntensity = v;
      state.hasLake = v > 0.02;
      const lbl = document.getElementById("dwater-lbl");
      if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
      generate();
    });

    riverContToggle?.addEventListener("change", () => {
      state.riverContinuous = riverContToggle.checked;
      generate();
    });

    document.getElementById("btn-reroll")?.addEventListener("click", () => {
      seedHistory.push(state.seed);
      if (seedHistory.length > 20) seedHistory.shift();
      if (prevSeedBtn) prevSeedBtn.disabled = false;
      state.seed = Math.floor(Math.random() * 999999) + 1;
      generate();
    });

    prevSeedBtn?.addEventListener("click", () => {
      if (!seedHistory.length) return;
      state.seed = seedHistory.pop();
      prevSeedBtn.disabled = seedHistory.length === 0;
      generate();
    });

    const copySeedBtn = document.getElementById("btn-copy-seed");
    copySeedBtn?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(String(state.seed));
        copySeedBtn.textContent = "Copiado!";
        setTimeout(() => { copySeedBtn.textContent = "Copiar"; }, 1200);
      } catch {
        seedInput?.select();
      }
    });

    seedInput?.addEventListener("change", () => {
      const nextSeed = Math.max(1, Math.round(Number(seedInput.value || 1)));
      if (nextSeed !== state.seed) {
        seedHistory.push(state.seed);
        if (seedHistory.length > 20) seedHistory.shift();
        if (prevSeedBtn) prevSeedBtn.disabled = false;
      }
      state.seed = nextSeed;
      generate();
    });

    colsInput?.addEventListener("input", () => {
      state.cols = Math.max(10, Math.min(50, Number(colsInput.value || 24)));
      document.getElementById("cols-lbl").textContent = String(state.cols);
      generate();
    });

    rowsInput?.addEventListener("input", () => {
      state.rows = Math.max(10, Math.min(40, Number(rowsInput.value || 16)));
      document.getElementById("rows-lbl").textContent = String(state.rows);
      generate();
    });

    cellInput?.addEventListener("change", () => {
      state.cellPx = Math.max(40, Math.min(140, Number(cellInput.value || 70)));
      renderOnly();
    });

    gridToggle?.addEventListener("change", () => {
      state.showGrid = gridToggle.checked;
      renderOnly();
    });

    roadToggle?.addEventListener("change", () => {
      state.hasRoad = roadToggle.checked;
      generate();
    });

    const syncRelief = () => {
      state.reliefIntensity = Math.max(state.hillIntensity, state.pitIntensity);
      state.reliefType = state.hillIntensity > 0.02 && state.pitIntensity > 0.02 ? "misto" : state.hillIntensity > 0.02 ? "colina" : state.pitIntensity > 0.02 ? "buraco" : "nenhum";
    };
    hillInput?.addEventListener("input", () => {
      state.hillIntensity = Number(hillInput.value || 0) / 100;
      document.getElementById("hill-lbl").textContent = `${Math.round(state.hillIntensity * 100)}%`;
      syncRelief();
      generate();
    });
    pitInput?.addEventListener("input", () => {
      state.pitIntensity = Number(pitInput.value || 0) / 100;
      document.getElementById("pit-lbl").textContent = `${Math.round(state.pitIntensity * 100)}%`;
      syncRelief();
      generate();
    });

    document.querySelectorAll("[data-rquick]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const mode = btn.dataset.rquick;
        const map = {
          plano: [0, 0, 1],
          suave: [0.35, 0.15, 1],
          acidentado: [0.65, 0.35, 2],
          montanhoso: [0.9, 0.45, 3]
        };
        const [h, p, lv] = map[mode] || [0.55, 0.35, 2];
        state.hillIntensity = h;
        state.pitIntensity = p;
        state.reliefLevels = lv;
        syncRelief();
        syncControlsFromState();
        document.querySelectorAll("[data-rquick]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    document.querySelectorAll("[data-wquick]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const mode = btn.dataset.wquick;
        const map = {
          seco: [0, 0, 0],
          pouca: [0.25, 0, 0.1],
          moderada: [0.4, 0.45, 0.2],
          alagado: [0.7, 0.6, 0.55]
        };
        const [lk, rv, ms] = map[mode] || [0.2, 0, 0];
        state.lakeIntensity = lk;
        state.riverIntensity = rv;
        state.marshIntensity = ms;
        syncWater();
        syncControlsFromState();
        document.querySelectorAll("[data-wquick]").forEach((b) => b.classList.toggle("active", b === btn));
        generate();
      })
    );

    rlevelsInput?.addEventListener("input", () => {
      state.reliefLevels = Math.max(1, Math.min(4, Number(rlevelsInput.value || 2)));
      document.getElementById("rlevels-lbl").textContent = String(state.reliefLevels);
      generate();
    });

    const syncWater = () => {
      state.hasLake = state.lakeIntensity > 0.02;
      state.hasRiver = state.riverIntensity > 0.02;
      state.hasMarsh = state.marshIntensity > 0.02;
      state.waterType = state.hasLake && state.hasRiver ? "misto" : state.hasRiver ? "rio" : state.hasLake ? "lago" : state.hasMarsh ? "charco" : "nenhum";
      state.waterIntensity = Math.max(state.lakeIntensity, state.riverIntensity, state.marshIntensity);
      if (riverContWrap) riverContWrap.style.display = state.hasRiver ? "flex" : "none";
    };
    lakeInput?.addEventListener("input", () => {
      state.lakeIntensity = Number(lakeInput.value || 0) / 100;
      document.getElementById("lake-lbl").textContent = `${Math.round(state.lakeIntensity * 100)}%`;
      syncWater();
      generate();
    });
    riverInput?.addEventListener("input", () => {
      state.riverIntensity = Number(riverInput.value || 0) / 100;
      document.getElementById("river-lbl").textContent = `${Math.round(state.riverIntensity * 100)}%`;
      syncWater();
      generate();
    });
    marshInput?.addEventListener("input", () => {
      state.marshIntensity = Number(marshInput.value || 0) / 100;
      document.getElementById("marsh-lbl").textContent = `${Math.round(state.marshIntensity * 100)}%`;
      syncWater();
      generate();
    });

    const bindDensity = (inputEl, key, lblId) => {
      inputEl?.addEventListener("input", () => {
        const v = Number(inputEl.value || 0) / 100;
        state[key] = v;
        state.featureDensity = (state.treeDensity + state.shrubDensity + state.rockDensity + state.logDensity) * 0.25;
        const lbl = document.getElementById(lblId);
        if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
        generate();
      });
    };
    bindDensity(treeInput, "treeDensity", "tree-lbl");
    bindDensity(shrubInput, "shrubDensity", "shrub-lbl");
    bindDensity(rockInput, "rockDensity", "rock-lbl");
    bindDensity(logInput, "logDensity", "log-lbl");

    const exportHdToggle = document.getElementById("export-hd-toggle");
    const getExportCanvasAndPx = () => {
      const useHd = Boolean(exportHdToggle?.checked) && state.mapData;
      const exportPx = useHd ? 140 : state.cellPx;
      if (!useHd || state.cellPx === 140) return { exportCanvas: canvas, exportPx };
      const off = document.createElement("canvas");
      NS.renderShadowdarkMap(off, state.mapData, { ...state, cellPx: 140 });
      return { exportCanvas: off, exportPx: 140 };
    };

    document.getElementById("btn-open-construtor")?.addEventListener("click", () => {
      const m = state.mapData;
      if (!m || (state.biome !== "masmorra" && state.biome !== "caverna")) return;
      const cols = m.cols || state.cols;
      const rows = m.rows || state.rows;
      const gw = m.gw || cols * 4;
      const gh = m.gh || rows * 4;
      const scaleX = gw / cols;
      const scaleY = gh / rows;

      const rooms = (state.biome === "masmorra" && Array.isArray(m.rooms) && m.rooms.length)
        ? m.rooms.map((r, i) => ({
            id: i + 1,
            label: `Área ${i + 1}`,
            x: Math.max(1, Math.min(cols - 3, Math.round(r.x))),
            y: Math.max(1, Math.min(rows - 3, Math.round(r.y))),
            w: Math.max(2, Math.min(12, Math.round(r.w))),
            h: Math.max(2, Math.min(12, Math.round(r.h))),
            shape: r.shape || "rect",
            level: Number(r.level || 0)
          }))
        : [{
            id: 1,
            label: "Câmara Principal",
            x: Math.max(1, Math.floor(cols * 0.5 - 2)),
            y: Math.max(1, Math.floor(rows * 0.5 - 2)),
            w: 4,
            h: 4,
            shape: "circle",
            level: 0
          }];

      const inRoom = (tx, ty) => state.biome === "masmorra" && rooms.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
      const corridorPts = [];
      const waterCells = [];
      const chasmCells = [];
      const elevCells = [];

      for (let ty = 0; ty < rows; ty++) {
        for (let tx = 0; tx < cols; tx++) {
          const sx = Math.min(gw - 1, Math.floor((tx + 0.5) * scaleX));
          const sy = Math.min(gh - 1, Math.floor((ty + 0.5) * scaleY));
          const idx = sy * gw + sx;
          if (m.solid && m.solid[idx] === 0 && !inRoom(tx, ty)) {
            corridorPts.push([tx, ty]);
          }
          if (m.water && m.water[idx] === 1) waterCells.push([tx, ty]);
          if (m.chasm && m.chasm[idx] === 1) chasmCells.push([tx, ty]);
          if (m.elevation && m.elevation[idx] !== 0) {
            elevCells.push({ x: tx, y: ty, level: m.elevation[idx] > 0 ? 1 : -1 });
          }
        }
      }

      const passages = corridorPts.length
        ? [{ id: 1, fromId: null, toId: null, points: corridorPts, width: 1, manual: true }]
        : [];
      const stairs = [];
      const props = [];
      for (const p of m.props || []) {
        if (p.kind === "stairs") stairs.push({ x: p.x, y: p.y, ang: p.ang || 0 });
        else props.push({ kind: p.kind, round: Boolean(p.round), x: p.x, y: p.y, r: p.r || 0.012, ang: p.ang || 0 });
      }

      const handoff = {
        tehex_builder: {
          version: 1,
          biome: state.biome,
          cols,
          rows,
          seed: state.seed,
          startType: "sala",
          nextRoomId: rooms.length + 1,
          nextPassageId: passages.length + 1,
          selectedRoomId: rooms[0]?.id ?? null,
          rooms,
          passages,
          doors: (m.doors || []).map((d) => ({ ...d })),
          stairs,
          entries: (m.entries || []).map((e) => ({ ...e })),
          props,
          waterRooms: [],
          waterCells,
          chasmCells,
          elevCells,
          ui: {
            colorMode: state.colorMode || "color",
            wallStyle: state.wallStyle || "shadowdark",
            showGrid: state.showGrid !== false
          }
        }
      };

      try {
        global.localStorage?.setItem("tehex_construtor_handoff_v1", JSON.stringify(handoff));
      } catch (_) { /* ignore storage errors */ }
      global.location.href = "../construtor/";
    });

    document.getElementById("btn-export-png-side")?.addEventListener("click", () => {
      document.getElementById("btn-export-png")?.click();
    });
    document.getElementById("btn-export-json-side")?.addEventListener("click", () => {
      document.getElementById("btn-export-json")?.click();
    });

    document.getElementById("btn-export-png")?.addEventListener("click", () => {
      const { exportCanvas } = getExportCanvasAndPx();
      exportCanvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `mgl-${state.biome}-${state.seed}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    });

    document.getElementById("btn-export-json")?.addEventListener("click", () => {
      const { exportCanvas, exportPx } = getExportCanvasAndPx();
      const round4 = (n) => Number(n.toFixed(4));
      const toGridPolys = (polys) => (polys || []).map((poly) => {
        const pts = [];
        for (const [nx, ny] of poly) {
          const x = round4(nx * state.cols);
          const y = round4(ny * state.rows);
          const prev = pts[pts.length - 1];
          if (!prev || Math.hypot(prev.x - x, prev.y - y) > 0.002) pts.push({ x, y });
        }
        return pts;
      }).filter((p) => p.length >= 2);
      const includeWalls = document.getElementById("export-walls-toggle")?.checked !== false;
      const includeDoors = document.getElementById("export-doors-toggle")?.checked !== false;
      const includeTerrain = document.getElementById("export-terrain-toggle")?.checked !== false;
      const line_of_sight = includeWalls ? toGridPolys(state.wallPolys) : [];
      const objects_line_of_sight = includeTerrain ? toGridPolys(state.reliefPolys) : [];

      const portals = includeDoors ? (state.mapData?.doors || []).map((d) => {
        const cx = d.x * state.cols;
        const cy = d.y * state.rows;
        const bounds = d.horiz
          ? [{ x: round4(cx - 0.5), y: round4(cy) }, { x: round4(cx + 0.5), y: round4(cy) }]
          : [{ x: round4(cx), y: round4(cy - 0.5) }, { x: round4(cx), y: round4(cy + 0.5) }];
        return { bounds, closed: true, isSecret: Boolean(d.secret) };
      }) : [];

      const lights = [];
      for (const sk of state.mapData?.skylights || []) {
        lights.push({ position: { x: round4(sk.x * state.cols), y: round4(sk.y * state.rows) }, range: round4(sk.r * Math.min(state.cols, state.rows) * 2.2), intensity: 0.9, color: "fffdf2", shadows: true });
      }
      for (const p of state.mapData?.props || []) {
        if (p.kind === "campfire") {
          lights.push({ position: { x: round4(p.x * state.cols), y: round4(p.y * state.rows) }, range: 3.5, intensity: 1.0, color: "ff9a3c", shadows: true });
        } else if (p.kind === "crystal" && state.colorMode !== "bw") {
          lights.push({ position: { x: round4(p.x * state.cols), y: round4(p.y * state.rows) }, range: 1.8, intensity: 0.45, color: "78cdf5", shadows: false });
        }
      }

      const payload = {
        format: 0.3,
        generator: "MGL Map Generator",
        resolution: {
          map_origin: { x: 0, y: 0 },
          map_size: { x: state.cols, y: state.rows },
          pixels_per_grid: exportPx
        },
        metadata: {
          biome: state.biome,
          seed: state.seed,
          gridFeetPerSquare: 5,
          gridMetersPerSquare: 1.5,
          colorMode: state.colorMode,
          wallStyle: state.wallStyle,
          printClean: state.printClean,
          minimal: state.cavernMinimal
        },
        line_of_sight,
        objects_line_of_sight,
        portals,
        lights,
        features: {
          entries: (state.mapData?.entries || []).map((e) => ({ x: round4(e.x * state.cols), y: round4(e.y * state.rows), ang: round4(e.ang) })),
          bridges: (state.mapData?.bridges || []).map((b) => ({ x: round4(b.x * state.cols), y: round4(b.y * state.rows), ang: round4(b.ang), style: b.style || "wood" })),
          rockSteps: (state.mapData?.rockSteps || []).map((st) => ({ ax: round4(st.ax * state.cols), ay: round4(st.ay * state.rows), bx: round4(st.bx * state.cols), by: round4(st.by * state.rows) })),
          props: (state.mapData?.props || []).map((p) => ({ kind: p.kind, x: round4(p.x * state.cols), y: round4(p.y * state.rows), r: round4(p.r) }))
        },
        image: exportCanvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "")
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mgl-${state.biome}-${state.seed}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    // Live Eraser Brush: erases water, marsh, chasm, elevation, props, trees, tufts, bridges, steps & road ends, then re-renders organic borders!
    const snapshotMapData = () => {
      const m = state.mapData;
      if (!m) return null;
      return {
        water: m.water ? m.water.slice() : null,
        marsh: m.marsh ? m.marsh.slice() : null,
        chasm: m.chasm ? m.chasm.slice() : null,
        elevation: m.elevation ? m.elevation.slice() : null,
        props: m.props ? m.props.map((p) => ({ ...p })) : [],
        trees: m.trees ? m.trees.map((t) => ({ ...t })) : [],
        tufts: m.tufts ? m.tufts.map((t) => ({ ...t })) : [],
        lilyPads: m.lilyPads ? m.lilyPads.map((l) => ({ ...l })) : [],
        bridges: m.bridges ? m.bridges.map((b) => ({ ...b })) : [],
        rockSteps: m.rockSteps ? m.rockSteps.map((s) => ({ ...s })) : [],
        skylights: m.skylights ? m.skylights.map((s) => ({ ...s })) : [],
        road: m.road ? m.road.map((pt) => [...pt]) : null,
        mineTracks: m.mineTracks ? m.mineTracks.map((tr) => tr.map((pt) => [...pt])) : []
      };
    };

    const restoreMapSnapshot = (snap) => {
      const m = state.mapData;
      if (!m || !snap) return;
      if (snap.water && m.water) m.water.set(snap.water);
      if (snap.marsh && m.marsh) m.marsh.set(snap.marsh);
      if (snap.chasm && m.chasm) m.chasm.set(snap.chasm);
      if (snap.elevation && m.elevation) m.elevation.set(snap.elevation);
      m.props = snap.props;
      m.trees = snap.trees;
      m.tufts = snap.tufts;
      m.lilyPads = snap.lilyPads;
      m.bridges = snap.bridges;
      m.rockSteps = snap.rockSteps;
      m.skylights = snap.skylights;
      m.road = snap.road;
      m.mineTracks = snap.mineTracks;
      renderOnly();
    };

    let erasing = false;
    let lastEraseAt = 0;
    const eraseAtEvent = (ev, forceRender = false) => {
      const m = state.mapData;
      if (!m) return;
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      const { gw, gh } = m;
      const cx = nx * gw, cy = ny * gh;
      const rad = state.eraserSize * 1.4;
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(gw - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(gh - 1, Math.ceil(cy + rad));
      let changed = false;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (Math.hypot(x - cx, y - cy) <= rad) {
            const idx = y * gw + x;
            if (m.water && m.water[idx] !== 0) { m.water[idx] = 0; changed = true; }
            if (m.marsh && m.marsh[idx] !== 0) { m.marsh[idx] = 0; changed = true; }
            if (m.chasm && m.chasm[idx] !== 0) { m.chasm[idx] = 0; changed = true; }
            if (m.elevation && m.elevation[idx] !== 0) { m.elevation[idx] = 0; changed = true; }
          }
        }
      }
      const keepPt = (px, py) => Math.hypot(px * gw - cx, py * gh - cy) > rad;
      const filterList = (arr) => {
        if (!arr?.length) return arr;
        const next = arr.filter((it) => keepPt(it.x, it.y));
        if (next.length !== arr.length) changed = true;
        return next;
      };
      m.props = filterList(m.props);
      m.trees = filterList(m.trees);
      m.tufts = filterList(m.tufts);
      m.lilyPads = filterList(m.lilyPads);
      m.bridges = filterList(m.bridges);
      m.skylights = filterList(m.skylights);
      if (m.rockSteps?.length) {
        const nextSteps = m.rockSteps.filter((st) => keepPt((st.ax + st.bx) * 0.5, (st.ay + st.by) * 0.5));
        if (nextSteps.length !== m.rockSteps.length) { m.rockSteps = nextSteps; changed = true; }
      }
      if (m.road?.length) {
        const nextRoad = m.road.filter(([rx, ry]) => keepPt(rx, ry));
        if (nextRoad.length !== m.road.length) {
          m.road = nextRoad.length >= 2 ? nextRoad : null;
          changed = true;
        }
      }
      if (m.mineTracks?.length) {
        const nextTracks = m.mineTracks.map((tr) => tr.filter(([tx, ty]) => keepPt(tx, ty))).filter((tr) => tr.length >= 2);
        if (JSON.stringify(nextTracks) !== JSON.stringify(m.mineTracks)) { m.mineTracks = nextTracks; changed = true; }
      }

      const now = performance.now();
      if ((changed && now - lastEraseAt > 35) || forceRender) {
        lastEraseAt = now;
        renderOnly();
      }
    };

    canvas.addEventListener("pointerdown", (ev) => {
      if (!state.eraserActive || ev.button !== 0 || !state.mapData) return;
      ev.preventDefault();
      const snap = snapshotMapData();
      if (snap) {
        undoStack.push(snap);
        if (undoStack.length > 15) undoStack.shift();
        updateUndoBtn();
      }
      erasing = true;
      eraseAtEvent(ev, true);
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (!state.eraserActive || !erasing) return;
      eraseAtEvent(ev, false);
    });

    const stopErasing = (ev) => {
      if (!erasing) return;
      erasing = false;
      if (ev && state.eraserActive) eraseAtEvent(ev, true);
    };
    window.addEventListener("pointerup", stopErasing);

    eraserBtn?.addEventListener("click", () => {
      state.eraserActive = !state.eraserActive;
      eraserBtn.classList.toggle("active", state.eraserActive);
      eraserBtn.textContent = state.eraserActive ? "Borracha: ATIVA" : "Borracha: Off";
      if (eraserSizeWrap) eraserSizeWrap.style.display = state.eraserActive ? "" : "none";
      canvas.style.cursor = state.eraserActive ? "crosshair" : "default";
    });

    eraserSizeInput?.addEventListener("input", () => {
      state.eraserSize = Number(eraserSizeInput.value || 2);
      if (eraserSizeLbl) eraserSizeLbl.textContent = String(state.eraserSize);
    });

    eraserUndoBtn?.addEventListener("click", () => {
      if (!undoStack.length) return;
      const snap = undoStack.pop();
      updateUndoBtn();
      restoreMapSnapshot(snap);
    });

    stageEl?.addEventListener(
      "wheel",
      (ev) => {
        if (!ev.ctrlKey) return;
        ev.preventDefault();
        zoom = ev.deltaY < 0 ? Math.min(2.5, zoom + 0.1) : Math.max(0.4, zoom - 0.1);
        applyZoom();
      },
      { passive: false }
    );

    generate();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
