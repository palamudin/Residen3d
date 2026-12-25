# Winter tyre evidence for Pikes Peak

Use these measurements to check the direction and scale of the game's response. Each row has its own test conditions. The friction coefficient μ is the force in the stated direction divided by the normal load. Drive, braking and cornering maxima come from separate manoeuvres.

## Measurements

| Surface and tyre | Experiment | What to check |
| --- | --- | --- |
| Packed snow | [Navin, Macnabb & Nicolletti, SAE 960652](https://doi.org/10.4271/960652) reported midsize car averages of 0.20 in traction, 0.35 in braking and 0.38 laterally. On bare ice the corresponding values were about 0.08, 0.09 and 0.09. | These are vehicle results. Driven axle load matters when comparing acceleration with braking. |
| Smooth ice with studs | [Nordström, VTI reprint 233, Table 1](https://www.diva-portal.org/smash/get/diva2%3A672270/FULLTEXT01.pdf#page=7) reported new studded winter tyres at 0 °C with optimum braking μ of 0.14–0.21, locked braking 0.12–0.19 and peak lateral 0.16–0.17. Unstudded optimum braking was 0.09–0.11. | Roughening the ice at the same temperature raised studded optimum braking to 0.36–0.44. The state of the ice can outweigh the equipment difference. |
| Deep snow with chains | [Bernhardsson, winter mobility proceedings, Fig. 9, printed p. 133](https://www.govinfo.gov/content/pkg/GOVPUB-D103-PURL-gpo108979/pdf/GOVPUB-D103-PURL-gpo108979.pdf#page=135) compared a Volvo C3 4×4 in approximately 30 cm of snow. Drawbar pull rose from about 6 kN at normal pressure to 16 kN with four chains. | Drawbar pull is the surplus available after resisting forces. The 16/6 ratio cannot be used as a tyre friction multiplier. Vehicle mass and tread differ from the Virek. |
| Snow and water slush | [Ružinskas et al., Table 1 and Figs. 5–8](https://doi.org/10.17531/ein.2021.1.11) tested a 205/55 R16 winter tyre at 220 kPa, 4 kN load, zero camber and 50 km/h at 0–1 °C. With 55 L of snow and 10 L of water, μ was about 0.30 at +20% drive slip and 0.26 at −20% braking slip. Lateral magnitudes reached 0.26–0.30 near ±4°. | The ±4° points are near the test limits. The mixture volumes describe the rig and cannot establish road depth. |

## Translating the results into a game

- **Packed snow** — Start with a broad braking plateau. Give smooth ice an earlier peak and a clearer loss at high slip. [Hjort et al., Fig. 2](https://doi.org/10.1007/978-3-031-70392-8_8) show the distinction in winter tyre tests. Treat the amount of exposed ice under thin snow as a tuning variable.

- **Deep snow** — Keep compaction and ploughing resistance separate from the tyre force limit. Chains should help the car get moving while retained snow still slows it down. [Previati, Gobbi & Mastinu, SAE 2006-01-0560](https://doi.org/10.4271/2006-01-0560) also found an advantage for chains in passenger car trials. None of these tests dictates a chain engagement depth, suspension lift or cornering gain for this car.

- **Slush** — At 4 kN normal load the measured coefficients imply approximately 1,200 N driving, 1,040 N braking and 1,040–1,200 N lateral in separate tests. Use a shared force budget during combined braking and cornering. When wheel slip is divided by the larger of wheel speed and road speed, the paper's +20% road-speed-normalised drive point becomes +16.7%. The −20% braking point stays the same.

## Repeatable checks

On level ground, log per-wheel normal load, longitudinal slip, slip angle, tyre force and motion resistance. Sweep drive and braking separately at 50 km/h on slush. Repeat the lateral sweep through ±4° with zero drive torque. Compare chained and unchained launches in the same fresh snow with matched load and pressure, then repeat on the compacted line. Compare studded braking on smooth and rough ice with the same starting speed. These are proposed calibration tests. The studies provide no Pikes Peak measurements of the game's car.
