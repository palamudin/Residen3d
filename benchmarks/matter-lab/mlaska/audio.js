// Mlaska / Web Audio. The MP3 excerpts are embedded as mlaskaClips.
// CC0 1.0, details and URLs in audio/CREDITS.md and at the end of this file.
// The inline AllWeatherJS AudioWorklet is distributed under the MIT license.
/* MIT License

Copyright (c) 2026 Max Liebscher and AllWeatherJS contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
 */
function makeMlaskaSound(){
 const weatherModule="// Standalone AudioWorklet module. The same renderer runs offline without a DOM.\nconst tau = 2 * Math.PI\nconst controlFrames = 64\nconst thunderEnvelopeRate = 256\nconst thunderReflectionSeconds = [.17, .29, .46, .70, 1.01, 1.42, 1.96, 2.62]\nconst thunderReflectionGains = [.34, .27, .22, .17, .13, .095, .068, .046]\nconst thunderReflectionSides = [.27, -.23, .20, -.17, .14, -.12, .09, -.07]\nconst partial = (hz, rate) => 1 - Math.exp(-tau * hz / rate)\nconst fade = (x, y, t) => x + (y - x) * t\n\nfunction random(seed) {\n  let x = seed | 0 || 0x7bd4914f\n  return () => {\n    x ^= x << 13\n    x ^= x >>> 17\n    x ^= x << 5\n    return (x >>> 0) / 4294967296\n  }\n}\n\n// Interpolate between fresh targets instead of modulating with a periodic LFO.\nfunction drift(rng, seconds, rate) {\n  let u = 1, start = 0, end = rng(), speed\n  return () => {\n    if (u >= 1) {\n      start = end\n      end = rng()\n      speed = controlFrames / (rate * seconds * (.45 + rng()))\n      u -= 1\n    }\n    u += speed\n    return fade(start, end, u * u * (3 - 2 * u))\n  }\n}\n\n// Soft, filtered broadband air. Independent state keeps legacy weather beds\n// sample-identical when no directional gust controls are supplied.\nfunction windWash(rate, seed) {\n  const rng = random(seed), slow = partial(360, rate), body = partial(1320, rate)\n  let low = 0, mid = 0\n  return () => {\n    const x = 2 * rng() - 1\n    low += slow * (x - low)\n    mid += body * (x - mid)\n    return 1.65 * low + .74 * (mid - low)\n  }\n}\n\n// Broad, overlapping bands for the diffuse field. In the lee of a roof the\n// high spray dies away, leaving a hollow midrange and runoff in the spout.\nfunction texture(rate, rng, mix, detune) {\n  const a = partial(6850, rate), b = partial(2380, rate), c = partial(680, rate)\n  const d = partial(187, rate), e = partial(39, rate), r = Math.exp(-tau * 45 / rate)\n  let spray = 0, rustle = 0, roof = 0, wind = 0, dc = 0\n  let y = 0, z = 0, tone = 0, exciter = 0\n  return {\n    tune(hz) {\n      const omega = tau * hz * detune / rate\n      tone = 2 * r * Math.cos(omega)\n      exciter = (1 - r) * Math.sin(omega)\n    },\n    next() {\n      const x = 2 * rng() - 1\n      spray += a * (x - spray)\n      rustle += b * (spray - rustle)\n      roof += c * (rustle - roof)\n      wind += d * (roof - wind)\n      dc += e * (wind - dc)\n      const ring = tone * y - r * r * z + exciter * x\n      z = y\n      y = ring\n      return (spray - rustle) * mix.spray + (rustle - roof) * mix.rustle +\n        (roof - wind) * mix.roof + (wind - dc) * mix.wind + ring * mix.tone\n    }\n  }\n}\n\n// A damp impact excites a short, noisy transient and a rising air-bubble\n// resonance. Dry foliage just crackles. The pool is fixed, even in a gale.\nfunction impacts(rate, rng) {\n  const pool = Array.from({ length: 20 }, () => ({}))\n  const bend = partial(19, rate)\n  let active = 0\n  function tap(type, amount) {\n    if (active === pool.length) return\n    const v = pool[active++], size = rng(), depth = rng()\n    let hz, decay, sweep, grit, level, pan = 2 * rng() - 1\n    switch (type) {\n      case 'eaves':\n        hz = 533 + 1530 * size\n        decay = .006 + .009 * depth\n        sweep = .13 + .22 * size\n        grit = .92\n        level = .168\n        break\n      case 'pipe':\n        hz = 278 + 911 * size\n        decay = .005 + .007 * depth\n        sweep = .064 + .092 * size\n        grit = 1.09\n        level = .078\n        pan = .49 + .19 * pan\n        break\n      case 'roof':\n        hz = 210 + 640 * size\n        decay = .004 + .009 * depth\n        sweep = .032\n        grit = 1.24\n        level = .073\n        break\n      case 'leaf':\n        hz = 1500\n        decay = .006 + .009 * depth\n        sweep = 0\n        grit = 1\n        level = .046\n        break\n      default:\n        hz = 710 + 2340 * size\n        decay = .0018 + .004 * depth\n        sweep = .16\n        grit = 1.24\n        level = .084\n    }\n    const angle = tau * Math.min(hz / rate, .29)\n    const r = Math.exp(-1 / (decay * rate))\n    const gain = level * amount * (.28 + .72 * depth * depth)\n    v.frames = Math.ceil(6 * decay * rate)\n    v.y = type === 'leaf' ? 0 : Math.sin(angle) * (type === 'eaves' ? .61 : 1)\n    v.z = 0\n    v.step = 2 * r * Math.cos(angle)\n    v.target = 2 * r * Math.cos(angle * (1 + sweep))\n    v.damping = r * r\n    v.grit = grit\n    v.loss = type === 'leaf' ? r : Math.exp(-1 / (rate * .0024))\n    v.splash = type === 'eaves'\n    if (v.splash) {\n      // The short body of a wet impact and one weaker satellite splash.\n      const pitch = tau * (204 + 468 * depth) / rate\n      const sustain = Math.exp(-1 / (rate * .008))\n      v.lag = Math.round((.007 + .017 * size) * rate)\n      v.bump = Math.sin(pitch) * .52\n      v.last = 0\n      v.coefficient = 2 * sustain * Math.cos(pitch)\n      v.loss2 = sustain * sustain\n    }\n    v.left = gain * Math.sqrt(1 - pan)\n    v.right = gain * Math.sqrt(1 + pan)\n  }\n  function add(left, right, i) {\n    for (let j = active - 1; j >= 0; --j) {\n      const v = pool[j]\n      let x = v.y + v.grit * (2 * rng() - 1)\n      if (v.splash) {\n        if (--v.lag === 0) v.grit += .25\n        x += v.bump\n        const bump = v.coefficient * v.bump - v.loss2 * v.last\n        v.last = v.bump\n        v.bump = bump\n      }\n      v.grit *= v.loss\n      const y = v.step * v.y - v.damping * v.z\n      v.z = v.y\n      v.y = y\n      v.step += bend * (v.target - v.step)\n      left[i] += x * v.left\n      right[i] += x * v.right\n      if (--v.frames <= 0) {\n        pool[j] = pool[--active]\n        pool[active] = v\n      }\n    }\n  }\n  return { tap, add, get active() { return active } }\n}\n\n// A lightning strike has a broadband, splintering front, a delayed pressure\n// body and short filtered reflections. Envelopes and its echo line are made\n// once per strike; the render callback only advances fixed-size DSP state.\nfunction discharge({ arrival, distance, pan, strength }, rate, seed) {\n  const rng = random(seed), start = Math.round(arrival * rate)\n  const metres = Math.max(0, distance), air = 1 / (1 + metres / 430)\n  // White noise feeds fixed-width bands. Compensate for the lower noise\n  // density per Hz at a higher sample rate.\n  const distanceGain = strength / Math.hypot(1, metres / 1660)\n  const level = .36 * Math.sqrt(rate / 48000) * distanceGain\n  const crackAir = air ** .78, bodyAir = air ** .32\n  const leftPan = Math.sqrt(1 - .88 * pan), rightPan = Math.sqrt(1 + .88 * pan)\n  // Only the envelope is subsampled. The pressure signal and the onset\n  // sample run on the audio clock, including on high-rate devices.\n  const crackRate = Math.min(8000, rate)\n  const crack = new Float32Array(Math.ceil(.23 * crackRate) + 1)\n  for (let i = 1; i < crack.length; ++i) {\n    const t = i / crackRate\n    crack[i] = (1 - Math.exp(-t / .0008)) * Math.exp(-t / .052)\n  }\n  // Fine, deterministic crackles make the leading edge rattle instead of\n  // sounding like a single click. This work happens only when a flash lands.\n  for (let i = 0; i < 30; ++i) {\n    const center = Math.round((.003 + .16 * rng() ** 1.18) * crackRate)\n    const decay = (.002 + .009 * rng()) * crackRate\n    const amount = .07 + .24 * rng()\n    const end = Math.min(crack.length, center + Math.ceil(5.5 * decay))\n    let tail = amount\n    const loss = Math.exp(-1 / decay)\n    for (let j = center; j < end; ++j) {\n      crack[j] += tail\n      tail *= loss\n    }\n  }\n\n  const body = new Float32Array(Math.ceil(4.3 * thunderEnvelopeRate) + 1)\n  const bodyDecay = 1.14 + 1.69 * (1 - air)\n  // Different parts of a long channel arrive in clusters. A second,\n  // slower swell across the valley keeps the roll from becoming a hiss.\n  const claps = [[0, 1, .14], [.105 + rng() * .17, .78, .23],\n    [.42 + rng() * .25, .6, .28], [1 + rng() * .49, .64, .37],\n    [1.95 + rng() * .54, .48, .47]]\n  const duck = new Float32Array(4 * thunderEnvelopeRate + 1)\n  for (let i = 0; i < body.length; ++i) {\n    const t = i / thunderEnvelopeRate - .025\n    if (t > 0) {\n      const tail = t > 3.9 ? Math.max(0, (4.3 - t) / .4) : 1\n      let rumble = .41 * Math.exp(-t / bodyDecay)\n      for (const [time, gain, decay] of claps) {\n        const age = t - time\n        if (age >= 0) rumble += gain * (1 - Math.exp(-age / (.009 + time * .1))) * Math.exp(-age / decay)\n      }\n      body[i] = (1 - Math.exp(-t / .016)) * rumble * tail\n    }\n  }\n  for (let i = 0; i < duck.length; ++i) {\n    const t = i / thunderEnvelopeRate\n    const onset = 1 - Math.exp(-t / .006)\n    duck[i] = onset * (.53 * Math.exp(-t / .26) + .57 * Math.exp(-Math.max(0, t - .035) / 1.06))\n  }\n\n  const echo = new Float32Array(Math.ceil(rate * 3.75))\n  const echoDelay = new Uint32Array(thunderReflectionSeconds.length)\n  const echoGain = new Float32Array(thunderReflectionSeconds.length)\n  const echoLeft = new Float32Array(thunderReflectionSeconds.length)\n  const echoRight = new Float32Array(thunderReflectionSeconds.length)\n  const echoCut = new Float32Array(thunderReflectionSeconds.length)\n  const echoState = new Float32Array(thunderReflectionSeconds.length)\n  const delayScale = .82 + .58 * (1 - air)\n  let echoHz = 460 + 1950 * air\n  for (let i = 0; i < thunderReflectionSeconds.length; ++i) {\n    echoDelay[i] = Math.round(thunderReflectionSeconds[i] * delayScale * rate)\n    echoGain[i] = thunderReflectionGains[i]\n    const echoPan = Math.max(-1, Math.min(1, pan * .72 + thunderReflectionSides[i]))\n    echoLeft[i] = Math.sqrt(1 - .88 * echoPan)\n    echoRight[i] = Math.sqrt(1 + .88 * echoPan)\n    echoCut[i] = partial(echoHz, rate)\n    echoHz *= .81\n  }\n\n  const lowCut = partial(82, rate), deepCut = partial(31, rate)\n  const bodyCut = partial(220 + 160 * air, rate)\n  const presenceCut = partial(Math.min(1800, rate * .34), rate)\n  const highCut = partial(Math.min(6200, rate * .43), rate)\n  const echoFeedCut = partial(Math.min(3900, rate * .32), rate)\n  const dcCut = partial(8, rate)\n  const shelterRate = 1 - Math.exp(-1 / (rate * .16))\n  let low = 0, deep = 0, chest = 0, mid = 0, presence = 0, high = 0, dc = 0, echoFeed = 0, inside\n\n  function envelopeAt(values, sample, frequency = thunderEnvelopeRate) {\n    const position = sample * frequency / rate\n    const index = Math.floor(position)\n    if (index < 0 || index >= values.length - 1) return 0\n    return fade(values[index], values[index + 1], position - index)\n  }\n  function duckAt(frame) {\n    const value = envelopeAt(duck, frame - start)\n    return value * distanceGain\n  }\n  function add(outputL, outputR, frame, shelter) {\n    const first = Math.max(0, start - frame)\n    const end = Math.min(outputL.length, start + 8 * rate - frame)\n    inside ??= shelter\n    for (let i = first; i < end; ++i) {\n      const sample = frame + i - start\n      if (sample < 0) continue\n      inside = fade(inside, shelter, shelterRate)\n      const noise = 2 * rng() - 1\n      low += lowCut * (noise - low)\n      deep += deepCut * (low - deep)\n      mid += bodyCut * (noise - mid)\n      chest += bodyCut * (mid - chest)\n      presence += presenceCut * (noise - presence)\n      high += highCut * (noise - high)\n\n      const crackEnv = sample < .23 * rate ? envelopeAt(crack, sample, crackRate) : 0\n      const bodyEnv = envelopeAt(body, sample)\n      const crackle = crackEnv * (\n        .56 * crackAir * (high - presence) +\n        .87 * bodyAir * (presence - mid) +\n        .25 * (mid - low)\n      ) * (1 - .68 * inside)\n      // The steep upper roll-off separates the bass wave from the rain.\n      // Keep some attack above 200 Hz for small loudspeakers.\n      const pressure = bodyEnv * (\n        7.8 * (low - deep) + 3.2 * (chest - low) + .37 * bodyAir * (mid - chest)\n      ) * (1 - .22 * inside)\n      const direct = level * (4.38 * crackle + 2.23 * pressure)\n      dc += dcCut * (direct - dc)\n      const audible = direct - dc\n\n      echoFeed += echoFeedCut * (audible - echoFeed)\n      echo[sample % echo.length] = echoFeed\n      let reflectionL = 0, reflectionR = 0\n      for (let j = 0; j < echoDelay.length; ++j) {\n        const delay = echoDelay[j]\n        if (sample < delay) continue\n        const delayed = echo[(sample - delay) % echo.length]\n        echoState[j] += echoCut[j] * (delayed - echoState[j])\n        const reflected = echoState[j] * echoGain[j]\n        reflectionL += reflected * echoLeft[j]\n        reflectionR += reflected * echoRight[j]\n      }\n      outputL[i] += audible * leftPan + reflectionL\n      outputR[i] += audible * rightPan + reflectionR\n    }\n  }\n  return { add, duckAt, start, end: start + 8 * rate }\n}\n\nfunction limit(x) {\n  const over = Math.abs(x) - .72\n  return over <= 0 ? x : Math.sign(x) * (.72 + .24 * over / (.24 + over))\n}\n\n/** Internal PCM engine, also used to verify the worklet in a headless host. */\nexport function weatherMixer(rate, seed, initial) {\n  const rng = random(seed ^ 0x338f4711), bolts = random(seed ^ 0x1ea866b1)\n  const eddy = drift(rng, 2.71, rate), flicker = drift(rng, .27, rate)\n  const mix = {}, left = texture(rate, random(seed ^ 0x4248f72f), mix, .966)\n  const right = texture(rate, random(seed ^ 0xa2c021aa), mix, 1.037)\n  const drops = impacts(rate, random(seed ^ 0x432fec31))\n  const wash = windWash(rate, seed ^ 0x6a09e667)\n  const thunder = []\n  const scale = Math.sqrt(rate / 48000), interval = controlFrames / rate\n  const smooth = 1 - Math.exp(-interval / .16)\n  const runOn = 1 - Math.exp(-interval / .52), runOff = 1 - Math.exp(-interval / 2.4)\n  let target = initial, head = 0, remain = 0\n  let wet = 0, wind = 0, storm = 0, snow = 0, shelter = 0, drips = 0, gutter = 0\n  let canopy = 0, dry = 0, bare = 0, spatter = 0, splash = 0, pipe = 0, leaf = 0\n  let front = 0, windPan = 0, gust = 0\n  let shower = rng(), drip = rng(), trickle = rng(), brush = rng(), strength = 0\n  const wait = () => -Math.log(Math.max(.000001, rng()))\n  function control() {\n    wet = fade(wet, target.rain, smooth)\n    wind = fade(wind, target.wind, smooth)\n    snow = fade(snow, target.snow, smooth)\n    storm = fade(storm, target.storm, smooth)\n    shelter = fade(shelter, target.shelter, smooth)\n    const caught = wet * shelter\n    const eaves = target.drips ?? caught\n    const downpipe = target.gutter ?? .74 * caught * wet\n    drips = fade(drips, eaves, target.drips === null && eaves < drips ? runOff : runOn)\n    gutter = fade(gutter, downpipe, target.gutter === null && downpipe < gutter ? runOff : runOn)\n    canopy = fade(canopy, target.season === 0 ? 1 : target.season === 1 ? .63 : .17, smooth)\n    dry = fade(dry, target.season === 2 ? 1 : 0, smooth)\n    bare = fade(bare, target.season === 3 ? 1 : 0, smooth)\n    gust = eddy()\n    const leaves = flicker()\n    const targetGust = target.gust ?? 0\n    front = fade(front, targetGust, 1 - Math.exp(-interval / (targetGust > front ? .34 : .78)))\n    windPan = fade(windPan, target.windPan ?? 0, 1 - Math.exp(-interval / .58))\n    const breeze = (.48 + .74 * gust + .24 * leaves) * (wind + storm * .56) * (1 - .65 * shelter)\n    const veil = wet * (.86 + .21 * leaves) * (1 - .81 * shelter)\n    const soft = 1 - .65 * snow\n    mix.spray = scale * (.139 * veil + .015 * gutter +\n      breeze * (.022 * canopy + .037 * dry * leaves) * soft + .0014 * snow)\n    mix.rustle = scale * (.221 * veil + .089 * gutter + .046 * caught +\n      breeze * (.036 + .109 * canopy + .147 * dry * leaves) * soft + .004 * snow * (1 + leaves))\n    mix.roof = scale * (.29 * veil + .273 * caught + .218 * gutter + .26 * breeze)\n    mix.wind = scale * (.11 * wet + .232 * caught + breeze * (.73 + .33 * storm))\n    mix.tone = scale * breeze * (.071 + .32 * bare + .27 * storm)\n    left.tune(247 + 145 * gust + storm * 184)\n    right.tune(231 + 141 * gust + storm * 184)\n    strength = Math.sqrt(wet)\n    spatter = (9 * strength + 99 * wet * wet) / rate\n    splash = drips * (2.34 + 2.82 * leaves) / rate\n    pipe = gutter * (17 + 10 * gust) / rate\n    leaf = breeze * (dry * (5 + 23 * leaves) + canopy * 2) * (1 - wet) / rate\n    remain = controlFrames\n  }\n\n  function ambience(l, r) {\n    for (let i = 0; i < l.length; ++i) {\n      if (!remain) control()\n      --remain\n      const a = left.next(), b = right.next()\n      l[i] = .98 * a + .18 * b\n      r[i] = .98 * b + .18 * a\n      if ((shower -= spatter) <= 0) {\n        drops.tap(rng() < shelter ? 'roof' : 'rain', .39 + .61 * strength)\n        shower += wait()\n      }\n      if ((drip -= splash) <= 0) { drops.tap('eaves', .45 + .55 * drips); drip += wait() }\n      if ((trickle -= pipe) <= 0) { drops.tap('pipe', .32 + .68 * gutter); trickle += wait() }\n      if ((brush -= leaf) <= 0) { drops.tap('leaf', .62 + .38 * dry); brush += wait() }\n      if (drops.active) drops.add(l, r, i)\n      // Smooth equal-power panning lets a gust cross the listener. The\n      // filtered noise has no tuned partials or attack transient to clang.\n      if (front > .0001) {\n        const wind = wash() * front * (.22 + .12 * gust)\n        const angle = (windPan + 1) * Math.PI * .25\n        l[i] += wind * Math.cos(angle)\n        r[i] += wind * Math.sin(angle)\n      }\n    }\n  }\n  function render(l, r, frame = head) {\n    head = frame + l.length\n    const silent = !(target.rain || target.wind || target.snow || target.storm || target.drips || target.gutter || target.gust) &&\n      !drops.active && front < 1e-6 && wet + wind + storm + snow + drips + gutter < 1e-6\n    if (silent) {\n      l.fill(0)\n      r.fill(0)\n      if (!thunder.length) return\n    } else ambience(l, r)\n    if (thunder.length) {\n      for (let i = 0; i < l.length; ++i) {\n        let activity = 0\n        for (let j = 0; j < thunder.length; ++j) {\n          activity = Math.max(activity, thunder[j].duckAt(frame + i))\n        }\n        const foreground = 1 - .77 * activity\n        l[i] *= foreground\n        r[i] *= foreground\n      }\n    }\n    for (let i = thunder.length - 1; i >= 0; --i) {\n      const event = thunder[i]\n      if (event.start < head) event.add(l, r, frame, target.shelter)\n      if (event.end <= head) thunder.splice(i, 1)\n    }\n    for (let i = 0; i < l.length; ++i) {\n      l[i] = limit(l[i])\n      r[i] = limit(r[i])\n    }\n  }\n  return {\n    render,\n    update(state) { target = state },\n    strike(flash) {\n      if (!flash || thunder.length >= 8) return\n      const { arrival, distance, pan, strength } = flash\n      // A non-finite arrival would never leave the queue and its envelope\n      // would turn every following sample into NaN. Ignore unusable events\n      // and clamp the rest like the controller does before posting them.\n      if (!Number.isFinite(arrival) || !Number.isFinite(strength) || strength <= 0) return\n      thunder.push(discharge({\n        arrival: Math.max(0, arrival),\n        distance: Number.isFinite(distance) ? Math.max(0, distance) : 1200,\n        pan: Number.isFinite(pan) ? Math.min(1, Math.max(-1, pan)) : 0,\n        strength: Math.min(1, strength)\n      }, rate, (bolts() * 4294967296) | 0))\n    }\n  }\n}\n\nif (typeof AudioWorkletProcessor !== 'undefined') {\n  registerProcessor('allweather-sound-v1', class extends AudioWorkletProcessor {\n    constructor({ processorOptions: { seed, state } }) {\n      super()\n      this.mix = weatherMixer(sampleRate, seed, state)\n      this.port.onmessage = ({ data }) => {\n        if (data.end) this.mix = null\n        else if (data.flush) this.port.postMessage(true)\n        else if (data.weather) this.mix?.update(data.weather)\n        else if (data.strike) this.mix?.strike(data.strike)\n      }\n    }\n    process(_, outputs) {\n      if (!this.mix) return false\n      this.mix.render(outputs[0][0], outputs[0][1], currentFrame)\n      return true\n    }\n  })\n}\n"
 const clips=typeof mlaskaClips==='object'?mlaskaClips:{}
 const rate=1/24, clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,Number.isFinite(v)?v:0))
 const smooth=(a,b,v)=>{let s=clamp((v-a)/(b-a));return s*s*(3-2*s)}
 const normal=(h,m,s)=>Math.exp(-.5*((h-m)/s)**2)
 let rng=0x17bc4681
 const rand=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return (rng>>>0)/4294967296}
 const range=(a,b)=>a+rand()*(b-a)
 let diveFilter,ctx,master,sum,enabled=false,pending=null,failed=false,ready=false,muting=false
 let weather,synthetic=false,badClips=0,active=0,hold=0,next=0,hidden=false
 const state={seconds:0,hour:15.6,rain:0,snow:0,wind:6.8,wet:0,cover:.52,volume:.8,
              surge:0,stones:0,eye:[7,1,1],front:[-1,0,-.5],paused:false}
 const beds={},samples={},emitAt={},events={}
 let seaEnvelope=0,rockEnvelope=0,lastSurge=0,lastUpdate=0,numEvents=0
 function gain(dest,level=0){
  const g=ctx.createGain();g.gain.value=level;g.connect(dest);return g
 }
 function filter(dest,hz,kind='lowpass',q=.68){
  let f=ctx.createBiquadFilter();f.type=kind;f.frequency.value=hz;f.Q.value=q;f.connect(dest);return f
 }
 function drift(p,v,tc=.1){
  if(!Number.isFinite(v))return
  p.setTargetAtTime(v,ctx.currentTime,tc)
 }
 function buffer(n,fn,hz=32000){
  const out=ctx.createBuffer(1,Math.floor(n*hz),hz)
  const y=out.getChannelData(0)
  for(let i=0;i<y.length;i++)y[i]=fn(i/hz,i)
  return out
 }
 function noise(){
  let last=0
  return buffer(2.31,()=>{const w=2*rand()-1;last=.991*last+.009*w;return .347*(w-last)})
 }
 function clickBank(){
  // Pebbles of different sizes have different modes and ring-down constants.
  // Make 12 short grains once. No JS DSP runs in the render loop.
  for(let j=0;j<12;j++){
   const f=range(1100,2450),t=range(.002,.011),ratio=range(1.44,2.33)
   samples['tap'+j]=buffer(.073,s=>{
    const q=s*6.2831853*f
    return (.35*Math.sin(q)+.26*Math.sin(q*ratio)+.12*Math.sin(q*3.23))*
           Math.exp(-s/t)+.27*(2*rand()-1)*Math.exp(-s/.0014)
   })
  }
 }
 function loop(key,b,tempo,hz,kind='lowpass'){
  const node=ctx.createBufferSource(),pan=ctx.createStereoPanner(),vol=gain(sum)
  const f=filter(pan,hz,kind)
  pan.connect(vol);node.buffer=b;node.loop=true;node.connect(f)
  node.playbackRate.value=tempo;node.start(0,rand()*b.duration)
  beds[key]={vol,pan,f,node}
 }
 function voice(name,amp,pan,hz,tempo,tc=.23){
  const b=beds[name];if(!b)return
  drift(b.vol.gain,clamp(amp,0,1.7),tc)
  drift(b.pan.pan,clamp(pan,-.96,.96),.095)
  drift(b.f.frequency,clamp(hz,80,15500),.24)
  if(tempo!=null)drift(b.node.playbackRate,tempo,.82)
 }
 function fragment(key,strength,pan,tempo,duration,when=0,offset,hz=12000){
  const b=samples[key]
  if(!b||strength<.0015||active>=26)return
  const src=ctx.createBufferSource(),field=ctx.createStereoPanner(),v=ctx.createGain()
  const tint=filter(field,hz)
  field.connect(v);v.connect(sum)
  const span=Math.min(b.duration,duration*tempo)
  const start=offset==null?rand()*(b.duration-span):clamp(offset,0,b.duration-span)
  const time=ctx.currentTime+.008+when,length=span/tempo,fade=Math.min(.19,length*.29)
  src.buffer=b;src.playbackRate.value=tempo;src.connect(tint)
  field.pan.value=clamp(pan,-.97,.97)
  const fast=key.startsWith('tap')
  if(fast)v.gain.value=strength
  else{
   v.gain.setValueAtTime(0,time)
   v.gain.linearRampToValueAtTime(strength,time+Math.min(.057,fade*.7))
   v.gain.setValueAtTime(strength,time+length-fade)
   v.gain.linearRampToValueAtTime(0,time+length)
  }
  src.onended=()=>{active--;src.disconnect();tint.disconnect();field.disconnect();v.disconnect()}
  src.start(time,start,span);active++;numEvents++
  const event=fast?'impact':key;events[event]=(events[event]||0)+1
 }
 function weatherFallback(){
  if(synthetic)return
  if(weather){weather.disconnect();weather.port.postMessage({end:true});weather=null}
  synthetic=true
  const w=noise()
  loop('air',w,1.15,720)
  loop('spray',w,.98,3500,'bandpass')
  loop('snowDust',w,.7,1150,'bandpass')
 }
 async function startWeather(){
  let url
  try{
   if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw Error('No AudioWorklet')
   // file: pages have opaque origins. Chromium refuses a blob worklet
   // there, so keep the module self-contained as a data URI for that case.
   const data='data:text/javascript;charset=utf-8,'+encodeURIComponent(weatherModule)
   url=URL.createObjectURL(new Blob([weatherModule],{type:'text/javascript'}))
   const local=globalThis.location?.protocol==='file:'
   try{await ctx.audioWorklet.addModule(local?data:url)}
   catch(e){await ctx.audioWorklet.addModule(local?url:data)}
   const node=new AudioWorkletNode(ctx,'allweather-sound-v1',{numberOfInputs:0,
    numberOfOutputs:1,outputChannelCount:[2],processorOptions:{seed:218,
    state:{rain:0,wind:0,storm:0,snow:0,shelter:0,drips:null,gutter:null,season:0,windPan:0,gust:0}}})
   node.onprocessorerror=weatherFallback
   weather=node
   weather.connect(gain(sum,.64))
  }catch(e){weatherFallback()}
  finally{if(url)URL.revokeObjectURL(url)}
 }
 async function load(){
  const work=startWeather()
  for(const key of Object.keys(clips)){
   try{
    const raw=atob(clips[key]),b=new Uint8Array(raw.length)
    for(let i=0;i<b.length;i++)b[i]=raw.charCodeAt(i)
    const sample=await ctx.decodeAudioData(b.buffer)
    samples[key]=sample
    if(['lap','shore','patio','camp','crickets','pond','hvar','cicadas'].includes(key))
     loop(key,sample,1,11300)
   }catch(e){badClips++}
  }
  await work;ready=true
 }
 function begin(){
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
  if(!Audio)throw Error('Web Audio unavailable')
  ctx=new Audio({latencyHint:'interactive'})
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-11;limiter.knee.value=9;limiter.ratio.value=8
  limiter.attack.value=.002;limiter.release.value=.22
  limiter.connect(ctx.destination)
  diveFilter=filter(limiter,19400);master=gain(diveFilter);sum=gain(master,1.22)
  const foam=noise()
  loop('swell',foam,.81,245)
  loop('foam',foam,1.1,2550,'bandpass')
  clickBank()
  document.addEventListener('visibilitychange',()=>{hidden=document.hidden;gate()})
 }
 function gate(){
  if(!ctx)return
  const mute=!enabled||hidden||state.paused
  if(mute===muting)return
  muting=mute
  clearTimeout(hold)
  if(mute){
   drift(master.gain,0,.026)
   hold=setTimeout(()=>{if(muting&&ctx.state==='running')ctx.suspend().catch(()=>{})},164)
  }else{
   if(ctx.state==='suspended')ctx.resume().catch(()=>{})
   next=0
  }
 }
 async function enable(on=true){
  enabled=!!on
  if(!enabled){gate();return false}
  try{
   if(!ctx)begin()
   failed=false;muting=false;clearTimeout(hold)
   const running=ctx.resume()
   if(!pending)pending=load()
   await running;gate();tick()
   await pending;next=0;tick()
   return enabled
  }catch(e){
   enabled=false;failed=true;gate()
   console.warn('Mlaska sound unavailable',e)
   return false
  }
 }
 function pulse(id,t,min,max,fn){
  const at=emitAt[id]
  if(at==null){emitAt[id]=t+range(.28,max*.42);return}
  if(t<at)return
  emitAt[id]=t+range(min,max)
  fn()
 }
 function tick(){
  if(!ctx||!enabled||muting||ctx.state!=='running')return
  const t=ctx.currentTime
  if(t<next)return
  next=t+rate
  const dt=clamp(t-lastUpdate,.001,.19);lastUpdate=t
  const {eye,front}=state,[x,y,z]=eye
  const hour=((state.hour%24)+24)%24
  // Use the same sun elevation and seasonal declination as weather.js.
  const day=typeof nightFactor==='function'?1-nightFactor(hour,clamp(state.snow)):
    smooth(4.88,6.45,hour)*(1-smooth(18.85,20.18,hour))
  const twilight=normal(hour,5.67,.88)+normal(hour,19.43,.97)
  const morning=normal(hour,6.52,1.59),evening=normal(hour,18.48,1.48)
  const guests=smooth(6.19,10,hour)*(1-smooth(19.85,23.35,hour))
  const patio=.68*normal(hour,12.64,1.55)+normal(hour,19.34,1.81)+.34*normal(hour,8.4,1.07)
  const wet=clamp(state.wet),wind=clamp(state.wind/16),rain=clamp(state.rain),snow=clamp(state.snow)
  const wild=(1-.91*rain)*(1-.95*snow)*(1-.61*wind)
  const storm=smooth(.47,.91,rain)*smooth(.45,.87,state.cover)
  const f=1/Math.max(.01,Math.hypot(front[0],front[2]))
  const az=(a,b)=>clamp((-(a-x)*front[2]+(b-z)*front[0])*f/Math.max(2.2,Math.hypot(a-x,b-z)),-.94,.94)
  const dist=(a,b)=>Math.hypot(a-x,b-z,.82*(y-2))
  const near=(d,m)=>1/(1+(d/m)**1.65)
  const dx=clamp(x,-11,11),contact=dist(dx,-.008*dx*dx)
  const sand=near(contact,13),littoral=near(contact,34)
  const cafe=dist(-35,-34),awning=dist(-12,8),camp=dist(7,8),dock=dist(32,-57)
  const campEdge=Math.min(cafe,awning,camp,dist(-26,-10),dist(24,-5),dist(43,-34),dist(-48,-43))
  const tree=near(campEdge,41)
  const bay=near(Math.min(contact,dist(-36,-49),dock,dist(-19,-27),dist(16,-5)),51)
  const shelter=.9*near(cafe,6)+.51*near(awning,4)+.44*near(camp,4)
  const surround=.13+.87*bay
  // Signed gust is sampled at the camera from the same field that bends the crowns.
  const b=-.574*x+.819*z,u=.819*x+.574*z-(state.seconds*1.25+.67*(state.windRun??state.seconds*state.wind))
  const gust=clamp(state.gust??(.04+.58*Math.sin(.189*u+.41*Math.sin(.122*b))+
    .3*Math.sin(.395*u+.131*b)+.08*Math.sin(.714*u-.205*b)),-1,1)
  const localWind=clamp(wind*(1-.34*tree)*(1+.355*gust))
  const breeze=clamp((-.819*front[2]+.574*front[0])*f,-1,1)
  const surge=clamp(state.surge),stones=clamp(state.stones)
  lastSurge=seaEnvelope
  seaEnvelope+=(surge-seaEnvelope)*(1-Math.exp(-dt/(surge>seaEnvelope?.057:.327)))
  rockEnvelope=Math.max(stones,rockEnvelope*Math.exp(-dt/.146))
  const wave=seaEnvelope
  if(weather){
   const exposed=clamp(shelter)
   weather.port.postMessage({weather:{rain,snow,wind:localWind,storm,shelter:exposed,
    drips:exposed*wet*(.18+.82*rain),gutter:cafe<9?wet*rain*.46:0,
    season:snow>.02?3:0,windPan:breeze,gust:clamp(wind*(.29+.45*storm+.54*gust))}})
  }else if(synthetic){
   voice('air',.62*localWind+.18*rain,.54*breeze,340+910*localWind)
   voice('spray',rain*(.31-.21*clamp(shelter)),.17*breeze,2900+1750*rain)
   voice('snowDust',.049*snow,.17*breeze,1570)
  }
  const seaPan=az(dx,-1.45)
  const bright=1-.51*snow
  voice('shore',(.19+.15*wind+.23*wave)*littoral*bright,az(-9,-2)*.62,1700+8870*littoral,.86+.27*wind+.076*wave)
  voice('lap',(.14+.13*wind+.21*sand)*surround*bright,az(13,-6)*.69,1620+7720*bay,.915+.177*wind)
  voice('swell',(.22+.45*wind+.89*wave*sand)*surround,seaPan*.34,190+246*wave+164*wind,1,.105)
  voice('foam',(.05+.099*wind+.59*wave)*littoral*bright,seaPan*.66,1800+2210*wave+.59*stones*900,.97+.16*wind,.079)
  // The terrace fills around meals. The pitches come alive later in the morning.
  const outside=(1-.73*rain)*(1-.86*snow)
  voice('patio',(.36*patio+.065*guests)*near(cafe,34)*outside,az(-35,-34)*.83,780+1710*near(cafe,16))
  voice('camp',(.17*guests+.068*normal(hour,11,2.6))*near(awning,27)*outside,az(-12,8)*.88,710+1590*near(awning,16))
  const shade=.12+.88*tree, summer=wild*(1-.4*state.cover)*shade
  voice('hvar',(.23*morning+.072*twilight+.043*day)*summer,az(11,16)*.76,7600+4270*tree)
  voice('cicadas',(.18*normal(hour,14,3.4)+.035*day)*summer,az(-24,-16)*.79,6300+5850*tree)
  voice('crickets',.245*(1-day)*summer,az(-8,9)*.67,6800+4910*tree)
  voice('pond',.166*(1-day)*summer,az(20,-10)*.67,5900+4280*tree)
  const submerged=smooth(.0,.31,-y)
  drift(diveFilter.frequency,19400*Math.exp(-3.66*submerged),.056)
  drift(master.gain,clamp(state.volume)*.91*(1.-.29*submerged),.075)
  if(!ready)return
  // Short excerpts are selected independently at each burst. Falling wave
  // amplitude briefly exposes more of the gravel during the runback.
  const agitation=rockEnvelope*sand
  if(agitation>.009 && t>=(emitAt.rock||0)){
   const returning=wave<lastSurge
   const pan=seaPan*.54+range(-.35,.35)
   const energy=Math.sqrt(agitation)
   const amount=(returning?.33:.22)*energy
   fragment('shingle',amount,pan,range(.84,1.19),range(.13,.43),.02,undefined,4700+energy*6300)
   fragment('roll',.33*energy,pan+.11,range(.79,1.16),range(.21,.63),0,undefined,6200+energy*4900)
   for(let i=0;i<1+Math.floor(energy*5);i++){
    fragment('tap'+Math.floor(rand()*12),energy*range(.037,.123),pan+range(-.23,.23),range(.57,1.22),.137,range(.003,.18))
   }
   emitAt.rock=t+range(.148,.27)*(1.34-.54*energy)
  }
  pulse('bird',t,4.3,17,()=>{
    const strength=(.11*day+.34*morning+.19*evening+.039*(1-day))*wild*shade
    const a=rand()>.46
    fragment(a?'birds':'blackbird',strength,az(a?-17:8,a?9:17)*.73+range(-.18,.18),
     range(.923,1.076),range(2.13,5.3),0,undefined,5000+6000*tree)
  })
  pulse('flight',t,10,26,()=>{
   fragment('bats',(.079*(1-day)+.13*twilight)*wild*shade,range(-.88,.88),range(.81,1.13),range(.39,1.25))
  })
  pulse('fish',t,7.1,23.6,()=>{
   fragment('fish',(.072+.228*(1-day)+.103*twilight)*bay*wild,az(x+range(-12,12),z-range(2,10))*.92,
    range(.76,1.13),range(.66,1.67),0,range(.06,1.83),4150+5140*bay)
  })
 }
 function update(patch){
  if(patch)Object.assign(state,patch)
  if(!enabled||!ctx)return
  gate();tick()
 }
 function flash({distance=1200,pan=0,strength=.8}={}){
  if(!weather||muting||!enabled)return
  const d=clamp(distance,0,16000)
  weather.port.postMessage({strike:{arrival:ctx.currentTime+d/343,distance:d,pan:clamp(pan,-1,1),strength:clamp(strength)}})
 }
 const status=()=>failed?'Unavailable':!enabled?'Off':!ready?'Loading…':muting?'Paused':
   (synthetic?'On · fallback':badClips?'On · partial':'On')
 return {enable,update,flash,status,inspect:()=>({status:status(),events:{...events},active,
  sources:Math.max(0,Object.keys(samples).length-12),weather:!!weather,dropped:badClips,bursts:numEvents})}
}
/* # Mlaska sound bank

The following Freesound recordings were released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Each recording was excerpted from a public MP3 preview, converted to mono at 32 kHz, band-limited and gain matched. Beds include an equal-power overlap. The scene dynamically layers, filters, pans and retimes the recordings. They illustrate the setting. The Hvar recording was made in Sveta Nedjelja, away from the camp.

| Local sound | Recording | Recordist or contributor | Source segment |
|---|---|---|---|
| shore.mp3 | [Anaga beach waves and pebbles](https://freesound.org/people/Odalvos/sounds/689992/) | Odalvos | 7–36 s |
| lap.mp3 | [Small waves on shingle beach](https://freesound.org/people/timsc/sounds/367479/) | timsc | 51–73 s |
| shingle.mp3 | [Rolling stones into ocean water](https://freesound.org/people/rucisko/sounds/164764/) | rucisko | 2.25–7.15 s |
| roll.mp3 | [Slow Pebble Tumble](https://freesound.org/people/bbrocer/sounds/398698/) | bbrocer | 0.01–0.975 s |
| patio.mp3 | [Outdoors Walla](https://freesound.org/people/IENBA/sounds/834339/) | IENBA | 1–36 s |
| camp.mp3 | [Crowd talking and murmur](https://freesound.org/people/trezz77/sounds/546676/) | trezz77 | 5–28 s |
| hvar.mp3 | [Dawn cicadas in Sveta Nedjelja, Hvar, Croatia](https://freesound.org/people/GirlWithSoundRecorder/sounds/827223/) | GirlWithSoundRecorder | 6–30 s |
| cicadas.mp3 | [Cicadas in Korčula, Croatia](https://freesound.org/people/GirlWithSoundRecorder/sounds/747226/) | GirlWithSoundRecorder | 4–23 s |
| crickets.mp3 | [Midnight field crickets](https://freesound.org/people/sengjinn/sounds/175020/) | sengjinn | 18–41 s |
| pond.mp3 | [Summer evening near a small lake](https://freesound.org/people/Kukensius/sounds/320227/) | Kukensius | 47–64 s |
| birds.mp3 | [Birds singing in Pakoštane, Croatia](https://freesound.org/people/vkrajcin/sounds/684892/) | vkrajcin | 15–28 s |
| blackbird.mp3 | [Blackbird](https://freesound.org/people/Kimskell/sounds/628029/) | Kimskell | 20–31 s |
| fish.mp3 | [Fish Jumping Splash 2](https://freesound.org/people/paulprit/sounds/507091/) | paulprit | 0.6–4.72 s |
| bats.mp3 | [Bats chirping in a cave](https://freesound.org/people/craigsmith/sounds/437967/) | craigsmith | 3.36–11.22 s |

The generated weather bus uses the MIT-licensed [AllWeatherJS sound-dsp.js](https://github.com/maxliebscher/AllWeatherJS/blob/e93a83d03d4cf1432a5467630a65eb8650011d20/src/sound-dsp.js) as an embedded worklet. Its copyright and license are included in audio.js and in the packed HTML. The camera-relative banks, modal stone impacts, foam synthesis and Web Audio fallback belong to this implementation. Animal calls are ambient interpretation. No animals were recorded for this project.
 */

