/* Pinned Ridge view preparation. Matrix formula order follows the original
 * Three.js MIT implementation (see third-party Three LICENSE), including its
 * gl-matrix-derived analytic inverse. This intentionally preserves the author
 * projection rather than substituting a cheaper approximate camera. */
#include <stdint.h>
__attribute__((import_module("env"),import_name("tan64"))) extern double tan64(double);
static double pose[8], clip[16];
static float packet[40];
uint32_t camera_pose_ptr(void){return (uintptr_t)pose;}
uint32_t camera_clip_ptr(void){return (uintptr_t)clip;}
uint32_t camera_packet_ptr(void){return (uintptr_t)packet;}
static void zeros(double *m){for(unsigned i=0;i<16;i++)m[i]=0.;}
static int inverse(double *m){
  const double n11=m[0],n21=m[1],n31=m[2],n41=m[3];
  const double n12=m[4],n22=m[5],n32=m[6],n42=m[7];
  const double n13=m[8],n23=m[9],n33=m[10],n43=m[11];
  const double n14=m[12],n24=m[13],n34=m[14],n44=m[15];
  const double t1=n11*n22-n21*n12,t2=n11*n32-n31*n12,t3=n11*n42-n41*n12;
  const double t4=n21*n32-n31*n22,t5=n21*n42-n41*n22,t6=n31*n42-n41*n32;
  const double t7=n13*n24-n23*n14,t8=n13*n34-n33*n14,t9=n13*n44-n43*n14;
  const double t10=n23*n34-n33*n24,t11=n23*n44-n43*n24,t12=n33*n44-n43*n34;
  const double det=t1*t12-t2*t11+t3*t10+t4*t9-t5*t8+t6*t7;
  if(det==0.)return 0;
  const double r=1./det;
  m[0]=(n22*t12-n32*t11+n42*t10)*r; m[1]=(n31*t11-n21*t12-n41*t10)*r;
  m[2]=(n24*t6-n34*t5+n44*t4)*r;    m[3]=(n33*t5-n23*t6-n43*t4)*r;
  m[4]=(n32*t9-n12*t12-n42*t8)*r;   m[5]=(n11*t12-n31*t9+n41*t8)*r;
  m[6]=(n34*t3-n14*t6-n44*t2)*r;    m[7]=(n13*t6-n33*t3+n43*t2)*r;
  m[8]=(n12*t11-n22*t9+n42*t7)*r;   m[9]=(n21*t9-n11*t11-n41*t7)*r;
  m[10]=(n14*t5-n24*t3+n44*t1)*r;   m[11]=(n23*t3-n13*t5-n43*t1)*r;
  m[12]=(n22*t8-n12*t10-n32*t7)*r;  m[13]=(n11*t10-n21*t8+n31*t7)*r;
  m[14]=(n24*t2-n14*t4-n34*t1)*r;   m[15]=(n13*t4-n23*t2+n33*t1)*r;
  return 1;
}
static void multiply(double *out,const double *a,const double *b){
  for(unsigned column=0;column<4;column++)for(unsigned row=0;row<4;row++){
    const unsigned i=column*4;
    out[i+row]=a[row]*b[i]+a[row+4]*b[i+1]+a[row+8]*b[i+2]+a[row+12]*b[i+3];
  }
}
static void world(double *m,const double *q){
  const double x=q[0],y=q[1],z=q[2],w=q[3];
  const double x2=x+x,y2=y+y,z2=z+z;
  const double xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2;
  const double wx=w*x2,wy=w*y2,wz=w*z2;
  m[0]=1.-(yy+zz);m[1]=xy+wz;m[2]=xz-wy;m[3]=0.;
  m[4]=xy-wz;m[5]=1.-(xx+zz);m[6]=yz+wx;m[7]=0.;
  m[8]=xz+wy;m[9]=yz-wx;m[10]=1.-(xx+yy);m[11]=0.;
  m[12]=pose[0];m[13]=pose[1];m[14]=pose[2];m[15]=1.;
}
static int scale_free_view(double *view,const double *m){
  const double det=m[0]*(m[5]*m[10]-m[9]*m[6])-m[4]*(m[1]*m[10]-m[9]*m[2])+m[8]*(m[1]*m[6]-m[5]*m[2]);
  if(det==0.)return 0;
  const double sx=__builtin_sqrt(m[0]*m[0]+m[1]*m[1]+m[2]*m[2])*(det<0.?-1.:1.);
  const double sy=__builtin_sqrt(m[4]*m[4]+m[5]*m[5]+m[6]*m[6]);
  const double sz=__builtin_sqrt(m[8]*m[8]+m[9]*m[9]+m[10]*m[10]);
  if(sx==1.&&sy==1.&&sz==1.){
    for(unsigned i=0;i<16;i++)view[i]=m[i];
    return 1;
  }
  // Three Camera.updateMatrixWorld excludes camera scale, even when the only
  // difference from 1 is round-off in the author's normalized quaternion.
  const double ix=1./sx,iy=1./sy,iz=1./sz;
  const double m11=m[0]*ix,m21=m[1]*ix,m31=m[2]*ix;
  const double m12=m[4]*iy,m22=m[5]*iy,m32=m[6]*iy;
  const double m13=m[8]*iz,m23=m[9]*iz,m33=m[10]*iz;
  const double trace=m11+m22+m33;
  double q[4];
  if(trace>0.){
    const double s=.5/__builtin_sqrt(trace+1.);
    q[3]=.25/s;q[0]=(m32-m23)*s;q[1]=(m13-m31)*s;q[2]=(m21-m12)*s;
  } else if(m11>m22&&m11>m33){
    const double s=2.*__builtin_sqrt(1.+m11-m22-m33);
    q[3]=(m32-m23)/s;q[0]=.25*s;q[1]=(m12+m21)/s;q[2]=(m13+m31)/s;
  } else if(m22>m33){
    const double s=2.*__builtin_sqrt(1.+m22-m11-m33);
    q[3]=(m13-m31)/s;q[0]=(m12+m21)/s;q[1]=.25*s;q[2]=(m23+m32)/s;
  } else {
    const double s=2.*__builtin_sqrt(1.+m33-m11-m22);
    q[3]=(m21-m12)/s;q[0]=(m13+m31)/s;q[1]=(m23+m32)/s;q[2]=.25*s;
  }
  world(view,q);
  return 1;
}
uint32_t camera_prepare(double width,double height,double near,double far,double time){
  if(!(width>0.&&height>0.&&near>0.&&far>near&&pose[7]>0.&&pose[7]<180.))return 0;
  double model[16],view[16],projection[16],inverseProjection[16],rays[16];
  zeros(projection);world(model,pose+3);
  const double top=near*tan64((3.14159265358979323846/180.)*.5*pose[7]);
  const double ph=2.*top,pw=(width/height)*ph,left=-.5*pw;
  const double right=left+pw,bottom=top-ph;
  projection[0]=2.*near/(right-left);projection[5]=2.*near/(top-bottom);
  projection[8]=(right+left)/(right-left);projection[9]=(top+bottom)/(top-bottom);
  projection[10]=-far/(far-near);projection[14]=(-far*near)/(far-near);projection[11]=-1.;
  for(unsigned i=0;i<16;i++)inverseProjection[i]=projection[i];
  if(!scale_free_view(view,model)||!inverse(view)||!inverse(inverseProjection))return 0;
  multiply(clip,projection,view);
  model[12]=0.;model[13]=0.;model[14]=0.;
  multiply(rays,model,inverseProjection);
  for(unsigned i=0;i<16;i++){packet[i]=(float)clip[i];packet[16+i]=(float)rays[i];}
  for(unsigned i=0;i<3;i++)packet[32+i]=(float)pose[i];
  packet[35]=(float)time;packet[36]=(float)width;packet[37]=(float)height;packet[38]=1.f;packet[39]=(float)projection[5];
  return 1;
}
