'use strict';
// Small positive-weight graphs. See Duan et al. (STOC 2025), algorithms 1–3.
// https://arxiv.org/abs/2504.17033
const Pathfinder = ((atlas) => {
  function network(m, picks) {
    const selected = new Set(picks);
    return atlas.graph(m).adj.map((edges) => edges.filter((e) => !e.bit || selected.has(e.road)));
  }

  // The reference search selects a single minimum at a time.
  function dijkstra(adj, start, skip = -1, record = false) {
    const dist = adj.map(() => Infinity),
      hops = dist.slice(),
      prev = [],
      road = [];
    const used = new Set(),
      frames = [];
    let scans = 0;
    dist[start] = hops[start] = 0;
    while (true) {
      let u = -1;
      for (let v = 0; v < adj.length; v++) {
        if (used.has(v) || !isFinite(dist[v])) continue;
        if (u < 0 || dist[v] < dist[u] || (dist[v] === dist[u] && hops[v] < hops[u])) u = v;
      }
      if (u < 0) break;
      used.add(u);
      for (const e of adj[u]) {
        if (e.road === skip) continue;
        scans++;
        const v = e.to,
          value = dist[u] + e.time,
          count = hops[u] + 1;
        if (
          value < dist[v] ||
          (value === dist[v] && (count < hops[v] || (count === hops[v] && u < prev[v])))
        ) {
          dist[v] = value;
          hops[v] = count;
          prev[v] = u;
          road[v] = e.road;
        }
      }
      if (record)
        frames.push({ phase: 'Settle', active: [u], dist: dist.slice(), road: road.slice(), scans });
    }
    return { dist, hops, prev, road, frames, scans };
  }

  function bmssp(adj, start) {
    const size = adj.length,
      radix = size + 1,
      scale = radix * radix;
    // Integer minutes, hop count and vertex index fit in a single ordered key.
    // Positive edge times ensure an improving path is simple. The parent breaks
    // ties between equal keys at the same destination.
    const k = Math.max(2, Math.floor(Math.cbrt(Math.log2(size)))),
      t = Math.max(1, Math.floor(Math.log2(size) ** (2 / 3)));
    const keys = adj.map(() => Infinity),
      prev = [],
      road = [],
      frames = [];
    const minutes = () => keys.map((x) => Math.floor(x / scale));
    let scans = 0,
      calls = 0,
      pulls = 0,
      pivots = 0;
    keys[start] = start;
    const extend = (u, e) => keys[u] + e.time * scale + radix + e.to - u;
    function trace(phase, vertices, level) {
      frames.push({ phase, active: [...vertices], dist: minutes(), road: road.slice(), scans, level });
    }
    // Equality for the same parent is intentional. Enclosing searches need to
    // reuse edges already relaxed by a smaller search.
    function scan(u, ceiling, accept) {
      for (const e of adj[u]) {
        scans++;
        const v = e.to,
          value = extend(u, e);
        if (value >= ceiling || value > keys[v] || (value === keys[v] && u > prev[v])) continue;
        keys[v] = value;
        prev[v] = u;
        road[v] = e.road;
        accept(v, value);
      }
    }
    function local(bound, source) {
      const done = new Set([source]),
        queue = new Set([source]);
      while (queue.size && done.size <= k) {
        let u;
        for (const v of queue) if (u === undefined || keys[v] < keys[u]) u = v;
        queue.delete(u);
        done.add(u);
        scan(u, bound, (v) => queue.add(v));
        trace('Local search', [u], 0);
      }
      if (done.size <= k) return { cut: bound, done };
      const cut = Math.max(...Array.from(done, (v) => keys[v]));
      for (const v of done) if (keys[v] >= cut) done.delete(v);
      return { cut, done };
    }
    function findPivots(sources, bound, level) {
      let wave = sources;
      const seen = new Set(sources);
      for (let round = 0; round < k && wave.size; round++) {
        const next = new Set();
        for (const u of wave)
          scan(u, Infinity, (v, value) => {
            if (value < bound) {
              seen.add(v);
              next.add(v);
            }
          });
        trace('Explore', wave, level);
        if (seen.size > k * sources.size) return { roots: sources, seen };
        wave = next;
      }
      const parent = new Map(),
        counts = new Map();
      for (const v of seen) {
        const u = prev[v];
        if (
          seen.has(u) &&
          adj[u].some((e) => e.road === road[v] && e.to === v && extend(u, e) === keys[v])
        )
          parent.set(v, u);
      }
      for (let u of seen) {
        while (parent.has(u)) u = parent.get(u);
        counts.set(u, (counts.get(u) || 0) + 1);
      }
      return { roots: [...sources].filter((u) => counts.get(u) >= k), seen };
    }
    function visit(level, bound, sources) {
      if (++calls > 4096) throw Error('Search exceeded the district work limit.');
      if (!level) return local(bound, sources.values().next().value);
      const { roots, seen } = findPivots(sources, bound, level);
      // At most 48 entries. Retain independent priority snapshots for each
      // recursion level and sort this tiny frontier when pulling a batch.
      const pending = new Map(),
        done = new Set();
      const offer = (v, value) => {
        if (value < (pending.get(v) ?? Infinity)) pending.set(v, value);
      };
      for (const v of roots) offer(v, keys[v]);
      pivots += pending.size;
      let cut = Math.min(bound, ...pending.values());
      const width = 2 ** ((level - 1) * t);
      while (pending.size && done.size < k * 2 ** (level * t)) {
        const sorted = [...pending].sort((a, b) => a[1] - b[1]);
        const split = sorted[width]?.[1] ?? bound;
        const batch = new Set(sorted.slice(0, width).map(([v]) => v));
        for (const v of batch) pending.delete(v);
        pulls++;
        trace('Pull batch', batch, level);
        const child = visit(level - 1, split, batch);
        cut = child.cut;
        const earlier = new Map();
        for (const u of child.done) {
          done.add(u);
          scan(u, Infinity, (v, value) => {
            if (value >= split && value < bound) offer(v, value);
            else if (value >= cut && value < split) earlier.set(v, value);
          });
        }
        for (const v of batch) if (keys[v] >= cut && keys[v] < split) earlier.set(v, keys[v]);
        for (const [v, value] of earlier) offer(v, value);
        trace('Merge', child.done, level);
      }
      cut = Math.min(cut, bound);
      for (const v of seen) if (keys[v] < cut) done.add(v);
      return { cut, done };
    }
    visit(Math.ceil(Math.log2(size) / t), Infinity, new Set([start]));
    const hops = keys.map((x) => (isFinite(x) ? Math.floor((x % scale) / radix) : Infinity));
    return { dist: minutes(), hops, prev, road, frames, scans, calls, pulls, pivots };
  }
  function path(search, dest) {
    if (!isFinite(search.dist[dest])) return null;
    const nodes = [dest],
      roads = [];
    for (let v = dest; search.prev[v] !== undefined; v = search.prev[v]) {
      roads.push(search.road[v]);
      nodes.push(search.prev[v]);
      if (nodes.length > search.dist.length) throw Error('Route contains a cycle.');
    }
    return { dest, time: search.dist[dest], nodes: nodes.reverse(), roads: roads.reverse() };
  }
  function rank(search, ids) {
    return ids
      .slice()
      .sort((a, b) => search.dist[a] - search.dist[b] || search.hops[a] - search.hops[b] || a - b);
  }
  function candidates(m, start, target) {
    if (typeof target === 'number') return m.nodes[target] ? [target] : [];
    return m.nodes.flatMap((p, id) =>
      id !== start && atlas.services.includes(p.kind) && (target === 'any' || target === p.kind)
        ? [id]
        : [],
    );
  }
  // Every distinct simple path omits at least one leg of the chosen path.
  function diversions(adj, start, best) {
    let second = null;
    const delays = best.roads.map((i) => {
      const other = path(dijkstra(adj, start, i), best.dest);
      if (
        other &&
        (!second ||
          other.time < second.time ||
          (other.time === second.time && other.roads.length < second.roads.length))
      )
        second = other;
      return other ? other.time - best.time : Infinity;
    });
    return { second, delays };
  }
  // One unit of repair cost dominates the longest possible simple journey.
  function reconnect(m, picks, start, ids) {
    const selected = new Set(picks);
    const factor = m.nodes.length * 30 + 1;
    const adj = atlas.graph(m).adj.map((edges) =>
      edges.map((e) => ({
        ...e,
        time: e.time + (selected.has(e.road) ? 0 : m.roads[e.road].cost * factor),
      })),
    );
    const search = dijkstra(adj, start);
    const proposal = path(search, rank(search, ids)[0]);
    if (!proposal) return null;
    proposal.cost = Math.floor(proposal.time / factor);
    proposal.time %= factor;
    proposal.repairs = proposal.roads.filter((i) => m.roads[i].cost && !selected.has(i));
    return proposal;
  }
  function check(result, reference, adj, start) {
    return result.dist.every((d, i) => {
      if (d !== reference.dist[i] || result.hops[i] !== reference.hops[i]) return false;
      if (i === start || !isFinite(d)) return true;
      const u = result.prev[i];
      return adj[u]?.some(
        (e) => e.to === i && e.road === result.road[i] && result.dist[u] + e.time === d,
      );
    });
  }
  function plan(m, picks, start, target, algorithm = 'bmssp') {
    if (!m.nodes[start]) return null;
    const adj = network(m, picks),
      ids = candidates(m, start, target);
    const classic = dijkstra(adj, start, -1, true);
    let bounded = null;
    try {
      const result = bmssp(adj, start);
      if (check(result, classic, adj, start)) bounded = result;
    } catch (error) {
      console.warn(error.message);
    }
    const search = algorithm === 'bmssp' && bounded ? bounded : classic;
    const order = rank(search, ids),
      best = path(search, order[0]);
    const { second, delays } = best ? diversions(adj, start, best) : { second: null, delays: [] };
    const proposal = !best && ids.length ? reconnect(m, picks, start, ids) : null;
    return { search, classic, bounded, order, best, second, delays, proposal };
  }
  return { network, bmssp, dijkstra, plan, path, rank, candidates, check };
})(typeof module !== 'undefined' ? require('./engine') : Atlas);
if (typeof module !== 'undefined') module.exports = Pathfinder;
