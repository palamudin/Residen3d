// The shader decodes its own transfer function. Do not use an sRGB view.
function uploadMatterGround(device, bytes) {
  if (bytes.byteLength !== 8388600) throw new RangeError('Expected 10 mips of 6-slice RGBA8 soil')
  const texture = device.createTexture({
    label: 'Matter Lab · karst and pine floor',
    size: [512, 512, 6],
    format: 'rgba8unorm',
    mipLevelCount: 10,
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING
  })
  let offset = 0
  for (let level = 0, n = 512; n; level++, n >>= 1) {
    device.queue.writeTexture({texture, mipLevel: level}, bytes,
      {offset, bytesPerRow: 4*n, rowsPerImage: n}, [n, n, 6])
    offset += 24*n*n
  }
  return texture
}
