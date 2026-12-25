import wgpu,sys,re,json
a=wgpu.gpu.request_adapter_sync()
d=a.request_device_sync()
s=open(sys.argv[1]).read()
w=json.JSONDecoder().raw_decode(s.split('const shader=',1)[1])[0]
w=w.replace('// LOOKUP',s.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
m=d.create_shader_module(code=w)
print('Valid',len(w),a.info['device'])
for v,f in [('precipitationVS','precipitationFS'),('geo','shade'),('fineRoad','shade')]:
 layout=[]
 if v=='geo':
  layout=[dict(array_stride=40, attributes=[dict(format=fmt,shader_location=i,offset=i*12) for i,fmt in enumerate(['float32x3','float32x3','float32x4'])])]
 try:
  pip=d.create_render_pipeline(layout="auto",vertex={"module":m,"entry_point":v,"buffers":layout},fragment={"module":m,"entry_point":f,"targets":[{"format":"rgba16float"}]},depth_stencil=dict(format='depth32float',depth_write_enabled=False,depth_compare='less-equal'))
  print('pipeline OK',v)
 except Exception as e:
  print(v, str(e)[0:800])
