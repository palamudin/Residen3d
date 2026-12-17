// sim.c — Zero-dependency C/Wasm SIMD128 simulation & command core (no libc, no Emscripten).
//
// All hot body state lives in wasm linear memory as structure-of-arrays (SoA).
// Four execution paths share the exact same deterministic physics & SIMD128 math:
//   1. step()       -> 32 B/instance (pos.xyz, scale, quat.xyzw as f32x8)
//   2. step16()     -> 16 B/instance (f16x4 pos+scale + snorm16x4 quat as u32x4 — halves upload bandwidth)
//   3. step_mat4()  -> 64 B/instance (column-major mat4x4 f32x16 directly consumed by Three.js InstancedMesh)
//   4. build_cmd_frame() -> 384 B total frame packet (6 normalized WebGPU frustum planes + sim uniforms +
//                           up to 8 C-authored gameplay shockwave/vortex commands) for GPU-resident Hybrid mode.

#include <wasm_simd128.h>

typedef unsigned int u32;

#define MAXN (1 << 20) /* 1,048,576 bodies */
#define MAX_CMDS 8
#define EXPORT(name) __attribute__((export_name(#name)))

/* 12 SoA float streams = 48 MiB */
static float px[MAXN], py[MAXN], pz[MAXN];
static float vx[MAXN], vy[MAXN], vz[MAXN];
static float ax_[MAXN], ay_[MAXN], az_[MAXN]; /* unit spin axis */
static float ph[MAXN], sp[MAXN], sc[MAXN];    /* phase, spin rate, scale */

/* Shared output arena: up to 16 floats (64 B mat4) per body = 64 MiB.
   - step()      uses first 32 MiB (8 floats / 32 B per body)
   - step16()    uses first 16 MiB (4 u32s   / 16 B per body)
   - step_mat4() uses full  64 MiB (16 floats / 64 B per body) */
static float out[MAXN * 16] __attribute__((aligned(16)));

/* C-owned gameplay anomalies / shockwaves (used in Hybrid mode & interactive pulses) */
typedef struct {
  float x, y, z, radius;
  float strength, swirl, age, ttl;
  float vx, vy, vz, active;
} Anomaly;

static Anomaly anomalies[MAX_CMDS];
static int active_cmds = 0;
static float director_next_t = 0.8f;
static u32 director_rng = 0x9E3779B9u;

/* 384-byte GPU command uniform buffer (16-byte aligned, matches WGSL SimCmds bit-for-bit):
   [0..23]  6 x vec4f frustum planes (nx, ny, nz, d)
   [24..31] header: t, dt, G, soft, wave, vdamp, u32 n, u32 flags (bit0=cull, bits8..15=ncmds)
   [32..95] 8 x (vec4f pos_rad, vec4f str_swirl_prog_pad) */
typedef union {
  float f[96];
  u32 u[96];
} CmdFrame;

static CmdFrame cmd_frame __attribute__((aligned(16)));
static float vp_mat[16] __attribute__((aligned(16)));

EXPORT(maxn) int maxn(void) { return MAXN; }
EXPORT(out_ptr) float *out_ptr(void) { return out; }
EXPORT(vp_ptr) float *vp_ptr(void) { return vp_mat; }
EXPORT(cmd_ptr) float *cmd_ptr(void) { return cmd_frame.f; }
EXPORT(cmd_bytes) int cmd_bytes(void) { return (int)sizeof(CmdFrame); }
EXPORT(cmd_count) int cmd_count(void) { return active_cmds; }

/* 0..11 -> SoA field pointers, in the order JS fills them */
EXPORT(field) float *field(int k) {
  static float *const f[12] = {px, py, pz, vx, vy, vz, ax_, ay_, az_, ph, sp, sc};
  return (k >= 0 && k < 12) ? f[k] : 0;
}

#define S(x) wasm_f32x4_splat(x)
#define SI(x) wasm_i32x4_splat(x)

static inline float fast_rsqrt_scalar(float x) {
  v128_t v = S(x);
  return wasm_f32x4_extract_lane(wasm_f32x4_div(S(1.0f), wasm_f32x4_sqrt(v)), 0);
}

static inline float rand01(void) {
  u32 x = director_rng;
  x ^= x << 13;
  x ^= x >> 17;
  x ^= x << 5;
  director_rng = x;
  return (float)(x >> 8) * (1.0f / 16777216.0f);
}

