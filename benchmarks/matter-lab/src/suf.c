static inline u32 storeColor(v3 rgb){
 v128_t val=wasm_i32x4_trunc_sat_f32x4((v128_t)(Q(rgb.x,rgb.y,rgb.z,1)*255.0f+0.5f));
 val=wasm_u16x8_narrow_i32x4(val,val);val=wasm_u8x16_narrow_i16x8(val,val);
 return wasm_i32x4_extract_lane(val,0);
}
EXPORT(calculate) void calculate(int update){
 cmd.sampleInfo.w=update>1?1.0f:0.0f;
 if(update>1){for(int i=0;i<COUNT;i++)gather(i);}
 for(int i=0;i<COUNT;i++)lightCell(i);
 for(int i=0;i<COUNT;i++)scatter(i,1);
 for(int i=0;i<COUNT;i++)scatter(i,2);
 for(int i=0;i<6144;i++)reduceLight(i,1);
 for(int i=0;i<384;i++)reduceLight(i,2);
}
static const v2 jitter[16]={{.375,.125},{.875,.375},{.125,.625},{.625,.875},
 {.125,.375},{.625,.125},{.375,.875},{.875,.625},{.0625,.0625},{.5625,.5625},{.3125,.6875},{.8125,.9375},
 {.1875,.9375},{.6875,.4375},{.4375,.3125},{.9375,.0625}};
EXPORT(band) void band(int w,int first,int end,int aa){
 for(int y=first,i=0;y<end;y++)for(int x=0;x<w;x++,i++){
   v3 rgb;
   if(aa==1){rgb=scene(x+.5f,y+.5f);}
   else{
    rgb=gray(0.0f);
    for(int n=0;n<aa;n++)rgb+=scene(x+jitter[n].x,y+jitter[n].y);
    rgb*=1.0f/aa;
   }
   output[i]=storeColor(rgb);
 }
}
EXPORT(render) void render(int w,int h,int aa){band(w,0,h,aa);}
