import bpy, numpy as np, json, pathlib, math
from mathutils import Vector
out=pathlib.Path(__file__).resolve().parent
deps=bpy.context.evaluated_depsgraph_get()
meta=[]; vv=[]; nn=[]; ff=[]; cols=[]; offset=0
def color(mat):
 if not mat:return [.2,.2,.2]
 p=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None) if mat.use_nodes else None
 rgb=list(p.inputs['Base Color'].default_value[:3] if p else mat.diffuse_color[:3])
 return [max(0,min(255,round((12.92*x if x<=.0031308 else 1.055*x**(1/2.4)-.055)*255))) for x in rgb]
for o in list(bpy.context.scene.objects):
 if o.type!='MESH' or o.hide_render:continue
 name=o.name; parent=o.parent.name if o.parent else ''
 if (name.startswith('Wheels.') and '.Alloy.' not in name) or name.startswith('Chassis.') or name.startswith('Seamless'):continue
 # Source shell and power remain inspectable; fine hardware is reduced
 # independently so the panels are never merged across joints.
 n=len(o.data.polygons); ratio=1
 if n>160 and not name.startswith(('Cabin.Tachometer.','Cabin.Speedometer.','Cabin.Navigation.','Cabin.Binnacle.','Cabin.Climate.')):
  ratio=.25 if name.startswith(('Exterior.','Optics.','Glazing.')) else .16 if name.startswith('Cabin.') else .07
  if any(s in name for s in ['Stitch','Seam','Welting','Binding','Thread']):ratio=.06
  if name.endswith(('.Skin','.Laminate','.Pane')):ratio=max(ratio,.32)
  if name.startswith('Cabin.Apillar'):ratio=max(ratio,.8)
  m=o.modifiers.new('Browser independent LOD','DECIMATE');m.ratio=ratio;m.use_collapse_triangulate=True
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
for o in list(bpy.context.scene.objects):
 if o.type!='MESH' or o.hide_render:continue
 name=o.name; parent=o.parent.name if o.parent else ''
 if (name.startswith('Wheels.') and '.Alloy.' not in name) or name.startswith('Chassis.') or name.startswith('Seamless'):continue
 g=o.evaluated_get(deps); mesh=g.to_mesh(); mesh.calc_loop_triangles()
 if not len(mesh.loop_triangles):g.to_mesh_clear();continue
 world=g.matrix_world; normal=world.to_3x3().inverted_safe().transposed()
 p=np.array([tuple(world@v.co) for v in mesh.vertices],dtype=np.float32)
 # The game keeps the existing axle contact stations: translate axle-zone
 # geometry by 80 mm, blend in the central cabin. Preserve arch radii.
 t=np.clip(np.abs(p[:,1])/1.02,0,1); w=t*t*(3-2*t); dz=1-.08*6*t*(1-t)/1.02
 p[:,1]-=.08*np.sign(p[:,1])*w
 if name.startswith('Wheels.'):
  side=-1 if name.split('.')[1].endswith('L') else 1
  station=1.365 if '.F' in name[:10] else -1.365
  source_x=.813 if station>0 else .815
  p[:,0]-=side*(source_x-.791)
  p[:,1]=station+(p[:,1]-station)*(.239/.275)
  p[:,2]=.35+(p[:,2]-.35)*(.239/.275)
 p=p[:,[0,2,1]]
 ns=np.array([tuple(normal @ n.vector) for n in mesh.corner_normals],dtype=np.float32)
 # Normal transform for the differentiable longitudinal fit.
 corner_v=np.array([l.vertex_index for l in mesh.loops],dtype=np.int32)
 ns[:,1]/=dz[corner_v]
 if name.startswith('Wheels.'):ns[:,1:3]/=(.239/.275)
 ns=ns[:,[0,2,1]]
 ns/=np.maximum(1e-10,np.linalg.norm(ns,axis=1,keepdims=True))
 # Explicit triangles with per-corner normal and position indices.
 tris=np.array([(t.vertices[0],t.vertices[2],t.vertices[1],t.loops[0],t.loops[2],t.loops[1],t.material_index) for t in mesh.loop_triangles],dtype=np.int32)
 mats=[(m.name,color(m)) if m else ('None',[80,80,80]) for m in mesh.materials]
 idx=len(meta); meta.append(dict(name=name,parent=parent,vertices=len(p),tris=len(tris),materials=mats))
 np.savez_compressed(out/f'o{idx:04}.npz',p=p,n=ns,f=tris)
 g.to_mesh_clear()
 if idx%100==0:print(idx,name,flush=True)
(out/'objects.json').write_text(json.dumps(meta))
print('export',len(meta),sum(x['tris'] for x in meta),flush=True)
