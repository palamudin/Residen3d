import wgpu,sys,re,json
a=wgpu.gpu.request_adapter_sync()
d=a.request_device_sync()
s=open(sys.argv[1]).read()
w=json.JSONDecoder().raw_decode(s.split('const shader=',1)[1])[0]
w=w.replace('// LOOKUP',s.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
w=w.replace("let blocker=textureLoad(shadows,vec2i(st*dims),0);","let blocker=1.;")
m=d.create_shader_module(code=w)
print('Valid',len(w),a.info['device'])
for v,f in [('precipitationVS','precipitationFS'),('geo','shade'),('shadowGeo',None),('fineRoad','shade')]:
 layout=[]
 if v in ('geo','shadowGeo'):
  layout=[dict(array_stride=40, attributes=[dict(format=fmt,shader_location=i,offset=i*12) for i,fmt in enumerate(['float32x3','float32x3','float32x4'])])]
 try:
  pip=d.create_render_pipeline(layout="auto",vertex={"module":m,"entry_point":v,"buffers":layout},fragment=None if f is None else {"module":m,"entry_point":f,"targets":[{"format":"rgba16float"}]},depth_stencil=dict(format='depth32float',depth_write_enabled=f is None,depth_compare='less-equal'))
  print('pipeline OK',v)
 except Exception as e:
  print(v, str(e)[0:800])
  raise