/* sin(2*pi*y) for any y, ~1e-6 abs error. Range-reduce to [-1/4, 1/4]. */
static inline v128_t sin_turns(v128_t y) {
  y = wasm_f32x4_sub(y, wasm_f32x4_nearest(y)); /* [-0.5, 0.5] */
  v128_t hi = wasm_f32x4_gt(y, S(0.25f)), lo = wasm_f32x4_lt(y, S(-0.25f));
  y = wasm_v128_bitselect(wasm_f32x4_sub(S(0.5f), y), y, hi);
  y = wasm_v128_bitselect(wasm_f32x4_sub(S(-0.5f), y), y, lo);
  v128_t x = wasm_f32x4_mul(y, S(6.28318530718f)); /* [-pi/2, pi/2] */
  v128_t x2 = wasm_f32x4_mul(x, x);
  v128_t p = S(2.7557319e-6f); /* Taylor to x^9 */
  p = wasm_f32x4_add(wasm_f32x4_mul(p, x2), S(-1.9841270e-4f));
  p = wasm_f32x4_add(wasm_f32x4_mul(p, x2), S(8.3333333e-3f));
  p = wasm_f32x4_add(wasm_f32x4_mul(p, x2), S(-1.6666667e-1f));
  p = wasm_f32x4_add(wasm_f32x4_mul(p, x2), S(1.0f));
  return wasm_f32x4_mul(p, x);
}

/* Fused sin & cos(2*pi*y) sharing range reduction and x^2 (~9e-7 max abs error). */
static inline void sincos_turns(v128_t y, v128_t *out_s, v128_t *out_c) {
  y = wasm_f32x4_sub(y, wasm_f32x4_nearest(y)); /* [-0.5, 0.5] */
  v128_t hi = wasm_f32x4_gt(y, S(0.25f)), lo = wasm_f32x4_lt(y, S(-0.25f));
  v128_t neg_cos = wasm_v128_and(wasm_v128_or(hi, lo), SI((int)0x80000000u));
  y = wasm_v128_bitselect(wasm_f32x4_sub(S(0.5f), y), y, hi);
  y = wasm_v128_bitselect(wasm_f32x4_sub(S(-0.5f), y), y, lo);
  v128_t x = wasm_f32x4_mul(y, S(6.28318530718f)); /* [-pi/2, pi/2] */
  v128_t x2 = wasm_f32x4_mul(x, x);

  v128_t ps = S(2.7557319e-6f);
  ps = wasm_f32x4_add(wasm_f32x4_mul(ps, x2), S(-1.9841270e-4f));
  ps = wasm_f32x4_add(wasm_f32x4_mul(ps, x2), S(8.3333333e-3f));
  ps = wasm_f32x4_add(wasm_f32x4_mul(ps, x2), S(-1.6666667e-1f));
  ps = wasm_f32x4_add(wasm_f32x4_mul(ps, x2), S(1.0f));
  *out_s = wasm_f32x4_mul(ps, x);

  v128_t pc = S(2.4760900e-5f);
  pc = wasm_f32x4_add(wasm_f32x4_mul(pc, x2), S(-1.3888397e-3f));
  pc = wasm_f32x4_add(wasm_f32x4_mul(pc, x2), S(4.1666646e-2f));
  pc = wasm_f32x4_add(wasm_f32x4_mul(pc, x2), S(-0.5f));
  pc = wasm_f32x4_add(wasm_f32x4_mul(pc, x2), S(1.0f));
  *out_c = wasm_v128_xor(pc, neg_cos);
}

/* Fast IEEE-754 f32x4 -> f16 bits via 2^-112 (0x07800000) exponent rescale:
   Normal f16 values (|f| in [6.104e-5, 65504]) remain normal f32 values with biased exponent 1..30! */
static inline v128_t f32_to_f16_lanes(v128_t f) {
  const v128_t magic = (v128_t)SI(0x07800000); /* 2^-112f */
  v128_t sign = wasm_u32x4_shr(wasm_v128_and(f, SI((int)0x80000000u)), 16);
  v128_t absf = wasm_f32x4_min(wasm_v128_and(f, SI(0x7fffffff)), S(65504.0f));
  v128_t h = wasm_u32x4_shr(wasm_i32x4_add(wasm_f32x4_mul(absf, magic), SI(0x00001000)), 13);
  return wasm_v128_or(sign, h);
}

