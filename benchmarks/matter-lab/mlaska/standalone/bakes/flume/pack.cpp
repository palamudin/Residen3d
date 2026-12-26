// Pack a clip and reuse the atlas's 3D density normals and occlusion.
// Every 16-byte record also has room for an independent list of visible
// track IDs. The IDs cover both ends of an interval including fades.
#define MLASKA_CAPTURE_LIBRARY
#include "../atlas/bake.cpp"
#include <cassert>
struct Packed{uint32_t xy,zr,light,id;};
static_assert(sizeof(Packed)==16);
uint32_t pair16(float x,float y){
 if(std::abs(x)>1||std::abs(y)>1)throw std::runtime_error("track outside signed normal range");
 auto q=[](float u)->uint32_t{return uint16_t(int16_t(std::lround(u*32767.f)));};
 return q(x)|(q(y)<<16);
}
int main(int argc,char**argv){
 if(argc!=3)return 2;
 std::ifstream file(argv[1],std::ios::binary|std::ios::ate);
 std::vector<Particle> data(frames*slots);
 if(!file||size_t(file.tellg())!=data.size()*16)throw std::runtime_error("capture size");
 file.seekg(0);file.read((char*)data.data(),data.size()*16);
 std::vector<Packed> out(data.size());
 int live=0,work=0;
 auto byte=[](float x)->uint32_t{return uint32_t(std::round(255*sat(x)));};
 for(int i=0;i<frames;++i){
  auto water=gather(data,i);int j=0,active=0;
  auto page=out.data()+i*slots;
  for(int id=0;id<slots;++id){
   int k=i*slots+id;
   auto s=data[k];
   if(s.r>0||((i+1)<frames&&data[k+slots].r>0))page[active++].id=id;
   if(s.r<=0)continue;
   const auto& d=water.at(j++);
   auto n=d.normal*d.bulk;
   page[id].xy=pair16(s.p.x,s.p.y);
   page[id].zr=pair16(s.p.z,16*s.r);
   page[id].light=byte(.5f+.5f*n.x)|(byte(.5f+.5f*n.y)<<8)|(byte(.5f+.5f*n.z)<<16)|(byte(d.sky)<<24);
  }
  assert(size_t(j)==water.size());
  page[0].id|=uint32_t(active)<<16;
  live+=active;work+=((active+127)/128)*128;
 }
 std::printf("%s, %d active, %d submitted out of %d in 31 intervals\n",argv[1],live,work,31*slots);
 std::ofstream output(argv[2],std::ios::binary);
 output.write((char*)out.data(),out.size()*16);
 return output?0:1;
}
