# How the shoreline stretches a foam film

A crest brings fresh air to the waterline. When the wash turns, the remaining foam can travel seaward while the next crest advances. To test that distinction, we tracked how a small neighbourhood of water changes shape around each surviving foam patch. In the retreating wash, the median difference between the film and water deformation fell from **3.92% in Mlaska 11 to 0.040% in Mlaska 12**. The reference is the demo’s own simulated current.

## From current to strain

[Water 04](../../aeration/water/) samples the local liquid motion and tracks suspended gas, wet froth and draining film. The shore uses its own depth-averaged water columns. For a gas fraction $c$ in depth $h$, the gas volume per unit horizontal area is $G=hc$. Its balance is

```math
\partial_t G + \nabla\cdot(G\mathbf u) = S .
```

Here $S$ includes entrainment, transfer between populations and losses. The [shore solver](../solver.js) transports gas with the liquid flux. The moving film markers describe where structure survives within this inventory. They carry no extra gas.

Consider a pair of material labels $\mathbf a$ moving with the local horizontal velocity $\mathbf u$. Write $D_t=\partial_t+\mathbf u\cdot\nabla$, $M_{ij}=\partial_j a_i$ and $L_{ij}=\partial_j u_i$. Differentiating $D_t\mathbf a=0$ gives the first equation below. The second follows by tracking a short separation $\ell$ between two fluid points.

```math
D_t M=-ML, \qquad
D_t |\ell|^2=2\ell^{\mathsf{T}}D\ell, \qquad
D=\tfrac{1}{2}(L+L^{\mathsf{T}}) .
```

Rigid rotation preserves length. Shear can stretch a bridge between bubbles, and horizontal divergence changes the area occupied by the film. Build 11 forced the determinant of the label map to one and damped its anisotropic part every 20 ms. Even in still water, the ratio of anisotropic to isotropic amplitude halved in about 0.72 seconds.

## How Mlaska 12 updates a patch

In `makeRafts`, the centre follows the current with a midpoint step at 200 Hz. Every fourth tick, `deform` samples the velocity on either side of the centre in two directions. It advances the inverse map at **50 Hz** using a midpoint approximation with the local gradient held fixed.

```math
M_{n+1}=M_n(I-eL)(I+eL)^{-1}, \qquad
e=\min\left(\tfrac{\Delta t}{2},\frac{0.39}{\max(0.001,\lVert L\rVert_\infty)}\right) .
```

For pure rotation this update preserves lengths. Across steep fronts the step limit and bounds on determinant and principal stretches keep the mapping usable. Within those bounds the map retains deformation when the current stops.

- **Bending and twist.** Second differences in velocity bend the patch. A difference in spin measured at 0.155 and 0.62 times its radius adds twist. A uniformly rotating patch has no extra twist.
- **Rock wakes.** The finite-core swirl and inward pull in [Foam 0.13](../../aeration/bench/) inform paired eddies downstream of exposed stones. Their direction follows the local current and reverses with it. The wake correction affects the film motion only.
- **Opening and renewal.** The positive part of the largest eigenvalue of $D$ accumulates stretching. As the wet share falls, this stretching weakens thin bridges. Fresh aeration replenishes the film and continued stirring slows the loss of connected structure. These are bounded visual rules. The model does not solve for surfactant concentration, liquid drainage within individual bubble walls or microscopic rupture times.

## Local checks

Run `node qa/strain.cjs . 0.91 --verify` from the demo directory. The [test](strain.cjs) uses six prescribed flows for 0.60 s each, followed by 0.60 s of still water. For simple shear at 1.35 per second, the forward map has off-diagonal entry 0.81. Its largest singular value gives the maximum stretch. For uniform expansion at 0.85 per second along both axes, the area ratio is $\exp(2\times0.85\times0.60)$.

| Control | Analytic target | Build 11 | Build 12 |
|---|---:|---:|---:|
| Simple shear, maximum stretch after motion | 1.48390 | 1.33300 | 1.48387 |
| Same stretch after the still interval | 1.48390 | 1.17195 | 1.48387 |
| Uniform expansion, area ratio | 2.77319 | 1.00000 | 2.77326 |
| Rigid rotation, area ratio | 1.00000 | 1.00000 | 1.00000 |

The second check starts four liquid tracers 2.5 cm from each eligible centre at 0.25 s intervals from 3.75 through 8.00 s. Each observation lasts 0.24 s. Opposing tracer pairs estimate the local forward deformation $F_w$. The marker gives $F_f=M_{\rm end}^{-1}M_{\rm start}$. The table reports the median of $\lVert F_f-F_w\rVert_F/\lVert F_w\rVert_F$ for each run.

