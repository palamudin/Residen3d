// Residen3d benchmark camera cursor. Rendering and route authoring are independent.
#include <stdint.h>
enum { ScalarCount = 8, MaxPoses = 16384 };
static double route[MaxPoses][ScalarCount];
static uint32_t size;
uint32_t route_ptr(void) { return (uintptr_t)route; }
uint32_t max_poses(void) { return MaxPoses; }
// Verify the uploaded pose once, outside the timed run. Fail closed.
uint32_t seal_route(uint32_t count) {
    size = 0;
    if (count < 2 || count > MaxPoses) return 0;
    for (uint32_t i = 0; i < count; ++i) {
        for (unsigned k = 0; k < ScalarCount; ++k)
            if (!__builtin_isfinite(route[i][k])) return 0;
        const double *p = route[i];
        double norm = p[3]*p[3] + p[4]*p[4] + p[5]*p[5] + p[6]*p[6];
        if (p[7] <= 0. || p[7] >= 180. || norm < .99999999 || norm > 1.00000001) return 0;
    }
    size = count;
    return size;
}
uint32_t frame_ptr(uint32_t index) {
    return index < size ? (uintptr_t)route[index] : 0;
}
uint32_t frame_for_elapsed(uint32_t elapsed, uint32_t duration) {
    if (size == 0 || duration == 0) return UINT32_MAX;
    if (elapsed >= duration) return size-1;
    return ((uint64_t)elapsed * (size-1))/duration;
}