/* Pack two f32x4 vectors (lo, hi) into u32x4 matching WGSL unpack2x16float(u) */
static inline v128_t pack2x16float_simd(v128_t lo, v128_t hi) {
  return wasm_v128_or(f32_to_f16_lanes(lo), wasm_i32x4_shl(f32_to_f16_lanes(hi), 16));
}

/* Pack two f32x4 vectors in [-1, 1] into u32x4 matching WGSL unpack2x16snorm(u) via hardware i16x8 narrow saturation */
static inline v128_t pack2x16snorm_simd(v128_t lo, v128_t hi) {
  v128_t ilo = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_mul(lo, S(32767.0f)));
  v128_t ihi = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_mul(hi, S(32767.0f)));
  v128_t n16 = wasm_i16x8_narrow_i32x4(ilo, ihi);
  return wasm_i16x8_shuffle(n16, n16, 0, 4, 1, 5, 2, 6, 3, 7);
}

/* ---------- C Gameplay Director & Command Stream ---------- */

EXPORT(clear_cmds) void clear_cmds(void) {
  for (int i = 0; i < MAX_CMDS; i++) anomalies[i].active = 0.0f;
  active_cmds = 0;
  director_next_t = 0.5f;
  director_rng = 0x9E3779B9u;
}

static void sync_cmd_packets(void) {
  int n = 0;
  for (int i = 0; i < MAX_CMDS; i++) {
    if (anomalies[i].active > 0.5f) {
      float prog = anomalies[i].age / (anomalies[i].ttl > 1e-4f ? anomalies[i].ttl : 1.0f);
      float env = (1.0f - prog) * (1.0f - prog); /* smooth quadratic decay */
      int base = 32 + n * 8;
      cmd_frame.f[base + 0] = anomalies[i].x;
      cmd_frame.f[base + 1] = anomalies[i].y;
      cmd_frame.f[base + 2] = anomalies[i].z;
      cmd_frame.f[base + 3] = anomalies[i].radius * (0.55f + 0.75f * prog);
      cmd_frame.f[base + 4] = anomalies[i].strength * env;
      cmd_frame.f[base + 5] = anomalies[i].swirl * env;
      cmd_frame.f[base + 6] = prog;
      cmd_frame.f[base + 7] = 1.0f;
      n++;
    }
  }
  for (int k = n; k < MAX_CMDS; k++) {
    int base = 32 + k * 8;
    wasm_v128_store(cmd_frame.f + base, S(0.0f));
    wasm_v128_store(cmd_frame.f + base + 4, S(0.0f));
  }
  active_cmds = n;
}

EXPORT(spawn_pulse)
void spawn_pulse(float x, float y, float z, float strength, float radius, float swirl, float ttl) {
  int slot = 0;
  float best_rem = 1e9f;
  for (int i = 0; i < MAX_CMDS; i++) {
    if (anomalies[i].active < 0.5f) { slot = i; break; }
    float rem = anomalies[i].ttl - anomalies[i].age;
    if (rem < best_rem) { best_rem = rem; slot = i; }
  }
  anomalies[slot].x = x;
  anomalies[slot].y = y;
  anomalies[slot].z = z;
  anomalies[slot].radius = radius;
  anomalies[slot].strength = strength;
  anomalies[slot].swirl = swirl;
  anomalies[slot].age = 0.0f;
  anomalies[slot].ttl = ttl > 0.05f ? ttl : 1.5f;
  /* Orbital drift tangent velocity around origin */
  float r2 = x * x + z * z;
  if (r2 > 4.0f) {
    float inv_r = fast_rsqrt_scalar(r2);
    float spd = 14.0f;
    anomalies[slot].vx = -z * inv_r * spd;
    anomalies[slot].vy = 0.0f;
    anomalies[slot].vz = x * inv_r * spd;
  } else {
    anomalies[slot].vx = 0.0f;
    anomalies[slot].vy = 0.0f;
    anomalies[slot].vz = 0.0f;
  }
  anomalies[slot].active = 1.0f;
  sync_cmd_packets();
}

