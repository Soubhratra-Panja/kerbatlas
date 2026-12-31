'use strict';
const KaMap = (() => {
  const esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const paths = {
    home: 'M3 11l9-8 9 8v10h-6v-7H9v7H3Z',
    bus: 'M5 18V6q0-3 3-3h8q3 0 3 3v12zM5 12h14M6 18v3m12-3v3M8 15h.3m7 0h.3',
    school: 'M2 9l10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 9v7',
    market: 'M4 10v11h16V10M2 9l3-6h14l3 6q-3 5-7 0-3 5-6 0-4 5-7 0M9 21v-6h6v6',
    clinic: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
    junction: 'M5 12h14M12 5v14',
    check: 'M4 12l5 5L20 6',
    x: 'M6 6l12 12M6 18L18 6',
  };
  const glyph = (kind, x = 0, y = 0, size = 22, ink = 'white') =>
    `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})"><path d="${paths[kind]}" stroke="${ink}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
  function land(type) {
    const base = '<rect width="960" height="660" fill="#f1f1e8"/>';
    if (type === 'plain')
      return (
        base +
        '<defs><pattern id="dots" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="15" cy="15" r="1.7" fill="#c9d1c8"/></pattern></defs><rect width="960" height="660" fill="url(#dots)"/>'
      );
    let z = 3509;
    const rnd = () => (z = (Math.imul(1664525, z) + 1013904223) >>> 0) / 4294967296;
    let b =
      base +
      `<defs>
 <pattern id="town" width="132" height="128" patternTransform="rotate(-6)" patternUnits="userSpaceOnUse">
 <rect width="132" height="128" fill="#eeeee4"/><path d="M0 0h132M0 0v128M64 0v128M0 59h64" stroke="#fafbf5" stroke-width="6"/>`;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 32 + 7,
          y = j * 32 + 7,
          w = 11 + Math.floor(rnd() * 12),
          h = 11 + Math.floor(rnd() * 12);
        b += `<rect x="${x}" y="${y + 2}" width="${w}" height="${h}" fill="#d5d8cb" rx="1"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${rnd() < 0.48 ? '#dfe1d7' : '#e5e5d9'}" rx="2"/>`;
      }
    b += `</pattern></defs><rect width="960" height="660" fill="url(#town)"/>`;
    for (const [x, y, w, h, angle] of [
      [-35, -17, 170, 119, 0],
      [206, 102, 91, 72, 6],
      [327, 235, 91, 77, -6],
      [30, 375, 119, 85, -12],
      [150, 486, 98, 62, -4],
      [607, -13, 127, 92, -5],
      [788, 100, 110, 82, 6],
      [670, 226, 99, 77, -5],
      [605, 463, 117, 98, -5],
      [744, 590, 240, 120, -7],
    ]) {
      b += `<g transform="translate(${x} ${y}) rotate(${angle})"><rect width="${w}" height="${h}" rx="13" fill="#c5dfb3"/><path d="M0 0L${w} ${h}M0 ${h * 0.7}L${w * 0.66} 0" stroke="#e8f0d5" stroke-width="5"/>`;
      for (let k = 0; k < (w * h) / 800; k++) {
        let u = Math.floor(rnd() * w),
          v = Math.floor(rnd() * h);
        b += `<circle cx="${u}" cy="${v + 3}" r="7" fill="#9ac38b"/><circle cx="${u}" cy="${v}" r="7" fill="#afd39a"/>`;
      }
      b += '</g>';
    }
    const water = 'M550 -70 C439 162 618 243 523 385S552 601 481 730';
    for (let [stroke, width] of [
      ['#bfdaad', 139],
      ['#f4f4df', 110],
      ['#85bbc5', 94],
      ['#a4d5dc', 89],
      ['#afdde1', 65],
    ])
      b += `<path d="${water}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
    b += `<path d="${water}" fill="none" stroke="#d7f5ee" stroke-width="2" stroke-dasharray="1 14 36 26" /><text transform="translate(548 304) rotate(-75)" text-anchor="middle" font-size="15" letter-spacing="3.2" font-weight="600" fill="#3e818e">ALDER</text>`;
    for (const [x, y] of [
      [534, 122],
      [557, 365],
      [472, 517],
    ])
      b += `<g transform="translate(${x} ${y}) rotate(23)"><path d="M-4 9V-6l4-7 4 7V9Z" fill="white" stroke="#76acba" stroke-width="1.5"/><rect x="-2" y="-5" width="4" height="9" fill="#498a99"/></g>`;
    return b;
  }
  function draw(m, view, picks, opts = {}) {
    const selected = new Set(picks),
      focus = opts.focus,
      route = focus?.type === 'node' ? view.rows.find((r) => r.id === focus.i) : null;
    const segments = m.roads.map((r) => {
      const a = m.nodes[r.a],
        b = m.nodes[r.b];
      return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    });
    const line = (d, color, width, dash = '') =>
      `<path d="${d}" stroke="${color}" stroke-width="${width}" ${dash ? 'stroke-dasharray="' + dash + '"' : ''} stroke-linecap="round" fill="none"/>`;
    const full = segments.join(' ');
    let body = full ? line(full, '#d0d3c6', 23) + line(full, '#fffef8', 19) : '';
    let symbols = '';
    m.roads.forEach((r, i) => {
      const a = m.nodes[r.a],
        b = m.nodes[r.b],
        x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2;
      const off = i === m.closed,
        chosen = selected.has(i),
        barrier = r.cost && !chosen;
      const onRoute = route?.roads.includes(i),
        highlight = focus?.type === 'road' && focus.i === i;
      const reason = off ? 'Closed' : chosen ? 'Funded' : barrier ? 'Needs repair' : 'Open';
      const title = esc(r.label + ' · ' + reason + ' · ' + r.min + ' min');
      if (highlight || onRoute) body += line(segments[i], '#f5c552', 18);
      const col = off
        ? '#ad2840'
        : barrier
          ? '#d78052'
          : view.active.has(i)
            ? '#05846b'
            : chosen
              ? '#47895c'
              : '#aebbb5';
      body += `<g data-road="${i}" tabindex="0" role="button" aria-label="${title}"><title>${title}</title>${line(segments[i], col, off ? 7 : barrier ? 3.4 : view.active.has(i) ? 8 : 4, off || barrier ? '7 8' : '')}${line(segments[i], 'transparent', 29)}</g>`;
      if (r.cost || off) {
        const fill = off ? '#aa2540' : chosen ? '#08735e' : '#fff6e9';
        const ink = off || chosen ? '#fff' : '#b94b20';
        symbols += `<g data-road="${i}" transform="translate(${x} ${y})"><title>${title}</title><circle r="17" fill="transparent"/><circle cy="2" r="13" fill="#213c3622"/><circle r="${off || chosen ? 14 : 11}" fill="${fill}" stroke="${off || chosen ? '#fff' : '#e18c59'}" stroke-width="2.5"/>${off || chosen ? glyph(off ? 'x' : 'check', 0, 0, 19, ink) : '<path d="M-3 4l2-8m3 8 2-8" fill="none" stroke="#c95b26" stroke-width="3" stroke-linecap="round"/>'}</g>`;
      }
    });
    const trip = opts.trip;
    if (trip) {
      const trace = trip.frame;
      const links = trace ? trace.road.filter(Number.isInteger) : trip.path?.roads || [];
      const d = links.map((i) => segments[i]).join(' ');
      if (d)
        body += `<g pointer-events="none">${line(d, 'white', 17)}${line(d, trace ? '#8064cb' : '#284cdc', 12)}${line(d, '#eef5ff', 2.5, '2 10')}</g>`;
    }
    let labels = '';
    m.nodes.forEach((p, i) => {
      const home = p.kind === 'home',
        junction = p.kind === 'junction';
      const inRange = home && (trip || view.rows.find((r) => r.id === i)?.within);
      const current = (focus?.type === 'node' && i === focus.i) || opts.first === i;
      const tint = inRange ? '#0a6958' : '#a0442b';
      const title = esc(p.label + (home ? ' · ' + p.n + ' residents' : ''));
      const dim = !trip && !home && !junction && m.target !== 'any' && m.target !== p.kind;
      const r = junction ? 6 : home ? 17 : 22;
      symbols += `<g transform="translate(${p.x} ${p.y})" data-node="${i}" role="button" tabindex="0" aria-label="${title}"><title>${title}</title>
 <circle r="${r + 8}" fill="${current ? '#f8c754' : 'transparent'}"/>`;
      if (trip) {
        const active = trip.frame?.active.includes(i);
        const a = i === trip.start,
          b = i === trip.dest;
        const color = active ? '#d57b12' : a ? '#046750' : '#284cdc';
        if (active || a || b) {
          const radius = r + (junction ? 9 : 7);
          symbols += `<circle r="${radius}" stroke="white" stroke-width="8" fill="white"/><circle r="${radius}" stroke="${color}" stroke-width="4" fill="none"/>`;
        }
        const badge = trip.frame
          ? isFinite(trip.frame.dist[i])
            ? trip.frame.dist[i]
            : null
          : a
            ? 'A'
            : b
              ? 'B'
              : null;
        if (badge !== null) {
          const width = Math.max(24, String(badge).length * 10 + 8);
          labels += `<g transform="translate(${p.x + r} ${p.y - r})"><rect x="${-width / 2}" y="-12" width="${width}" height="24" rx="10" stroke="white" stroke-width="2" fill="${trip.frame && !active ? '#5536a4' : color}"/><text text-anchor="middle" y="5.5" font-family="Arial,sans-serif" font-weight="700" font-size="16" fill="white">${badge}</text></g>`;
        }
      }
      if (junction)
        symbols += `<circle r="${opts.edit ? 9 : 6}" fill="white" stroke="#879a90" stroke-width="3"/>`;
      else {
        symbols += home
          ? `<circle cy="2" r="18" fill="#223a342b"/><circle r="17" stroke="white" stroke-width="3" fill="${inRange ? '#008268' : '#bb5235'}"/>`
          : `<rect x="-22" y="-20" width="44" height="45" rx="13" fill="#122e3a45"/><rect x="-22" y="-22" width="44" height="44" rx="13" fill="${dim ? '#718182' : '#17324a'}" stroke="white" stroke-width="3"/>`;
        symbols += glyph(p.kind, 0, 0, home ? 19 : 25);
        const label = esc(p.label.length > 14 ? p.label.slice(0, 12) + '…' : p.label);
        const y = p.y + (home ? 36 : 41);
        labels += `<text x="${Math.min(894, Math.max(66, p.x))}" y="${y}" text-anchor="middle" fill="${home ? tint : '#183347'}" stroke="#fffef8" stroke-width="5" stroke-linejoin="round" paint-order="stroke" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="17">${label}</text>`;
      }
      symbols += '</g>';
    });
    return body + symbols + `<g pointer-events="none">${labels}</g>`;
  }
  return { land, draw };
})();
if (typeof module !== 'undefined') module.exports = KaMap;
