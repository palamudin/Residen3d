import {TREE_ROLES} from './forest-pages.mjs'
// Internal submission receipt, not GPU pixels or display/performance evidence.
// Visibility intent comes from the shared seed/frusta, never a magic number
// of trees required even when a station is deliberately looking over water.
export function openingWorld(result,{flora,ocean,tick}){
  if(result.submitted===false||!result.stream?.ready||!(result.stream.active>0)||
    !result.lighting?.ready||result.contact?.id!=='native-depth-ambient/1'||!result.cloudReady||
    result.shadow?.submitted?.length!==2)
    throw Error('The opening terrain, light or atmosphere is not ready to reveal')
  if(ocean&&(!result.water||result.water.tick!==Math.floor(tick/2)||
    result.water.profile!=='clearwater-fft/1'||result.water.cascades?.length!==3))
    throw Error('The opening sea history is not at the launch tick')
  const woodland=result.flora,meadow=result.grass,receipts=result.openingPass
  if(flora){
    if(!woodland||woodland.readyWorldSpecies!==TREE_ROLES.length||woodland.missing!==0||!(woodland.worldTrees>0)||
       !meadow||meadow.waiting||receipts?.length!==2)
      throw Error('The opening woodland or meadow is incomplete (species '+(woodland?.readyWorldSpecies??0)+'/'+TREE_ROLES.length+', missing '+(woodland?.missing??'unknown')+', placed '+(woodland?.worldTrees??0)+', meadow '+(meadow?.waiting?'waiting':meadow?'ready':'absent')+', views '+(receipts?.length??0)+')')
    const represented=woodland.impostors+woodland.mesh.reduce((a,b)=>a+b,0)
    if(represented!==woodland.totalEligible+(woodland.overlap??0)||woodland.primaryExpected!==woodland.primaryMesh+woodland.primaryImpostors||
       receipts.some(r=>r.crowns!==(woodland.views?.[r.view]?.draws??woodland.plannedDraws)||r.meadow!==meadow.draws)||
       woodland.primaryExpected>0&&woodland.plannedDraws===0||woodland.primaryFarPages>woodland.staticDraws||
       woodland.primaryFarPages>0&&woodland.primaryImpostors===0)
      throw Error('A planned visible crown or grass batch was not submitted before launch')
  }else if(woodland||meadow)throw Error('The opening terrain-only mode staged unexpected vegetation')
  return {stage:'opening-view/1',worldTick:tick,terrainCells:result.stream.active,
    woodland:flora?{placed:woodland.worldTrees,primaryEligible:woodland.primaryExpected,
      near:woodland.primaryMesh,impostors:woodland.primaryImpostors,farPages:woodland.primaryFarPages,
      viewDraws:receipts[1].crowns,grassBlades:meadow.primaryBlades,seedHeads:meadow.heads}:null,
    water:ocean?result.water.profile:'reference',cloud:result.cloudReady}
}
