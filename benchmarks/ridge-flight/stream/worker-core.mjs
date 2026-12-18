import {createResidentGrass} from '../graph/grass-bridge.mjs'
import {HEIGHTS,INPUT_STRIDE,MAX_BLADES,STRIDE,META,F,STATE} from './layout.mjs'

// Also exercised with actual Node WorkerThreads in the independent CPU tests.
export function installWorker({subscribe,send,now=()=>performance.now(),describe=()=>({})}){
  let id,wasm,control,input,output,base,inbox,outbox
  subscribe(async msg=>{
    try{
      if(msg.kind==='init'){
        if(id!==undefined)throw Error('Worker already initialized')
        ;({id}=msg)
        wasm=await createResidentGrass(msg.bytes)
        control=new Int32Array(msg.memory.control);input=new Float32Array(msg.memory.input);output=new Float32Array(msg.memory.output)
        base=id*META;inbox=input.subarray(id*INPUT_STRIDE,id*INPUT_STRIDE+HEIGHTS);outbox=id*STRIDE
        Atomics.store(control,base+F.OWNER,id+1)
        send({kind:'ready',id,...describe()});return
      }
      if(msg.kind!=='run'||!wasm)throw Error('Worker task arrived before initialization')
      const held=Atomics.compareExchange(control,base+F.STATE,STATE.READY,STATE.RUNNING)
      if(held!==STATE.READY||Atomics.load(control,base+F.SEQ)!==msg.sequence)throw Error('Unexpected tile ownership')
      const east=Atomics.load(control,base+F.X),north=Atomics.load(control,base+F.Z)
      const started=now()
      wasm.grid.set(inbox)
      const data=wasm.grow(east,north)
      output.set(data.blades,outbox);output.set(data.flowers,outbox+MAX_BLADES)
      Atomics.store(control,base+F.BLADES,data.blades.length)
      Atomics.store(control,base+F.FLOWERS,data.flowers.length)
      Atomics.add(control,base+F.JOBS,1)
      Atomics.add(control,base+F.ITEMS,(data.blades.length+data.flowers.length)/8)
      Atomics.store(control,base+F.WASM_CALLS,wasm.generated)
      Atomics.store(control,base+F.STATE,STATE.DONE)
      send({kind:'done',id,sequence:msg.sequence,ms:now()-started})
    }catch(error){
      if(control&&base!==undefined)Atomics.store(control,base+F.STATE,STATE.FAILED)
      send({kind:'error',id,message:error.message})
    }
  })
}
