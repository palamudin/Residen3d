import {CLOUD} from './cloud-field.mjs'

// Candidate-only controls. No benchmark setting is changed by this URL.
export function cloudBaseProfile(variant=null){
  if(variant!==null&&!['shape','light','both'].includes(variant))throw Error('Unknown cloud-base review treatment')
  const shape=variant==='shape'||variant==='both',light=variant==='light'||variant==='both'
  const baseTreatment=shape&&light?'Review · folded lower deck + local diffuse contrast':
    shape?'Review · folded lower deck only':light?'Review · local diffuse contrast only':'Authored vertical profile · stock optical ambient'
  return {
    suffix:variant?'/underbase-review-'+variant:'',
    description:{baseTreatment,baseRelief:shape,baseDiffuse:light},
    pipeline(entry){
      const constants={...(shape?{CLOUD_BASE_SHAPE:1}:null),...(light&&entry==='rayField'?{CLOUD_BASE_LIGHT:1}:null)}
      return Object.keys(constants).length?{constants}:{}
    }
  }
}

export function cloudBaseReview(search){
  const query=search instanceof URLSearchParams?search:new URLSearchParams(search)
  if(query.get('cloudview')!=='underside')return null
  const preset=['partly','cloudy','overcast'].indexOf(query.get('cloudpreset'))
  return {id:'tarmac-underbase-station/1',preset:preset<0?2:preset}
}
export function underbaseStart(domain,heightAt,expanded){
  const x=250,y=CLOUD.min+140,z=expanded?970:175
  if(x<=domain.x[0]||x>=domain.x[1]||y>=domain.y[1]||y<=domain.y[0]||
    z<=domain.z[0]||z>=domain.z[1]||!(y-heightAt(x,z)>=70))
    throw Error('The cloud-base review opening does not have a clear air launch')
  // The flight camera follows the actual descending velocity. Trim the
  // opening pose up enough that the horizon is near center, without a rail.
  return {...domain.start,x,y,z,yaw:.85,pitch:.64,bank:0}
}
