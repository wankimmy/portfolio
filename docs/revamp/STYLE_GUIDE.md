# Magic of Engineering: character and asset contract

The master brief is `docs/revamp/MASTER_BRIEF.md` (sections 5 to 8 cover the characters). This file is the shared contract. The wizard and the dragon are built by different workers and must look like they come from the same world. The website code (built later) depends on the names and conventions below. Do not change a name without updating this file.

## Owner decisions (2026-12-06)

- This brief replaces the v6 site rules. The old low-poly, flat-shaded, "fierce realistic" creature rules and the old dragon pipeline (`tools/build_hero_dragon_v5.py`, "no exported normals") do NOT apply to the new characters. The new look is soft, smooth clay.
- The site font is Poppins. The site will be rebuilt in React + TypeScript + React Three Fiber.
- ArtCraft on this PC is the ArtCraft Launcher plus the Craft apps in `C:/Program Files/ArtCraft/` (PhotoCraft, AniCraft, VectorCraft, FilmCraft, CADCraft and others). They are editors with no AI concept-art or image-to-3D generation. ArtCraft Studio is not installed. So the 3D characters are built in Blender 5.2 (`C:/Program Files/Blender Foundation/Blender 5.2/blender.exe`, run headless with `-b --python`) from reproducible Python scripts. Write the ArtCraft Studio prompts to `art/artcraft-prompts.md` anyway, so the owner can regenerate concepts later.
- There is no supplied wizard reference image. Design from the text in brief section 6.

## Look

- Soft matte clay, chibi proportions (head about 40 to 45% of total height), rounded everything, smooth normals (subdivision-modelled), with subtle handcrafted imperfection: a low-amplitude noise displacement or a small normal map, never visible facets.
- No realistic scales, no sharp teeth or claws, no pedestal.
- Lit by the site's soft studio light on a white floor. Look-dev renders use a white background, a large soft key, a fill, a faint rim and contact shadows (Blender EEVEE or Cycles).

## Palette (base colours, sRGB)

| Use | Hex |
|---|---|
| Dragon body (owner 2026-12-06: "exactly like" `art/ref/dragon-style-reference.png`) | warm white, about #F4F1EC |
| Dragon wing membranes, belly plate, tail fin, horn tips, toe tips | tan or beige, about #D9B98C (membrane slightly lighter, about #E3C79F) |
| Dragon freckles (small dots on the head, cheeks, shoulders, legs and tail) | gold-orange, about #D9954A |
| Dragon eyes | glossy golden-green iris, about #B8A23A to #8A7A22, big black pupil, strong white highlight |
| Magic glow, orb emissive | #60A5FA / #4275C5 |
| Wizard robe and hat | #4275C5 (hat may go a shade deeper, about #3A66B0) |
| Wizard hat band, trims | #E7B96D |
| Staff | #A67647 |
| Belt, boots, book cover | browns around #7A5232 to #A67647 |
| Beard, brows, moustache | #F8FAFC (warm white) |
| Skin | warm peach, about #F2C9A8 |
| Eyes | #17233D (near black navy), with one small white highlight |

## Materials (must survive glTF export to three.js MeshStandardMaterial / MeshPhysicalMaterial)

