# Halb & Halv 3D · v4

Try to cut one of eight pastries into two equal portions by mass. [Download the standalone game](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/halb-und-halv/Halb-und-Halv-3D-v4.html) and open it in a browser with WebGL 2 and hardware acceleration. It works from a local file. No installation, network connection or account is required. The camera stays on the chef’s side of the counter.

## Play

**Place the pastry, step to the side, then pick your line.** Use the Stance slider or Z / X to step up to 50 cm left or right along the front of the counter. The camera looks back towards the board. Your position changes what you see and the direction of the saw stroke on the screen. Stepping does not rotate the food, move the knife or change the weight on either side.

When you pick up the knife, drag anywhere on the work surface to position it. It stays put when you release the mouse or lift your finger. Move across the edge to change the split, or along it to move the pivot. The gold line follows the surface below the edge. The small ring shows where the blade pivots. Swing the handle up to 90° left or right from its initial direction. The cut remains vertical. Select **Fade knife** or press V to see the line through the steel. The blade is solid again when the cut begins.

Set **Chef height** to change how steeply you look down onto the board. The range is 140–220 cm in 1 cm increments. Every new session starts at 180 cm. Your choice stays with you through retries and changes of pastry. Double-click the slider to return to 180 cm. With the slider focused, arrow keys change the value, Home and End visit the extremes and Escape returns focus to the game.

Click the whole pastry before picking up the knife. Rotate it to look underneath and check where the pastry is thickest. A drag on the board keeps the bun flat. A drag in your hand turns it freely. When you put it down, it keeps the turn around its vertical axis and rests flat. You can still inspect it with I while lining up the knife. Once the edge is engaged, the orientation is locked.

| Step | Mouse | Touch | Keys |
| --- | --- | --- | --- |
| Lift the whole pastry | Click it or Inspect | Tap it or Inspect | I |
| Inspect the whole pastry | Drag to turn, wheel to zoom, right-drag to pan | Drag to turn, pinch to zoom, move two fingers to pan | Arrows and + / − |
| Check an angle | Top, Side, Base, reset | Same | 1, 2, 3, 0 |
| Put the whole pastry back | Put on board | Put on board | Space, I or Escape |
| Turn the pastry | Drag it or use the wheel | Drag sideways | A / D |
| Slide the pastry before lifting the knife | Right-drag or Shift-drag | Slide two fingers together | |
| Step sideways | Stance slider | Stance slider | Z / X |
| Lift the knife | Click the knife or the gold button | Tap the knife or button | Space |
| Position the knife | Drag, then release | Drag, then release | Left / right across the blade, up / down along it |
| Swing the knife | Wheel, right-drag or Knife angle slider | Knife angle slider | Q / E, 0 to straighten |
| Turn the pastry with the blade raised | Alt + wheel | Tap ↻ to set down the knife, then turn | A / D |
| See through the steel | Fade knife | Fade knife | V |
| Start a cut | Click without dragging, or Start cut | Tap the pastry or Start cut | Space |
| Saw | Follow the gold arrow in both directions | Swipe along the arrow | Alternate up / down |
| Separate and weigh | Left-click after touching the board | Tap after touching the board | Space |
| Pick up a piece | Click it or its reading | Tap it or its reading | 1 / 2 |
| Inspect it | Drag, wheel to zoom, right-drag to pan | Drag and pinch | Arrows and + / − |
| Return it | Put down | Put down | Escape |

Hold Shift for finer keyboard or wheel adjustments. A raised knife does not cut. Starting the cut locks the pose and viewpoint. Motion along the length of the knife does the cutting. At the end of the blade travel, reverse direction. You can stop moving to pause. Double-click or double-tap to zoom and refocus. The unit switch changes both displays between g and oz. R retries the same bake. B opens the tray, U changes the unit, M toggles sound, F requests full screen, and ? opens help. A fresh batch changes the seed and initial orientation. Scores last for the session. R keeps the pastry position and rotation, knife angle and stance so you can refine the placement. Choosing a new pastry resets the knife and pastry pose and keeps your height and stance.

## The challenge

