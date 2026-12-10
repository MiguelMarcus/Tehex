/* Hand-Drawn B&W Ink & Wash Renderer (Shadowdark / Dyson Logos + Rough.js) */
(function (global) {
  "use strict";

  const NS = (global.MGLMapGen = global.MGLMapGen || {});

  function extractGridRectContours(grid, gw, gh, pred) {
    const segs = [];
    const at = (x, y) => {
      if (x < 0 || y < 0 || x >= gw || y >= gh) return 0;
      return pred(grid[y * gw + x]) ? 1 : 0;
    };
    // Directed edges keeping solid (1) on the LEFT so outer boundaries & room holes always wind oppositely!
    for (let y = -1; y < gh; y++) {
      for (let x = -1; x < gw; x++) {
        const cur = at(x, y);
        const right = at(x + 1, y);
        if (cur !== right) {
          const y0 = Math.max(0, y) / gh;
          const y1 = Math.min(gh, y + 1) / gh;
          const vx = (x + 1) / gw;
          if (y1 > y0) {
            if (cur === 1) segs.push([[vx, y0], [vx, y1]]);
            else segs.push([[vx, y1], [vx, y0]]);
          }
        }
        const down = at(x, y + 1);
        if (cur !== down) {
          const x0 = Math.max(0, x) / gw;
          const x1 = Math.min(gw, x + 1) / gw;
          const vy = (y + 1) / gh;
          if (x1 > x0) {
            if (cur === 1) segs.push([[x1, vy], [x0, vy]]);
            else segs.push([[x0, vy], [x1, vy]]);
          }
        }
      }
    }
    const keyOf = (p) => `${Math.round(p[0] * 10000)},${Math.round(p[1] * 10000)}`;
    const outAdj = new Map();
    segs.forEach((s, idx) => {
      const ka = keyOf(s[0]);
      if (!outAdj.has(ka)) outAdj.set(ka, []);
      outAdj.get(ka).push({ idx, pt: s[1] });
    });
    const used = new Uint8Array(segs.length);
    const chains = [];
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const chain = [segs[i][0], segs[i][1]];
      let closed = false;
      while (true) {
        const tail = chain[chain.length - 1];
        const next = (outAdj.get(keyOf(tail)) || []).find((e) => !used[e.idx]);
        if (!next) {
          if (Math.hypot(tail[0] - chain[0][0], tail[1] - chain[0][1]) < 0.002) closed = true;
          break;
        }
        used[next.idx] = 1;
        chain.push(next.pt);
      }
      if (chain.length >= 4) {
        const simp = [chain[0]];
        for (let k = 1; k < chain.length - 1; k++) {
          const a = simp[simp.length - 1], b = chain[k], c = chain[k + 1];
          const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
          if (cross > 1e-7) simp.push(b);
        }
        simp.push(chain[chain.length - 1]);
        chains.push({ pts: simp, closed });
      }
    }
    return chains;
  }

  function extractContours(grid, gw, gh, pred, smoothPasses = 2, smoothWeight = 0.25, clampBorder = false) {
    const segs = [];
    const at = (x, y) => {
      if (clampBorder) {
        const cx = Math.max(0, Math.min(gw - 1, x));
        const cy = Math.max(0, Math.min(gh - 1, y));
        return pred(grid[cy * gw + cx]) ? 1 : 0;
      }
      if (x < 0 || y < 0 || x >= gw || y >= gh) return 0;
      return pred(grid[y * gw + x]) ? 1 : 0;
    };

    const table = {
      1: [[3, 2]],
      2: [[2, 1]],
      3: [[3, 1]],
      4: [[1, 0]],
      5: [[3, 0], [1, 2]],
      6: [[2, 0]],
      7: [[3, 0]],
      8: [[0, 3]],
      9: [[0, 2]],
      10: [[0, 1], [2, 3]],
      11: [[0, 1]],
      12: [[1, 3]],
      13: [[1, 2]],
      14: [[2, 3]]
    };

    const edgePt = (x, y, e) => {
      if (e === 0) return [x + 0.5, y];
      if (e === 1) return [x + 1, y + 0.5];
      if (e === 2) return [x + 0.5, y + 1];
      return [x, y + 0.5];
    };

    for (let y = -1; y < gh; y++) {
      for (let x = -1; x < gw; x++) {
        const c0 = at(x, y);
        const c1 = at(x + 1, y);
        const c2 = at(x + 1, y + 1);
        const c3 = at(x, y + 1);
        const code = (c0 << 3) | (c1 << 2) | (c2 << 1) | c3;
        const pairs = table[code];
        if (!pairs) continue;
        for (const [ea, eb] of pairs) {
          const [ax, ay] = edgePt(x, y, ea);
          const [bx, by] = edgePt(x, y, eb);
          segs.push([
            [ax / gw, ay / gh],
            [bx / gw, by / gh]
          ]);
        }
      }
    }

    const keyOf = (p) => `${Math.round(p[0] * 10000)},${Math.round(p[1] * 10000)}`;
    const adj = new Map();
    segs.forEach((s, idx) => {
      const ka = keyOf(s[0]);
      const kb = keyOf(s[1]);
      if (!adj.has(ka)) adj.set(ka, []);
      if (!adj.has(kb)) adj.set(kb, []);
      adj.get(ka).push({ idx, pt: s[1] });
      adj.get(kb).push({ idx, pt: s[0] });
    });

    const used = new Uint8Array(segs.length);
    const chains = [];
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const chain = [segs[i][0], segs[i][1]];
      let closed = false;

      while (true) {
        const tail = chain[chain.length - 1];
        const next = (adj.get(keyOf(tail)) || []).find((e) => !used[e.idx]);
        if (!next) {
          if (Math.hypot(tail[0] - chain[0][0], tail[1] - chain[0][1]) < 0.002) closed = true;
          break;
        }
        used[next.idx] = 1;
        chain.push(next.pt);
      }

      if (!closed) {
        while (true) {
          const head = chain[0];
          const prev = (adj.get(keyOf(head)) || []).find((e) => !used[e.idx]);
          if (!prev) break;
          used[prev.idx] = 1;
          chain.unshift(prev.pt);
        }
        if (Math.hypot(chain[0][0] - chain[chain.length - 1][0], chain[0][1] - chain[chain.length - 1][1]) < 0.002) {
          closed = true;
        }
      }

      if (chain.length >= 4) {
        let out = chain;
        if (smoothPasses === 0) {
          // Remove collinear mid-points so straight walls form sharp 90-degree corners
          const simp = [out[0]];
          for (let i = 1; i < out.length - 1; i++) {
            const a = simp[simp.length - 1];
            const b = out[i];
            const c = out[i + 1];
            const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
            if (cross > 1e-7) simp.push(b);
          }
          simp.push(out[out.length - 1]);
          out = simp;
        } else {
          for (let p = 0; p < smoothPasses; p++) out = smoothChain(out, closed, smoothWeight);
        }
        chains.push({ pts: out, closed });
      }
    }
    return chains;
  }

  function smoothChain(pts, closed, w = 0.25) {
    if (pts.length < 4) return pts;
    const out = [];
    const n = pts.length;
    const c = 1 - 2 * w;
    for (let i = 0; i < n; i++) {
      const curr = pts[i];
      const onEdge = curr[0] <= 0.002 || curr[0] >= 0.998 || curr[1] <= 0.002 || curr[1] >= 0.998;
      if (onEdge || (!closed && (i === 0 || i === n - 1))) {
        out.push(curr);
        continue;
      }
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      out.push([prev[0] * w + curr[0] * c + next[0] * w, prev[1] * w + curr[1] * c + next[1] * w]);
    }
    return out;
  }

  function traceChain(ctx, chain, W, H, ox = 0, oy = 0) {
    const pts = chain.pts;
    if (!pts.length) return;
    ctx.moveTo(pts[0][0] * W + ox, pts[0][1] * H + oy);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0] * W + ox, pts[i][1] * H + oy);
    }
    if (chain.closed) ctx.closePath();
  }

  function createDysonHatchPattern(unit, rng) {
    const sz = Math.max(48, Math.round(64 * unit));
    const pat = document.createElement("canvas");
    pat.width = sz;
    pat.height = sz;
    const pctx = pat.getContext("2d");
    pctx.strokeStyle = "#0a0a0a";
    pctx.lineWidth = Math.max(1.35, 1.75 * unit);
    pctx.lineCap = "round";

    const cells = 3;
    const cw = sz / cells;
    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        const horiz = (cx + cy) % 2 === 0;
        const bx = cx * cw;
        const by = cy * cw;
        const lines = 4;
        for (let k = 0; k < lines; k++) {
          const off = (k + 0.5) * (cw / lines);
          const jit = (rng() - 0.5) * 1.2 * unit;
          pctx.beginPath();
          if (horiz) {
            pctx.moveTo(bx + 1.5 * unit, by + off + jit);
            pctx.lineTo(bx + cw - 1.5 * unit, by + off - jit);
          } else {
            pctx.moveTo(bx + off + jit, by + 1.5 * unit);
            pctx.lineTo(bx + off - jit, by + cw - 1.5 * unit);
          }
          pctx.stroke();
        }
      }
    }
    return pat;
  }

  NS.InkContours = { extractGridRectContours, extractContours, smoothChain, traceChain, createDysonHatchPattern };
})(window);
