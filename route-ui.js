'use strict';
const Trips = (() => {
  let start,
    target = 'any',
    endMode = false,
    algorithm = 'bmssp',
    alternate = false;
  let result, trip, frameIndex, timer, previous;
  const name = (i) => esc(model.nodes[i].label);
  const mode = () => (result.bounded && algorithm === 'bmssp' ? 'BMSSP' : 'Dijkstra');
  const picks = () => (before ? [] : state.picks);
  function from(i) {
    start = i;
    target = model.target;
    alternate = endMode = false;
    previous = model.nodes.map((p) => p.label);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function reset() {
    focus = null;
    alternate = false;
    render();
  }
  function finish(i) {
    target = i;
    endMode = false;
    reset();
  }
  function choose(i) {
    if (endMode) return finish(i);
    start = i;
    reset();
  }
  function change(el) {
    if (el.id === 'origin' || el.id === 'destination') {
      if (el.id === 'origin') start = +el.value;
      else target = Atlas.targets.includes(el.value) ? el.value : +el.value;
      endMode = false;
      reset();
      $('#' + el.id).focus({ preventScroll: true });
    }
  }
  function action(a) {
    switch (a) {
      case 'tripStart':
      case 'tripEnd':
        endMode = a === 'tripEnd';
        focus = null;
        draw();
        return;
      case 'tripSwap':
        if (trip) {
          target = start;
          start = trip.dest;
          reset();
        }
        return;
      case 'tripSecond':
      case 'tripBest':
        alternate = a === 'tripSecond';
        focus = null;
        render();
        return;
      case 'tripClassic':
      case 'tripBounded':
        algorithm = a === 'tripClassic' ? 'classic' : 'bmssp';
        reset();
        return;
      case 'tripPlay':
        if (timer) stop();
        else {
          if (frameIndex >= result.search.frames.length) frameIndex = 0;
          timer = setInterval(() => {
            frameIndex++;
            if (frameIndex >= result.search.frames.length) stop();
            draw();
          }, 290);
        }
        draw();
        return;
      case 'tripDone':
        stop();
        frameIndex = result.search.frames.length;
        draw();
        return;
      case 'tripSave':
        return saveTrip();
      case 'tripNear':
        target = 'any';
        reset();
        return;
    }
  }
  function saveTrip() {
    if (!trip) return;
    const lines = [
      'KerbAtlas · ' + model.name,
      model.terrain === 'river' ? 'Fictional sample' : 'Custom district',
      (before ? 'Before repairs' : 'After selected repairs') +
        ' · ' +
        (alternate ? 'Alternative' : 'Fastest') +
        ' · ' +
        time(trip.time),
      'Start at ' + model.nodes[start].label,
    ];
    let elapsed = 0;
    trip.roads.forEach((id, i) => {
      const r = model.roads[id];
      elapsed += r.min;
      lines.push(
        i +
          1 +
          '. ' +
          r.label +
          ' → ' +
          model.nodes[trip.nodes[i + 1]].label +
          ' · ' +
          time(r.min) +
          ' · ' +
          time(elapsed) +
          ' total' +
          (r.cost ? ' · assumes repair' : ''),
      );
    });
    lines.push('Modeled travel times only. Verify conditions locally.');
    download('kerbatlas-route.txt', lines.join('\n'), 'text/plain;charset=utf-8');
  }
  function build() {
    const m = model;
    if (!m.nodes.length) {
      $('#routePanel').innerHTML =
        `<div class="tripFields"><h2>Start with a place</h2><p>Add locations and paths to explore routes.</p>${btn('edit', 'Edit this district', 'pencil', 'primary')}</div>`;
      $('#replay').hidden = true;
      $('#below').innerHTML = $('#routeLegs').innerHTML = '';
      result = trip = null;
      return;
    }
    if (!m.nodes[start] || (previous && previous[start] !== m.nodes[start].label)) {
      const sample = m.nodes.findIndex((p) => p.label === 'West End');
      from(
        sample >= 0
          ? sample
          : Math.max(
              0,
              m.nodes.findIndex((p) => p.kind === 'home'),
            ),
      );
    }
    if (typeof target === 'number' && (!m.nodes[target] || previous[target] !== m.nodes[target].label))
      target = 'any';
    previous = m.nodes.map((p) => p.label);
    result = Pathfinder.plan(m, picks(), start, target, algorithm);
    const { best, second, search, proposal, order } = result;
    if (!second) alternate = false;
    trip = alternate ? second : best;
    frameIndex = search.frames.length;
    const places = (id) => m.nodes.map((p, i) => option(i, p.label, i === id)).join('');
    const names = {
      any: 'Nearest service',
      clinic: 'Nearest clinic',
      bus: 'Nearest bus stop',
      market: 'Nearest market',
      school: 'Nearest school',
    };
    const options = Atlas.targets.map((s) => option(s, names[s], s === target)).join('');
    const dest = trip?.dest ?? (typeof target === 'number' ? target : null);
    let summary = !order.length ? 'No matching destination' : 'No step-free route';
    if (trip) summary = trip.time + ' <small>min</small>';
    const badge = before
      ? 'Before'
      : m.picks
        ? 'Manual'
        : state.best
          ? 'After'
          : reason
            ? 'Baseline'
            : 'Pending';
    const status = trip
      ? trip.time > m.limit
        ? `${trip.time - m.limit} min over limit`
        : `Within ${m.limit} min`
      : order.length
        ? 'Disconnected'
        : 'No match';
    const label = dest !== null ? name(dest) : names[target];
    $('#routePanel').innerHTML = `
    <div class="tripHero" aria-live="polite">
      <div class="line"><b>${alternate ? 'Alternative' : typeof target === 'number' ? 'Fastest route' : 'Nearest by time'}</b><span class="badge">${badge}</span></div>
      <div id="tripTime" class="${trip ? 'big' : 'unavailable'}">${summary}</div>
      <div class="tripPair">${name(start)} → ${label}</div>
      <div class="tripMeta">${status} · ${alternate ? 'Detour via Dijkstra' : mode()}</div>
    </div>
    <div class="tripFields">
      <div class="line"><label for="origin">A · Start</label>${trip && start !== trip.dest ? btn('tripSwap', 'Reverse', '', 'link') : ''}</div>
      <select id="origin">${places(start)}</select>
      <label for="destination">B · Destination</label>
      <select id="destination"><optgroup label="Find by travel time">${options}</optgroup><optgroup label="Choose a place">${places(target)}</optgroup></select>
      ${second ? `<div class="routeSwitch">${choice('tripBest', 'Fastest · ' + time(best.time), !alternate)}${choice('tripSecond', 'Other · ' + time(second.time), alternate)}</div>` : `<small class="noOther">${best ? (best.time ? 'Only one step-free route to this place.' : 'The start and finish are the same.') : 'Choose a different start or destination.'}</small>`}
    </div>`;
    $('#routeLegs').innerHTML = trip
      ? itinerary()
      : proposal
        ? `<h2>Lowest-cost connection</h2><p>Reaching ${name(proposal.dest)} would take ${time(proposal.time)} after these extra repairs.</p>
      ${proposal.repairs.map((i) => `<button class="pick" data-r="${i}"><span>${esc(m.roads[i].label)}</span><small>${m.roads[i].cost} units</small></button>`).join('')}
      <strong>${money(proposal.cost)} extra</strong><p>The district budget prioritizes total residents reached. Choose repairs manually to try this connection.</p>${btn('manual', 'Choose repairs', 'pencil', 'outline')}`
        : `<p>${order.length ? 'Even repairing all available paths cannot connect these places.' : 'Add another matching service or choose a different destination.'}</p>${btn('tripNear', 'Find nearest service', 'path', 'outline')}`;
    $('#below').innerHTML = nearest() + comparison();
    $('#replay').innerHTML = `<div class="playbar">${btn('tripPlay', 'Play search', '', 'primary')}
      <input type="range" id="scrub" min="0" max="${frameIndex}" aria-label="Search step" />
      ${btn('tripDone', 'Result', '', 'outline')}</div><div id="frameText"></div>`;
    $('#scrub').oninput = (e) => {
      stop();
      frameIndex = +e.target.value;
      draw();
    };
  }
  function choice(action, label, active) {
    return `<button data-do="${action}" aria-pressed="${active}">${label}</button>`;
  }
  function itinerary() {
    let elapsed = 0;
    const legs = trip.roads
      .map((id, i) => {
        const r = model.roads[id],
          delay = result.delays[i];
        elapsed += r.min;
        const risk = alternate
          ? ''
          : isFinite(delay)
            ? ' · +' + delay + ' min if closed'
            : ' · No detour';
        return `<button data-r="${id}" class="tripLeg"><i>${i + 1}</i><span>${name(trip.nodes[i + 1])}<small>${esc(r.label)} · ${time(r.min)}${risk}</small></span><b>${time(elapsed)}</b></button>`;
      })
      .join('');
    return `<div class="line"><h2>Itinerary</h2>${btn('tripSave', 'Save route', 'download', 'link')}</div>
    <p>Leave ${name(start)}</p><div class="legList">${legs || 'Already at your destination.'}</div>
    ${legs && !alternate ? '<small>Delays keep the destination and repairs fixed. Select a leg to inspect it.</small>' : ''}`;
  }

  function nearest() {
    const ids = Pathfinder.candidates(model, start, 'any');
    if (typeof target === 'number' && !ids.includes(target)) ids.push(target);
    const base = Pathfinder.dijkstra(Pathfinder.network(model, []), start);
    const after = Pathfinder.dijkstra(Pathfinder.network(model, state.picks), start);
    const order = Pathfinder.rank(result.search, ids);
    return `<section class="sheet"><h2>${ic('clock')} Travel from ${name(start)}</h2>
      <p>Select a place to trace the fastest journey. Times use the paths in your district.</p>
      <div class="travel head"><span>Destination</span><span>Before</span><span>After</span></div>
      <div class="travelList">${
        order
          .map(
            (
              i,
            ) => `<button class="travel ${i === trip?.dest ? 'selected' : ''}" data-dest="${i}"><span>${name(i)}<small>${types[model.nodes[i].kind]}</small></span>
      <span class="${before ? 'current' : ''}">${time(base.dist[i])}</span><span class="${!before ? 'current' : ''}">${state.best || model.picks ? time(after.dist[i]) : 'Pending'}</span></button>`,
          )
          .join('') || '<p>No other service on this map.</p>'
      }</div></section>`;
  }
  function comparison() {
    const { bounded, classic } = result;
    const count = classic.dist.filter(Number.isFinite).length;
    const bar = (title, s) =>
      `<div class="algoLine"><div class="line">${title}<b>${s.scans} edge checks</b></div><div><i style="width:${(100 * s.scans) / Math.max(1, bounded?.scans || 0, classic.scans)}%"></i></div></div>`;
    return `<section class="sheet"><h2>${ic('chart')} Compare searches</h2>
    ${
      bounded
        ? `<p class="match">${ic('check')} Both agree on all ${model.nodes.length} locations · ${count} reachable</p>
      <div class="routeSwitch">${choice('tripBounded', 'BMSSP', algorithm === 'bmssp') + choice('tripClassic', 'Dijkstra', algorithm === 'classic')}</div>
      ${bar('BMSSP', bounded)}${bar('Dijkstra', classic)}
      <p>BMSSP used ${bounded.pivots} pivots and ${bounded.pulls} batches. Dijkstra took the nearest unsettled place at each step. Switch methods and play the search on the map.</p>`
        : '<p class="no" role="alert">BMSSP verification failed. Showing Dijkstra results.</p>'
    }
      <small>Edge checks count examined connections in one search. They do not measure speed. This small-map adaptation of <a href="https://arxiv.org/abs/2504.17033" target="_blank" rel="noopener noreferrer">Duan and colleagues’ 2025 algorithm</a> uses simplified queues.</small></section>`;
  }
  function draw() {
    const frame = result?.search.frames[frameIndex];
    const dest = trip?.dest ?? (typeof target === 'number' ? target : null);
    $('#roads').innerHTML = KaMap.draw(model, { active: new Set() }, picks(), {
      focus,
      trip: { start, dest, path: trip, frame },
    });
    $('#legend').innerHTML =
      `<span><i class="sample path ${frame ? 'treeLine' : 'tripLine'}"></i>${frame ? 'Search tree' : 'Your route'}</span><span><i class="sample service"></i>Service</span><span><i class="sample fixed">✓</i>Funded</span><span><i class="sample gap">∕∕</i>Barrier</span>`;
    if (!result) {
      $('#inspect').innerHTML = 'Add locations in Edit map.';
      return;
    }
    const max = result.search.frames.length;
    $('#scrub').value = frameIndex;
    $('#scrub').style.setProperty('--percent', (100 * frameIndex) / max + '%');
    $('[data-do=tripPlay]').textContent = timer ? 'Pause' : 'Play search';
    $('#frameText').textContent = frame
      ? `${mode()} · ${frameIndex + 1}/${max} · ${frame.phase} · ${frame.active.length === 1 ? model.nodes[frame.active[0]].label : frame.active.length + ' places'} · Tentative minutes`
      : `${mode()} · ${max} steps · ${result.search.scans} edge checks · ${result.best ? time(result.best.time) + ' fastest' : 'No route'}${alternate ? ' · Showing ' + time(trip.time) + ' alternative' : ''}`;
    const id = focus?.type === 'road' ? focus.i : -1;
    const road = model.roads[id];
    if (road) {
      $('#inspect').innerHTML =
        `<div><strong>${esc(road.label)}</strong> · ${time(road.min)}<br>${name(road.a)} → ${name(road.b)}</div>
      <div class="row">${btn('closure', id === model.closed ? 'Reopen' : 'Close path', '', 'outline')}${btn('clear', 'Clear', '', 'link')}</div>`;
    } else {
      $('#inspect').innerHTML =
        `<div>Tap a place to set the <strong>${endMode ? 'destination' : 'start'}</strong></div>
      <div class="switch">${choice('tripStart', 'A · Start', !endMode)}${choice('tripEnd', 'B · Finish', endMode)}</div>`;
    }
  }
  return { stop, build, draw, from, finish, choose, change, action };
})();
