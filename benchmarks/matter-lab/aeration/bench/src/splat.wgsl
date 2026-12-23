
// Hybrid visibility, adapted from Matter Lab's grain-raster. Unlike opaque
// grains, bubbles behind the first interface must still contribute light.
// Accumulate optical thickness rather than keeping a nearest depth winner.
@group(0) @binding(1) var<storage, read> gas: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> mist: array<atomic<u32>>;
@group(0) @binding(3) var<storage, read_write> visible: array<u32>;
@group(0) @binding(4) var<storage, read_write> indirect: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read> indices: array<u32>;
@group(0) @binding(6) var<storage, read> mistRead: array<u32>;
@group(0) @binding(7) var bubbles: texture_2d<f32>;
@group(0) @binding(9) var opticLUT: texture_2d<f32>;

const FIXED = 4096.;
const MIST_COLOR = vec3f(.49, .81, .93);
const MIST_TAU = .32;

fn detail(r: f32) -> f32 {
  // Cross-fade across the subpixel limit, so zooming never doubles a bubble.
  return smoothstep(.78, 1.26, r);
}

fn visibility(p: vec3f) -> f32 {
  // The return path can end at a side wall when looking along the surface.
  let v = u.view.xyz;
  let side = (1. - sign(v.xz)*p.xz) / max(abs(v.xz), vec2f(.0001));
  let path = max(0., min(-p.y / max(v.y,.0001), min(side.x,side.y)));
  let edge = select(smoothstep(0.,.08,1.-max(abs(p.x),abs(p.z))), 1., u.style.x == 2.);
  return edge * exp2(1.55*p.y - 1.68*path);
}

fn sparkle(i: u32) -> f32 {
  // Stable per inclusion. No random re-seeding when a camera pans or pauses.
  let h = (i ^ u.sim.y)*2654435769u;
  let f = f32(h >> 16u)*(1./65536.);
  let g = f*f*f*f;
  return .62 + .48*f + 2.85*g*g*g*g*g;
}

fn deposit(pixel: vec2i, weight: f32) {
  let a = u32(weight + .5);
  if (a > 0u && all(vec2u(pixel) < vec2u(u.frame.xy))) {
    atomicAdd(&mist[u32(pixel.y)*u32(u.frame.x)+u32(pixel.x)], a);
  }
}

fn projectGas(i: u32) -> bool {
  let p = gas[i];
  if (p.w <= 0. || p.y > 0. || p.y < -1. || any(abs(p.xz) > vec2f(1.))) { return false; }
  let xy = project(p.xyz);
  let r = p.w * (u.frame.x/u.eye.w);
  if (any(abs(xy-.5*u.frame.xy) > .5*u.frame.xy + (r+.5))) { return false; }

  let big = detail(r);
  if (big < 1.) {
    // Integrate the projected disk area, and distribute it over the four
    // neighboring samples. This preserves weak contributions in dense clouds.
    let w = FIXED * (3.14159265*MIST_TAU)*r*r*(1.-big)*visibility(p.xyz)*sparkle(i);
    let origin = floor(xy-.5);
    let a = vec2i(origin);
    let f = xy-.5-origin;
    deposit(a, w*(1.-f.x)*(1.-f.y));
    deposit(a+vec2i(1,0), w*f.x*(1.-f.y));
    deposit(a+vec2i(0,1), w*(1.-f.x)*f.y);
    deposit(a+vec2i(1,1), w*f.x*f.y);
  }
  return big > 0.;
}

// One global reservation per nonempty workgroup. Workgroup variables start
// at zero on every dispatch. No CPU-visible count, query, or sort.
var<workgroup> count: atomic<u32>;
var<workgroup> base: u32;

@compute @workgroup_size(256)
fn compact(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) lid: u32) {
  var rank = 0xffffffffu;
  if (id.x < u.sim.x && projectGas(id.x)) {
    rank = atomicAdd(&count, 1u);
  }
  workgroupBarrier();
  if (lid == 0u) {
    let n = atomicLoad(&count);
    if (n > 0u) { base = atomicAdd(&indirect[1], n); }
  }
  workgroupBarrier();
  if (rank != 0xffffffffu) { visible[base+rank] = id.x; }
}

struct BillBoard {
  @builtin(position) clip: vec4f,
  @location(0) q: vec2f,
  @location(1) @interpolate(flat) radius: f32,
  @location(2) @interpolate(flat) transmission: f32,
  @location(3) @interpolate(flat) intensity: f32,
}

