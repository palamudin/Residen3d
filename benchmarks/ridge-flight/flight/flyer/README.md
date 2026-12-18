# Cloudsurf Flyer 02 · Fitted gear

Original procedural PBR game asset based on visual direction from Jakov's reference. No image, external mesh, texture, or real propulsion design is embedded. `flyer.mjs` builds the asset with Three.js geometry utilities; the live renderer draws it in Resident with no second canvas. To rebuild and round-trip the static neutral GLB from this folder: `node validate.mjs`. The GLB does not include the game's procedural animations.

The upright mesh uses meters, Y up and face toward −Z. It has separate arm, leg, helmet, wing, tail, booster and exhaust nodes. First-person excludes the helmet, rotates the body into a head-first pose and attaches it to the pilot's position. The neck and the camera move independently. The pass draws once, reads scene depth, and does not feed the suit into temporal history or benchmark frames. The five sewn membrane patches recompute 455 positions and normals from the moving limb anchors and wind; there is no cloth solver or GPU readback. The static mesh batches/resources stay resident.

For flight: hold RMB and look down and back over either shoulder. Keyboard steering, strafe, and the flight's actual gust move the body. Shift thrust in the current live controller follows the suit's nose rather than a fixed world-up angle; earlier input tapes retain their controller.

The anatomy and gear are original modeled surfaces, not a scan. Photo reference: [Squirrel Freak 5](https://squirrel.ws/wingsuits/freak5/). The [Mint textured wingsuit](https://mint.gg/free-3d-models/wingsuit-flyer) was also reviewed as a static comparison; none of its mesh or texture data is packaged. Native cloth uses an anti-aliased weave in rest coordinates and distinct textile, rubber and metal response.
