// Use the same browser's sin/cos/hypot/exponent implementation so platform
// transcendental differences cannot introduce a density or identity change.
export async function createResidentGrass(bytes){
  const {instance:{exports:ex}}=await WebAssembly.instantiate(bytes,{env:{sin64:Math.sin,cos64:Math.cos,hypot64:Math.hypot,pow2:x=>x**2}})
  const mem=ex.memory.buffer
  const grid=new Float32Array(mem,ex.grass_heights_ptr(),25*25)
  const blades=new Float32Array(mem,ex.grass_blades_ptr(),5200*4*8)
  const flowers=new Float32Array(mem,ex.grass_flowers_ptr(),5200*8)
  let generated=0
  return Object.freeze({
    grid,
    get generated(){return generated},
    grow(east,north){
      if(!Number.isInteger(east)||!Number.isInteger(north)||Math.abs(east)>100000000||Math.abs(north)>100000000)throw Error('Invalid original Ridge tile address')
      const bn=ex.grass_grow(east,north),fn=ex.grass_flower_count()
      if(bn>5200*4||fn>5200)throw Error('Invalid Residen3d grass field length')
      generated++
      return {blades:blades.subarray(0,bn*8),flowers:flowers.subarray(0,fn*8)}
    }
  })
}