EXPORT(tick_director)
int tick_director(float t, float dt, int auto_spawn) {
  for (int i = 0; i < MAX_CMDS; i++) {
    if (anomalies[i].active > 0.5f) {
      anomalies[i].age += dt;
      if (anomalies[i].age >= anomalies[i].ttl) {
        anomalies[i].active = 0.0f;
      } else {
        /* Advance anomaly in a gentle circular orbit around central mass */
        float x = anomalies[i].x, z = anomalies[i].z;
        float r2 = x * x + z * z + 16.0f;
        float k = -360.0f * fast_rsqrt_scalar(r2) / r2;
        anomalies[i].vx += x * k * dt;
        anomalies[i].vz += z * k * dt;
        anomalies[i].x += anomalies[i].vx * dt;
        anomalies[i].z += anomalies[i].vz * dt;
      }
    }
  }
  if (auto_spawn) {
    if (t < director_next_t - 5.0f) director_next_t = t + 0.4f;
    if (t >= director_next_t && active_cmds < 4) {
      float ang = rand01() * 6.2831853f;
      float rad = 14.0f + 38.0f * rand01();
      v128_t scv = sin_turns(S(ang * 0.159154943f));
      v128_t ccv = sin_turns(S(ang * 0.159154943f + 0.25f));
      float px0 = rad * wasm_f32x4_extract_lane(ccv, 0);
      float pz0 = rad * wasm_f32x4_extract_lane(scv, 0);
      float sign = (rand01() > 0.45f) ? 1.0f : -0.85f;
      spawn_pulse(px0, (rand01() - 0.5f) * 4.0f, pz0, sign * (140.0f + 90.0f * rand01()),
                  14.0f + 8.0f * rand01(), (rand01() > 0.5f ? 1.0f : -1.0f) * 95.0f, 2.2f);
      director_next_t = t + 0.85f + 0.55f * rand01();
    }
  }
  sync_cmd_packets();
  return active_cmds;
}

static void normalize_plane(int idx, float a, float b, float c, float d) {
  float l2 = a * a + b * b + c * c;
  float inv = l2 > 1e-12f ? fast_rsqrt_scalar(l2) : 1.0f;
  int o = idx * 4;
  cmd_frame.f[o + 0] = a * inv;
  cmd_frame.f[o + 1] = b * inv;
  cmd_frame.f[o + 2] = c * inv;
  cmd_frame.f[o + 3] = d * inv;
}

/* Extracts 6 WebGPU [0,1]-depth frustum planes from column-major vp_mat and packs the 384-byte GPU command frame */
EXPORT(build_cmd_frame)
void build_cmd_frame(float t, float dt, float G, float soft, float wave, float vdamp, int n, int cull) {
  const float *M = vp_mat;
  /* Left:   row3 + row0 */ normalize_plane(0, M[3] + M[0], M[7] + M[4], M[11] + M[8], M[15] + M[12]);
  /* Right:  row3 - row0 */ normalize_plane(1, M[3] - M[0], M[7] - M[4], M[11] - M[8], M[15] - M[12]);
  /* Bottom: row3 + row1 */ normalize_plane(2, M[3] + M[1], M[7] + M[5], M[11] + M[9], M[15] + M[13]);
  /* Top:    row3 - row1 */ normalize_plane(3, M[3] - M[1], M[7] - M[5], M[11] - M[9], M[15] - M[13]);
  /* Near (WebGPU z >= 0): row2 */ normalize_plane(4, M[2], M[6], M[10], M[14]);
  /* Far  (w - z >= 0): row3 - row2 */ normalize_plane(5, M[3] - M[2], M[7] - M[6], M[11] - M[10], M[15] - M[14]);

  cmd_frame.f[24] = t;
  cmd_frame.f[25] = dt;
  cmd_frame.f[26] = G;
  cmd_frame.f[27] = soft;
  cmd_frame.f[28] = wave;
  cmd_frame.f[29] = vdamp;
  cmd_frame.u[30] = (u32)n;
  cmd_frame.u[31] = ((u32)(cull ? 1 : 0)) | (((u32)active_cmds) << 8);
}

