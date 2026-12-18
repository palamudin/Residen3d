import { readFile } from 'node:fs/promises';
import {transformRidgeLand} from './land-transform.mjs';
import {transformRidgeGpu} from './gpu-transform.mjs';
import {transformRidgeForest} from './forest-transform.mjs';
import {transformRidgeGrass} from './grass-transform.mjs';
export async function resolve(specifier,context,nextResolve){
  if(specifier==='resident-showcase-ocean')return {url:'data:text/javascript,export%20default%20null',shortCircuit:true}
  return nextResolve(specifier,context)
}
export async function load(url, context, nextLoad) {
  if (url.endsWith('/vendor/ridge/src/coast/land.js?resident-bench')) return {format:'module',source:transformRidgeLand(await readFile(new URL(url),'utf8')),shortCircuit:true};
  if (url.endsWith('/vendor/ridge/src/coast/gpu.js?resident-bench')) return {format:'module',source:transformRidgeGpu(await readFile(new URL(url),'utf8')),shortCircuit:true};
  if (url.endsWith('/vendor/ridge/src/coast/forest.js?resident-bench')) return {format:'module',source:transformRidgeForest(await readFile(new URL(url),'utf8')),shortCircuit:true};
  if (url.endsWith('/vendor/ridge/src/coast/meadow.js?resident-bench')) return {format:'module',source:transformRidgeGrass(await readFile(new URL(url),'utf8')),shortCircuit:true};
  if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context);
  return { format:'module', source:'export default '+JSON.stringify(await readFile(new URL(url),'utf8')), shortCircuit:true };
}
