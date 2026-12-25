# Pikes Peak surface evidence

The game keeps its [OpenStreetMap](https://www.openstreetmap.org/copyright) road line and [USGS 3DEP](https://www.usgs.gov/tools/lidarexplorer) terrain. The embedded route is smoothed, resampled and scaled to the [official course](https://ppihc.org/about/). Its fine pavement relief, individual cracks and heave heights are reconstructions.

## Historical gravel

The [2005 Forest Service report](https://data.fs.usda.gov/emc/rig/pikespeak/PPH_Report_2005.pdf) gives the locations in Appendix A, grades in Table 4 and reach lengths and area changes in Table 5. Each RX reach had five measured cross sections. A positive change between 2003 and 2005 can include road widening or new fill. A negative value indicates a net loss in the surveyed section. Neither gives a vertical bump amplitude. Crews put about 954 of 1,425 tons of added gravel on switchbacks in 2005.

The [2009 report](https://data.fs.usda.gov/emc/rig/pikespeak/PPH_Report_2009.pdf) lists mixed recycled asphalt and gravel by drainage ditches 080DD, 082DD and 085DD. These map to approximately 8.19, 8.34 and 8.58 km from the race start. They support a local change in surface character. The exact limits of that material are unknown. The highway was [paved in stages](https://ppihc.org/paving-pikes-peak-fans/), so the all-gravel option combines evidence from several years.

## Check the alignment

Run `node Tests/road-reaches.cjs Pikes-Peak-Residen3d.html` from the kit. The script includes the 11 RX and three DD coordinates and all numeric inputs. It converts degrees and decimal minutes to local east and south metres from 38.922517° N, 105.034385° W and picks the nearest route sample in plan. The nominal anchor uses 5 m spacing. Actual station uses the embedded course length divided by the number of intervals.

For each RX location, the script estimates grade over a centred window close to the measured reach length. It divides rise by the sum of horizontal segment lengths. The historical reach may have started at a different point. GPS markers can be on the shoulder, and several switchbacks pass close to one another.

| Check | Result on the embedded route |
| --- | --- |
| Median RX horizontal offset to the nearest sample | 13.6 m |
| Largest RX horizontal offset | 40.3 m at 158RX |
| Median absolute grade difference | 0.45 percentage points |
| Close agreement at 072RX | 9.66% surveyed and 9.81% modelled |
| Largest grade difference at 062RX | 9.71% surveyed and 8.35% modelled |
| Largest altitude discrepancy at 154RX | Model 102.7 m above listed waypoint |

The 154RX mismatch alone rules out using waypoint heights to move the road vertically. These locations are broad material references. The comparison does not establish the coordinates of individual defects.

## Summit asphalt

[PPIHC bulletin 024](https://mail.ppihc.org/wp-content/uploads/Bulletin-Book.pdf#page=47) describes heaves, worn pavement and planned patch repairs in June 2026 from the sheep sign to the summit. The final two miles begin around 16.77 km in game coordinates. [Henry Hill](https://ppihc.org/behind-the-wheel-henry-hill/) reported bottoming between Boulder Park and Cog Cut in 2024. [PPIHC's Tyler Pappas report](https://ppihc.org/behind-the-wheel-tyler-pappas-2/) calls out the rough braking approach to Cog Cut. Those landmarks are at about 17.49 and 19.61 km in this build.

## Laser survey

[3D Mapping Solutions](https://www.3d-mapping.de/sample-data/) lists a 20 km Pikes Peak dataset. Its [GTC presentation, slide 23](https://developer.download.nvidia.com/video/gputechconf/gtc/2019/presentation/s9771-methods-for-creating-and-updating-hd-maps-for-localization-and-simulation-part-2.pdf#page=23) shows an actual laser point cloud. The [licensing catalogue, slide 20](https://www.ipg-automotive.com/fileadmin/data/events/apply_and_innovate/tech_weeks/presentations/IPG_Automotive_TECH_WEEKS_3D_Mapping.pdf#page=20) and [rFpro model](https://rfpro.com/digital-models/digital-road-models-public-roads/pikes-peak/) document commercial options. These sources offered no openly downloadable raw wheel-path survey for this build. No commercial track assets are included.
