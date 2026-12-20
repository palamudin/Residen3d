const key='cloudsurf.sensitivity.v1'
export const defaultSensitivity=Object.freeze({mouse:1,view:2})

// Multipliers are applied before recording. Replays never consult this store.
export function sensitivityMenus(get,use=()=>globalThis.localStorage){
  const fields=['mouse','view'],values={...defaultSensitivity}
  const choose=(axis,v)=>{
    values[axis]=Number.isFinite(v)&&v>=.25&&v<=4?Math.round(v*20)/20:defaultSensitivity[axis]
    const label=values[axis].toFixed(2)+'×'
    const control=get(axis+'-sensitivity')
    control.value=String(values[axis])
    control.setAttribute('aria-valuetext',label)
    get(axis+'-sensitivity-value').value=label
  }
  const save=()=>{
    try{use()?.setItem(key,JSON.stringify(values))}catch{/* Private browsing can block storage. */}
  }
  let stored
  try{stored=JSON.parse(use()?.getItem(key)??'null')}catch{/* Use defaults. */}
  for(const axis of fields){
    choose(axis,stored?.[axis])
    const control=get(axis+'-sensitivity')
    control.oninput=()=>{choose(axis,control.valueAsNumber);save()}
  }
  get('sensitivity-reset').onclick=()=>{
    for(const axis of fields)choose(axis,defaultSensitivity[axis])
    save()
  }
  return values
}
