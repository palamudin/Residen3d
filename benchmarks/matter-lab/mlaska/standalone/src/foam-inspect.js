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
 'Orange flows inland. Blue flows back out to sea.'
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
