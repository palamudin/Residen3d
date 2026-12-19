import {TREE_FLOATS} from './forest-pages.mjs'

// Group adjacent records without sorting or changing the uploaded packets.
// Bounds use the same padded animated crown spheres as the narrow phase.
export function boundCrownBlocks(records,width=32){
  const blocks=[]
  for(let first=0;first<records.length;first+=width*TREE_FLOATS){
    const end=Math.min(records.length,first+width*TREE_FLOATS)
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
    for(let n=first;n<end;n+=TREE_FLOATS){
      const x=records[n],y=records[n+1]+records[n+3]*.53,z=records[n+2],r=records[n+3]*2.6
      x0=Math.min(x0,x-r);x1=Math.max(x1,x+r)
      y0=Math.min(y0,y-r);y1=Math.max(y1,y+r)
      z0=Math.min(z0,z-r);z1=Math.max(z1,z+r)
    }
    blocks.push({first,end,x0,y0,z0,x1,y1,z1})
  }
  return blocks
}

// The positive vertex rejects a fully outside box; the negative vertex
// certifies fully inside. Near a plane, fall back to the exact sphere test.
export function crownBlockMask(block,frusta,enabled){
  const {x0,y0,z0,x1,y1,z1}=block
  let possible=0,inside=0
  for(let i=0;i<frusta.length;i++){
    const bit=1<<i
    if(!(enabled&bit))continue
    let accept=true,contained=true
    for(const {normal,constant} of frusta[i].planes){
      const {x,y,z}=normal
      const px=x>=0?x1:x0,py=y>=0?y1:y0,pz=z>=0?z1:z0
      if(x*px+y*py+z*pz+constant<-.00001){accept=false;break}
      const nx=x>=0?x0:x1,ny=y>=0?y0:y1,nz=z>=0?z0:z1
      if(x*nx+y*ny+z*nz+constant<=.00001)contained=false
    }
    if(accept){possible|=bit;if(contained)inside|=bit}
  }
  return possible|(inside<<8)
}

export function visitCrownPage(records,blocks,frusta,scope,visit){
  if(!blocks){
    for(let n=0;n<records.length;n+=TREE_FLOATS)visit(records,n,scope,0)
    return
  }
  for(const block of blocks){
    const masks=crownBlockMask(block,frusta,scope),possible=masks&255
    if(!possible)continue
    const inside=masks>>>8
    for(let n=block.first;n<block.end;n+=TREE_FLOATS)visit(records,n,possible,inside)
  }
}
