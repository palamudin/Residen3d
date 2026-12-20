// Both profiles can run the every-tick benchmark. Changing the sample rate
// alone must never change what is drawn or how the world evolves.
export const frameBudgetMs=1000/120
export function flightProfile(url,hasFFT,performance120=url.get('profile')==='120'){
  const flag=(key,byDefault)=>url.has(key)?url.get(key)==='1':byDefault
  const material=url.get('matter')??(performance120?'1':'0')
  return {
    performance120,headroom:flag('renderopt',performance120),cloudSDF:flag('cloudsdf',performance120),
    crownSDF:flag('crownsdf',performance120),packedCrowns:flag('crownpack',performance120),
    tileReuse:flag('tilereuse',performance120),sharedSea:!!hasFFT&&flag('seavis',performance120),
    matter:material==='full'?'full':material==='1'?'adaptive':null,
    hz:url.has('benchhz')?(url.get('benchhz')==='120'?120:60):(performance120?120:60)
  }
}

// No rounding before counting. A raw 8.4 ms interval and a 16.7 ms gap
// both exceed the target, but only the latter crosses 1.5 periods.
export function budgetStats(values){
  let max=null,over=0,gaps=0,streak=0,longest=0
  for(const ms of values){
    if(ms>frameBudgetMs){over++;longest=Math.max(longest,++streak)}else streak=0
    if(ms>=1.5*frameBudgetMs)gaps++
    if(max===null||ms>max)max=ms
  }
  return {max,overBudget:over,gaps,longestOverBudget:longest}
}

// Check the complete route at full cadence. GPU passes and CPU wall time
// overlap. Neither their sum nor the display refresh is a timing sample.
export function check120({timing,summary:s,route,functionality,journal}){
  const gpu=s.gpu.frame,submit=s.submitted,wall=s.frameWall
  const eligible=route.hz===120&&timing.hardware&&timing.fullWorkload&&timing.submissionCadenceAvailable&&
    timing.gpuFrameTotalsComplete&&s.accepted===route.expected&&gpu.count===route.expected&&
    submit.count===s.accepted-1&&wall.count===s.accepted+s.rejected+s.skipped&&
    functionality?.passed!==false
  const channels={submission:submit,cpuWall:wall,gpuPassSum:gpu}
  const slowest=items=>items.filter(p=>Number.isFinite(p.p99)).sort((a,b)=>b.p99-a.p99).slice(0,4)
    .map(({name,p99,p999,max,count})=>({name,p99,p999,max,count}))
  const misses=s.rejected+s.skipped+submit.overBudget+wall.overBudget+gpu.overBudget
  return {targetHz:120,frameBudgetMs,verdict:!eligible?'incomplete':misses?'over budget':'within budget',
    scope:'Every measured submission interval, CPU frame wall and complete GPU pass sum must be at most 1000/120 ms. No retries. Gaps are intervals of 12.5 ms or longer. Browser presentation is not measured.',
    channels,largestSubmissionGaps:inspectGaps(journal),rejected:s.rejected,skipped:s.skipped,slowestCPU:slowest(s.cpu),slowestGPU:slowest(s.gpu.passes)}
}

// Find the eight slowest submission gaps after the clock has stopped.
// The ending frame's costs are context only. A prior queued frame, browser
// scheduling or work outside the timestamped passes can also cause a gap.
function inspectGaps(journal){
  if(!journal)return []
  const {names,frames,columns,cpu,gpuPasses,submissions}=journal
  const col=key=>columns.frames.indexOf(key)
  const submit=col('main-submit'),tick=col('world-tick'),status=col('outcome')
  const result=[]
  let last=null
  for(const row of frames){
    if(names[row[status]]!=='submitted')continue
    if(last){
      const intervalMs=(row[submit]-last[submit])/1000
      if(result.length<8||intervalMs>result[7].intervalMs){
        result.push({frame:row[0],tick:row[tick],intervalMs,retries:row[0]-last[0]-1,
          callbackMs:(row[col('raf')]-last[col('raf')])/1000,
          cpuWallMs:(row[col('cpu-end')]-row[col('cpu-start')])/1000,
          queue:row[col('main-queue-slots')],fftSteps:row[col('FFT-steps')],
          compulsoryVertices:row[col('compulsory-terrain-vertices')],upgradeVertices:row[col('terrain-upgrade-vertices')],
          cpuPhase:null,gpuPass:null,gpuComplete:true})
        result.sort((a,b)=>b.intervalMs-a.intervalMs)
        if(result.length>8)result.pop()
      }
    }
    last=row
  }
  const ids=new Map(result.map(row=>[row.frame,row]))
  for(const [id,key,scope,us] of cpu){
    const row=ids.get(id)
    if(row&&Number.isFinite(us)&&us/1000>(row.cpuPhase?.ms??-1))
      row.cpuPhase={name:names[key],scope:names[scope],ms:us/1000}
  }
  for(const [id,,,,,foreign] of submissions)if(foreign&&ids.has(id))ids.get(id).gpuComplete=false
  for(const [id,,owner,key,,,state,ns] of gpuPasses){
    const row=ids.get(id)
    if(!row)continue
    if(!owner||!['valid','quantized-zero'].includes(names[state])||!Number.isFinite(ns)||ns<0){
      row.gpuComplete=false
      continue
    }
    if(ns/1e6>(row.gpuPass?.ms??0))row.gpuPass={name:names[key],ms:ns/1e6}
  }
  for(const item of result)if(!item.gpuComplete||!item.gpuPass){item.gpuComplete=false;item.gpuPass=null}
  return result
}
