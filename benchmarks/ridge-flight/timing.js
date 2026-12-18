export function summarize(samples,wallMs) {
  if(!samples.length||!Number.isFinite(wallMs)||wallMs<=0||samples.some(x=>!Number.isFinite(x)||x<0)) throw Error('Invalid completion timing')
  const sorted=Array.from(samples).sort((a,b)=>a-b)
  const q=p=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)]
  return {wallSeconds:wallMs/1000,
    posesPerWallSecond:samples.length*1000/wallMs,
    medianCompletionMs:q(.5),p95CompletionMs:q(.95),p99CompletionMs:q(.99),
    completionMs:samples}
}
