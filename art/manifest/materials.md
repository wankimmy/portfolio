# Materials

One section per character or prop. Add your own section; do not rewrite another one.
All materials are Principled BSDF in Blender and export as glTF metallic-roughness (metallic 0).
Colours are sRGB hex and are converted to linear in `art/scripts/wizard_common.py` (`material()`).
There are no image textures on the wizard and props: colour is per material, or per vertex on the wizard's clay.

## Wizard (`wizard.glb`, `wizard-mobile.glb`)

Built by `art/scripts/wizard_model.py` (`LOOK`, `materials()`). 5 materials, shared by the desktop and mobile
builds. Rebuilt 2026-12-28 (owner: cuter, more detail).

| Material | Base colour | Notes |
|---|---|---|
| `clay` | vertex colour `Col` | all the matte clay in one material: skin `#F4C9A9` with blush `#EF8E7C`, hair and beard `#F8FAFD`, robe `#4275C5`, hat `#3A66B0`, collar `#31579A`, leather `#7A5232`, soles `#53361F`, cork `#B98A55`, with soft gradients and baked occlusion |
| `gold_trim` | `#EDBE6C` | piping, hat band star, stars and moons, buckle |
| `eye` | `#131C33` | eye and pupil |
| `iris` | `#4C8DEB` | iris and the potion |
| `eye_highlight` | `#FFFFFF` | two catch-lights per eye, emissive |

Only `clay` reads the vertex colours. The other four use a fixed colour, because the Blender 5.2 glTF exporter
writes white vertex colours for every material after the first one of a mesh.

## Staff (`staff.glb`)

Built by `art/scripts/build_props.py`. 3 materials:

| Material | Base colour | Roughness | Notes |
|---|---|---|---|
| `wood` | `#A67647` | 0.78 | shaft and prongs |
| `gold` | `#E7B96D` | 0.55 | band |
| `orb_glow` | `#60A5FA` | 0.25 | emissive `#60A5FA` at strength 1.6; the site drives the charge and cast glow through `emissiveIntensity` on this material |

## Spellbook (`spellbook.glb`)

Built by `art/scripts/build_props.py`. 3 materials: `leather` `#7A5232` (cover), `paper` `#F3E6C8` (pages),
`gold` `#E7B96D` (corner caps, spine bands and star medallion). Size about 12.4 × 17.2 × 4.9 cm closed,
origin at the grip (bottom of the back board at the spine). The TurnPage clip narrows the page bone's local X
to 45% mid-turn so the page reads as curling and clears the wizard's beard and sleeve.

## FX sprites (`public/textures/fx/`)

`soft-glow.png`, `sparkle.png`, `snowflake.png`: 128 px, white on transparent, generated with numpy in
`build_props.py`. Tint them in the shader or material.

## Dragon "Frosty" v3 (`dragon.glb`, `dragon-mobile.glb`) and `ice-crystal.glb`

**All white since 2026-12-28 (owner decision; replaces the tan and freckle palette below).** Clay `#F8FAFE`,
belly, horn and toe tips `#EDF2FB`, wing membranes and tail fin `#EAF0FB`, wing ribs `#FBFCFF`, smile line and
nostrils `#5A6480`. No freckles: the freckle mask is zero in v3 (`dragon_v3_sculpt.build_lod`). Creases lean icy
blue `[0.84, 0.91, 1.0]` with `colour x (0.74 + 0.26 x AO)`, so white on white still reads. Head 12% larger,
eyeball radius 0.0510 m and 0.0235 m out of the skin, nostrils and tail spines added, and a skin band behind each
lid ring keeps the dark eyeball from showing past it. The gold eyes stay.

v3 (2026-12-06) keeps the materials below. What changed: the body is one sculpt mesh (see `provenance.md`),
coloured by `dragon_v3_sculpt.sculpt_colors()` with the same palette; the eye is the owner's preferred v2 eye
(`dragon_v3_sculpt.eye_texture()`): from the eye axis a black pupil to 37°, a golden iris to 52° (`#CDBE45`
inner to `#B8A23A` to `#8A7A22` outer, fibres), a dark limbal ring `#3A3414` out to the lids and no eye white.
Like v2, the PNG holds these linear values without sRGB encoding, so three.js shows them darker and richer than
the hex values; that is the look the owner chose, kept on purpose. Eyeball radius 0.044 m, 0.020 m out of the
skin, toed out 10°; v2 catchlights (caps of 0.30 and 0.13 rad). The flank under each haunch (hidden at rest,
seen when Frosty stands) skips the baked occlusion like the lid rims. The v2.1 notes below still describe
`-- --v21` builds.

Built by `art/scripts/build_dragon.py` (`make_materials()`, `texture()`) with `dragon_studio.material()` and
`art/scripts/dragon_bake.py`. 3 materials per model, all plain MeshStandard (metallic 0), 2 image maps per model.

| Material | Base colour | Roughness | Notes |
|---|---|---|---|
| `dragon_clay` (desktop) / `dragon_clay_mobile` | baked atlas `art/source/textures/dragon-clay.png` (1024 px) / `dragon-clay-mobile.png` (512 px) | 0.46 | specular 0.40. Warm-white, slightly glossy clay (owner v2.1: roughness about 0.4 to 0.5) for body, belly plate, wings, horns, crest, cheek spikes, paws, toe tips, fin and mouth |
| `dragon_eye` | `art/source/textures/dragon-eye.png` (512 px, sRGB) | 0.08 | specular 0.6. True-sphere eyeballs (separate meshes weighted to `eye_L` / `eye_R`). Set into a skin socket so the iris fills the lid opening (about 47° from the eye axis). From the eye axis: black pupil to 28°, olive-gold iris to 42° (radial gradient, fibres, lighter low, darker under the upper lid), thin dark limbal ring, dark olive beyond, eye white beyond 57° (only seen when the eye turns far) |
| `dragon_eye_shine` | `#FFFFFF` | 0.3 | two catchlight caps per eye, emissive white at strength 1.6; weighted to `head`, so they stay fixed while the eyeballs turn |

Clay atlas bake (`dragon_bake.py`, Cycles CPU, before the shape keys are added):

- Palette as vertex colours (`dragon_model.py`): clay `#F4F1EC`; tan `#D9B98C` for the belly plate (chin to
  belly), horn and spike tips and the rounded toe tips; membrane `#EBD3AE`; wing ribs `#D8B98C`; tail fin
  `#D69A5C`; plus mouth and tongue. Each eye has a soft rounded skin lid rim (part of the head mesh); its faces skip the baked occlusion. A second attribute holds the
  freckle clusters (forehead, top of head, cheeks, shoulders, front legs, haunches, tail).
- EMIT bake of the colours mixed with freckle dots (3D voronoi, 76 cells per metre, dot radius 0.16 to 0.34
  of a cell, each dot between `#D9954A` and `#C98543`), then AO at 48 samples with the eyeballs tucked away
  so they cast no shadow on the lids.
- numpy combine: `colour × (0.80 + 0.20 × AO)` (v2.1: stronger crease occlusion), with creases tinted warm
  `[1.0, 0.84, 0.72]` as a fake subsurface glow, saved as sRGB PNG. A view-dependent edge glow cannot be
  baked into a base-colour map, so there is none.
- The vertex-colour attributes are not exported; the GLB carries only `TEXCOORD_0` for the atlas.

`ice-crystal.glb`: 1 material, `ice_crystal` `#CFE9FF`, roughness 0.2, alpha 0.88 (BLEND), emissive `#EAF6FF`
at strength 0.08 (unchanged from v1).
