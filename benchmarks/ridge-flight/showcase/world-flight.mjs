import {cloudRatio} from './cloud-field.mjs'
import {WORLD,hash2,sat} from './region.mjs'
import {DEFAULT_ENV,DEFAULT_START} from '../flight/controller.mjs'

// Play-tuned steep ridge lift, not meteorological ground truth. These unpowered
// pockets are a stable world-space field; they do not track or tow the pilot.
function thermal(x,z,agl,seed){
  const span=1230,i=Math.floor(x/span),j=Math.floor(z/span)
  let up=0
  for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
    const p=hash2(u,v,seed)
    if(p<.31)continue
    const ox=span*(u+.15+.7*hash2(u,v,seed^671)),oz=span*(v+.15+.7*hash2(u,v,seed^19))
    const q=(x-ox)**2+(z-oz)**2,r=210+155*p
    if(q>=r*r)continue
    const d=sat(1-q/(r*r))
    up=Math.max(up,(20+12*p)*d*d*(3-2*d))
  }
  return up*(.34+.66*Math.exp(-((agl-134)**2)/54000))
}
export function terrainSite(region,name='ridge'){
  if(!region.watershed||name==='ridge')return {x:3180,y:1050,z:7750,yaw:-.01}
  const chosen=name==='lake'&&region.watershed.lake
    ? {x:region.watershed.lake.centre[0],z:region.watershed.lake.centre[1],offset:245,look:-.32}
    : name==='road'&&region.watershed.pads[0]
      ? {...region.watershed.pads[0],offset:126,look:.09}:null
  if(!chosen)throw Error('Unknown terrain station')
  const x=chosen.x+chosen.offset*.36,z=chosen.z+chosen.offset
  const y=Math.max(region.heightAt(x,z)+74,region.heightAt(chosen.x,chosen.z)+chosen.offset*.50)
  return {x,z,y,yaw:Math.atan2(x-chosen.x,z-chosen.z),pitch:chosen.look}
}
export function flightDomain(region,cloudPreset=0,flora=false,ocean=false,site='ridge'){
  cloudRatio(cloudPreset)
  return Object.freeze({id:region.id+'/seed-'+region.seed+'/cloud-'+cloudPreset+'/flora-'+Number(flora)+'/fft-'+Number(ocean)+(region.watershed?'/site-'+site:''),thermal,
    surfaceProfile:region.profile,site,
    locators:region.watershed?Object.freeze({lake:terrainSite(region,'lake'),road:terrainSite(region,'road')}):null,
    start:Object.freeze({...DEFAULT_START,...terrainSite(region,site)}),
    environment:Object.freeze({...DEFAULT_ENV,seed:region.seed,windYaw:.23,
      water:ocean?'Clearwater native three-cascade open-ocean FFT':'terrain-stage reference water',
      hydrology:(ocean?'spectral swell, displacement foam and photon caustics; no shoreline solver':'fixed sea level; no running shore solver')+(region.watershed?'; separate inland bed and deterministic water stage':'')}),
    x:[WORLD.x0+2,WORLD.x1-2],y:[1,WORLD.ceiling],z:[WORLD.z0+2,WORLD.z1-2]
  })
}
