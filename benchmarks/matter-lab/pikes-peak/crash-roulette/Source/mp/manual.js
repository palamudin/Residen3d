// Simcade estimates. Rows are ground, columns are fitted tyre, in kit order.
// Percent of the matched envelope. Gravel and studs each have two weather rows.
const retention=[
 [100,91,79,79,78,62,62,43,65],
 [72,100,80,80,84,70,70,49,66],
 [62,73,100,100,83,78,78,68,87],
 [47,75,100,100,82,79,79,73,91],
 [33,48,71,71,100,98,98,93,74],
 [34,57,72,72,91,100,100,87,72],
 [35,42,51,51,68,100,100,83,53],
 [24,35,59,59,75,77,77,100,79],
 [27,41,75,75,62,58,58,79,100]
],fitCache=[];
function fitment(g,m=coating.mode,setup=null){
 const i=tyreIndex[m][+!!g],road=tyreKits[i];
 const t=setup?.tyreChoice,s=setup?.suspensionChoice;
 if(!(t>=0||s>=0))return road;
 const tyre=Number.isInteger(t)&&tyreKits[t]||road;
 const strut=Number.isInteger(s)&&tyreKits[s]||road;
 if(tyre===road&&strut===road)return road;
 const index=81*i+9*tyre.id+strut.id;
 if(fitCache[index])return fitCache[index];
 const k=retention[i][tyre.id]/100;
 const {id,name,radius,width,rim,kPa}=tyre;
 const {spring,bar,damp}=strut;
 return fitCache[index]={...road,id,name,radius,width,rim,kPa,spring,bar,damp,
  lift:strut.lift+(radius-strut.radius),
  drive:road.drive*k,brake:road.brake*k,lat:road.lat*k,
  grip:k===1?road.grip:road.grip.map(n=>n*k),
  rr:road.rr+.65*Math.max(0,tyre.rr-road.rr),lag:road.lag+.4*(tyre.lag-road.lag)}
}
