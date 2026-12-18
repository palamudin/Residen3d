import {installWorker} from './worker-core.mjs'
installWorker({subscribe:callback=>{self.onmessage=e=>callback(e.data)},send:value=>self.postMessage(value),
  describe:()=>({crossOriginIsolated:self.crossOriginIsolated,timeOrigin:performance.timeOrigin})})
