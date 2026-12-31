'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const fmt = (n) => n.toLocaleString('en-US');
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const icons = {
  undo: 'M4 11h10a6 6 0 0 1 0 12h-4M4 11l6-6M4 11l6 6',
  redo: 'M20 11H10a6 6 0 0 0 0 12h4M20 11l-6-6M20 11l-6 6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .3-1 2m0 3h.01',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  plus: 'M4 12h16m-8-8v16',
  minus: 'M4 12h16',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  pencil: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  table: 'M3 4h18v16H3ZM3 10h18m-18 5h18M10 10v10',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15',
  check: 'M4 13l5 5L20 6',
  close: 'M5 5l14 14M19 5 5 19',
  pin: 'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13zM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  down: 'M6 9l6 6 6-6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 3',
  chart: 'M3 20h18M5 16v-5m7 5V7m7 9V3',
  folder: 'M2 5h7l3 3h10v12H2z',
  path: 'M8 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M22 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 18h9a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9',
  spark: 'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  printer: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h.2',
};
const ic = (n) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[n]}"/></svg>`;
const btn = (a, s, i = '', c = '') =>
  `<button type="button" class="${c}" data-do="${a}">${i ? ic(i) : ''}${s}</button>`;
const option = (v, s, sel = false) => `<option value="${v}" ${sel ? 'selected' : ''}>${esc(s)}</option>`;
const types = {
  junction: 'Junction',
  home: 'Residential area',
  market: 'Market',
  bus: 'Bus stop',
  school: 'School',
  clinic: 'Clinic',
  any: 'Any service',
};
const dlg = $('dialog'),
  key = 'kerbatlas-v1';
let model = district(),
  page = location.hash === '#routes' ? 'routes' : 'plan',
  before = false,
  focus = null,
  edit = 'select',
  first = null,
  zoom = 1,
  optimal = null,
  worker,
  historyList = [],
  future = [],
  state,
  saving = true,
  toastTimer,
  background,
  reason = '';
try {
  const raw = localStorage.getItem(key);
  if (raw) model = Atlas.validate(JSON.parse(raw));
} catch {
  saving = false;
}
const money = (n) =>
  model.unit === '₹10,000' ? '₹' + (n * 10000).toLocaleString('en-IN') : fmt(n) + ' × ' + esc(model.unit);
