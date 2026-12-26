#include <algorithm>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <vector>
#include <cstdlib>
using namespace std;
int main(int argc,char**argv){
    if(argc<2||argc>3)return 1;
    int F=-1;
    if(argc==3){
        char* end=nullptr;
        long number=strtol(argv[2],&end,10);
        if(end==argv[2]||*end||number<0||number>=32)return 1;
        F=int(number);
    }
    vector<unsigned char> raw(640*640*32*4);
    if(!ifstream(argv[1],ios::binary).read((char*)raw.data(),raw.size()))return 2;
    const int rows=F<0?6:8,W=8*80,H=rows*80;
    printf("P6\n%d %d\n255\n",W,H);
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
        int frame[]={2,5,9,13,18,26};
        int elevation=F<0?1:y/80;
        int f=F<0?frame[y/80]:F;
        auto p=raw.data()+4*(x+640*(80*elevation+y%80+640*f));
        double A=p[0]/255.,Q=p[1]/255.,G=p[3]/255.;
        double m=0.44*A+0.86*Q+.27*G;
        for(double c:{0.007,0.060,0.099})putchar(int(255*pow(clamp((1-A)*c+.88*m,0.,1.),1./2.2)+.5));
    }
}
