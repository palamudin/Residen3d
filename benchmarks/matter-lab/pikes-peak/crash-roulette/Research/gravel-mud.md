# Pikes Peak tyre research — gravel and mud

These are comparison data for game tuning. The experiments used different vehicles, soil and force definitions. Keep their coefficients in separate tables.

## Hard-packed gravel

Buck, Coutermarsh and Shoop’s [USACE ERDC/CRREL TR-10-11](https://erdc-library.erdc.dren.mil/bitstreams/81b728f8-7cba-4ef8-e053-411ac80adeb3/download) measured an instrumented Jeep on angular crushed gravel at Team O’Neil Rally School. See pp. 5–6, Table 3 and Figure 13.

| Test | Measured result |
|---|---|
| Initial longitudinal drive force divided by wheel load | Dry 0.86, wet 0.60 |
| Wet maximum lateral force divided by wheel load | 0.55 |
| Low-speed dry rolling resistance coefficient | 0.016 |
| Wet drive traction after traffic | Loose buildup 0.59 ± 0.06, swept line 0.74 ± 0.01 |
| Wet hard braking from 48 km/h, passes 1–3 on the same line | Mean front tyre braking force ratios 0.50, 0.57, 0.60 |

In the two sets with depth measurements, mean rut depths reached 19.1, 22.2 and 33.7 mm. Cornering tests showed no clear equivalent improvement. [Zeng, Xu and Zang (2022)](https://doi.org/10.1016/j.jterra.2022.09.002) also found grooved tyres outperformed smooth tyres on granular terrain. Their single-wheel tests used loads of 7.663–12.663 kN, heavier than a typical wheel on the game car.

**Game checks.** Compare matched driving runs for a wet/dry force ratio near 0.70. Test for up to about 1.25 times the loose-line drive traction on swept wet gravel. Limit this effect by the amount of loose material remaining. Check lateral grip separately.

**Visual reference.** The open-pattern [Pirelli Scorpion KM6A](https://www.pirelli.com/tyres/en-gb/motorsport/car/rally/catalog/scorpion-km) in 205/65R15 has a 650 mm diameter, 180 mm tread and 2,045 mm rolling circumference. It favours damp gravel.

## Mud over a firm base

Rush and Robinson’s [USACE drawbar study (1971)](https://upload.wikimedia.org/wikipedia/commons/6/64/Trafficability_of_soils-_Effects_of_surface_conditions_on_drawbar_pull_of_a_wheeled_vehicle_-_USACE-p266001coll1-2021.pdf), Table 2 and Plate 5, tested an M37 truck with 9.00-16 tyres at about 8.05 kN per wheel. The traction coefficient TC is net drawbar pull divided by vehicle weight. The efficiency optimum maximizes `TC × (1 − slip)`.

| Run | Mud depth | Tread | Deflection | TC at 20% slip | TC at efficiency optimum | Maximum TC |
|---|---|---|---:|---:|---:|---:|
| S-20 | 25.4 mm | Smooth | 15% | 0.01 | 0.01 at 38% | 0.03 |
| S-21 | 25.4 mm | Treaded | 15% | 0.08 | 0.14 at 34% | 0.22 |
| S-14 | 76.2 mm | Treaded | 15% | 0.07 | 0.11 at 38% | 0.12 |
| S-15 | 76.2 mm | Treaded | 35% | 0.10 | 0.15 at 34% | 0.15 |

**Game checks.** Use the ratios to check tread benefit and loss of pull with depth. Compare net pull after resistance once. Keep peak force and efficiency distinct. A driven-wheel slip of 34–38% under `1 − v/(Rω)` translates to 52–61% under `Rω/v − 1`. These longitudinal tests leave lateral grip open for tuning.

**Visual reference.** [General Grabber X3](https://generaltire.com/sites/default/files/tires/files/GT18_Grabber-X3_Tire_Spec_Pages.pdf) LT265/70R17 has 14.3 mm tread depth and 803 mm overall diameter. Scale the open channels and staggered shoulders to the car’s wheel arches. [Tyre Reviews](https://www.tyrereviews.com/Tyre-Tests/Whats-the-best-type-of-tyre-for-your-SUV-or-Pickup-truck-HT-AT-MT.htm) scored the X3 at 199 against a road tyre at 100 in thick mud. Use that consumer test as a relative ranking only.