| Swash at 0.91× inlet | [11](strain-11.json) observations | 11 median error | [12](strain.json) observations | 12 median error |
|---|---:|---:|---:|---:|
| All eligible | 4,450 | 4.578% | 4,426 | 0.042% |
| Advancing faster than 0.12 m/s | 1,751 | 5.670% | 1,729 | 0.053% |
| Retreating faster than 0.12 m/s | 2,353 | 3.919% | 2,362 | 0.040% |
| Maximum liquid stretch above 1.2× | 58 | 11.724% | 58 | 0.243% |

The stretch group overlaps the direction groups. Each build retains its own surviving markers. The comparison excludes the immediate rock wakes, paths through water at or below 5 mm depth, and markers that disappear during a measurement. It checks the linear part of the local map against tracer trajectories. It cannot validate the rendered holes, natural wave conditions at Mlaska or GPU frame time.

## A stretching patch can still have round bubbles

The large features move in material coordinates. The small bubble sample uses the rotational part of the inverse map, so a changing principal length never turns a circular cap into a long streak. To cover a curl, each row accumulates arc increments $\sqrt{(\Delta z)^2+(\Delta y)^2}$ along its displaced profile. A two-way offset correction is limited to $0.115|\Delta z|$ per step. The offset therefore stays constant on a vertical segment. The shader uses world space for the support search, the moving surface coordinates for the film and the physical pixel footprint for filtering.

At each solver publication, tilt, turns of the tangent, changes in velocity, suspended gas and impact select additional knots. Slope-limited cubic reconstruction follows both the wave body and its leading edge. A flat control uses 81,920 intervals. At 3.41 s the wave used 418,560. The [profile test](NOTES.md#curl-subdivision-and-surface-mapping) found a median surface-to-texture ratio of 1.034 across the upright regions at that instant. The same knots with horizontal projection gave 4.50. The extra surface samples add no new conserved liquid volumes.

In a [WebGPU test](strain-film.json) with fixed gas inputs, 0.60 s of extension and five material seeds, connected runs at least 5 cm across covered 7.87% of the sampled area under unforced extension and 46.89% with sustained stirring. This measures the response of the reconstructed optical film. It does not prescribe a real seawater coverage fraction.

## Evidence and limits

- [Rodríguez-Padilla et al. (2021), Figs. 4 and 11](https://doi.org/10.3390/rs13101874) tracked residual foam in beach video after filtering out passing waves. Fresh foam creation can bias apparent drift shoreward. Their comparison covers time-averaged currents under mostly light winds. Instantaneous swash and wind-driven slip remain uncertain.
- [Ó Náraigh, Farault and Young (2025), Eqs. 1, 14–15](https://arxiv.org/abs/2507.18403v1) distinguish wave dispersion from motion of the interface. Their small-amplitude flume study supplies no breaking or foam-loss law.
- [Katsir, Goldstein and Marmur (2015), Figs. 1–3](https://doi.org/10.1016/j.colcom.2015.10.002) observed similar initial bubble sizes and different subsequent coalescence in inclined-jet experiments. [Karnakov et al. (2020), Figs. 1–3](https://doi.org/10.1103/PhysRevFluids.5.110503) compared limiting cases of bubble coalescence in a breaker. Both motivate separating air capture from foam survival. Neither determines a local half-life.
- [Karnakov, Litvinov and Koumoutsakos (2022), Figs. 3, 5–6 and Discussion](https://doi.org/10.1126/sciadv.abm0590) show stretching with recovery or breakup in a microchannel, ordered clusters in soapy water, and irregular junctions in a waterfall. Their model assumes stable separating films. The waterfall radius histogram describes bubbles, leaving the sizes of gaps between shore foam strands unconstrained.
- [Troitskaya et al. (2019), Figs. 6 and 8](https://doi.org/10.1175/JPO-D-18-0168.1) report short-wave damping and a distribution of visible surface bubble radii in a flume at equivalent 10 m wind speeds of 12–38 m/s. Their high-wind fit cannot calibrate calm bay conditions.

[Hailuo’s ocean VFX guide](https://hailuoai.video/pages/knowledge/dynamic-water-simulation-realistic-vfx-oceans-hailuo-ai) and [Roblox’s waterfall tutorial](https://github.com/Roblox/creator-docs/blob/main/content/en-us/tutorials/use-case-tutorials/vfx/create-waterfalls.md) supply visual checks for continuity across frames and for separating laterally spreading foam from airborne spray. The equations and numerical checks above stand independently of those artistic references.
