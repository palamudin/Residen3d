/* Residen3d-owned transport only. SamG's original MIT treegen-native owns generation.
 * Stores every original position/normal/color/UV/index/map/mip without modification. */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <float.h>
#include <math.h>
#include <treegen/treegen.h>

static FILE *output;
static int broken;
static void bytes(const void *p, size_t n) {
  if (n && (!p || fwrite(p,1,n,output)!=n)) broken=1;
}
static void word(uint32_t n) {
  const uint8_t b[]={n,n>>8,n>>16,n>>24};
  bytes(b,sizeof(b));
}
static void image(tg_image map) {
  const uint32_t levels=map.width?1+map.levels:0;
  word(map.width);word(map.height);word(levels);
  uint32_t w=map.width,h=map.height;
  size_t length=0;
  for(uint32_t i=0;i<levels;i++){
    length+=(size_t)w*h*4;
    w=w>1?w/2:1; h=h>1?h/2:1;
  }
  if(length>UINT32_MAX){broken=1;return;}
  word((uint32_t)length);
  bytes(map.texels,length);
}
int main(int argc,char **argv) {
  const uint32_t one=1;
  tg_recipe *recipe=NULL;
  tg_plant *plant=NULL;
  int rc=1;
  if(argc<3||argc%2==0){
    fputs("Usage: resident-tree-pack <species> <output.rta> [setting value]...\n",stderr);
    return 2;
  }
  if(*(const uint8_t*)&one!=1||sizeof(float)!=4||FLT_RADIX!=2||FLT_MANT_DIG!=24){
    fputs("Expected IEEE-754 binary32 on a little-endian host.\n",stderr);
    return 2;
  }
  if(tg_version()!=TG_VERSION||tg_recipe_create(argv[1],&recipe))goto done;
  for(int i=3;i+1<argc;i+=2){
    char *end;
    const char *value=argv[i+1];
    double n=strtod(value,&end);
    if(end!=value&&!*end&&isfinite(n)){
      if(tg_recipe_set_number(recipe,argv[i],n))goto done;
    } else if(tg_recipe_set_text(recipe,argv[i],value))goto done;
  }
  if(tg_grow(recipe,&plant))goto done;
  output=fopen(argv[2],"wb");
  if(!output){perror(argv[2]);goto done;}
  bytes("RTA1",4); word(1);
  const uint32_t parts=tg_plant_part_count(plant);
  word(parts);
  for(uint32_t i=0;i<parts;i++){
    tg_part p={.size=sizeof(p)};
    if(tg_plant_part(plant,i,&p)){broken=1;break;}
    word(p.is_leaf);word(p.vertex_count);word(p.index_count);
    bytes(p.positions, (size_t)p.vertex_count*3*sizeof(float));
    bytes(p.normals, (size_t)p.vertex_count*3*sizeof(float));
    bytes(p.colours, (size_t)p.vertex_count*3*sizeof(float));
    bytes(p.uvs, (size_t)p.vertex_count*2*sizeof(float));
    bytes(p.indices, (size_t)p.index_count*sizeof(uint32_t));
    image(p.colour);image(p.normal);image(p.orm);
  }
  if(fclose(output))broken=1;
  if(broken){remove(argv[2]);goto done;}
  rc=0;
done:
  if(rc)fprintf(stderr,"Could not export %s: %s\n",argv[1],tg_last_error());
  tg_plant_destroy(plant);
  tg_recipe_destroy(recipe);
  return rc;
}
