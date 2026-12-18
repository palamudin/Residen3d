/* Ownership proof: C schedules the pinned Ridge graph. The caller supplies
 * the current 40 camera floats; a WebGPU host resolves handles and submits.
 * No browser APIs, texture ownership, or scene construction live in this proof. */
#include <stdint.h>
enum { REFLECT=1, MIP=2, OPAQUE=3, WEATHER=4, RESOLVE=5, WORLD=6, MAX_OPS=11 };
typedef struct { uint32_t opcode, a, b; } Op;
static float in[40], reflected[40], temporal[20], prior[16];
static Op ops[MAX_OPS];
static unsigned cursor, has_prior, history_slot;
uint32_t input_ptr(void) { return (uintptr_t)in; }
uint32_t reflection_ptr(void) { return (uintptr_t)reflected; }
uint32_t temporal_ptr(void) { return (uintptr_t)temporal; }
uint32_t graph_ptr(void) { return (uintptr_t)ops; }
void cut(void) { has_prior = 0; }
void reinitialize(void) { has_prior=0; history_slot=0; }
static void op(unsigned code, unsigned a, unsigned b) { ops[cursor++] = (Op){code,a,b}; }
uint32_t plan(uint32_t mip_count, uint32_t world) {
  if (mip_count < 1 || mip_count > 7 || world>1) return 0;
  cursor = 0;
  for (unsigned i = 0; i < 40; ++i) reflected[i] = in[i];
  for (unsigned i = 4; i < 8; ++i) reflected[i] = -reflected[i];
  reflected[33] = -reflected[33];
  unsigned same = has_prior;
  for (unsigned i = 0; i < 16; ++i) {
    temporal[i] = has_prior ? prior[i] : 0.f;
    if (prior[i] != in[i]) same = 0;
    prior[i] = in[i];
  }
  temporal[16] = (float)same;
  has_prior = 1;
  op(REFLECT,0,0);
  for (unsigned level = 1; level < mip_count; ++level) op(MIP,level-1,level);
  op(OPAQUE,0,0);
  op(WEATHER,0,0);
  if (world) op(WORLD,0,0);
  op(RESOLVE,1-history_slot,history_slot);
  history_slot = 1-history_slot;
  return cursor;
}
