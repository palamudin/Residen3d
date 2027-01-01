# Virek 218 GT 08

Source: Virek 218 - GT.blend, SHA-256 64e6c4b30380491ee5ffddde79b15dff9b32a6f55af16eefc9841852a9d5ef2d.
Body packet: 184 named changed source meshes re-exported at their existing per-part triangle budgets and slots; 293 front cage nodes remapped. All other packed records retained byte-for-byte. Hood and bumper attachment measurements follow the new source; existing wheel stations, steering, brake and suspension geometry retained. No private Tarmac solver changes.

The release manifest records exact standalone SHA-256 values. 15 atlases each have 32 views; static tyre pose is CPU mirrored from shipped WGSL, not a hardware WebGPU capture. Fitment check compares each of 378 sampled front tyre poses against Sport 07; no new contacting poses, existing extreme and broad shell contacts remain. Deformation fixtures for centre/offset front, hood, flank, rear and roof update the actual mesh; native GPU rendering and gameplay are not verified.