/* Apply active C gameplay commands to 4 bodies in SIMD128 (noinline keeps 0-cmd hot loop spill-free) */
static __attribute__((noinline)) void apply_cmds_simd(v128_t x, v128_t y, v128_t z, v128_t *ux, v128_t *uy, v128_t *uz, float dt, int ncmd) {
  v128_t vdt = S(dt);
  for (int c = 0; c < ncmd; c++) {
    const float *cp = cmd_frame.f + 32 + c * 8;
    v128_t dx = wasm_f32x4_sub(x, S(cp[0]));
    v128_t dy = wasm_f32x4_sub(y, S(cp[1]));
    v128_t dz = wasm_f32x4_sub(z, S(cp[2]));
    float rad = cp[3];
    v128_t r2 = wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(dx, dx), wasm_f32x4_mul(dy, dy)),
                               wasm_f32x4_add(wasm_f32x4_mul(dz, dz), S(2.0f)));
    v128_t inv_r2 = wasm_f32x4_div(S(1.0f), wasm_f32x4_add( S(1.0f), wasm_f32x4_mul(r2, S(1.0f / (rad * rad + 1e-4f))) ));
    v128_t fall = wasm_f32x4_mul(inv_r2, inv_r2);
    v128_t inv_r = wasm_f32x4_div(fall, wasm_f32x4_sqrt(r2));
    v128_t f_rad = wasm_f32x4_mul(inv_r, wasm_f32x4_mul(S(cp[4]), vdt));
    v128_t f_swl = wasm_f32x4_mul(inv_r, wasm_f32x4_mul(S(cp[5]), vdt));
    *ux = wasm_f32x4_add(*ux, wasm_f32x4_sub(wasm_f32x4_mul(dx, f_rad), wasm_f32x4_mul(dz, f_swl)));
    *uy = wasm_f32x4_add(*uy, wasm_f32x4_mul(wasm_f32x4_add(dy, S(0.35f * rad)), wasm_f32x4_mul(f_rad, S(0.45f))));
    *uz = wasm_f32x4_add(*uz, wasm_f32x4_add(wasm_f32x4_mul(dz, f_rad), wasm_f32x4_mul(dx, f_swl)));
  }
}

/* Shared SIMD128 physics kernel for 4 bodies at index i */
#define SIM_BODY_SIMD(i, t, dt, G, soft, wave, vdamp, ncmd)                                                        \
  v128_t x = wasm_v128_load(px + (i)), y = wasm_v128_load(py + (i)), z = wasm_v128_load(pz + (i));                 \
  v128_t ux = wasm_v128_load(vx + (i)), uy = wasm_v128_load(vy + (i)), uz = wasm_v128_load(vz + (i));              \
  v128_t r2 = wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(x, x), wasm_f32x4_mul(y, y)),                           \
                             wasm_f32x4_add(wasm_f32x4_mul(z, z), S(soft)));                                       \
  v128_t r = wasm_f32x4_sqrt(r2);                                                                                  \
  v128_t inv3 = wasm_f32x4_div(S(-G), wasm_f32x4_mul(r2, r));                                                      \
  v128_t arg = wasm_f32x4_mul(wasm_f32x4_sub(S(1.3f * (t)), wasm_f32x4_mul(r, S(0.2f))), S(INV2PI));               \
  v128_t ripple = wasm_f32x4_mul(sin_turns(arg), S(wave));                                                         \
  ux = wasm_f32x4_add(ux, wasm_f32x4_mul(wasm_f32x4_mul(x, inv3), S(dt)));                                         \
  uy = wasm_f32x4_mul(wasm_f32x4_add(uy, wasm_f32x4_mul(wasm_f32x4_add(wasm_f32x4_mul(y, inv3), ripple), S(dt))),  \
                      S(vdamp));                                                                                   \
  uz = wasm_f32x4_add(uz, wasm_f32x4_mul(wasm_f32x4_mul(z, inv3), S(dt)));                                         \
  if (__builtin_expect((ncmd) != 0, 0)) apply_cmds_simd(x, y, z, &ux, &uy, &uz, (dt), (ncmd));                     \
  x = wasm_f32x4_add(x, wasm_f32x4_mul(ux, S(dt)));                                                                \
  y = wasm_f32x4_add(y, wasm_f32x4_mul(uy, S(dt)));                                                                \
  z = wasm_f32x4_add(z, wasm_f32x4_mul(uz, S(dt)));                                                                \
  wasm_v128_store(px + (i), x); wasm_v128_store(py + (i), y); wasm_v128_store(pz + (i), z);                        \
  wasm_v128_store(vx + (i), ux); wasm_v128_store(vy + (i), uy); wasm_v128_store(vz + (i), uz);                     \
  v128_t h = wasm_f32x4_mul(wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(sp + (i)), S(t)),                         \
                                           wasm_v128_load(ph + (i))), S(0.5f * INV2PI));                           \
  v128_t s, qw; sincos_turns(h, &s, &qw);                                                                          \
  v128_t qx = wasm_f32x4_mul(wasm_v128_load(ax_ + (i)), s);                                                        \
  v128_t qy = wasm_f32x4_mul(wasm_v128_load(ay_ + (i)), s);                                                        \
  v128_t qz = wasm_f32x4_mul(wasm_v128_load(az_ + (i)), s);                                                        \
  v128_t k = wasm_v128_load(sc + (i))

