import {openMud} from './mud-host.generated.mjs'

import {mudAnchor} from './mud-placement.mjs'

export default async function createRidgeMud({device,land}){
  const anchor=mudAnchor(land)
  const mud=await openMud(device)
  return {anchor,
    configure:(w,h)=>mud.resize(w,h),
    advance:(seconds,tick)=>mud.advance(tick??Math.round(seconds*60)),
    buffers:frame=>mud.render(frame,anchor),
    dispose:()=>mud.dispose()
  }
}
