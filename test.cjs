const test = require('node:test'),
  assert = require('node:assert/strict'),
  A = require('./engine'),
  { district, emptyDistrict } = require('./district');
test('reference district and full set count', () => {
  const m = district(),
    r = A.solve(m);
  assert.equal(r.count, 2 ** 24);
  assert.equal(A.routes(m).reached, 854);
  const w = A.choose(r, 12);
  assert.equal(w.score, 2573);
  assert.equal(w.cost, 12);
  assert.equal(r.frontier.at(-1).score, 3220);
  for (const p of r.frontier) {
    const v = A.routes(m, p.picks);
    assert.equal(p.score, v.reached);
    assert.equal(
      p.picks.reduce((a, i) => a + m.roads[i].cost, 0),
      p.cost,
    );
  }
});
test('complementary projects and a closed connector', () => {
  const m = emptyDistrict();
  m.nodes = ['home', 'junction', 'bus'].map((kind, i) => ({
    x: 100 + i * 80,
    y: 100,
    kind,
    n: i ? 0 : 99,
    label: kind,
  }));
  m.roads = [
    { a: 0, b: 1, min: 3, cost: 4, label: 'Ramp' },
    { a: 1, b: 2, min: 2, cost: 2, label: 'Path' },
  ];
  m.limit = 5;
  assert.deepEqual(A.solve(m).frontier, [
    { score: 0, cost: 0, picks: [] },
    { score: 99, cost: 6, picks: [0, 1] },
  ]);
  assert.equal(A.routes(m, [0]).reached, 0);
  assert.equal(A.routes(m, [1]).reached, 0);
  assert.equal(A.stress(m, [0, 1])[1].lost, 99);
  m.closed = 0;
  assert.equal(A.solve(m).frontier.length, 1);
  m.closed = -1;
  m.limit = 4;
  assert.equal(A.solve(m).frontier.length, 1);
});
test('empty district, invalid endpoints, duplicate paths and unsafe costs', () => {
  assert.equal(A.solve(emptyDistrict()).frontier[0].score, 0);
  for (const change of [
    (m) => (m.roads[0].b = 59),
    (m) => m.roads.push(m.roads[0]),
    (m) => (m.roads[3].cost = -4),
    (m) => (m.budget = Infinity),
    (m) => (m.nodes[0].x = NaN),
    (m) => (m.nodes[0].n = 0),
    (m) => (m.picks = [99]),
  ]) {
    const m = district();
    change(m);
    assert.throws(() => A.validate(m));
  }
});
// Independent Floyd–Warshall oracle. No path or optimization code from the app.
function brute(m) {
  const f = m.roads.map((r, i) => (r.cost ? i : -1)).filter((i) => i >= 0),
    n = m.nodes.length;
  const scores = [];
  for (let s = 0; s < 2 ** f.length; s++) {
    const matrix = m.nodes.map((_, a) => m.nodes.map((_, b) => (a === b ? 0 : Infinity)));
    let cost = 0;
    for (let i = 0; i < m.roads.length; i++) {
      const { a, b, min, cost: c } = m.roads[i];
      if (i === m.closed || (c && !(s & (1 << f.indexOf(i))))) continue;
      matrix[a][b] = matrix[b][a] = min;
      cost += c;
    }
    for (let k = 0; k < n; k++)
      for (let a = 0; a < n; a++)
        for (let b = 0; b < n; b++) matrix[a][b] = Math.min(matrix[a][b], matrix[a][k] + matrix[k][b]);
    let score = 0;
    for (let i = 0; i < n; i++)
      if (
        m.nodes[i].kind === 'home' &&
        m.nodes.some(
          (d, j) =>
            !['home', 'junction'].includes(d.kind) &&
            (m.target === 'any' || m.target === d.kind) &&
            matrix[i][j] <= m.limit,
        )
      )
        score += m.nodes[i].n;
    scores[cost] = Math.max(scores[cost] || 0, score);
  }
  return scores;
}
test('60 seeded networks match independent exhaustive all-pairs solver for every budget', () => {
  let seed = 515;
  const rng = (n) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 2 ** 32);
  };
  for (let t = 0; t < 60; t++) {
    const m = emptyDistrict();
    m.target = ['any', 'bus', 'school'][rng(3)];
    m.limit = 2 + rng(15);
    for (let i = 0; i < 8; i++)
      m.nodes.push({
        x: 100 + i * 55,
        y: 160,
        n: i < 5 ? 1 + rng(80) : 0,
        label: 'n' + i,
        kind: i < 5 ? 'home' : i === 5 ? 'junction' : i === 6 ? 'bus' : 'school',
      });
    for (let i = 0; i < 8; i++)
      for (let j = i + 1; j < 8 && m.roads.length < 11; j++)
        if (j === i + 1 || rng(5) === 1)
          m.roads.push({ a: i, b: j, min: 1 + rng(6), cost: rng(3) ? rng(6) : 0, label: 'r' });
    if (t % 3 === 0) m.closed = rng(m.roads.length);
    const scores = brute(m),
      r = A.solve(m);
    let high = 0;
    for (let b = 0; b <= r.max; b++) {
      high = Math.max(high, scores[b] || 0);
      assert.equal(A.choose(r, b).score, high);
    }
  }
});
test('26 residential areas and bits across both halves', () => {
  const m = emptyDistrict();
  m.nodes = Array.from({ length: 27 }, (_, i) => ({
    x: 70 + 25 * i,
    y: 250,
    kind: i === 0 ? 'bus' : 'home',
    n: i === 0 ? 0 : i,
    label: 'x',
  }));
  for (let i = 1; i <= 26; i++) m.roads.push({ a: 0, b: i, cost: i <= 24 ? 1 : 0, min: 1, label: 'p' });
  const r = A.solve(m);
  assert.equal(A.choose(r, 1).score, 26 + 25 + 24);
  assert.equal(A.choose(r, 24).score, 351);
});

