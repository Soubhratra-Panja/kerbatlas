'use strict';
function district() {
  const nodes = [],
    roads = [];
  const cols = [76, 198, 309, 421, 628, 755, 879],
    ys = [78, 202, 325, 454, 579];
  const places = {
    0: ['Willow End', 312],
    2: ['Northbank', 280],
    5: ['East Gate', 360],
    6: ['Meadow', 172],
    8: ['Cedar Clinic', 'clinic'],
    10: ['Mill Lane', 195],
    11: ['Exchange', 'bus'],
    14: ['West End', 255],
    16: ['Old Market', 'market'],
    18: ['Brookside', 290],
    20: ['High School', 'school'],
    22: ['Orchard', 425],
    24: ['Quayside', 185],
    26: ['East Clinic', 'clinic'],
    28: ['Garden Hill', 176],
    30: ['South Bus', 'bus'],
    32: ['Oak Square', 244],
    34: ['Riverside', 326],
  };
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 7; i++) {
      const id = 7 * j + i,
        [label, k] = places[id] || ['Junction ' + (id + 1), 'junction'];
      nodes.push({
        x: cols[i] + Math.round(17 * Math.sin(5 * j + i * 0.54)),
        y: ys[j] + Math.round(15 * Math.sin(1.8 * i + j * 0.6)),
        kind: typeof k === 'number' ? 'home' : k,
        n: typeof k === 'number' ? k : 0,
        label,
      });
    }
  const repairs = {
    '0-1': [2, 'Willow curb ramp'],
    '0-7': [4, 'Garden path surface'],
    '2-3': [3, 'Northbank curb ramp'],
    '2-9': [4, 'Library crossing'],
    '4-5': [3, 'Canal path surface'],
    '5-6': [1, 'Meadow curb ramp'],
    '5-12': [2, 'East Gate crossing'],
    '6-13': [4, 'Terrace path'],
    '9-10': [3, 'Mill Lane crossing'],
    '10-11': [6, 'North bridge access'],
    '11-18': [3, 'Bus stop ramp'],
    '12-19': [4, 'Foundry footpath'],
    '14-15': [2, 'West End ramp'],
    '14-21': [3, 'West Park entrance'],
    '15-22': [4, 'Orchard crossing'],
    '17-24': [3, 'Quay footpath'],
    '18-19': [2, 'Brookside ramp'],
    '18-25': [4, 'Wharf crossing'],
    '22-23': [5, 'Orchard path surface'],
    '24-25': [5, 'South bridge access'],
    '27-34': [3, 'South steps bypass'],
    '28-29': [2, 'Hill curb ramp'],
    '31-32': [6, 'Canal crossing'],
    '33-34': [2, 'Riverside curb ramp'],
  };
  function link(a, b) {
    const [cost, label] = repairs[a + '-' + b] || [0, 'Path ' + (a + 1) + '–' + (b + 1)];
    roads.push({ a, b, label, cost, min: a % 7 === 3 && b === a + 1 ? 4 : 2 + ((a * 5 + b * 3) % 3) });
  }
  for (let v = 0; v < 35; v++) {
    if (v % 7 < 6 && (v % 7 !== 3 || [10, 24, 31].includes(v))) link(v, v + 1);
    if (v < 28) link(v, v + 7);
  }
  return {
    name: 'Alderbank',
    unit: '₹10,000',
    terrain: 'river',
    nodes,
    roads,
    budget: 12,
    limit: 7,
    target: 'any',
    closed: -1,
    picks: null,
  };
}
function emptyDistrict() {
  return {
    name: 'My district',
    unit: 'points',
    terrain: 'plain',
    nodes: [],
    roads: [],
    budget: 10,
    limit: 10,
    target: 'any',
    closed: -1,
    picks: null,
  };
}
if (typeof module !== 'undefined') module.exports = { district, emptyDistrict };
