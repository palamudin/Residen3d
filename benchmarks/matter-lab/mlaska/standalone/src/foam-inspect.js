// Compile the exact static shingle height texture to the 24 m shore chart.
// A footprint is 60 cm alongshore by 4 cm cross-shore; 90 atlas samples
// estimate exposed-height mean and occupied fraction for that wet column.
// The bed proxy contains the base and fixed berm. It intentionally remains
// invariant when the adjustable moving-pebble display tier changes.
function shorePacking(packing){
   const stride=4096,bed=new Uint8Array(2*288*40)
   for(let j=0;j<40;j++)for(let k=0;k<288;k++){
     const u=-4.8+k*.04
     if(u<-3||u>4.95)continue
     const row=Math.max(0,Math.min(1020,Math.round((u+3)*128)-2))
     const mid=Math.round(((j-20)*.60+16)*128)
     let sum=0, hits=0
     for(let y=0;y<5;y++)for(let x=-34;x<=34;x+=4){
       const i=4*((row+y)*stride+mid+x)
       const p=Math.max(packing[i],packing[i+1])
       if(p>=8){sum+=p;hits++}
     }
     const n=2*(j*288+k)
     bed[n]=hits?Math.round(sum/hits):0;bed[n+1]=Math.round(255*hits/90)
   }
   return bed
}
// Keep the solver clock, grid and particle births alive in every inspection
// mode. The selected pass changes only the visible contributions.
const foamNames=[
 'Combined water, foam and enabled spray.',
 'Air beneath the beach surface, including newly released bubbles.',
 'Wet share of the transported surface film.',
 'Older foam left by draining wet froth.',
 'Fine material in cyan. Heavier sand in amber.',
 'Water without foam or spray. The liquid still moves around stones.',
 'Fresh surface foam where the advancing front meets water or shore.',
 'Individual bubbles inside the front. Move close with P to resolve them.',
 'Thin white streaks from air release along breaking crests.',
 'Active wind crests and their fading trails across the bay.',
 'Air and foam where waves meet the rocky cove edges.',
 'Ballistic droplets from the beach contacts.',
 'Ballistic droplets from the shoreline rocks. Try C.',
 'Flume particles near an impact. Try P.',
 'Flume spray cards at a distance. Try C.',
 'Surface splashes from raindrops. Select rain to see them.',
 'Orange marks active impact sites on the water mesh.',
 'Gold shows air released into the beach flow this step.',
 'Orange flows inland. Blue flows back out to sea.',
 'Orange is new air on wetted shingle. Cyan is total surface film (wet and drained), not an age marker.'
]
function inspectFoam(layer,mask,flume){
 const spray=layer>=11&&layer<=14
 const canMask=layer<16&&layer!==4&&layer!==5&&!spray
 const mapped=canMask&&mask
 const all=layer===0&&!mapped
 return {code:layer+(mapped?32:0),canMask,
   beach:all||layer===11,rocks:all||layer===12,
   near:(all&&flume)||layer===13,far:(all&&flume)||layer===14}
}
