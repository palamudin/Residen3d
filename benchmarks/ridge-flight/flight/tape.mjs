import {RIDGE_DOMAIN,PROFILE,SURF_PROFILE,GROUND_PROFILE,validProfile,packetLength,SIM_HZ,MAX_TICKS,inputPacket,validateStart,validateEnvironment,createPilot} from './controller.mjs'
const same=(a,b)=>b.every((value,i)=>a[i+1]===value)
export const TAPE_KIND='resident-flight-controls/v1'
export function createRecorder({domain=RIDGE_DOMAIN,start=domain.start,environment=domain.environment,profile=PROFILE}={}){
  if(!validProfile(profile)||(profile===SURF_PROFILE||profile===GROUND_PROFILE)&&!domain.convective)throw Error('Unsupported flight controller for this world profile')
  const segments=[]
  start=validateStart(start,domain,profile);environment=validateEnvironment(environment,domain)
  let ticks=0
  return Object.freeze({
    get ticks(){return ticks},
    record(input,count=1){
      inputPacket(input,profile)
      if(!Number.isInteger(count)||count<1||ticks+count>MAX_TICKS)throw Error('Recording must fit a 300-second fixed-tick session')
      const previous=segments.at(-1)
      if(previous&&same(previous,input))previous[0]+=count
      else segments.push([count,...input])
      ticks+=count
    },
    export(){return {kind:TAPE_KIND,worldRevision:domain.id,profile,hz:SIM_HZ,ticks,start,environment,segments:segments.map(row=>row.slice())}}
  })
}
export function validateTape(record,domain=RIDGE_DOMAIN){
  if(!record||record.kind!==TAPE_KIND||record.worldRevision!==domain.id||!validProfile(record.profile)||record.hz!==SIM_HZ||
     !Number.isInteger(record.ticks)||record.ticks<1||record.ticks>MAX_TICKS||!Array.isArray(record.segments)||record.segments.length>record.ticks||
     !record.start||!record.environment)throw Error('This file is not a compatible Resident flight recording')
  const out=createRecorder({domain,start:record.start,environment:record.environment,profile:record.profile})
  for(const row of record.segments){
    if(!Array.isArray(row)||row.length!==packetLength(record.profile)+1)throw Error('Invalid recorded command run')
    out.record(row.slice(1),row[0])
  }
  if(record.ticks!==out.ticks)throw Error('Recorded flight tick count disagrees with its inputs')
  return out.export()
}
export function replayer(raw,heightAt,domain=RIDGE_DOMAIN){
  const record=validateTape(raw,domain),pilot=createPilot({domain,heightAt,start:record.start,environment:record.environment,profile:record.profile})
  let row=0,used=0,input=record.segments[0].slice(1)
  return Object.freeze({record,pilot,
    advance(to){
      if(!Number.isInteger(to)||to<pilot.tick||to>record.ticks)throw Error('Cannot skip backwards or past the real flight recording')
      while(pilot.tick<to){
        pilot.step(input)
        if(++used===record.segments[row][0]){
          row++;used=0;if(row<record.segments.length)input=record.segments[row].slice(1)
        }
      }
      return pilot.pose()
    }
  })
}

export function selectBookmark(exported,record){
  const late=exported?.diagnostics?.late
  if(!Array.isArray(late))return null
  for(let i=late.length-1;i>=0;i--){
    const mark=late[i],span=mark?.bookmark
    if(Number.isInteger(span?.fromTick)&&Number.isInteger(span?.toTick)&&span.fromTick>=0&&
      span.toTick>span.fromTick&&span.toTick<=record.ticks&&span.toTick-span.fromTick<=720&&
      Number.isInteger(mark.tick)&&mark.tick>=span.fromTick&&mark.tick<=span.toTick)return {fromTick:span.fromTick,toTick:span.toTick,tick:mark.tick}
  }
  return null
}
