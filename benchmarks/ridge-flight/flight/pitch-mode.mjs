const KEY='cloudsurf.pitch-inversion.v1'
export const PITCH_MODES=Object.freeze(['none','flight','all'])
export const pitchCode=value=>Math.max(0,PITCH_MODES.indexOf(value))
export function pitchPreference(use=()=>globalThis.localStorage){
  try{return PITCH_MODES[pitchCode(use()?.getItem(KEY))]}catch{return 'none'}
}
export function savePitchPreference(value,use=()=>globalThis.localStorage){
  const mode=PITCH_MODES[pitchCode(value)]
  try{use()?.setItem(KEY,mode)}catch{/* Session preference still works. */}
  return mode
}

// One preference feeds both menu states and the current fixed-tick input.
export function pitchMenus(selects,use=()=>globalThis.localStorage){
  let mode=pitchPreference(use)
  const refresh=()=>{for(const select of selects)select.value=mode}
  refresh()
  for(const select of selects)select.onchange=()=>{
    mode=savePitchPreference(select.value,use)
    refresh()
  }
  return Object.freeze({get value(){return mode}})
}
