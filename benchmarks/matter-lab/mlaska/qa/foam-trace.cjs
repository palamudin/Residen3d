// Binary input to foam-motion.py. Advance the normal worker on its native
// time grid and keep the actual rendering packet, including the foam bins.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const code = fs.readFileSync(__dirname + '/../solver.js', 'utf8')
let frame
const worker = { postMessage(m) { frame = m } }
const { w, shore, DT, NX, NZ, PROFILE, mobile, silt, rafts, advanceTo } =
  new Function('self', code + '\nreturn { w, shore, DT, NX, NZ, PROFILE, mobile, silt, rafts, advanceTo }')(worker)
const surfaceBytes = 8 * 4 * PROFILE * (NZ + 1)
const start = surfaceBytes + NX * NZ + mobile.out.byteLength
assert.ok(!process.stdout.isTTY, 'Run via qa/foam-motion.py')
const {ticks, shifts} = JSON.parse(process.argv[2])
// A column of drained film with no additional entrainment. Only material
// exchange is advanced. Return the optical depth encoded by snapshot().
function decay() {
  const pool = shore({foam:true, train:false, first:0, power:0, oblique:0, entrainment:0, halfLife:3.5})
  const i = pool.stride*20+98, d = pool.foam.drained
  d[i] = .05
  const samples = []
  for (let t=0; t<=3500; t++) {
    if (t) pool.foam.fields(2*t)
    if ([0,350,700,1400,3500].includes(t)) {
      const depth = pool.h[i]*d[i]
      samples.push({seconds:t*2*DT, drained:Math.round(255*depth/(depth+.0035))/255})
    }
  }
  return samples
}
for (const tick of ticks) {
  assert.ok(Number.isInteger(tick) && tick > w.tick)
  advanceTo(tick)
  worker.onmessage({ data: { tick } })
  assert.equal(frame.tick, tick)
  const packet = Buffer.from(frame.buffer)
  const rafts = packet.subarray(start, packet.length - silt.out.byteLength)
  if (tick === ticks[0]) {
    process.stdout.write(JSON.stringify({ DT, NZ, PROFILE, surfaceBytes, raftBytes: rafts.length, decay: decay() }) + '\n')
  }
  process.stdout.write(packet.subarray(0, surfaceBytes))
  process.stdout.write(rafts)
}
// Rigid control. Move only the material centres of the last field. Keep
// their ages, strain, strength, and seeds constant and rebuild real bins.
const saved = rafts.records.slice()
for (const [dx, dz] of shifts) {
  for (let i = 0; i < saved.length; i += 12) {
    rafts.records[i] = saved[i] + dx
    rafts.records[i+1] = saved[i+1] + dz
  }
  const buf = new ArrayBuffer(rafts.byteLength)
  rafts.pack(buf)
  process.stdout.write(Buffer.from(buf))
}