const time = (t) => (isFinite(t) ? t + ' min' : 'No route');
function notice(s) {
  const el = $('#toast');
  el.textContent = s;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3700);
}
function save() {
  if (saving)
    try {
      localStorage.setItem(key, JSON.stringify(model));
    } catch {
      saving = false;
    }
  $('#saved').textContent = saving ? 'Saved in this browser' : 'Session only · Export to keep a copy';
}
function push() {
  historyList.push(structuredClone(model));
  if (historyList.length > 55) historyList.shift();
  future = [];
}
function commit(fn, solve = true, keep = false) {
  const copy = structuredClone(model);
  fn(copy);
  Atlas.validate(copy);
  push();
  model = copy;
  first = null;
  if (!keep) focus = null;
  before = false;
  if (solve) recalculate();
  else render();
}
function recalculate() {
  scale = null;
  worker?.terminate();
  optimal = null;
  reason = '';
  render();
  const fail = (s) => {
    reason = s;
    render();
  };
  const done = (result) => {
    optimal = result;
    render();
  };
  try {
    worker = new Worker('worker.js');
    const run = worker;
    worker.onmessage = (e) => {
      if (worker !== run) return;
      if (e.data.progress) {
        const progress = $('#task');
        if (progress)
          progress.textContent = 'Comparing plans · ' + Math.round(e.data.progress * 100) + '%';
        return;
      }
      worker.terminate();
      worker = null;
      if (e.data.error) fail(e.data.error);
      else done(e.data.result);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      if (worker === run) fallback();
    };
    worker.postMessage(model);
  } catch {
    fallback();
  }
  function fallback() {
    worker?.terminate();
    worker = null;
    try {
      done(Atlas.solve(model));
    } catch (e) {
      fail(e.message);
    }
  }
}
function compute() {
  const base = Atlas.routes(model),
    best = optimal ? Atlas.choose(optimal, model.budget) : null;
  const picks = model.picks ?? best?.picks ?? [],
    cost = picks.reduce((s, i) => s + model.roads[i].cost, 0);
  const after = Atlas.routes(model, picks),
    view = before ? base : after;
  return { base, best, picks, cost, after, view };
}
function render() {
  Trips.stop();
  const routing = page === 'routes';
  if (routing !== (location.hash === '#routes')) {
    history.replaceState(null, '', location.pathname + location.search + (routing ? '#routes' : ''));
  }
  state = compute();
  $('[data-do=export]').disabled = !optimal && model.picks === null;
  const m = model,
    { base, after, view, picks, cost, best } = state;
  const change = after.reached - base.reached,
    pct = (n) => (view.total ? Math.round((100 * n) / view.total) : 0);
  const custom = m.picks !== null;
  save();
  $('#undo').disabled = !historyList.length;
  $('#redo').disabled = !future.length;
  $('#place').innerHTML = ic('folder') + '<span>' + esc(m.name) + '</span>' + ic('down');
  $$('.tabset button,.switch button').forEach((b) =>
    b.setAttribute('aria-pressed', String([page, before ? 'before' : 'after'].includes(b.dataset.do))),
  );
  $('#tools').hidden = page === 'table';
  $('#mapPane').hidden = page === 'table';
  $('#table').hidden = page !== 'table';
  $('#editor').hidden = page !== 'edit';
  $('#controls').hidden = page === 'edit';
  $('#stats').hidden = $('#projects').hidden = $('#controls .two').hidden = routing;
  $('#routePanel').hidden = $('#routeLegs').hidden = $('#replay').hidden = !routing;
  $('.rail').classList.toggle('routing', routing);
  $('h1').textContent = routing ? 'Find a route' : 'Step-free access';
  const warnings = [];
  if (m.closed >= 0)
    warnings.push(
      'Closed for this scenario · ' + esc(m.roads[m.closed].label) + ' ' + btn('reopen', 'Reopen'),
    );
  if (cost > m.budget)
    warnings.push('Manual selection exceeds the budget by ' + money(cost - m.budget) + '.');
  if (reason) warnings.push(esc(reason));
  $('#warn').hidden = !warnings.length;
  $('#warn').innerHTML = warnings.join('<br>');
  $('#mapstatus').textContent = m.terrain === 'river' ? 'Sample district' : 'Custom district';
  $('#stats').innerHTML =
    `<div class="line"><b>Residents in reach</b><span class="badge">${before ? 'Before' : custom ? 'Manual' : best ? 'Optimized' : 'Model'}</span></div>
 <div class="big">${fmt(view.reached)}<small> / ${fmt(view.total)}</small><span>${pct(view.reached)}%</span></div>
 <div class="track"><div style="width:${pct(view.reached)}%"></div><i style="width:${pct(base.reached)}%"></i></div>
 <div class="gain">${before ? 'Current access · ' + m.limit + ' min limit' : custom || best ? '<b>+' + fmt(change) + '</b> people with a step-free route' : 'Calculating the repair plan…'}</div>`;
  const allCost = m.roads.reduce((s, r) => s + r.cost, 0);
  const full = optimal?.frontier.at(-1).cost;
  // Keep the scale fixed through a drag, even when starting above the last gain.
  if (optimal && scale === null) scale = Math.max(m.budget, full || allCost);
  const ceiling = Math.max(fullRange ? allCost : (scale ?? allCost), m.budget);
  const rangeMode = $('[data-do=rangeMode]');
  rangeMode.hidden = !full || full >= allCost;
  rangeMode.textContent = fullRange
    ? m.budget > full
      ? 'Return to ' + full + ' units'
      : 'Focus on gains'
    : 'Full range · ' + allCost;
  $('#budget').max = Math.max(1, ceiling);
  $('#budget').disabled = !ceiling;
  $('[data-do=lessBudget]').disabled = !m.budget;
  $('[data-do=moreBudget]').disabled = m.budget >= ceiling;
  $('#budget').value = m.budget;
  $('#budget').style.setProperty('--percent', (100 * m.budget) / Number($('#budget').max) + '%');
  $('#budget').setAttribute('aria-valuetext', String(m.budget) + ' units of ' + m.unit);
  $('#unit').textContent = m.budget + ' units · ' + m.unit + ' each';
  $('#money').innerHTML = money(m.budget);
  $('#spent').textContent = cost + ' used';
  const next = optimal?.frontier.find((p) => p.cost > m.budget);
  $('#budgetHint').textContent =
    (!allCost
      ? 'No repairs to fund.'
      : !optimal
        ? 'Budget in planning units.'
        : next
          ? `Next gain at ${next.cost} units · +${fmt(next.score - best.score)} people`
          : `Best reach starts at ${full} units.`) +
    (custom ? ' Changing the budget returns to the best plan. Undo restores your selection.' : '');
  $('#limit').value = m.limit;
  $('#target').value = m.target;
  $('#editor').innerHTML =
    `<div class="line"><h2>Street editor</h2>${btn('settings', 'District', 'pencil')}</div>
 <p>${edit === 'select' ? 'Choose a place or path on the map, or use the lists below.' : edit === 'add' ? 'Tap the map where the new place belongs.' : edit === 'move' ? 'Choose a new spot on the map.' : first === null ? 'Select the first endpoint.' : 'Now select another location to connect it.'}</p>
 <div class="row">${btn('add', 'Add place', 'plus', edit === 'add' ? 'primary' : 'outline')}${btn('connect', 'Connect', 'path', edit === 'connect' ? 'primary' : 'outline')}</div>
 ${btn('directory', 'Places & paths', 'table', 'wide outline')}
 ${edit !== 'select' ? btn('cancelEdit', 'Cancel action', 'close', 'wide') : ''}`;
  if (routing) {
    Trips.build();
    draw();
    return;
  }
  const loss = Atlas.stress(m, picks);
  $('#projects').innerHTML =
    `<div class="line"><h2>Repair list <small>${picks.length}</small></h2>${btn('all', 'All repairs', '', 'link')}</div>
 <div class="picks">${picks.map((i, j) => `<button type="button" class="pick" data-r="${i}"><i>${j + 1}</i><span>${esc(m.roads[i].label)}</span><small>${m.roads[i].cost} u</small></button>`).join('') || '<p>' + (!optimal && !reason ? 'Finding combinations…' : !m.nodes.length ? 'Add a residential area and a service.' : !Atlas.graph(m).dest.length ? 'Add a matching service or select a different destination.' : custom ? 'Select paths to create your plan.' : 'No additional homes can be connected within these limits.') + '</p>'}</div>
 ${custom ? btn('optimize', best ? 'Use best plan · ' + fmt(best.score) + ' people' : 'Optimize', 'spark', 'wide primary') : btn('manual', 'Choose repairs manually', 'pencil', 'wide outline')}
 <div id="task">${optimal ? (optimal.count === 1 ? '1 combination checked' : fmt(optimal.count) + ' combinations checked') : reason ? 'Solver paused' : 'Comparing plans…'}</div>`;
  draw();
  $('#below').innerHTML =
    `<section class="sheet"><div class="line"><h2>${ic('chart')} Budget impact</h2><small>Best possible reach</small></div>${curve()}</section>
 <section class="sheet"><div class="line"><h2>${ic('path')} Closure test</h2>${btn('closures', 'Test any path', '', 'link')}</div>
 <p>Residents who would lose access if one path closed, with the same repairs funded.</p>
 ${
   loss
     .filter((x) => x.lost)
     .slice(0, 3)
     .map(
       (x) =>
         `<button class="risk" data-r="${x.i}"><span>${esc(m.roads[x.i].label)}</span><i><u style="width:${(100 * x.lost) / loss[0].lost}%"></u></i><b>−${fmt(x.lost)}</b></button>`,
     )
     .join('') || '<p>No single modeled path closure reduces the current headcount.</p>'
 }</section>`;
}
function curve() {
  if (!optimal) return '<p>Waiting for optimization.</p>';
  const { frontier: f } = optimal,
    h = f.at(-1).cost,
    max = Math.max(1, h),
    total = state.view.total || 1;
  const x = (c) => 10 + (410 * c) / max,
    y = (s) => 109 - (91 * s) / total;
  const d =
    f.map((p, i) => (i ? 'H' : 'M') + x(p.cost) + (i ? 'V' : ' ') + y(p.score)).join(' ') +
    (!h ? 'H420' : '');
  const next = f.find((p) => p.cost > model.budget);
  return `<svg viewBox="0 0 430 123" class="curve" aria-label="Best access at each budget"><path d="M10 18H420M10 63H420M10 109H420" stroke="#e0e6e2" stroke-dasharray="4 4"/><path d="${d} V109 H10Z" fill="#ccf0d8" opacity=".75"/><path d="${d}" fill="none" stroke="#057456" stroke-width="3"/>
 ${f.map((p) => `<circle data-budget="${p.cost}" r="${p === state.best ? 6 : 4}" cx="${x(p.cost)}" cy="${y(p.score)}" fill="${p === state.best ? '#0d413b' : 'white'}" stroke="#0b8565" stroke-width="2"><title>${p.cost} units · ${p.score} people</title></circle>`).join('')}</svg><div class="line"><small>0 units</small><small>${h} units for maximum reach</small></div>
 <p>${next ? 'Another ' + (next.cost - model.budget) + ' units could reach ' + fmt(next.score - state.best.score) + ' more people.' : 'No extra reach is possible at this time limit.'}</p>
 <label class="curveSelect">Compare plans<select id="compare">${f.map((p) => option(p.cost, p.cost + ' units · ' + fmt(p.score) + ' people', p === state.best)).join('')}</select></label>`;
}
function draw() {
  const { base, view, picks, after } = state,
    m = model;
  if (background !== m.terrain) {
    background = m.terrain;
    $('#terrain').innerHTML = KaMap.land(background);
  }
  $('#map').style.width = zoom * 100 + '%';
  $('#map').classList.toggle('adding', ['add', 'move'].includes(edit));
  if (page === 'routes') return Trips.draw();
  $('#roads').innerHTML = KaMap.draw(m, view, before ? [] : picks, {
    focus,
    edit: page === 'edit',
    first,
  });
  $('#legend').innerHTML =
    '<span><i class="sample path"></i>Route</span><span><i class="sample service"></i>Service</span><span><i class="sample fixed">✓</i>Funded</span><span><i class="sample gap">∕∕</i>Barrier</span><span><i class="sample out"></i>Outside limit</span>';
  if (page === 'table') $('#table').innerHTML = table();
  const zone = focus?.type === 'node',
    rid = focus?.type === 'road' ? focus.i : -1,
    n = zone ? m.nodes[focus.i] : null,
    r = m.roads[rid];
  let s =
    page === 'edit'
      ? 'Select a place or path to edit. Use Add place to grow the map.'
      : 'Select a home to trace its route, or a path to test a repair.';
  let actions = '';
  if (n) {
    const row = view.rows.find((p) => p.id === focus.i);
    s = `<strong>${esc(n.label)}</strong> · ${types[n.kind]}${row ? ' · ' + fmt(row.n) + ' residents<br>' + (isFinite(row.time) ? row.nodes.map((i) => esc(m.nodes[i].label)).join(' › ') + ' · ' + time(row.time) + (row.within ? '' : ' (over limit)') : 'No step-free connection') : ''}`;
    if (page === 'edit') actions = btn('changeNode', 'Edit', 'pencil') + btn('move', 'Move', 'pin');
    else actions = btn('routeHere', 'Find routes', 'path', 'outline');
  } else if (r) {
    s = `<strong>${esc(r.label)}</strong> · ${r.min} min · ${r.cost ? money(r.cost) : 'Open path'}<br>${esc(m.nodes[r.a].label)} to ${esc(m.nodes[r.b].label)}`;
    actions =
      page === 'edit'
        ? btn('changeRoad', 'Edit path', 'pencil')
        : (r.cost && rid !== m.closed
            ? btn('toggle', picks.includes(rid) ? 'Unfund' : 'Fund', null, 'primary')
            : '') + btn('closure', rid === m.closed ? 'Reopen' : 'Close path', null, 'outline');
  }
  $('#inspect').innerHTML =
    `<div>${s}</div><div class="row">${actions}${n || r ? btn('clear', 'Clear', '', 'link') : ''}</div>`;
}
function table() {
  const { base, after } = state;
  return `<table><thead><tr><th>Area</th><th>People</th><th>Before</th><th>After</th></tr></thead><tbody>${after.rows.map((r, i) => `<tr><td><button data-n="${r.id}">${esc(model.nodes[r.id].label)}</button></td><td>${fmt(r.n)}</td><td>${time(base.rows[i].time)}</td><td class="${r.within ? 'yes' : 'no'}">${time(r.time)}<small>${r.within ? 'In reach' : 'Outside'}</small></td></tr>`).join('')}</tbody></table><p>Shortest modeled travel time to a matching service. The limit is ${model.limit} minutes.</p>`;
}

