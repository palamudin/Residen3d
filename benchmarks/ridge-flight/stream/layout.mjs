// One exclusive scratch slot per real worker. Workers publish result bytes
// before the DONE release-store. The host consumes the slot before requeueing.
export const HEIGHTS=25*25
export const MAX_BLADES=5200*4*8
export const MAX_FLOWERS=5200*8
export const STRIDE=MAX_BLADES+MAX_FLOWERS
export const INPUT_STRIDE=640
export const META=16 // 64 bytes per worker, no control false-sharing.
export const F=Object.freeze({STATE:0,SEQ:1,X:2,Z:3,BLADES:4,FLOWERS:5,JOBS:6,ITEMS:7,WASM_CALLS:8,MAX_QUEUE:9,OWNER:10})
export const STATE=Object.freeze({IDLE:0,READY:1,RUNNING:2,DONE:3,FAILED:-1})
export function buffersFor(n){
  if(![4,8].includes(n))throw Error('Dense stream scaling compares exactly four and eight Web Workers')
  if(typeof SharedArrayBuffer==='undefined')throw Error('SharedArrayBuffer is unavailable')
  return {control:new SharedArrayBuffer(n*META*4),input:new SharedArrayBuffer(n*INPUT_STRIDE*4),output:new SharedArrayBuffer(n*STRIDE*4)}
}
