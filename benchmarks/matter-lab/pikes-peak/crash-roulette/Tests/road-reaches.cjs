'use strict';
// Offline cross-check of historical sites against the embedded centreline.
// See Research/road-evidence.md. Parse only the route, do not run the game.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const filename = process.argv[2] || require('node:path').join(__dirname, '../Pikes-Peak-Residen3d.html');
const src = fs.readFileSync(filename, 'utf8');
const route = JSON.parse(src.match(/const ROUTE\s*=\s*(\[[\s\S]*?\])\s*;/)?.[1] || '[]');
const end = Number(src.match(/const END\s*=\s*([0-9.]+),\s*ds=/)?.[1]);
assert(route.length > 1 && Number.isFinite(end), 'Missing course geometry or length');
const ds = end / (route.length - 1);
assert(Math.abs(ds - 5) < 0.01, 'Revisit 5 m anchors after a grid change');

// USFS 2005 Appendix A and Tables 4, 5. Latitude minutes N38, longitude
// minutes W105, GPS ft, reach ft, grade %, change in area 2003–05 ft².
// DD sites identify mixed gravel and recycled asphalt in the 2009 report.
const sites = [
  ['044RX',53.726,3.763,10183,243.6, 7.51, 4.56],
  ['047RX',53.658,3.868,10268,223.2,10.07, 2.83],
  ['050RX',53.593,4.020,10404,302.2,10.38, 3.32],
  ['056RX',53.614,4.096,10442,201.0,10.49,-4.78],
  ['060RX',53.354,4.219,10691,198.4,10.06, 1.23],
  ['062RX',53.216,4.381,10805,257.8, 9.71, 0.59],
  ['072RX',52.972,4.285,11015,218.9, 9.66, 1.54],
  ['080DD',52.865,4.391,11256],
  ['082DD',52.787,4.376,11284],
  ['085DD',52.786,4.410,11313],
  ['154RX',52.040,3.817,12112,229.7,10.32,-2.71],
  ['160RX',51.611,4.072,13066,225.1, 2.68, 0.03],
  ['156RX',51.244,3.799,12922,192.9,10.22,21.05],
  ['158RX',51.074,3.683,13099,214.4, 4.83,-1.91]
];
function grade(i, length) {
  // Centred audit window. Survey pin order and offsets are unknown.
  const n = Math.round(length / (2 * ds));
  assert(n > 0 && i >= n && i+n < route.length, 'Invalid comparison window');
  let run = 0;
  for(let k=i-n; k<i+n; k++) {
    run += Math.hypot(route[k+1][0]-route[k][0],route[k+1][2]-route[k][2]);
  }
  return 100 * (route[i+n][1]-route[i-n][1]) / run;
}
const gaps=[], errors=[];
console.log('site anchor_m station_m offset_m altDelta_m reach_m survey% model% change_ft2');
for (const [id, lat, lon, ft, span, slope, change] of sites) {
  // Match the coordinate frame documented next to ROUTE in the standalone file.
  const east = (0.034385 - lon/60)*86742, south = (0.922517 - lat/60)*111011;
  let i = -1, gap = Infinity;
  for (let k=0; k<route.length; k++) {
    const d = Math.hypot(route[k][0]-east,route[k][2]-south);
    if (d < gap) {gap=d; i=k;}
  }
  assert(i >= 0 && gap < 60, 'Check coordinate alignment for '+id);
  const row = [id, 5*i, (ds*i).toFixed(1), gap.toFixed(1), (route[i][1]-ft*.3048).toFixed(1)];
  if (span) {
    const g = grade(i, span*.3048);
    row.push((span*.3048).toFixed(1),slope.toFixed(2),g.toFixed(2),change.toFixed(2));
    gaps.push(gap); errors.push(Math.abs(g-slope));
  } else row.push('-','-','-','-');
  console.log(row.join(' '));
}
function median(a){return [...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];}
console.log('RX only. Median XY offset (m)',median(gaps).toFixed(1),
            'median absolute grade difference (percentage points)',median(errors).toFixed(2));
