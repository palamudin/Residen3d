// Display the fixed-tick state; the HUD never advances the charger.
export function jetpackInstrument(p){
  const percent=Math.max(0,Math.min(100,p.fuel*100)),j=p.jetpack
  const line=(state,label)=>({state,label,percent})
  if(p.boosting)return line('boosting','Boosting')
  if(!j){
    if(p.chargeCooldown>0&&percent<99.99)return line('waiting','Recharge in '+p.chargeCooldown.toFixed(1)+' s')
    if(Number.isFinite(p.chargeCooldown)&&percent<99.99)return line('charging','Recharging')
    return line('ready',percent>0?'Shift · Ready':'Empty · no recharge')
  }
  if(j.continuous){
    const need=p.grounded?j.launchMinimum:j.minimumPulse
    const ready=j.availablePulse>=need
    if(j.needsRelease&&ready)return line('release','Release Shift to rearm')
    if(p.chargeCooldown>0)return line('waiting','Recharge in '+Math.max(.1,p.chargeCooldown).toFixed(1)+' s'+(ready?' · Hold Shift':''))
    if(!ready)return line('charging','Charging · Low charge')
    return line(percent<99.99?'charging':'ready',p.grounded?'Hold Shift · Launch':'Hold Shift · Boost')
  }
  if(j.needsRelease)return line('release','Release Shift to rearm')
  const fire=j.availablePulse>=j.minimumPulse
  const boost=j.availablePulse>=j.fullPulse?'full pulse ready':'short pulse ready'
  if(p.chargeCooldown>0)return line('waiting','Recharge in '+Math.max(.1,p.chargeCooldown).toFixed(1)+' s'+(fire?' · Ready':''))
  if(percent<99.99)return line('charging',fire?'Charging · '+boost:'Charging · Low charge')
  return line('ready',p.directionalBoost&&p.grounded?'Aim up or jump · Shift':'Shift · Ready')
}
