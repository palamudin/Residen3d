// Applied before shader or scene creation, including in offline editions.
const ML_PACK_PHONE=false
const ML_PROFILE=typeof location==='undefined'?'':new URLSearchParams(location.search).get('profile')
const ML_TOUCH=navigator.maxTouchPoints>0&&(
 /Macintosh/.test(navigator.userAgent)||typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
)
const ML_PHONE=ML_PACK_PHONE||ML_PROFILE==='phone'||ML_PROFILE==='safe'||(
 ML_PROFILE!=='desktop'&&(navigator.userAgentData?.mobile||/Mobi|Android|iP(hone|ad|od)/i.test(navigator.userAgent)||ML_TOUCH)
)
const ML_BOOT_KEY='mlaska-12.1-starting'
function pendingBoot(value){
 try{
  if(value===undefined)return sessionStorage.getItem(ML_BOOT_KEY)==='phone'
  if(value)sessionStorage.setItem(ML_BOOT_KEY,'phone')
  else sessionStorage.removeItem(ML_BOOT_KEY)
 }catch{} // private or file: storage may be unavailable
 return false
}
const ML_SAFE=ML_PHONE&&(ML_PROFILE==='safe'||navigator.deviceMemory<=2||pendingBoot())
const phoneLimit=ML_SAFE?132000:360000
function frameSize(width,height,dpr,limit,scale,cap){
 const ratio=Math.min(dpr,limit/Math.max(1,width,height),Math.sqrt(cap/Math.max(1,width*height)))*scale
 return [width,height].map(v=>Math.max(2,2*Math.floor(v*ratio/2)))
}