/* 1. Standard 32-byte f32x8 output: (pos.xyz, scale, quat.xyzw) */
EXPORT(step)
void step(int i0, int i1, float t, float dt, float G, float soft, float wave, float vdamp) {
  const float INV2PI = 0.159154943f;
  const int ncmd = active_cmds;
  for (int i = i0; i < i1; i += 4) {
    SIM_BODY_SIMD(i, t, dt, G, soft, wave, vdamp, ncmd);

    v128_t a0 = wasm_i32x4_shuffle(x, y, 0, 4, 1, 5), a1 = wasm_i32x4_shuffle(x, y, 2, 6, 3, 7);
    v128_t b0 = wasm_i32x4_shuffle(z, k, 0, 4, 1, 5), b1 = wasm_i32x4_shuffle(z, k, 2, 6, 3, 7);
    v128_t c0 = wasm_i32x4_shuffle(qx, qy, 0, 4, 1, 5), c1 = wasm_i32x4_shuffle(qx, qy, 2, 6, 3, 7);
    v128_t d0 = wasm_i32x4_shuffle(qz, qw, 0, 4, 1, 5), d1 = wasm_i32x4_shuffle(qz, qw, 2, 6, 3, 7);
    float *o = out + i * 8;
    wasm_v128_store(o + 0,  wasm_i32x4_shuffle(a0, b0, 0, 1, 4, 5));
    wasm_v128_store(o + 4,  wasm_i32x4_shuffle(c0, d0, 0, 1, 4, 5));
    wasm_v128_store(o + 8,  wasm_i32x4_shuffle(a0, b0, 2, 3, 6, 7));
    wasm_v128_store(o + 12, wasm_i32x4_shuffle(c0, d0, 2, 3, 6, 7));
    wasm_v128_store(o + 16, wasm_i32x4_shuffle(a1, b1, 0, 1, 4, 5));
    wasm_v128_store(o + 20, wasm_i32x4_shuffle(c1, d1, 0, 1, 4, 5));
    wasm_v128_store(o + 24, wasm_i32x4_shuffle(a1, b1, 2, 3, 6, 7));
    wasm_v128_store(o + 28, wasm_i32x4_shuffle(c1, d1, 2, 3, 6, 7));
  }
}

/* 2. Packed 16-byte u32x4 output: f16x2(x,y), f16x2(z,scale), snorm16x2(qx,qy), snorm16x2(qz,qw)
      Halves both CPU memory write traffic (1 cache line per 4 bodies!) and CPU->GPU upload bandwidth! */
EXPORT(step16)
void step16(int i0, int i1, float t, float dt, float G, float soft, float wave, float vdamp) {
  const float INV2PI = 0.159154943f;
  const int ncmd = active_cmds;
  for (int i = i0; i < i1; i += 4) {
    SIM_BODY_SIMD(i, t, dt, G, soft, wave, vdamp, ncmd);

    v128_t u0 = pack2x16float_simd(x, y);
    v128_t u1 = pack2x16float_simd(z, k);
    v128_t u2 = pack2x16snorm_simd(qx, qy);
    v128_t u3 = pack2x16snorm_simd(qz, qw);

    v128_t t0 = wasm_i32x4_shuffle(u0, u1, 0, 4, 1, 5);
    v128_t t1 = wasm_i32x4_shuffle(u0, u1, 2, 6, 3, 7);
    v128_t t2 = wasm_i32x4_shuffle(u2, u3, 0, 4, 1, 5);
    v128_t t3 = wasm_i32x4_shuffle(u2, u3, 2, 6, 3, 7);

    float *o = out + i * 4;
    wasm_v128_store(o + 0,  wasm_i32x4_shuffle(t0, t2, 0, 1, 4, 5));
    wasm_v128_store(o + 4,  wasm_i32x4_shuffle(t0, t2, 2, 3, 6, 7));
    wasm_v128_store(o + 8,  wasm_i32x4_shuffle(t1, t3, 0, 1, 4, 5));
    wasm_v128_store(o + 12, wasm_i32x4_shuffle(t1, t3, 2, 3, 6, 7));
  }
}