function modal(label, body, onSubmit) {
  dlg.innerHTML = `<form><div class="line"><h2>${label}</h2><button type="button" aria-label="Close dialog" data-do="close">${ic('close')}</button></div>${body}<div class="invalid" role="alert"></div></form>`;
  dlg.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    if (!onSubmit) return;
    try {
      onSubmit(Object.fromEntries(new FormData(e.target)));
      dlg.close();
    } catch (err) {
      $('.invalid').textContent = err.message;
    }
  };
  if (!dlg.open) dlg.showModal();
}
const field = (label, name, v, max = 38) =>
  `<label>${label}<input required maxlength="${max}" name="${name}" value="${esc(v)}"></label>`;
const number = (label, name, v, min, max) =>
  `<label>${label}<input type="number" step="1" min="${min}" max="${max}" required name="${name}" value="${v}"></label>`;
const submit = (label) => `<button type="submit" class="wide primary">${label}</button>`;
function nodeForm(id, x, y) {
  const n = model.nodes[id] || { label: '', kind: 'home', n: 100, x, y };
  modal(
    id < 0 ? 'Add a place' : 'Edit place',
    `${field('Place name', 'label', n.label)}
 <label>Type<select name="kind" id="kind">${Atlas.kinds.map((t) => option(t, types[t], n.kind === t)).join('')}</select></label>
 <div id="people" ${n.kind === 'home' ? '' : 'hidden'}>${number('Residents represented', 'n', n.n || 100, 1, 100000)}</div>
 <div class="two">${number('Map X', 'x', n.x, 36, 924)}${number('Map Y', 'y', n.y, 40, 620)}</div>
 ${submit('Save place')}${id >= 0 ? btn('deleteNode', 'Remove place and paths', '', 'wide danger') : ''}`,
    (v) => {
      commit((m) => {
        const p = {
          label: v.label.trim(),
          n: v.kind === 'home' ? +v.n : 0,
          kind: v.kind,
          x: +v.x,
          y: +v.y,
        };
        if (id < 0) m.nodes.push(p);
        else m.nodes[id] = p;
      });
      edit = 'select';
      render();
    },
  );
  $('#kind').onchange = (e) => {
    $('#people').hidden = e.target.value !== 'home';
  };
}
function roadForm(id, a, b) {
  const r = model.roads[id] || { label: 'Path ' + (model.roads.length + 1), a, b, min: 3, cost: 0 };
  const select = (label, key) =>
    `<label>${label}<select name="${key}">${model.nodes.map((p, i) => option(i, p.label, r[key] === i)).join('')}</select></label>`;
  modal(
    id < 0 ? 'Connect places' : 'Edit path',
    `${field('Path or repair name', 'label', r.label, 48)}
 <div class="two">${select('From', 'a')}${select('To', 'b')}</div>
 <div class="two">${number('Travel minutes', 'min', r.min, 1, 30)}${number('Cost in units', 'cost', r.cost, 0, 100)}</div>
 <p>Use 0 for an open path. Any positive cost means a repair is required. One unit is ${esc(model.unit)}.</p>
 ${submit('Save path')}${id >= 0 ? btn('deleteRoad', 'Remove path', '', 'wide danger') : ''}`,
    (v) => {
      commit((m) => {
        const p = { label: v.label.trim(), a: +v.a, b: +v.b, cost: +v.cost, min: +v.min };
        if (id < 0) m.roads.push(p);
        else m.roads[id] = p;
        m.picks = null;
      });
      edit = 'select';
      render();
    },
  );
}
function allRepairs(closures = false) {
  const m = model,
    picks = state.picks;
  const ids = m.roads.map((r, i) => i).filter((i) => closures || m.roads[i].cost);
  const optionRow = (i) =>
    `<label class="item"><input type="${closures ? 'radio' : 'checkbox'}" name="r-${closures ? 'choice' : i}" value="${i}" ${(closures ? m.closed === i : picks.includes(i)) ? 'checked' : ''} ${!closures && m.closed === i ? 'disabled' : ''}><span>${esc(m.roads[i].label)}${!closures && m.closed === i ? ' (closed)' : ''}</span><small>${closures ? m.roads[i].min + ' min' : m.roads[i].cost + ' u'}</small></label>`;
  modal(
    closures ? 'Test a path closure' : 'Choose repairs',
    `<p>${closures ? 'An unavailable path is excluded from both scenarios. The solver will replan unless you are choosing repairs manually.' : 'Check any combination and compare its reach with the best possible result.'}</p>
 <div id="checks">${closures ? '<label class="item"><input type="radio" name="r-choice" value="-1" ' + (m.closed < 0 ? 'checked' : '') + '>All paths available</label>' : ''}${ids.map(optionRow).join('') || '<p>No candidate repairs yet.</p>'}</div><strong id="subtotal"></strong>${submit(closures ? 'Apply closure test' : 'Apply selection')}`,
    (v) => {
      if (closures) return closeRoad(+v['r-choice']);
      commit((d) => (d.picks = ids.filter((i) => Object.hasOwn(v, 'r-' + i))), false);
    },
  );
  if (!closures) {
    const sum = () => {
      const list = $$('#checks input:checked').map((el) => +el.value);
      $('#subtotal').innerHTML =
        money(list.reduce((s, i) => s + model.roads[i].cost, 0)) +
        ' · ' +
        fmt(Atlas.routes(model, list).reached) +
        ' residents';
    };
    $('#checks').onchange = sum;
    sum();
  }
}
function closeRoad(i) {
  commit((m) => {
    m.closed = i;
    if (m.picks) m.picks = m.picks.filter((j) => j !== i);
  });
}
function selectNode(i) {
  if (page === 'routes') return Trips.choose(i);
  if (page === 'edit' && edit === 'connect') {
    if (first === null) {
      first = i;
      focus = { type: 'node', i };
      render();
      return;
    }
    if (first === i) return notice('Select a different endpoint.');
    return roadForm(-1, first, i);
  }
  if (page === 'table') page = 'plan';
  focus = { type: 'node', i };
  render();
}
function selectRoad(i) {
  focus = { type: 'road', i };
  if (page === 'table') page = 'plan';
  render();
}
function directory() {
  const m = model;
  modal(
    'Places & paths',
    `<div class="row">${btn('addForm', 'New place', 'plus', 'outline') + (m.nodes.length >= 2 ? btn('roadForm', 'New path', 'path', 'outline') : '')}</div>
 <h3>Locations · ${m.nodes.length}</h3>${m.nodes.map((n, i) => `<button type="button" class="pick" data-en="${i}"><span>${esc(n.label)}</span><small>${types[n.kind]}</small></button>`).join('')}
 <h3>Paths · ${m.roads.length}</h3>${m.roads.map((r, i) => `<button type="button" class="pick" data-er="${i}"><span>${esc(r.label)}</span><small>${r.min} min</small></button>`).join('')}`,
  );
}
function download(file, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  dlg.close();
}
function csv() {
  const safe = (v) => {
    let s = String(v);
    if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const rows = state.after.rows.map((r, i) => [
    model.nodes[r.id].label,
    r.n,
    types[model.target],
    model.limit,
    time(state.base.rows[i].time),
    time(r.time),
    r.within ? 'Yes' : 'No',
    model.nodes[r.dest]?.label || '',
    r.roads.map((id) => model.roads[id].label).join(' / '),
  ]);
  rows.unshift([
    'Area',
    'People',
    'Target',
    'Limit (min)',
    'Before',
    'After',
    'In reach',
    'Nearest after',
    'Path after',
  ]);
  download(
    'kerbatlas-impact.csv',
    '\ufeff' + rows.map((row) => row.map(safe).join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  );
}
function printBrief() {
  dlg.close();
  const { base, after, picks, cost } = state;
  $('#paper').innerHTML =
    `<h1>KerbAtlas · ${esc(model.name)}</h1><p>${model.terrain === 'river' ? 'Fictional sample · ' : ''}${types[model.target]} · ${model.limit} min · ${model.picks ? 'Manual' : 'Optimized'} · ${money(cost)} of ${money(model.budget)} ${cost > model.budget ? '(over budget)' : ''}</p><p>In reach before repairs · ${fmt(base.reached)} &nbsp; After · ${fmt(after.reached)} of ${fmt(after.total)} residents</p>
 ${model.closed < 0 ? '' : '<p>Path closed · ' + esc(model.roads[model.closed].label) + '</p>'}
 <svg viewBox="0 0 960 660">${KaMap.land(model.terrain)}${KaMap.draw(model, after, picks)}</svg><p>Green lines show routes. Check marks indicate funded paths. Orange marks indicate barriers.</p>
 <h2>Proposed repairs</h2><ol>${picks.map((i) => `<li>${esc(model.roads[i].label)} · ${money(model.roads[i].cost)}</li>`).join('') || 'None'}</ol>
 <p>Modeled access only. Confirm conditions with residents before making decisions.</p><h2>Impact by area</h2>${table()}`;
  window.print();
}
function go(a) {
  const m = model,
    i = focus?.i;
  if (a === 'routeHere') {
    Trips.from(i);
    a = 'routes';
  }
  if (['plan', 'edit', 'table', 'routes'].includes(a)) {
    if (a === 'routes' && focus?.type === 'node') Trips.from(focus.i);
    page = a;
    focus = null;
    edit = 'select';
    first = null;
    if (a === 'edit') before = false;
    render();
    return;
  }
  if (page === 'routes' && a.startsWith('trip')) return Trips.action(a);
  switch (a) {
    case 'rangeMode':
      fullRange = !fullRange;
      if (!fullRange && optimal) {
        scale = optimal.frontier.at(-1).cost;
        if (m.budget > scale) {
          setBudget(scale);
          sliding = false;
          break;
        }
      }
      render();
      break;
    case 'lessBudget':
    case 'moreBudget':
      setBudget(m.budget + (a === 'moreBudget' ? 1 : -1));
      sliding = false;
      break;
    case 'before':
    case 'after':
      before = a === 'before';
      render();
      break;
    case 'plus':
    case 'minus':
    case 'fit':
      zoom = a === 'fit' ? 1 : Math.min(3, Math.max(1, zoom + (a === 'plus' ? 0.5 : -0.5)));
      draw();
      break;
    case 'undo':
    case 'redo': {
      const [src, to] = a === 'undo' ? [historyList, future] : [future, historyList];
      if (!src.length) return;
      to.push(model);
      model = src.pop();
      edit = 'select';
      first = focus = null;
      before = false;
      recalculate();
      break;
    }
    case 'help':
      modal(
        'How access is counted',
        `<p>Every residential marker represents a group of people. One step-free path to a selected service within the time limit counts that group once.</p>
 <h3>Find the best combination</h3><p>Move the budget slider and compare Before with After. The planner maximizes total residents reached, then favors the cheaper plan. Small communities can still be left out. Inspect the impact table.</p>
 <h3>Read the map</h3><p>Select a home to trace its shortest route in gold. Navy markers are services. Orange slashes are barriers, checks are funded repairs and a red cross is a closure. Zoom in for small features.</p>
 <h3>Compare routes</h3><p>Open Routes and choose a start. Find the fastest reachable service or select an exact destination. Blue shows your chosen journey. Replay the search to see how tentative travel times change. Change the budget to update the district plan.</p>
 <h3>Use your own observations</h3><p>Open the district menu and start a blank map. Add residential areas, destinations and junctions. Connect endpoints using measured times in both directions. Only mapped links count. Background streets and distances are illustrative.</p>
 <p>Data stays in this browser. Export a backup before clearing it. This model cannot certify routes or replace a local accessibility survey.</p>`,
      );
      break;
    case 'files':
      modal(
        'District files',
        `<p>Your model is kept in this browser. Save a file to move it to another device. Use aggregate counts only.</p>${btn('json', 'Save district file', 'download', 'wide primary')}${btn('import', 'Open district file', 'folder', 'wide outline')}${btn('settings', 'Name & cost unit', 'pencil', 'wide outline')}${btn('blank', 'Start blank map', 'plus', 'wide outline')}${btn('sample', 'Restore Alderbank sample', 'map', 'wide outline')}`,
      );
      break;
    case 'sample':
    case 'blank':
      modal(
        'Replace current map?',
        `<p>Export your map first to keep it beyond this session. You can undo the change until you reload.</p>${submit(a === 'blank' ? 'Start blank' : 'Restore sample')}`,
        () => {
          push();
          model = a === 'blank' ? emptyDistrict() : district();
          page = a === 'blank' ? 'edit' : 'plan';
          zoom = 1;
          focus = first = null;
          before = false;
          edit = 'select';
          recalculate();
        },
      );
      break;
    case 'settings':
      modal(
        'District settings',
        field('District name', 'name', m.name, 50) +
          field('One cost unit represents', 'unit', m.unit, 24) +
          number('Budget in units', 'budget', m.budget, 0, 2400) +
          submit('Save district'),
        (v) =>
          commit((d) => {
            d.name = v.name.trim();
            d.unit = v.unit.trim();
            d.budget = +v.budget;
          }, false),
      );
      break;
    case 'import':
      $('#file').click();
      break;
    case 'export':
      modal(
        'Export plan',
        `<p>Download a copy of the current scenario. The printable brief includes the planned map, selections and access by area.</p>${btn('print', 'Print brief or save PDF', 'printer', 'wide primary')}${btn('csv', 'Impact table · CSV', 'table', 'wide outline')}${btn('json', 'Editable district · JSON', 'download', 'wide outline')}`,
      );
      break;
    case 'print':
      printBrief();
      break;
    case 'csv':
      csv();
      break;
    case 'json':
      download('kerbatlas-district.json', JSON.stringify(m, null, 2), 'application/json');
      break;
    case 'close':
      dlg.close();
      break;
    case 'clear':
      focus = null;
      first = null;
      edit = 'select';
      render();
      break;
    case 'add':
    case 'connect':
    case 'move':
      edit = a;
      first = null;
      render();
      break;
    case 'cancelEdit':
      edit = 'select';
      first = null;
      render();
      break;
    case 'directory':
      directory();
      break;
    case 'addForm':
      nodeForm(-1, 480, 330);
      break;
    case 'roadForm':
      roadForm(-1, 0, 1);
      break;
    case 'changeNode':
      nodeForm(i);
      break;
    case 'changeRoad':
      roadForm(i);
      break;
    case 'deleteNode':
    case 'deleteRoad':
      modal(
        'Remove ' + (a === 'deleteNode' ? 'place and connected paths' : 'path') + '?',
        `<p>The selection will be recalculated. You can undo this edit.</p>${submit('Remove')}`,
        () => {
          commit((d) => {
            if (a === 'deleteNode') {
              d.nodes.splice(i, 1);
              d.roads = d.roads.filter((r) => r.a !== i && r.b !== i);
              for (const r of d.roads) {
                if (r.a > i) r.a--;
                if (r.b > i) r.b--;
              }
            } else d.roads.splice(i, 1);
            d.closed = -1;
            d.picks = null;
          });
        },
      );
      break;
    case 'toggle':
      commit(
        (d) =>
          (d.picks = state.picks.includes(i) ? state.picks.filter((x) => x !== i) : [...state.picks, i]),
        false,
        true,
      );
      break;
    case 'closure':
      closeRoad(m.closed === i ? -1 : i);
      break;
    case 'reopen':
      closeRoad(-1);
      break;
    case 'closures':
      allRepairs(true);
      break;
    case 'manual':
    case 'all':
      allRepairs();
      break;
    case 'optimize':
      commit((d) => (d.picks = null), false);
      break;
  }
}

function mapEvent(e) {
  const el = e.target.closest('[data-node],[data-road]');
  if (['add', 'move'].includes(edit) && page === 'edit') {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform($('#map').getScreenCTM().inverse());
    const x = Math.max(36, Math.min(924, Math.round(p.x))),
      y = Math.max(40, Math.min(620, Math.round(p.y)));
    if (edit === 'add') nodeForm(-1, x, y);
    else {
      const id = focus.i;
      edit = 'select';
      commit((m) => Object.assign(m.nodes[id], { x, y }), false, true);
    }
    return;
  }
  if (!el) return;
  if (el.hasAttribute('data-node')) selectNode(+el.dataset.node);
  else if (edit !== 'connect') selectRoad(+el.dataset.road);
}
document.addEventListener('click', (e) => {
  try {
    if (e.target.closest('#map')) return mapEvent(e);
    const b = e.target.closest('button,[data-budget]');
    if (!b) return;
    const d = b.dataset;
    if (d.do) go(d.do);
    else if (d.dest !== undefined) Trips.finish(+d.dest);
    else if (d.r !== undefined) {
      selectRoad(+d.r);
      $('#inspect').scrollIntoView({ block: 'nearest' });
    } else if (d.n !== undefined) selectNode(+d.n);
    else if (d.en !== undefined) {
      focus = { type: 'node', i: +d.en };
      nodeForm(+d.en);
    } else if (d.er !== undefined) {
      focus = { type: 'road', i: +d.er };
      roadForm(+d.er);
    } else if (d.budget !== undefined)
      commit((m) => {
        m.budget = +d.budget;
        m.picks = null;
      }, false);
  } catch (err) {
    notice(err.message);
  }
});
document.addEventListener('keydown', (e) => {
  if (dlg.open) return;
  if (e.key === 'Escape') {
    go('clear');
    return;
  }
  if (!['Enter', ' '].includes(e.key)) return;
  const t = e.target.closest('g[role=button]');
  if (t) {
    e.preventDefault();
    const { node, road } = t.dataset;
    if (node !== undefined) selectNode(+node);
    else selectRoad(+road);
  }
});
$('#file').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    if (f.size > 250000) throw Error('District files must fit in 250 KB.');
    const loaded = Atlas.validate(JSON.parse(await f.text()));
    modal(
      'Open ' + esc(loaded.name) + '?',
      `<p>${loaded.nodes.length} locations · ${loaded.roads.length} paths. This replaces the current map. You can undo until you reload.</p>${submit('Open district')}`,
      () => {
        push();
        model = loaded;
        focus = first = null;
        before = false;
        zoom = 1;
        edit = 'select';
        page = 'plan';
        recalculate();
      },
    );
  } catch (err) {
    $('.invalid').textContent = 'Cannot load file. ' + err.message;
  }
};
$$('[data-ic]').forEach((b) => b.insertAdjacentHTML('afterbegin', ic(b.dataset.ic)));
$('#limit').innerHTML = Array.from({ length: 30 }, (_, i) => option(i + 1, i + 1 + ' min')).join('');
$('#target').onchange = (e) => commit((m) => (m.target = e.target.value));
$('#limit').onchange = (e) => commit((m) => (m.limit = +e.target.value));
let sliding = false,
  scale = null,
  fullRange = false;
// Returning false from an onpointerdown property cancels native range dragging.
const endSlide = () => {
  sliding = false;
};
$('#budget').addEventListener('pointerdown', endSlide);
function setBudget(value) {
  value = Math.max(0, Math.min(+$('#budget').max, value));
  if (value === model.budget) return;
  if (!sliding) push();
  sliding = true;
  model.budget = value;
  model.picks = null;
  before = false;
  render();
}
$('#budget').oninput = (e) => setBudget(+e.target.value);
$('#budget').onchange = (e) => {
  setBudget(+e.target.value);
  sliding = false;
};
$('#budget').addEventListener('pointercancel', endSlide);
$('#budget').addEventListener('blur', endSlide);
document.addEventListener('change', (e) => {
  if (page === 'routes') Trips.change(e.target);
  if (e.target.id === 'compare')
    commit((m) => {
      m.budget = +e.target.value;
      m.picks = null;
    }, false);
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#routes') go('routes');
  else if (page === 'routes') go('plan');
});
recalculate();
