'use strict';
// All times are whole minutes, all costs are integer planning units.
const Atlas = (() => {
  const kinds = ['home', 'junction', 'clinic', 'school', 'market', 'bus'];
  const services = kinds.slice(2);
  const targets = ['any', ...services];
  const ok = (b, msg) => {
    if (!b) throw Error(msg);
  };
  const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  const clean = (s, n) =>
    typeof s === 'string' &&
    s.trim().length &&
    s.length <= n &&
    !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s);
  function validate(m) {
    ok(m && clean(m.name, 50) && clean(m.unit, 24), 'Give the district a name and cost unit.');
    ok(['river', 'plain'].includes(m.terrain), 'Unknown map style.');
    ok(Array.isArray(m.nodes) && m.nodes.length <= 48, 'A district supports up to 48 locations.');
    let homes = 0;
    m.nodes.forEach((p, i) => {
      ok(
        p && kinds.includes(p.kind) && clean(p.label, 38) && int(p.x, 36, 924) && int(p.y, 40, 620),
        'Check position and label for location ' + (i + 1) + '.',
      );
      ok(
        p.kind === 'home' ? int(p.n, 1, 100000) : p.n === 0,
        'Use 1–100,000 people per home area and zero elsewhere.',
      );
      if (p.kind === 'home') homes++;
    });
    ok(homes <= 26, 'A district supports up to 26 residential areas.');
    ok(Array.isArray(m.roads) && m.roads.length <= 100, 'Use up to 100 paths.');
    const keys = new Set();
    let count = 0;
    m.roads.forEach((r, i) => {
      ok(
        r &&
          int(r.a, 0, m.nodes.length - 1) &&
          int(r.b, 0, m.nodes.length - 1) &&
          r.a !== r.b &&
          int(r.min, 1, 30) &&
          int(r.cost, 0, 100) &&
          clean(r.label, 48),
        'Check endpoints, time and cost for path ' + (i + 1) + '.',
      );
      const key = Math.min(r.a, r.b) + '-' + Math.max(r.a, r.b);
      ok(!keys.has(key), 'These two locations are already connected.');
      keys.add(key);
      if (r.cost) count++;
    });
    ok(count <= 24, 'At most 24 paths can require repairs. Set a cost to zero for an open path.');
    ok(
      int(m.budget, 0, 2400) && int(m.limit, 1, 30) && targets.includes(m.target),
      'Invalid budget, time or service.',
    );
    ok(int(m.closed, -1, m.roads.length - 1), 'Choose a valid path to close.');
    ok(
      m.picks === null ||
        (Array.isArray(m.picks) &&
          m.picks.every((i) => int(i, 0, m.roads.length - 1) && m.roads[i].cost && m.closed !== i) &&
          new Set(m.picks).size === m.picks.length),
      'Invalid manual repair selection.',
    );
    return m;
  }
  function graph(m) {
    const homes = [],
      dest = [],
      fix = [],
      adj = m.nodes.map(() => []),
      bits = [];
    m.nodes.forEach((p, i) => {
      if (p.kind === 'home') homes.push(i);
      if (services.includes(p.kind) && (m.target === 'any' || p.kind === m.target)) dest.push(i);
    });
    m.roads.forEach((r, i) => {
      bits[i] = r.cost ? 1 << fix.length : 0;
      if (r.cost) fix.push(i);
      if (i === m.closed) return;
      adj[r.a].push({ to: r.b, road: i, bit: bits[i], time: r.min });
      adj[r.b].push({ to: r.a, road: i, bit: bits[i], time: r.min });
    });
    return { homes, dest, fix, adj, bits };
  }
  function routes(m, picks = [], extra = -1) {
    const { adj, homes, dest } = graph(m),
      chosen = new Set(picks),
      dist = adj.map(() => Infinity),
      next = [],
      used = [],
      end = [];
    for (const d of dest) {
      dist[d] = 0;
      end[d] = d;
    }
    for (let step = 0; step < adj.length; step++) {
      let v = -1;
      for (let i = 0; i < adj.length; i++)
        if (!used[i] && isFinite(dist[i]) && (v < 0 || dist[i] < dist[v])) v = i;
      if (v < 0) break;
      used[v] = true;
      for (const e of adj[v]) {
        if ((e.bit && !chosen.has(e.road)) || e.road === extra) continue;
        const t = dist[v] + e.time;
        if (t < dist[e.to]) {
          dist[e.to] = t;
          next[e.to] = { node: v, road: e.road };
          end[e.to] = end[v];
        }
      }
    }
    let reached = 0,
      total = 0;
    const active = new Set();
    const rows = homes.map((id) => {
      const roads = [],
        nodes = [id];
      let i = id;
      while (next[i]) {
        roads.push(next[i].road);
        i = next[i].node;
        nodes.push(i);
      }
      const within = dist[id] <= m.limit,
        n = m.nodes[id].n;
      total += n;
      if (within) {
        reached += n;
        roads.forEach((j) => active.add(j));
      }
      return { id, n, dest: end[id], within, time: dist[id], roads, nodes };
    });
    return { rows, reached, total, active };
  }
  // Traverse in increasing time. A previously accepted label that needs a subset
  // of the repairs dominates a new label at the same vertex.
  function paths(m, g) {
    const labels = g.adj.map(() => []),
      queue = Array.from({ length: m.limit + 1 }, () => []);
    for (const d of g.dest) queue[0].push([d, 0]);
    let work = 0;
    for (let t = 0; t <= m.limit; t++) {
      for (const [v, mask] of queue[t]) {
        const known = labels[v];
        if (known.some((k) => (k & mask) === k)) continue;
        if (known.length >= 1500 || ++work > 45000)
          throw Error('Too many route alternatives. Shorten the time limit or simplify the network.');
        known.push(mask);
        for (const e of g.adj[v]) if (t + e.time <= m.limit) queue[t + e.time].push([e.to, mask | e.bit]);
      }
    }
    const needs = new Map();
    g.homes.forEach((id, k) => {
      for (const mask of labels[id]) needs.set(mask, (needs.get(mask) || 0) | (1 << k));
    });
    return [...needs];
  }
  function sums(a) {
    const arr = new Uint32Array(1 << a.length);
    for (let i = 1; i < arr.length; i++) arr[i] = arr[i & (i - 1)] + a[31 - Math.clz32(i & -i)];
    return arr;
  }
  // Subset OR transform, split into 17-bit pages to avoid allocating 2^24 cells.
  // For each selected repair set S, accumulate every home with a path requiring
  // a subset of S. Precomputed half sums turn bitsets into costs and headcounts.
  function solve(m, progress = () => {}) {
    validate(m);
    const g = graph(m),
      f = g.fix,
      weights = g.homes.map((i) => m.nodes[i].n),
      costs = f.map((i) => m.roads[i].cost);
    const needs = paths(m, g),
      k = Math.min(17, f.length),
      lo = 1 << k,
      hi = 1 << (f.length - k);
    const low = sums(costs.slice(0, k)),
      high = sums(costs.slice(k)),
      w1 = sums(weights.slice(0, 13)),
      w2 = sums(weights.slice(13));
    const max = costs.reduce((a, b) => a + b, 0),
      scores = new Int32Array(max + 1).fill(-1),
      winners = new Uint32Array(max + 1);
    const coverage = new Uint32Array(lo);
    for (let page = 0; page < hi; page++) {
      coverage.fill(0);
      for (const [req, people] of needs)
        if (((req >>> k) & page) === req >>> k) coverage[req & (lo - 1)] |= people;
      for (let b = 1; b < lo; b *= 2) {
        for (let start = b; start < lo; start += b * 2) {
          for (let i = start; i < start + b; i++) coverage[i] |= coverage[i - b];
        }
      }
      for (let i = 0; i < lo; i++) {
        const group = coverage[i],
          score = w1[group & 8191] + w2[group >>> 13],
          cost = low[i] + high[page];
        if (score > scores[cost]) {
          scores[cost] = score;
          winners[cost] = page * lo + i;
        }
      }
      if ((page & 7) === 7) progress((page + 1) / hi);
    }
    const frontier = [];
    let best = -1;
    for (let cost = 0; cost <= max; cost++)
      if (scores[cost] > best) {
        best = scores[cost];
        frontier.push({ cost, score: best, picks: f.filter((_, j) => winners[cost] & (1 << j)) });
      }
    return { frontier, max, count: hi * lo, paths: needs.length };
  }
  function choose(result, budget) {
    return result.frontier.filter((p) => p.cost <= budget).at(-1);
  }
  function stress(m, picks) {
    const base = routes(m, picks);
    return [...base.active]
      .map((i) => ({ i, lost: base.reached - routes(m, picks, i).reached }))
      .sort((a, b) => b.lost - a.lost || a.i - b.i);
  }
  return { validate, kinds, services, targets, graph, paths, routes, solve, choose, stress };
})();
if (typeof module !== 'undefined') module.exports = Atlas;
