const {chromium}=require('playwright')
module.exports=async function launch(){
 const c=(await import('@sparticuz/chromium')).default
 return await chromium.launch({executablePath:await c.executablePath(),headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-webgpu','--enable-features=Vulkan','--use-vulkan=swiftshader','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-vulkan-surface','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
}
