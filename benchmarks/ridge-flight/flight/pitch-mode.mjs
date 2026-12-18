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