@vertex
fn quad(@builtin(vertex_index) k: u32, @builtin(instance_index) j: u32) -> BillBoard {
  let i = indices[j];
  let p = gas[i];
  let r = p.w * (u.frame.x/u.eye.w);
  let corner = vec2f(f32(k & 1u), f32(k >> 1u))*2.-1.;
  let delta = (r+.5)*corner;
  let ndc = ((project(p.xyz)+delta)/u.frame.xy-.5)*vec2f(2.,-2.);
  return BillBoard(vec4f(ndc,0.,1.), delta/r, r, visibility(p.xyz)*detail(r), sparkle(i));
}

fn underLight(d: vec3f) -> vec3f {
  // Snell's window. Below the critical elevation the reflected environment
  // is populated by the lower water column, with a much darker horizon.
  let sky = smoothstep(.63, .72, d.y);
  // A strip of diffuse light at the side appears inside the grazing band.
  let azimuth = dot(d.xz,keyLight().xz)*1.25;
  let band = exp2(-42.*(d.y+.30)*(d.y+.30)-5.2*(1.-azimuth));
  return vec3f(.45,.84,.97)*band
       + mix(vec3f(.009,.066,.096) * (.79+.54*d.y),
             vec3f(.67,1.09,1.24) * (.56+.44*d.y), sky);
}

@fragment
fn bubble(b: BillBoard) -> @location(0) vec4f {
  let r = length(b.q);
  let cover = clamp(.5 + (1.-r)*b.radius, 0., 1.);
  if (cover <= 0.) { discard; }
  let average = vec4f(MIST_COLOR,1.) * (MIST_TAU*b.intensity);
  if (b.radius <= 1.35) { return average * (cover*b.transmission); }
  let resolve = smoothstep(1.35, 4.6, b.radius);

  // Exact sphere normal at the sample, inset at the antialiased boundary.
  let axis = (b.q.x*u.right.xyz - b.q.y*u.up.xyz)/max(r,.00001);
  let s = min(r, 1.-.19/b.radius);
  let v = u.view.xyz;
  let n = axis*s + v*sqrt(max(0.,1.-s*s));
  let mu = clamp(dot(n,v),0.,1.);
  let film = textureLoad(opticLUT, vec2i(i32(mu*511.+.5),0),0);
  let refl = reflect(-v,n);
  // A chord through the air cavity bends twice. Its net deflection is
  // positive toward the transverse axis and below pi/2 for water/air.
  let through = axis*film.z - v*sqrt(max(0.,1.-film.z*film.z));
  let twoWalls = (2.*film.x)/(1.+film.x);
  let light = -refract(-keyLight(),vec3f(0.,1.,0.),.75);
  let h = normalize(light+v);
  let shine = max(0., 1.-dot(n,h));
  let power = min(850., b.radius*b.radius*3.);
  let specular = exp2(-power*shine) * min(5.6, .065*power);
  let caustic = exp2(-78.*max(0.,1.-dot(through,light))) * (1.-twoWalls);

  // A nearly clear center, a dark critical band, total internal reflection
  // outside that band, and the small bright opposing glints of the two walls.
  let flash = specular + 2.1*caustic;
  let tau = .058 + .12*(1.-film.y) + 1.39*twoWalls + min(1., flash);
  let color = mix(underLight(through),underLight(refl),twoWalls)
              + vec3f(.91,.98,1.)*flash;
  return mix(average, vec4f(color,1.)*tau, resolve) * (cover*b.transmission);
}

@vertex
fn screen(@builtin(vertex_index) k: u32) -> @builtin(position) vec4f {
  return vec4f(vec2f(f32(k & 1u), f32(k >> 1u))*4.-1.,0.,1.);
}

@fragment
fn combine(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let pixel = vec2u(pos.xy);
  let t = f32(mistRead[pixel.y*u32(u.frame.x)+pixel.x])*(1./FIXED);
  let total = textureLoad(bubbles,vec2i(pixel),0) + t*vec4f(MIST_COLOR,1.);
  // Weighted single scattering. This approximation uses a common source
  // color along a ray. The returned HDR layer is premultiplied.
  let opacity = 1.-exp(-total.a);
  return vec4f(total.rgb * (opacity/max(.000001,total.a)), opacity);
}