- Principled BSDF only. Clay: roughness 0.65 to 0.85, metallic 0, specular around 0.3.
- Ice parts: roughness 0.15 to 0.3, a faint emissive (#EAF6FF at low strength), alpha 0.8 to 0.9 at most (BLEND). No transmission or refraction nodes (too costly and unreliable in export).
- Prefer flat base colours per material, plus at most one shared tiling clay-noise normal map (1024 px or smaller). Total texture budget per character: 2 maps at 1024 px or less. Merge materials where you can, and aim for 8 materials or fewer per character.

## Scale, axes and origin

- Metres. Model facing Blender -Y (exports as glTF +Z, facing the camera in three.js). Origin at the ground point between the feet. Rest on z = 0 with no floating.
- Dragon: a four-legged baby dragon that sits like a cat (the reference pose is `SitIdle` and its signature look). Sitting height about 0.55 m to the horn tips. Wingspan about 0.8 m spread. `hand_L` and `hand_R` are the front paws, and `foot_L` and `foot_R` are the hind feet. Walk and Run are four-legged gaits. Wave lifts one front paw while sitting or standing. Wizard height about 1.0 m including the hat tip.

## Rig

- One armature per character, at most 60 deform bones, at most 4 weights per vertex, weights normalised.
- Required bone names (the site code drives these at runtime for look-at and attachment):
  - Both: `root`, `hips`, `spine`, `chest`, `neck`, `head`, `eye_L`, `eye_R` (eyes may be separate meshes parented or skinned to these), `hand_L`, `hand_R`.
  - Dragon also: `tail_01` to `tail_0N`, `wing_L_*`, `wing_R_*`, `jaw`, `foot_L`, `foot_R`.
  - Wizard also: `staff_socket` (child of `hand_R`), `book_socket` (child of `hand_L`), `hat_01` to `hat_03` (floppy hat tip chain), `beard_01`.
- Props (staff, spellbook) are separate GLB files. The site attaches them to the sockets. They must line up when the prop's origin sits at the socket's origin and orientation. Each character file must also keep its own props parented to the sockets for its renders and the harness, but the exported character GLB must NOT include the props (export the props on their own).

## Shape keys (become glTF morph targets)

- Both: `blink_L`, `blink_R`, `smile`, `mouth_open`.
- Dragon also: `squint` (for the sneeze build-up), `cheek_puff`.
- Wizard also: `brow_raise`.
- Keep morph targets on the head or face mesh only. Never put them on every mesh.

## Animation clips (exact names; the site's state machine uses them)

All clips are in place (no root translation; the site moves the character). Looping clips start and end on the same pose. Use 30 fps. Ease every curve, with anticipation and follow-through. No snapping between keys. Facial blinks inside a clip are allowed, but blinking also exists as its own clip so the site can layer it.

Dragon (`dragon.glb`): `Idle`, `Blink`, `LookAround`, `LookAtTarget`, `Walk`, `Run`, `TakeOff`, `Fly`, `Glide`, `Land`, `StandToSit`, `SitIdle`, `SitToStand`, `Yawn`, `Stretch`, `SleepEnter`, `SleepIdle`, `WakeUp`, `IceBreath`, `Sneeze`, `Celebrate`, `HeadTilt`, `Peek`, `Wave`, `ReadBook`.
- Loops: `Idle`, `Walk`, `Run`, `Fly`, `Glide`, `SitIdle`, `SleepIdle`, `ReadBook`.
- `LookAtTarget` is a short neutral, attentive pose (neck and head free). The site adds procedural head and eye rotation on top of it.
- `Blink` animates only the blink morphs (about 0.25 s), so it can be layered additively.
- `TakeOff` ends in the `Fly` start pose. `Land` starts from the `Fly` pose and ends in the `Idle` start pose. `StandToSit` ends on the `SitIdle` pose. `SitToStand` starts on it. `SleepEnter` ends on `SleepIdle`. `WakeUp` starts on it and ends on `Idle`.

Wizard (`wizard.glb`): `Idle`, `Blink`, `LookLeft`, `LookRight`, `LookAtVisitor`, `HeadTilt`, `Smile`, `ReadBook`, `TurnPage`, `CloseBook`, `RaiseStaff`, `ChargeMagic`, `CastSpell`, `Celebrate`, `Wave`, `Disappear`.
- Loops: `Idle`, `ReadBook`, `ChargeMagic`.
- Summoning choreography (brief section 10): `CloseBook`, `RaiseStaff`, `ChargeMagic`, `CastSpell`, `Disappear`. Each ends on the next one's start pose. `Disappear` is a body motion (a small bow, a hop and a shrink down to scale 0.001 on `root`). The site adds the sparkle effect.

## Files

- Build scripts (reproducible, committed): `art/scripts/` (for example `build_dragon.py`, `build_wizard.py`, `build_props.py`, `export_glb.py`, `render_sheets.py`).
- Editable sources: `art/source/dragon.blend`, `art/source/wizard.blend`, `art/source/props.blend`.
- Production assets: `public/models/dragon.glb`, `public/models/dragon-mobile.glb`, `public/models/wizard.glb`, `public/models/wizard-mobile.glb`, `public/models/staff.glb`, `public/models/spellbook.glb`, `public/models/ice-crystal.glb`.
- Particle sprites: `public/textures/fx/` (snowflake, sparkle, soft-glow), PNG or KTX2, 128 px or smaller each.
- Reference sheets (front, side, back, three-quarter, plus an expression strip): `art/renders/<character>-sheet.png`. Static fallback renders for the site: `public/images/fallback/<character>-hero.webp` (transparent or white background, 1200 px wide or less).
- Manifests: `art/manifest/animations.json` (per character: clip name, duration in seconds, loop flag, frame range), `art/manifest/materials.md`, `art/manifest/provenance.md` (tools, versions, licences, "no third-party meshes"), `art/artcraft-prompts.md`.

## Budgets

- Desktop GLB: 30k triangles or fewer, 3 MB or less after Meshopt compression (`npx @gltf-transform/cli` with `meshopt`, plus resample, prune and dedup). Mobile GLB: 12k triangles or fewer, 1.5 MB or less, same rig and clip names.
- Validate every GLB with the Khronos validator (`npx gltf-validator` or `@gltf-transform/cli validate`). Zero errors.

## Verification harness

`art/harness/index.html` plus a small script that loads a GLB with three.js (use the `three` already in `node_modules`, and `MeshoptDecoder` from `three/examples/jsm/libs/meshopt_decoder.module.js`). It lists every clip, plays any clip from a URL query (`?model=dragon&clip=Walk&t=0.5`), and lights the scene like the site (white background, soft key, fill and rim, contact shadow). Playwright (Microsoft Edge, `channel: 'msedge'`; borrow Playwright from `../sepang-rush/node_modules` if this repo has none) renders contact strips: for each clip, 6 frames across its duration into `art/renders/strips/<character>-<clip>.png`. Look at the strips yourself and fix deformation, snapping, floor penetration and floating before you report. Headless Chromium renders slowly, so drive time from the `t` query parameter instead of real time.
