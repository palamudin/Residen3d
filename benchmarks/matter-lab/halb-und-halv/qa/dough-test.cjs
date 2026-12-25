'use strict';
// Optional rebuild from the unmodified Matter Lab cell constructor. No npm deps.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'dough.js');
const vendor=fs.readFileSync(path.join(root,'vendor/matterlab.js'),'utf8');
const makeCells=Function(vendor+';return makeCells;')();

function bake() {
  const W=129;
  const {particles,faces,bonds,dims:[nx,ny,nz]}=makeCells(1,1,218,27);
  const cells=particles.map(p=>({p,planes:[],loX:nx,loY:ny,hiX:-nx,hiY:-ny}));
  for (const face of faces) {
    const c=cells[face.id], [i,j,k]=face.normal;
    const [x,y,z]=face.verts[0];
    c.planes.push([i,j,k,x*i+y*j+z*k]);
    for (const [u,v] of face.verts) {
      c.loX=Math.min(c.loX,u); c.loY=Math.min(c.loY,v);
      c.hiX=Math.max(c.hiX,u); c.hiY=Math.max(c.hiY,v);
    }
  }
  const density=new Float64Array(W*W),pore=new Float64Array(W*W);
  let occupied=0;
  // Intersect a vertical ray with every face of each bounded cell. A face
  // points outward, so its plane limits either the upper or the lower end.
  for (const c of cells) {
    const rho=.68+.64*c.p.density;
    const susceptibility=.41+1.18*c.p.flaw;
    for (let j=0;j<W;j++) {
      const y=(j/(W-1)-.5)*ny*(1-1e-8);
      if (y<c.loY || y>c.hiY) continue;
      for (let i=0;i<W;i++) {
        const x=(i/(W-1)-.5)*nx*(1-1e-8);
        if (x<c.loX || x>c.hiX) continue;
        let lo=-nz/2,hi=nz/2;
        for (const [a,b,w,d] of c.planes) {
          const left=d-a*x-b*y;
          if (w>0) hi=Math.min(hi,left/w);
          else if (w<0) lo=Math.max(lo,left/w);
          else if (left<0) {hi=lo;break}
          if (hi<=lo) break;
        }
        if (hi<=lo) continue;
        const fraction=(hi-lo)/nz;
        occupied+=fraction;
        density[j*W+i]+=fraction*rho;
        pore[j*W+i]+=fraction*rho*susceptibility;
      }
    }
  }
  assert(occupied/(W*W)>.82 && occupied/(W*W)<.98);
  const q=x=>Math.max(0,Math.min(255,Math.round(255*x)));
  const data=[W,cells.length&255,cells.length>>8];
  for (let i=0;i<W*W;i++) data.push(q(density[i]/1.4),q(pore[i]/2.2));
  for (const {a,b,area,noise} of bonds) {
    for (const p of [particles[a],particles[b]])
      data.push(q(.5+p.pos[0]/nx),q(.5+p.pos[1]/ny));
    data.push(q(Math.sqrt(area/1.25)),q(noise));
  }
  console.log('Voronoi cells', cells.length,'bonds', bonds.length,
              'occupied', (occupied/(W*W)).toFixed(4));
  return Buffer.from(data).toString('base64');
}
if (process.argv.includes('--bake')) {
  const baked=bake();
  const js=fs.readFileSync(source,'utf8').replace(/makeDough\.bake='[^']*';/,
      "makeDough.bake='"+baked+"';");
  fs.writeFileSync(source,js);
}
const makeDough=Function(vendor+fs.readFileSync(source,'utf8')+';return makeDough;')();
if (process.argv.includes('--check-bake')) assert.equal(bake(),makeDough.bake);
