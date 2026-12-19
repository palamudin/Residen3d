const KEY='cloudsurf.flight-camera.v1'
const cameraMode=value=>value==='dynamic'||value==='steady'||value==='horizon'?value:'auto'

export function cameraMenus(selects,use=()=>globalThis.localStorage){
  let mode='auto'
  try{mode=cameraMode(use()?.getItem(KEY))}catch{/* Default to system preference. */}
  const sync=()=>{for(const select of selects)select.value=mode}
  sync()
  for(const select of selects)select.onchange=()=>{
    mode=cameraMode(select.value)
    try{use()?.setItem(KEY,mode)}catch{/* Applies for this session. */}
    sync()
  }
  return Object.freeze({
    steady:reduce=>mode==='steady'||mode==='horizon'||mode==='auto'&&reduce,
    // Auto still damps incidental motion, but a deliberate trick remains
    // visible. Only an explicit Horizon Lock selection cancels that motion.
    get followsTricks(){return mode!=='horizon'}
  })
}
