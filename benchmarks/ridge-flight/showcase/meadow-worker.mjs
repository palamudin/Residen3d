import {meadowWorker} from './meadow-worker-core.mjs'
const receive=meadowWorker((m,transfer)=>self.postMessage(m,transfer??[]))
self.onmessage=e=>receive(e.data)
