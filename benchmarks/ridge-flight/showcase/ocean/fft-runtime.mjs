import {GpuRuntime} from '../../vendor/clearwater/vendor/cuda-webshader/runtime/runtime.js'
import artifacts from './kernels.generated.json'
import {initializeOpenOcean} from './fft-driver.mjs'

export function createOpenOcean(device,preset=0){
  return initializeOpenOcean(device,preset,artifacts,opts=>GpuRuntime.create(opts))
}
