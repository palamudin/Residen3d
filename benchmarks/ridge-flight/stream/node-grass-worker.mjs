import {parentPort,threadId} from 'node:worker_threads'
import {installWorker} from './worker-core.mjs'
if(!parentPort)throw Error('Expected a real Node WorkerThread')
installWorker({subscribe:callback=>parentPort.on('message',callback),send:msg=>parentPort.postMessage(msg),describe:()=>({threadId})})
