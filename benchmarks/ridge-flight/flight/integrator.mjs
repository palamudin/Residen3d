// Semi-implicit fixed-step mechanical integration. Aero coefficient choices,
// steering and terrain/water collisions are supplied by the adapter.
export function integrateVelocity(v,accel,dt){
  v.x+=accel.x*dt
  v.y+=accel.y*dt
  v.z+=accel.z*dt
}
