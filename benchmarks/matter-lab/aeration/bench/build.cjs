const fs=require('node:fs');
process.chdir(__dirname);
const src=s=>fs.readFileSync('src/'+s,'utf8');
const shaders=Object.fromEntries(['common','gas','splat','cells','surface'].map(k=>[k,src(k+'.wgsl')]));
const thumbs=[0,1,2,3].map(i=>'data:image/webp;base64,'+fs.readFileSync('src/thumbs/'+i+'.webp').toString('base64'));
const code=['"use strict";','const SHADERS='+JSON.stringify(shaders)+';', 'const THUMBS='+JSON.stringify(thumbs)+';',...['gas','splat','studio','ui'].map(k=>src(k+'.js'))].join('\n');
new Function(code);
fs.writeFileSync('index.html',src('page.html').replace('/* css */',()=>src('studio.css')).replace('/* code */',()=>code).replace('<head>','<head>\n<!--\n'+fs.readFileSync('LICENSE-Resident.txt','utf8')+'\n-->'));