/* 3. Fair-baseline 64-byte column-major mat4x4 output directly for Three.js InstancedMesh (WebGL & WebGPURenderer) */
EXPORT(step_mat4)
void step_mat4(int i0, int i1, float t, float dt, float G, float soft, float wave, float vdamp) {
  const float INV2PI = 0.159154943f;
  const int ncmd = active_cmds;
  const v128_t ZERO = S(0.0f), ONE = S(1.0f);
  for (int i = i0; i < i1; i += 4) {
    SIM_BODY_SIMD(i, t, dt, G, soft, wave, vdamp, ncmd);

    v128_t x2 = wasm_f32x4_add(qx, qx), y2 = wasm_f32x4_add(qy, qy), z2 = wasm_f32x4_add(qz, qz);
    v128_t xx = wasm_f32x4_mul(qx, x2), xy = wasm_f32x4_mul(qx, y2), xz = wasm_f32x4_mul(qx, z2);
    v128_t yy = wasm_f32x4_mul(qy, y2), yz = wasm_f32x4_mul(qy, z2), zz = wasm_f32x4_mul(qz, z2);
    v128_t wx = wasm_f32x4_mul(qw, x2), wy = wasm_f32x4_mul(qw, y2), wz = wasm_f32x4_mul(qw, z2);

    v128_t m00 = wasm_f32x4_mul(wasm_f32x4_sub(ONE, wasm_f32x4_add(yy, zz)), k);
    v128_t m01 = wasm_f32x4_mul(wasm_f32x4_add(xy, wz), k);
    v128_t m02 = wasm_f32x4_mul(wasm_f32x4_sub(xz, wy), k);

    v128_t m10 = wasm_f32x4_mul(wasm_f32x4_sub(xy, wz), k);
    v128_t m11 = wasm_f32x4_mul(wasm_f32x4_sub(ONE, wasm_f32x4_add(xx, zz)), k);
    v128_t m12 = wasm_f32x4_mul(wasm_f32x4_add(yz, wx), k);

    v128_t m20 = wasm_f32x4_mul(wasm_f32x4_add(xz, wy), k);
    v128_t m21 = wasm_f32x4_mul(wasm_f32x4_sub(yz, wx), k);
    v128_t m22 = wasm_f32x4_mul(wasm_f32x4_sub(ONE, wasm_f32x4_add(xx, yy)), k);

    #define TRANSPOSE_COL(c0, c1, c2, c3, col_off) do {                              \
      v128_t p0 = wasm_i32x4_shuffle((c0), (c1), 0, 4, 1, 5);                        \
      v128_t p1 = wasm_i32x4_shuffle((c0), (c1), 2, 6, 3, 7);                        \
      v128_t q0 = wasm_i32x4_shuffle((c2), (c3), 0, 4, 1, 5);                        \
      v128_t q1 = wasm_i32x4_shuffle((c2), (c3), 2, 6, 3, 7);                        \
      wasm_v128_store(o +  0 + (col_off), wasm_i32x4_shuffle(p0, q0, 0, 1, 4, 5));   \
      wasm_v128_store(o + 16 + (col_off), wasm_i32x4_shuffle(p0, q0, 2, 3, 6, 7));   \
      wasm_v128_store(o + 32 + (col_off), wasm_i32x4_shuffle(p1, q1, 0, 1, 4, 5));   \
      wasm_v128_store(o + 48 + (col_off), wasm_i32x4_shuffle(p1, q1, 2, 3, 6, 7));   \
    } while (0)

    float *o = out + i * 16;
    TRANSPOSE_COL(m00, m01, m02, ZERO, 0);
    TRANSPOSE_COL(m10, m11, m12, ZERO, 4);
    TRANSPOSE_COL(m20, m21, m22, ZERO, 8);
    TRANSPOSE_COL(x,   y,   z,   ONE,  12);
    #undef TRANSPOSE_COL
  }
}
