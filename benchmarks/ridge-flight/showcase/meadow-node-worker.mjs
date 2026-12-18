import {parentPort} from 'node:worker_threads'
import {meadowWorker} from './meadow-worker-core.mjs'
const receive=meadowWorker((m,transfer)=>parentPort.postMessage(m,transfer??[]))
parentPort.on('message',receive)
