// Adapted from SamG-Coder/ProcThreeTree under MIT. License in distribution.
const {pineProfile,branchTiers,random}=(()=>{
const {min,max,PI}=Math;
function random(seed) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function branchTiers(p) {
  const rand = random(p.seed + 2639)
  const tiers = []
  while (tiers.length < p.branches) {
    const start = tiers.length
    const count = min(p.branches - start, 4 + Math.floor(3 * rand()))
    const phase = 2 * PI * rand()
    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count
      tiers.push({
        t: (start + count * (0.38 + 0.19 * f + 0.09 * rand())) / p.branches,
        // Climb to the far side each time. Walking round in order would wind
        // a spiral staircase of boughs up a narrow crown.
        angle: phase + (((i % 2) * Math.ceil(count / 2) + (i >> 1)) * 2 * PI) / count,
      })
    }
  }
  return tiers
}


const reach = {
  'Scots Pine': 52,
  'Italian Stone Pine': 125,
  'Eastern White Pine': 90,
  'Japanese Black Pine': 103,
  'Jack Pine': 34,
  'Great Basin Bristlecone Pine': 24,
  'Swiss Stone Pine': 72,
  'Mexican Blue Pine': 83,
  'Mexican Weeping Pine': 190,
  'Maritime Pine': 165,
  'Aleppo Pine': 87,
  'Gray Pine': 240,
  'Longleaf Pine': 310,
  'Ponderosa Pine': 180,
  'Himalayan Blue Pine': 140,
  'Lacebark Pine': 76,
  'Radiata Pine': 121,
  'Lodgepole Pine': 53,
  'Sugar Pine': 82,
  'Jeffrey Pine': 178,
  'Coulter Pine': 210,
  'Torrey Pine': 242,
  'Knobcone Pine': 116,
  'Bishop Pine': 110,
  'Western White Pine': 82,
  'Whitebark Pine': 58,
  'Limber Pine': 57,
  'Rocky Mountain Bristlecone Pine': 28,
  'Two-needle Pinyon': 39,
  'Loblolly Pine': 174,
  'Slash Pine': 228,
  'Shortleaf Pine': 94,
  'Pitch Pine': 98,
  'Red Pine': 135,
  'Virginia Pine': 53,
  'Austrian Pine': 130,
  'Mountain Pine': 54,
  'Canary Island Pine': 253,
  'Turkish Pine': 125,
  'Japanese Red Pine': 93,
  'Japanese White Pine': 48,
  'Chinese Pine': 126,
  'Korean Pine': 94,
  'Chir Pine': 255,
  'Dwarf Stone Pine': 55,
}

function pineProfile(name, preset, width = 0.4) {
  if (!Object.hasOwn(reach, name)) return
  const needle = reach[name] / 1000
  // Match the preset's crown scale. Editing height alone keeps needle size stable.
  // Keep the stem longer than the longest terminal fascicle on dwarf forms.
  const foxtail = needle <= 0.03
  const length = foxtail
    ? 0.3
    : Math.max(0.24, needle * 1.95, Math.min(1.13, preset.height * preset.leafSize * 0.151))
  // The donor supplies needle flexibility. The editable droop control
  // changes branch direction without invalidating the leaf atlas.
  // Longleaf pine holds even its longest needles out in a round pom-pom.
  const weep =
    needle > 0.3
      ? 0
      : min(1, max(needle > 0.25 ? 0.4 : 0, ((preset.droop ?? 0) - 0.27) * 2.4))
  // One card stands for several real shoots on a tall tree. Draw its needles
  // longer in proportion, so that the tuft still shows across the whole crown.
  const drawn = foxtail ? needle : max(needle, min(needle * 2.5, length * 0.34))
  return {
    needle: drawn,
    length,
    weep,
    scale: length / preset.leafSize,
    // The two bristlecones carry several slim brushes along a twig. The others
    // need a wide card for a round tuft. Hanging needles fold into tassels.
    aspect: foxtail ? 1.15 : (0.5 / width) * (1 - 0.4 * weep),
    burst: !foxtail,
    foxtail,
  }
}


return {pineProfile, branchTiers,random}})()
