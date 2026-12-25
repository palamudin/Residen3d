const path=require("node:path"),fs=require("node:fs"),child=require("node:child_process");
const folder=path.resolve(__dirname,'../study/render');
const order=[0,2,1,5,4,3,6,7],sequence={};
order.forEach((k,r)=>{
 if(process.env.VIEWS==='inspection'){
   sequence[k+'-c']={...(r?{round:r}:{}),hand:2,rx:.079,ry:[.56,-.21,1.03,.66,.28,-.7,.42,.24][k],zoom:1.14};
   sequence[k+'-d']={hand:2,rx:-Math.PI/2,ry:.195,zoom:1.03};
   return;
 }
 sequence[k+'-a']=r===0?{}:{round:r};
 sequence[k+'-b']={slide:1,hand:k===7?1:-1,d:.013,angle:k===2?.63:k===5?.23:0,rx:k===7?.16:.259,ry:k===7?-.18:.16,zoom:k===7?1.14:1.1};
});
const out=process.env.OUT||folder+'/';fs.mkdirSync(out,{recursive:true});
child.execFileSync(process.execPath,[path.resolve(__dirname,'snap.cjs'),JSON.stringify(sequence)],{stdio:'inherit',env:{...process.env,OUT:out,W:'1120',H:'700',CLEAN:'1'}});
if(!process.env.VIEWS)child.execFileSync(process.execPath,[__filename],{stdio:'inherit',env:{...process.env,VIEWS:'inspection'}});
