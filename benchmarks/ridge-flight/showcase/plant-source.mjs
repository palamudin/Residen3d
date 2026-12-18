import {Box3,Group,Mesh,MeshStandardMaterial} from 'three'
import {grow,rules,createMeshLOD,planTreeLODs,selectTreeLOD,atlasInfo} from 'threejs-tree-gen'
import {recipe as ridgeRecipe} from '../vendor/ridge/src/coast/species.js'
import {KINDS} from './planting.mjs'

const ridge={coast:'pohutukawa',cabbage:'ti',scrub:'manuka',ridgeRim:'rim',ridgeGully:'gully'}
const seeds={lowerForest:67331,wetForest:70591,uplandForest:55473,ridgeForest:79921,meadowFlower:12517,alpineFlower:55621}
// Keep ProcThreeTree's full-preset mesh and original screen-height/hysteresis
// defaults. The depth atlas's levels are available only after an actual bake.
const atlasOptions=Object.freeze({system:'depth',grid:5,tile:192,supersample:2,blend:'triangle',parallax:'single',depthMode:'surface'})
export const plantAtlasInfo=Object.freeze(atlasInfo(atlasOptions))
export const authoredAtlasOptions=atlasOptions

export function authorRecipe(role){
  if(Object.hasOwn(ridge,role))return ridgeRecipe(ridge[role])
  if(!Object.hasOwn(KINDS,role))throw Error('No exact ProcThreeTree role '+role)
  const spec=rules({species:KINDS[role],seed:seeds[role],detail:'closeup',resolution:4096,barkResolution:4096})
  if(spec.species!==KINDS[role])throw Error('ProcThreeTree changed species '+KINDS[role])
  return spec
}
function child(g,name){
  const mesh=new Mesh(g,new MeshStandardMaterial({vertexColors:true,name}))
  mesh.name=name
  return mesh
}
// Geometry preparation intentionally does not allocate or downgrade textures.
// The renderer receives the original source map handles separately.
export function authorGeometry(role){
  const recipe=authorRecipe(role),grown=grow(recipe),tree=new Group()
  tree.name=recipe.species
  tree.recipe=tree.parameters=recipe
  tree.stats={leaves:grown.leaves,triangles:(grown.wood.index.count+grown.foliage.index.count)/3}
  tree.add(child(grown.wood,'bark'),child(grown.foliage,'leaf'))
  tree.bounds=new Box3().setFromObject(tree,true)
  const plan=planTreeLODs(tree,{profile:'full',count:3,system:'depth'})
  const geometry=[tree,...plan.levels.filter(l=>!l.impostor&&l.factor<1).map(l=>createMeshLOD(tree,l.factor))]
  const showPlan=(heightFraction,prior=0,atlasAvailable=false)=>{
    const wanted=selectTreeLOD(plan,heightFraction*100,prior)
    return {requested:wanted,level:atlasAvailable?wanted:Math.min(wanted,geometry.length-1),hasImpostor:atlasAvailable}
  }
  return {tree,plan,geometry,role,atlasOptions,ridgeMaps:ridge[role]??null,showPlan,
    dispose(){
      for(const g of geometry.slice(1))g.dispose()
      for(const m of tree.children){m.geometry.dispose();m.material.dispose()}
    }}
}
export function encodePlantPart(mesh,height){
  const {position,normal,uv,color}=mesh.geometry.attributes
  if(!(height>0)||!position||!normal||!uv||!color||!mesh.geometry.index)
    throw Error('Author plant packet must retain normals, UVs, colour and indices')
  const floats=new Float32Array(position.count*12)
  const leaf=Number(mesh.name==='leaf')
  for(let i=0;i<position.count;i++){
    const base=i*12
    floats[base]=position.getX(i)/height;floats[base+1]=position.getY(i)/height;floats[base+2]=position.getZ(i)/height
    floats[base+3]=normal.getX(i);floats[base+4]=normal.getY(i);floats[base+5]=normal.getZ(i)
    floats[base+6]=uv.getX(i);floats[base+7]=uv.getY(i)
    floats[base+8]=color.getX(i);floats[base+9]=color.getY(i);floats[base+10]=color.getZ(i);floats[base+11]=leaf
  }
  return {floats,indices:mesh.geometry.index.array}
}
