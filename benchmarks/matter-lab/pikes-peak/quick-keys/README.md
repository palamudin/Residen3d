# Quick Race shortcuts
In an offline Crash Roulette race, **Q** cycles surface conditions, **E** cycles the player's actual engine, and either **Ctrl** toggles gravel/tarmac while retaining the current conditions. Q and Ctrl change the road and tyre inputs together without deploying a pickup wave. E hands the current car to the new engine without replacing its tyre kit or gearbox. The engine audio packet reads that same engine.
 
**B** deploys a stored road pickup, **K** fits a stored car kit. The existing HUD buttons and gamepad bindings still deploy pickups. Named rooms retain their existing Q/E pickups and do not get the offline overrides. Sequential shifts outside Roulette still use Q/E; Automatic Quick Drive accepts Q/E as aliases for the existing Y/J keys. The new Rally top gears are unchanged.

Rebuild from the matching standalone Upper Gears files:
 
```sh
python install.py Pikes-Peak-Upper-Gears.html Pikes-Peak-Quick-Keys.html
python install.py Crash-Roulette-Upper-Gears.html Crash-Roulette-Quick-Keys.html
python check.py Pikes-Peak-Quick-Keys.html Crash-Roulette-Quick-Keys.html
```
 
The check uses offline Chromium Lite. Named-room transport and sound timbre are not part of this check.
