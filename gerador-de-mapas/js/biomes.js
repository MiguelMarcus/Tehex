/* Biome router for MGL Map Generator */
(function (global) {
  "use strict";
  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function generateMapData(opts) {
    if (opts.biome === "masmorra") return NS.generateConstructedDungeon(opts);
    if (opts.biome === "caverna") return NS.generateCavern(opts);
    if (opts.biome === "floresta") return NS.generateForest(opts);
    if (opts.biome === "planicie") return NS.generatePlains(opts);
    if (opts.biome === "deserto") return NS.generateDesert(opts);
    return NS.generateSwamp(opts);
  }

  NS.generateMapData = generateMapData;
})(window);
