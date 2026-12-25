// One eight-row calibration for both the driving and simulation workers.
// name, loaded radius, width, rim, kPa, ride trim, spring & roll-bar ratios,
// peak drive/brake/lateral, peak slip angle (deg), drive/brake slip,
// post-peak lateral loss, spinning loss, longitudinal relaxation (s), Crr.
const tyreKits=[
 ['Semi-slick',338,265,19,225,-26,1.08,1.09,1.20,1.22,1.10,6.6,.14,.14,.21,.19,.030,.010],
 ['Wet',338,245,18,220,-12,1.00,1.00,.88,.90,.86,6.8,.12,.11,.24,.21,.037,.014],
 ['Gravel',325,220,15,205,39,.77,.72,.86,.81,.78,9.8,.20,.18,.14,.13,.048,.016],
 ['Gravel · wet',325,220,15,205,39,.77,.72,.63,.61,.56,10.2,.24,.22,.17,.17,.056,.023],
 ['Winter',338,205,16,210,47,.74,.69,.36,.37,.38,8.5,.20,.19,.075,.07,.061,.026],
 ['Studs · slush',325,202,15,210,28,.81,.75,.30,.27,.28,6.1,.20,.20,.18,.13,.055,.021],
 ['Studs · ice',325,202,15,215,12,.91,.83,.22,.23,.21,4.2,.085,.085,.25,.23,.043,.012],
 ['Chains',355,225,16,195,76,.66,.63,.47,.42,.34,10,.24,.22,.085,.06,.072,.034],
 ['Mud terrain',366,255,16,178,87,.63,.55,.41,.39,.32,13,.36,.30,.105,.08,.081,.044]
].map(([name,r,w,rim,kPa,mm,spring,bar,drive,brake,lat,deg,sx,sb,drop,loss,lag,rr],id)=>{
 const rad=deg*Math.PI/180,grip=[],peak=[],curve=[],force=[],slip=[];
 for(let i=0;i<=80;i++){
  const load=i*250,t=lim(load/3188,.18,4);
  grip[i]=load*lat*t**(id<2?-.088:-.11);
  peak[i]=rad*(.91+.09*t)
 }
 for(let i=0;i<=256;i++){
  const z=i/32;
  curve[i]=z<=1?z*(2-z):1-drop*(1-Math.exp(-(z-1)*.68));
  // Invert the rising force curve. Beyond peak demand the tread spins
  // faster while the sliding force approaches the kit's residual grip.
  slip[i]=z<=1?1-Math.sqrt(1-z):1+1.85*(1-Math.exp(-(z-1)*.61));
  force[i]=z<=1?z:1-loss*(1-Math.exp(-(slip[i]-1)*1.5))
 }
 return {id,name,radius:r*.001,width:w*.001,rim,kPa,lift:mm*.001,spring,bar,damp:Math.sqrt(spring),
  drive,brake,lat,deg,sx,sb,drop,loss,lag,rr,rad,grip,peak,curve,force,slip}
});
const tyreIndex=[[0,2],[1,3],[5,5],[4,4],[8,8],[7,7],[6,6]];
function fitment(g,m=coating.mode){return tyreKits[tyreIndex[m][+!!g]]}
