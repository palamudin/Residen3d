# Shared mountain free drive

Open the same build in each browser and enter the same room name. Every driver runs their own car and can change the road. A driver can leave without shutting down the remaining session. Each driver resolves contact for their own car using nearby predicted poses. Other drivers' tyre tracks affect the local tyre contacts and visible road.

Each driver chooses their own engine and gearbox. Toggling gravel or tarmac leaves it selected. Gearbox mute stays local. In timed sessions the host simulates the selected engine and its boost state. For hosted timing, use the matching HTML on both sides. Each input sample includes its engine and box, including redundant samples sent to cover loss. A host reading legacy input defaults to the turbo inline-six and Sport. Older hosts cannot apply custom gearing.

## What travels

| Data | Behaviour |
| --- | --- |
| Car pose and controls | A moving client sends at most one pose every 32 ms. The receiver uses position, velocity, yaw rate, wheel spin, steering, pedals and handbrake to predict up to 160 ms. Small pose errors fade visually. A recovery can snap the remote car back into place. |
| Crash state | Four missing-wheel bits and ten missing-panel bits share the 24 exactly representable integer bits with setup and buffer delay. The sender owns loose-piece motion. Departure station, tangent travel and spin let peers follow the car off the road. Use the same build on every client. |
| Road selection | The default is dry tarmac. The highest logical revision wins. For simultaneous changes the larger peer key wins the tie. No participant has special privileges. |
| Pressure | Each local tyre sweep starts from the currently merged road. Changed cells travel in strips eight rows high. A driver can deepen an existing rut. Two simultaneous passes on the same untouched cell keep the stronger result without adding the same pressure twice. |
| Weather | Snow, ice, mud and sleet retain their marks separately on both bases. Rain re-wets each track every 250 ms with the solo solver's 0.91 factor and integer rounding. Rain ages in wall time even while paused or looking at another surface. Incorrect system clocks can alter wet-track timing. |
| Local details | Scenery and loose fragments stay local. Peers share structural damage. Parked or off-course peers and samples older than 240 ms are excluded from car contacts. An overlapping spawn must separate before contact activates. Coincident cars within 55 cm of the same centre are drawn once to avoid flicker. The room roster still includes them all. |

## Road state

Each condition has two index slots. The bank number is twice the weather index plus one for gravel. Bank 0 carries dry rubber on tarmac. Each value runs from 128 for clean asphalt to 255 for full transfer. A larger value wins a concurrent merge. Rubber adds no height or grip change. Bank 1 holds the loose gravel underlayer, which also deforms under rain on gravel. The weather banks cover rain (2–3), sleet (4–5), snow (6–7), mud (8–9), deep snow (10–11) and ice (12–13). Changing the base keeps the covering. Mud on tarmac uses bank 8 and mud on gravel uses bank 9. Both share the signed sweep and pile encoding. Use this build throughout a room because older versions ignored dry rubber or tarmac mud.

Every pressure byte is an absolute measurement. A value of 128 means untouched. A cut outranks a raised rim. Among cuts the deeper cut wins, and among rims the taller rim wins. The merge is commutative, associative and idempotent. Rows are only a transport unit, so simultaneous edits to different cells survive regardless of arrival order. This is a compromise for responsive free drive. Simultaneous wheel forces do not undergo a joint force solve. Sequential passes do use prior merged pressure.

Arriving cuts update the arrays sampled by the solver. The GPU receives weather or dry asphalt transfer through the same moving texture window. Distant gravel uploads are deferred until the local driver approaches within approximately 192 m to avoid uploading long stretches of untouched road. A new connection receives nearby rows first once the peer's pose is known, then a paced history snapshot while live updates continue. No history survives after everybody leaves. Closing a tab abruptly can lose unsent changes.

## Limits and test

The renderer supports seven remote cars. Each peer sends road packets at intervals of at least 50 ms, with up to 48 strips and 16 KiB per packet. The sender retains strip keys during congestion and can rebuild a snapshot if the live queue reaches 1,024 keys. Each receiver caps remote weather page allocation at 16,384 pages, approximately 128 MiB of byte data. New remote pages beyond that budget can be omitted. The session is designed for cooperative driving with trusted participants. There is no competitive authority or anti-cheat.

Run `node mesh-test.cjs` from this directory with the game HTML beside the source files, or pass the path to a trusted build. The test runs the game solver with a deterministic in-memory transport. It checks dry braking marks after a late join and exercises simultaneous writes, repeated passes, competing surface changes, different banks, congestion, delayed and truncated packets, rain expiry, bounded prediction, overlapping spawns and a late join after the first driver leaves. The separate transport checks cover connection establishment.
