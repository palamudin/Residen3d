// Gear teeth excite the casing on the drive and coast flanks. The input
// shaft speed follows each gear's actual road speed limit and tyre radius.
// Box 0 is insulated. Box 1 is quiet, 2 has close-cut dogs, 3 has more
// final drive and stronger backlash. All state lives on the audio clock.
class PeakGear {
 constructor(fs){
  this.dt=1/fs;
  this.rate=1-Math.exp(-70/fs);
  this.decay=Math.exp(-53/fs);
  this.ring=Math.exp(-165/fs);
  this.lo=1-Math.exp(-6.28*340/fs);
  this.hi=1-Math.exp(-6.28*2450/fs);
  this.rings=[0,475,1170,760].map(f=>2*this.ring*Math.cos(f*2*Math.PI/fs));
  this.teeth=[[0,0,0,0,0,0,0],[11,13,15,18,20,22,24],[14,17,20,23,25,27,29],[12,13,15,16,18,19,21]];
  this.seed=53119;this.engaged=false;
  this.a=this.b=this.u=this.v=this.step=this.shaft=this.phase=0;
  this.gain=this.level=this.stepTo=this.clack=this.id=this.z=this.diff=this.road=0;
  this.dog=0
 }
 update(p){
  const id=p[7]|0,gear=p[8]|0,v=Math.abs(p[9]||0),limit=p[10]||0;
  const quiet=p[11]||!id||!gear||!limit||p[6];
  const n=gear<0?0:gear,shaft=limit?(p[14]||7140)/60*v/limit:0;
  const teeth=this.teeth[id][n]||0;
  const weight=Math.min(1,v/11),load=p[2];
  const drive=!quiet&&p[12]&&!p[5];
  if(this.id!==id){this.a=this.b=this.clack=0;this.engaged=false}
  this.id=id;
  const speed=shaft*teeth;
  this.stepTo=Math.min(.34,speed*this.dt);
  this.diff=45*v*this.dt;
  this.z=teeth;this.dog=this.rings[id];
  const force=(.48+.52*load)*(gear<0?1.62:1);
  const trim=1/(1+speed*speed*(id===1?9e-7:1.36e-7));
  this.level=drive?weight*force*trim*(id===1?.0046:id===2?.029:.046):0;
  if(!quiet&&p[5]&&this.engaged)this.clack=weight*(id===1?.009:id===2?.041:.062);
  this.engaged=drive;
  if(quiet)this.clack=0
 }
 mix(inlet){
  if(!this.level&&this.gain<.000001&&this.clack<.000001){this.gain=this.clack=0;return}
  for(let i=0;i<inlet.length;i++){
   const r=(this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0)/2147483648-1;
   this.u+=this.lo*(r-this.u);this.v+=this.hi*(r-this.v);
   this.gain+=this.rate*(this.level-this.gain);
   this.step+=this.rate*(this.stepTo-this.step);
   this.shaft+=this.step/Math.max(1,this.z);
   this.shaft-=Math.floor(this.shaft);
   this.road+=this.diff;this.road-=Math.floor(this.road);
   this.phase+=this.step*(1+.027*this.u);this.phase-=Math.floor(this.phase);
   const mesh=Math.sin(6.283185*this.phase+.13*Math.sin(6.283185*this.shaft));
   const ring=(this.id===3?.54:.17)*Math.sin(this.road*6.283185+.44*this.u);
   const excitation=(this.v-this.u)*(this.clack+this.gain*.26);
   this.clack*=this.decay;
   const next=this.dog*this.a-this.ring*this.ring*this.b+excitation;
   const caseSound=(next-this.b)*.13;
   this.b=this.a;this.a=next;
   inlet[i]+=caseSound+this.gain*(mesh*(.59+this.u*.63)+ring+.86*(this.v-this.u))
  }
 }
}
