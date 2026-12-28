# Engine-matched upper gears
This browser-only change updates the **Rally** gearbox's fifth and sixth for six engines, leaving the base 2.0 I4 untouched. Fourth and below, reverse, shift time, engine torque curves, tyre/contact physics, steering assist and handbrake are unchanged. City, Sport and Race were not lengthened: the matched stock runs on those boxes already exceeded 250 km/h.

The setup's nominal redline figures read the active engine/gearbox pair. Actual gearing also uses tyre radius (for example, .325 m gravel versus .366 m mud). An engine-specific pair feeds shift thresholds, shaft RPM, wheel leverage, overrun, refitting and the setup display, rather than imposing a speed cap or scaling displayed speed.

| Rally setup | Base | Tuned |
|---|---:|---:|
| 2.0 I4 Turbo / gravel | 186.6 | 207.7 |
| 3.2 I6 / snow and chains | 213.5 | 226.9 |
| 6.2 V8 supercharged / mud | 188.9 | 250.2 |

Speeds in km/h, from identical rolling, level runs in the packed game's actual car/tyre model (126 km/h entry, full throttle, 120 physics ticks/s, fixed road sampling station). Not top speeds achieved on the winding course, AI targets or hardware FPS. Test at the same tyre and engine to reproduce. The first four gears are identical in the matched cornering replay. The changed gears can have different wheel torque by design. No increase in grip or safety speed for ice/snow is implied.

## Build and check
Build Surface 03 from the matching HT24/Surface 02 inputs first. For each edition:

```sh
python install.py Pikes-Peak-Surface-03.html Pikes-Peak-Upper-Gears.html
python install.py Crash-Roulette-Surface-03.html Crash-Roulette-Upper-Gears.html
python verify.py Pikes-Peak-Surface-03.html Pikes-Peak-Upper-Gears.html Crash-Roulette-Upper-Gears.html
python probe.py Pikes-Peak-Upper-Gears.html
```

Playwright Chromium uses Lite here to verify gameplay and UI, not rendering. Set `CHROMIUM` to override the executable. `SHA256.txt` identifies the handoff files. Multiplayer room keys are separated from the prior build to avoid applying different deterministic physics in the same room. Use matching builds with online peers; transport was not exercised in offline QA.
