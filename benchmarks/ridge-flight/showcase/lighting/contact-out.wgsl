// The auxiliary RGBA8 attachment stores the fraction of each outgoing colour
// channel attributable to local sky/near diffuse, never direct/reflectance.
struct ContactColor { @location(0) color:vec4f, @location(1) ambientShare:vec4f }
fn contactColor(color:vec3f,ambient:vec3f)->ContactColor {
  return ContactColor(vec4f(color,1.),vec4f(clamp(ambient/max(vec3f(.00001),color),vec3f(0.),vec3f(1.)),1.));
}