Germany’s [Schlag den Henssler](https://www.presseportal.de/pm/25171/3935639) included a by-eye challenge called [Halbieren](https://www.youtube.com/watch?v=bMBE9WbadIA). The episode guides document some variations. [Stormester in Denmark](https://taskmaster.wiki/Slice_your_food_item_in_twain_(Stormester_Season_5_Episode_5)) featured a tart and folded newspaper. [Bäst i test in Sweden](https://taskmaster.wiki/Slice_your_food_item_in_twain_(B%C3%A4st_i_Test_Season_6_Episode_7)) gave contestants ten seconds. [Kongen Befaler in Norway](https://taskmaster.wiki/Slice_your_food_item_in_twain_(Kongen_Befaler_Season_9_Episode_7)) compared relative differences across foods. These are documented TV challenges. They do not establish an organized national sport.

Here, take all the time you want. After the split, each percentage is the mass of that piece divided by the mass of the whole. This allows comparison across pastries. The game still scores the absolute difference by mass. No balance reading is available before the cut.

## Model

- **View.** The camera assumes a board surface at 91 cm, eyes 11 cm below standing height and a starting horizontal distance of 64 cm from the framing target. The starting stance retains the earlier 11.2° right-handed view. Each side step adds a true lateral displacement with the same counter depth. These are design assumptions. The lens adjusts to retain framing as the eye rises. Inspection changes the object's transform in camera space. The pickup ray tests the actual baked height fields and misses open holes. The close view refreshes the shadow map for the piece in hand and reuses the out-of-focus kitchen.
- **Undersides.** Four baked base materials are mapped onto the lower surface. Contact relief and the pressed crossing on the pretzel and folded seams on the croissant affect the shape before computing the interior. The upper and lower meshes share a smoothed rim. Where the blade crosses the subcell contour, the cut face uses the displaced triangle edges. The density model still samples on its regular grid.

- **Scene.** The board, recessed groove, counter, cloth, mug, coffee surface, riveted knife and baked pieces are indexed meshes. The blade has 31 ground scallops. The camera uses perspective projection. The renderer draws a directional shadow map, surface passes and a depth-dependent blur. While you turn a piece in your hand, the renderer reuses the background for that view.
- **Shell.** A masked colour atlas provides the outline and surface cues for each recipe. Distances to its edges and folds, smoothed luminance, seeded variation and ingredient masks shape the top and underside on a 257 × 257 lattice. Loose sugar, salt, flakes, coconut, seeds and spices use additional polygon geometry. The generated art in assets is distinct from the reference photographs.
- **Interior.** Each bake creates a 256 × 256 × 128 RG8 field. A full field contains 8,388,608 samples, including the empty space around the pastry. The 16 MiB texture records local solid occupancy and ingredient fraction. In the model one world unit spans 55 mm and one sample spans about 0.43 mm. Smaller visual details come from the material shader. The generator runs in a worker where the browser permits one.
- **Grain.** Gas pockets grow from jittered sites with different axes and sizes. The closest competing fronts retain intervening films. Deformation, local shell distance, rolling and lamination vary by recipe. The croissant estimates its own main axis and the ellipse of each section to wind the films. Spiral and knot recipes follow curved ridges traced from the source surface. Jam, remonce, custard and spice seams replace local air and dough with denser material.
- **Alignment.** The cut plane is defined in coordinates attached to the pastry. Its normal in the horizontal plane is (cos θ, sin θ), where θ is pastry rotation minus knife yaw. The signed perpendicular distance is measured from the translated pastry centre. The guide, fragment bonds, force profile, slice mesh, clipping and scale all use that same plane. The ring stays at its chosen position while the blade swings. After lifting, the two portions turn together and face the chef, keeping the negative side on the left. Each scale shows its signed deviation from half the starting weight. A positive sign means that piece is heavier than the target.
- **Stroke.** The knife samples solid and filling density along its plane at each height, with extra resistance at the crust. The screen direction is the projection of the edge at its current height. Only the component of pointer travel along that direction consumes work. The sampling interval spans the full diagonal of the pastry volume. The handle cannot be pushed far enough for the heel to enter the pastry. Geometry close to the blade compresses. A separate click lifts the knife from the board. A triangular intersection builds the exact section contour, including intervals across holes. The shader follows the eye ray into the same 3D field and estimates occlusion toward the light.
- **Balance.** The volume deposits its density into vertical columns, adds garnish mass and normalizes to the stated total. Prisms crossed by the plane divide by their actual fractional footprint. The display rounds measurements, and the batch score uses the unrounded difference. All pieces on a given side share one scale and one inspection transform. Visible chips remain accounted for with their parent portion.
- **Limits.** The recipes provide visual and structural cues. The shell is reconstructed from a single view and the core is synthetic. Density coefficients, scale, resistance and whole weights are illustrative. The simulation does not solve proofing, fluid flow, the deformation of every cell or a blade force in newtons. Fillings stay attached to their portions. A macro view can reveal repeated grain, a flat cut boundary, limited pore resolution or texture stretch. A real kitchen scale or CT scan would be needed for calibration.

## Rebuild

Run commands from the directory containing this README. Node.js 22 or newer is suitable. The game builder and the numerical tests use only Node's standard library.

```sh
node build.cjs
node build.cjs --check
node qa/dough-test.cjs --check-bake
node qa/volume.cjs
node qa/balance.cjs
node qa/height.cjs
node qa/angles.cjs
```

Browser tests use Playwright. The optional CHROMIUM environment variable selects a Chromium executable.

```sh
npm install --no-save playwright
npx playwright install chromium
node qa/examine.cjs
node qa/play.cjs
node qa/touch.cjs
node qa/lift.cjs
node qa/comparisons.cjs
```

Run the optional comparisons script to export whole, cutaway, side and underside views of all eight pastries into `study/render/`. The captures use the game's QA entry point to set a reproducible cut and inspection pose. The mouse and touch tests separately drive the normal game controls. The numerical tests use controlled synthetic hulls with the same material and weighing code. No frame rate or physical device performance is certified.

## Origins

[Residen3d](https://github.com/palamudin/Residen3d) provides the view and projection math and the Effect Lab mesh, shader and uniform helpers. This version adapts them for the perspective, disposal and 3D textures used in the kitchen. [Matter Lab](https://github.com/palamudin/Residen3d/tree/main/benchmarks/matter-lab) provides the 3D Voronoi cell builder, random generator and math helpers. Its 1,763-cell, 10,911-bond template supplies the projected bonds used to select broken fragments. The pastry field, weights and knife response are separate additions. Run `node qa/dough-test.cjs --bake` to rebuild the packed network. Vendor notices and font licenses are in vendor and embedded in the game.

See [Baking.md](study/Baking.md) for the recipe links and [sources.json](study/sources.json) for the 32 reference pages. The game uses its own art. The photographs remain with their creators.
