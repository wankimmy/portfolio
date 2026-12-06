# Materials

One section per character or prop. Add your own section; do not rewrite another one.
All materials are Principled BSDF in Blender and export as glTF metallic-roughness (metallic 0).
Colours are sRGB hex and are converted to linear in `art/scripts/wizard_common.py` (`material()`).
There are no image textures: colour is per material.

## Wizard (`wizard.glb`, `wizard-mobile.glb`)

Built by `art/scripts/wizard_model.py` (`materials()`). 8 materials, shared by the desktop and mobile builds.

| Material | Base colour | Roughness | Notes |
|---|---|---|---|
| `skin` | `#F2C9A8` | 0.72 | face, ears, nose, hands |
| `beard` | `#F8FAFC` | 0.8 | beard, moustache, brows |
| `eye` | `#17233D` | 0.35 | pupils (specular 0.5) |
| `eye_highlight` | `#FFFFFF` | 0.4 | catch-lights, emissive white at strength 0.6 |
| `robe` | `#4275C5` | 0.78 | robe, sleeves |
| `hat` | `#3A66B0` | 0.78 | hat cone and brim |
| `gold_trim` | `#E7B96D` | 0.55 | hat band, hem, cuffs, buckle (specular 0.4) |
| `leather` | `#7A5232` | 0.8 | belt, boots |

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

## Dragon "Frosty" (`dragon.glb`, `dragon-mobile.glb`) and `ice-crystal.glb`

Built by `art/scripts/build_dragon.py` (`make_materials()`) with `dragon_studio.material()`. 4 materials, shared
by the desktop and mobile builds. No image textures. The clay colour comes from vertex colours (`COLOR_0`,
multiplied by a white base colour), so one material covers body, belly, wing membranes, blush and mouth.

| Material | Base colour | Roughness | Notes |
|---|---|---|---|
| `dragon_clay` | `#FFFFFF` × vertex colour | 0.74 | specular 0.3. Vertex palette (`dragon_model.py`): skin `#91C9F7`, belly and paws `#EAF6FF`, membrane `#C4E3FB`, membrane edge `#E2F2FF`, blush `#F4A9C0`, mouth `#3A1D33`, tongue `#E9899E`, plus a little clay noise |
| `dragon_eye` | `#17233D` | 0.22 | navy eyes (specular 0.5) |
| `dragon_eye_shine` | `#FFFFFF` | 0.3 | eye highlight, emissive white at strength 0.6 |
| `dragon_ice` | `#CFE9FF` | 0.22 | horns and tail tip; alpha 0.88 (BLEND), emissive `#EAF6FF` at strength 0.05 |

`ice-crystal.glb`: 1 material, `ice_crystal` `#CFE9FF`, roughness 0.2, alpha 0.88 (BLEND), emissive `#EAF6FF`
at strength 0.08. The eyes use flat materials, not vertex colours: the glTF exporter cannot mix two
vertex-colour materials on one mesh.