const R = require('./routes');
test('BMSSP and Dijkstra agree with Floyd–Warshall from every origin on 240 graphs', () => {
  let seed = 9524125;
  const random = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 2 ** 32);
  };
  for (let trial = 0; trial < 240; trial++) {
    const n = 1 + (trial % 48);
    const adj = Array.from({ length: n }, () => []);
    const dist = adj.map((_, i) => adj.map((_, j) => (i === j ? 0 : Infinity)));
    let road = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j || (trial % 2 && j < i)) continue;
        if (j !== i + 1 && random(n + 3) > trial % 9) continue;
        if (trial % 4 === 0 && random(4) === 0) continue;
        const time = 1 + random(trial % 5 === 0 ? 1 : trial % 3 === 0 ? 30 : 4);
        adj[i].push({ to: j, time, road });
        dist[i][j] = time;
        if (trial % 2) {
          adj[j].push({ to: i, time, road });
          dist[j][i] = time;
        }
        road++;
      }
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) dist[i][j] = Math.min(dist[i][j], dist[i][k] + dist[k][j]);
    for (let i = 0; i < n; i++) {
      const classic = R.dijkstra(adj, i),
        search = R.bmssp(adj, i);
      assert.deepEqual(classic.dist, dist[i]);
      assert.deepEqual(search.dist, dist[i], `Graph ${trial} start ${i}`);
      assert(R.check(search, classic, adj, i));
      assert.deepEqual(search.frames.at(-1).dist, dist[i]);
      assert.deepEqual(search.prev, classic.prev);
    }
  }
});
test('nearest place, timed detour, closure and repair proposal', () => {
  const m = district(),
    picks = A.choose(A.solve(m), 12).picks;
  const west = R.plan(m, picks, 14, 'any');
  assert.ok(west.bounded.pulls && west.bounded.pivots);
  assert.deepEqual(west.best.nodes, [14, 15, 16]);
  assert.equal(west.best.time, 5);
  assert.equal(west.second.time, 11);
  assert.equal(R.plan(m, [], 14, 'any').best.time, 8);
  assert.equal(R.plan(m, picks, 14, 'clinic').best.time, 6);
  assert.equal(R.plan(m, picks, 14, 14).best.time, 0);
  assert.equal(R.plan(m, picks, 8, 'clinic').best, null);
  assert.equal(R.plan(emptyDistrict(), [], 0, 'any'), null);
  const east = R.plan(m, [], 5, 'any');
  assert.equal(east.best, null);
  assert.equal(east.proposal.cost, 2);
  assert.deepEqual(east.proposal.repairs, [10]);
  assert.equal(R.plan(m, picks, 5, 'any').best.time, 6);
  m.closed = 10;
  assert.equal(R.plan(m, picks, 5, 'any').best, null);
  assert(!R.plan(m, picks, 5, 'any').proposal.repairs.includes(10));
  m.closed = west.best.roads[0];
  assert.deepEqual(west.delays, [8, 6]);
  assert.equal(R.plan(m, picks, 14, 16).best.time, 13);
  assert.equal(R.plan(m, picks, 14, 'any').best.time, 8);
});
