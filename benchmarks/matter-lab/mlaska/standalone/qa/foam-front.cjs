// node qa/foam-front.cjs [src/workerJS or trusted hosted HTML]
// Exercise the source of contact impulses, before GPU filtering.
'use strict'
const fs = require('node:fs'), assert = require('node:assert/strict')
const source = fs.readFileSync(process.argv[2] || 'src/workerJS', 'utf8')
const embedded = source.match(/^const workerJS=(.*);$/m)
const worker = embedded ? JSON.parse(embedded[1]) : source
let frame
const sink = {postMessage: data => { frame = data }}
const send = data => sink.onmessage({data})
const {w, makeFroth, NX, NZ, DT, DX} = new Function('self',
  worker + ';return {w,makeFroth,NX,NZ,DT,DX}')(sink)

// Three adjacent cells draining towards the sea. One face flux must
// remove exactly what it adds and sharpen a slope without overshoot.
const vector = () => new Float64Array((NX + 2) * NZ)
const depth = vector().fill(.020)
const film = makeFroth(depth, vector(), vector(), NX + 2, w.opt, vector())
film.drained.set([.10, .20, .30], 1)
film.surfaceU.fill(-1)
film.advect(1, 2, 2, -depth[2] / DX)
for (const i of [1, 2]) film.integrate(i, depth[i], DT)
assert(Math.abs(film.drained[1] + film.drained[2] - .30) < 1e-7)
assert(film.drained[1] > .10 && film.drained[1] < .10 + .20 * DT / DX)

// One supplied parcel on a flat bed. A broad shoulder must stay
// connected to the head even when the old offset would span 16 cells.
const foam = makeFroth(depth, vector(), vector(), NX + 2, {...w.opt, entrainment:0}, vector())
const lanes = Array.from({length:NZ}, () => ({t1:-1, contact0:-1, contact1:-1, last:0}))
lanes[0] = {t1:0, contact0:-1, contact1:0, last:.5, x:0}
const now = new Float32Array(8 * NZ)
now.set([0,.22,.5,1])
foam.onset[0] = 0
foam.roller[0] = .001
foam.breakWave(Math.round(.5 / DT), {lanes, now})
const gas = Array.from(depth.slice(1, NX+1), (h,i) =>
  h * DX * (foam.wet[i+1] + foam.coarse[i+1] + foam.fine[i+1]))
const peak = gas.indexOf(Math.max(...gas))
assert(peak > 0 && gas[peak] > 0)
for (let i = 1; i < NX; ++i)
  assert(i <= peak ? gas[i] >= gas[i-1] : gas[i] <= gas[i-1], 'secondary discharge peak')
const spent = gas.reduce((a,b) => a+b, 0)
assert(Math.abs(spent + foam.roller[0] * (1 + .85 * DT) - .001) < 1e-10)

// Reference inlet has one clean uprush followed by a tagged collision.
// Both must retain their proper strike, with no second pressure stripe
// alongside the lead on the first run. Test the exact worker wire format.
send({wave:.91, entrainment:1})
let early = 0, ghost = 0, opposing = 0, retreat = 0
for (let tick = 5; tick <= 10 / DT; tick += 5) {
  if (frame) send({buffer:frame.buffer})
  send({tick})
  assert.equal(frame.tick, tick)
  assert(frame.sites.every(Number.isFinite))
  assert(Math.abs(frame.mass.residual) < 1e-8)
  for (let j = 0; j < NZ; ++j) {
    const b = j * 24
    const lead = Math.max(frame.sites[b+3], frame.sites[b+15]) > .09
    const pressure = frame.sites[b+9] > .09
    if (w.t < 6 && lead) {
      early++
      if (pressure) ghost++
    }
    if (lead && pressure && w.foam.opposition[j] > .5) opposing++
  }
  if (w.t > 5 && w.t < 7) retreat = Math.max(retreat, frame.air.drained)
}
assert(early > 0 && opposing > 0 && retreat > 0)
assert.equal(ghost, 0, 'first uprush must not launch another pressure stripe')
console.log({early, ghost, opposing, retreatLitres:retreat})
