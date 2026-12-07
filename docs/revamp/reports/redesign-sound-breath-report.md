# Round 5, part B: magic sounds and Frosty's icy breath

Date: 2026-12-07. Branch `revamp/magic-of-engineering`, base f79ad03a, nothing committed or pushed.
Model: Claude Fable 5.2 only (one worker, no helpers). The whole round, with part A and the command output, is in
`redesign-round5-report.md`.

**Updated in round 6 (same day): read "Round 6 update" at the end first.** The level, the unlock events, where
the speaker button stands, the breath's size and the pool numbers below are the round 5 state; where the two
differ, the round 6 section is the current one.

Owner decisions built here (2026-12-07): sound effects on the intro click, on a potion click and on a tap on
Frosty; sound on by default with a speaker button that mutes and remembers; nothing before the first click or
tap; a tap on Frosty makes him breathe icy blue fire, never orange.

## What was built, file by file

| File | What |
|---|---|
| `src/magic/sound.ts` (new) | The one audio module. Three sounds made with the Web Audio API: no audio file, no dependency. |
| `src/components/SoundToggle.tsx` (new) | The speaker button: round icon sticker (header) and pill with words (phone menu). The speaker is drawn in the file. |
| `src/components/SiteHeader.tsx` | The seal and the speaker button share the left group `.hd-start`; the menu sheet gets the pill; the menu's focus loop takes buttons too. |
| `src/store/potions.ts` (new) | `shakePotion(button)`: plays the pop and asks the motion layer for a replay (or takes the cork off when there is no motion layer). |
| `src/sections/Knowledge.tsx`, `src/components/Potion.tsx` | Each potion is inside a real `<button>` named "Shake the Frontend potion" (and so on). |
| `src/motion/potions.ts` | `potionShake.replay`: one group at a time, a new click starts it again, not counted in the 5 s budget (coordinator's clarification). |
| `src/magic/MagicEffects.ts` | `flame(at, dir, dt, reach)`: the frost flame. The glow pool is 64 (was 24). |
| `src/magic/DragonCharacter.ts` | `react()`: a tap or the Pet button plays `IceBreath` (activity `breath`); `clipTime`. |
| `src/magic/MagicRig.ts` | The flame and its sound are timed on the IceBreath clip; `petted()` opens a 4.2 s burst; `play('cast')` when the summoning begins. |
| `src/styles.css` | `.hd-start`, `.snd`, `.snd-icon`, `.snd-row`, `.potion-btn`; nav link padding 0.5rem from 64rem to 80rem. |
| `.bossku/DESIGN.md` | Motion items 4 (Sound) and 5 (Frosty's icy breath), the potion button, the component table. |

## 1 and 2. The sound module (`src/magic/sound.ts`)

- **No file, no dependency.** `cast`: a bright three-note chime, each note twice and a little apart in pitch, under
  a rising sparkle (1.3 s). `potion`: a short falling thump with a puff of filtered noise, then six small pings
  (0.7 s). `breath`: band-passed noise that brightens from 500 to 2600 Hz, a thin high hiss, sixteen icy crackle
  ticks and a faint high shimmer (1.15 s). All under 1.5 s, master gain 0.2, nothing loops.
- **Lazy context.** `unlock()` runs on the first `pointerdown`, `pointerup`, `touchend` or `keydown` (capture,
  passive) and only there is `new AudioContext()` called (`sound.ts:87-108`). The listeners are removed once the
  context runs.
- **`play(name)`** does nothing when muted, before the first gesture, in a hidden tab, or with no context
  (`sound.ts:127`). If the context is still starting (a tap: it starts with the finger's release), the sound is
  played when it starts within 0.5 s.
- **Muted** is kept in `localStorage` as `magic:sound` = `off`; every access is in try/catch; default unmuted. The
  server renders "Sound on" and the stored choice shows right after hydration (`useSyncExternalStore`).
- **Reduced motion: my choice is that it does not mute.** The sounds answer a click, they are not motion, and the
  speaker button is their control. In practice only the potion's pop can be heard under reduced motion: there is
  no intro and no 3D Frosty then.

## 3. The speaker button

- Header from 64rem: a round 44 x 44 px sticker (2 px ink border, hard shadow) right of the seal, icon only,
  `aria-label` "Sound on" or "Sound off", `aria-pressed` true while the sound is on. Hover changes colour only.
- Below 64rem it is not in the bar: the menu sheet has a full-width pill under "Start a project" with the icon
  and the words, same name and `aria-pressed`. Tab goes round inside the menu and now stops on it.
- No layout shift: both states take the same box. To make room at 1024 the nav links are 1 px tighter on each
  side from 64rem to 80rem (0.5625rem to 0.5rem). Measured in the test at 1024 and 1440: seal, speaker, nav and
  "Start a project" in one row with air between them, and every part at the same place before and after a press.

## 4. Potion click

A click, tap, Enter or Space on a potion plays its sound and its pop-out again, with the paces the first build
had (at most 1.9 s from 48rem, 1.15 s on phones; the cap is 2.5 s). One group at a time; a click on another
potion ends the first replay at once; a second click on the same potion starts it again from the mouth. The
replay follows the round's part A rules: it ends at once in a hidden tab, out of view or when a tile takes
focus, and nothing inline is left. The automatic scroll-in burst is as built (its paces on tablet and phone are
shorter since part A, see the round report).

## 5. Frosty's icy breath

- A tap on him (head, body, and the nose when it does not sneeze) or the Pet button runs the `IceBreath` clip that
  is already in the GLB. No GLB was changed.
- The flame is timed on the clip's own clock (`MagicRig.ts:62`, `BREATH`): the sound starts at 0.5 s as the mouth
  opens, particles are emitted from 0.62 s to 1.25 s (0.63 s), and each lives 0.55 s at the most, so the whole
  effect is 1.18 s. It leaves from just in front of his muzzle, the way he faces.
- Colours: soft glows in the pale tint `--color-on-blue-2` around a core in `--color-blue`, sparkles in the same
  two, a few flakes in the pale tint and `--color-tone`. No warm colour anywhere.
- Budget: the pools are the hard limit. 48 + 56 + 64 = 168 particles on the high tier, 101 on a phone (density
  0.6 or less). Draw calls: the three pools, plus the die-cut quad on desktop.
- Settles: `petted()` sets the burst to 4.2 s (`PET_BURST_MS`), so the canvas is calm inside 5 s.
- Reduced motion: there is no 3D layer then (phase `fallback`, his still picture), so no breath and no particles.

Measured (headless Edge, this PC; from the test and the shots run):

| | Extra draw calls at the peak | Particles alive at the peak | Budget |
|---|---|---|---|
| Desktop 1440 x 900 | 4 | 90 | 8 and 700 |
| Phone 390 x 844, DPR 2 | 3 | 32 | 3 and 120 |

## 6. Intro

`play('cast')` in `MagicRig.begin()` (`MagicRig.ts:401`), after the guard: it sounds only when the summoning
really begins, on the click itself.

## Tests (all new, all green; output in the round report)

| Requirement | Test |
|---|---|
| No AudioContext before the first gesture | `e2e/sound.spec.ts:32` (page load, hover, wheel, scroll: 0 contexts, 0 sources; first click: 1 context, sound started, nothing more starts by itself) |
| Intro chime | `e2e/sound.spec.ts:65` |
| Toggle mutes, no `play` reaches the graph, persists across reload, comes back | `e2e/sound.spec.ts:132` |
| Toggle name and `aria-pressed`, 44 px, header fits at 1024 and 1440, nothing moves, no sideways scroll | `e2e/sound.spec.ts:190` (both widths) |
| Phone menu pill, focus loop, remembered | `e2e/sound.spec.ts:252` |
| Server HTML: "Sound on", no inline style | `e2e/sound.spec.ts:312` |
| Potion is a named button, 44 px, colour-only hover | `e2e/potions.spec.ts:796` |
| Potion click replays and ends with tiles in layout boxes (1440 click, 390 tap, after the budget is used) | `e2e/potions.spec.ts:830` |
| Keyboard Enter and Space | `e2e/potions.spec.ts:884` |
| One group at a time, restart, hidden tab | `e2e/potions.spec.ts:909` |
| Reduced motion: a still, the pop is heard | `e2e/sound.spec.ts:90` |
| Frosty tap: IceBreath, flame, one sound, calm within 5 s, budget (desktop) | `e2e/magic.spec.ts:2353` |
| Pet button by keyboard | `e2e/magic.spec.ts:2391` |
| Phone tap, phone budget, no sideways scroll | `e2e/magic.spec.ts:2419` |
| Muted: he breathes in silence | `e2e/magic.spec.ts:2455` |

How the audio is observed: `spyAudio` (`e2e/helpers.ts`) wraps `AudioContext` before the page loads and counts
contexts made and sources started. `window.__sound` (behind `?debug=magic`, like `window.__magic`) reports what
`play()` played by name.

Shots, opened and looked at: `docs/revamp/redesign/stage2a/round5-header-1440.png` and `-off.png` (the speaker
right of the seal, the nav centred, nothing moved), `round5-header-390-menu.png` (the pill under "Start a
project"), `round5-header-390.png`, `round5-breath-1440.png` and `-close.png`, `round5-breath-390.png` and
`-close.png` (a blue and pale frost flame with sparkles and flakes leaving his muzzle to the left).

## Existing tests changed, and why

- `e2e/potions.spec.ts:251` (tab stops in the tiles) and `:271` (Tab walk): each potion is a button now, so it is a
  tab stop before its group's tiles. Both still assert the full order; the expected lists gained the potion.
- `e2e/stage2a-shots.spec.ts` keyboard order: 11 header stops became 12 (the speaker button), and a new line
  asserts it follows the seal.
- `e2e/magic.spec.ts` import line only (the audio helpers).

No assertion was weakened, skipped or deleted.

## Assumptions and choices (mine, say if you want them changed)

1. Reduced motion does not mute (above).
2. A tap on the nose keeps its old sneeze beat (65 % of nose taps, at most once in 8 s) and breathes the other
   times. Every other tap and the Pet button always breathe. If every tap must breathe, it is a one-line change
   in `DragonCharacter.react`.
3. Waking him from sleep by hover keeps its head tilt (no breath: nobody tapped him).
4. The old tap reactions (Wave, Celebrate, HeadTilt on a tap) are replaced by the breath, as the owner asked.
5. Unmuting plays no confirmation sound.
6. The flame may pass over nearby page content for its one second (in the hero it reaches towards the wizard's
   hat). The snow puff that existed before does the same.
7. The speaker button is in the header of every page (one header), also the topic pages where nothing sounds.

## Not done, not checked

- **Not listened to.** The tests prove the sounds are scheduled on a running context and how long they are; nobody
  has heard them. Headless Edge has no speakers and I cannot hear. How they sound (level, tone, whether the
  breath reads as "icy") needs the owner's ears.
- Real phones and Safari: not run (Edge only, by the rule). iOS starts audio only on `touchend` or a click; the
  module listens for both, but this is not verified on a device.
- The image build was not run (coordinator's step).

## Weakest part

The sounds themselves. They are synthesised by numbers and have never been played to a person, so their
character is a guess, and a visitor with a loud volume setting hears them on the first click without having
asked. What would break it: the owner finding a sound cheap or too loud, or iOS Safari keeping the context
suspended on the first tap so that the first sound is missed (later ones would play). Second weakest: the mouth
position of the flame is an offset from the jaw bone, tuned by eye on two screenshots; in a pose where his head
is turned far, the flame could start a few pixels off his muzzle.

Security gate: PASS (no dependency, no network call, no new input path; `localStorage` holds one fixed word and
every access is guarded; no style attribute in markup, CSP unchanged).
Review: see the round report.

---

## Round 6 update (2026-12-07)

What changed after the round 5 review and the owner's changes of the same day. The tests, the red and green
output and the commands are in `redesign-round6-report.md`.

### Sound level and the limiter

- Master gain is **0.36** (was 0.2: +5.1 dB). `src/magic/sound.ts:30`.
- A limiter stands between the master and the speakers: master gain, `DynamicsCompressorNode`, destination
  (`sound.ts:141-150`). Its settings (`sound.ts:35`): threshold -6 dB, knee 0 (hard), ratio 20, attack 3 ms,
  release 100 ms. It only catches peaks when sounds overlap.
- A compressor adds its own make-up gain. Each voice is turned down by exactly that (`sound.ts:41-42`; 1.4825
  measured in Edge), so a sound leaves at the level it was written at, times the master.

### When a sound may start, and when it stops

- **Unlock** (`sound.ts:124`, `:131-136`): only on a real, trusted `pointerup`, `touchend`, `click` or `keydown`
  that the browser also counts as a user activation. `pointerdown` is no longer one of them. A scripted event,
  a scroll, a move or a focus never makes the `AudioContext`. A trusted Escape key is no activation either.
- **Stops** (`sound.ts:178-200`): every sounding voice is tracked. Muting, a tab going to the background and a
  replay of the same sound fade the voice to 0 in 30 ms and stop it. So there is at most one voice of each
  sound at a time; two different sounds can still play side by side. (Round 7: the fading voice counts as a
  voice. A replay starts only when it has left the graph, about 50 ms later, so the two never sound together.)
- **Nothing is left in the graph** (`sound.ts:164-176`, `:264-270`): each source takes its own nodes out when it
  ends, and the last one takes the voice's bus out. After 50 plays only the master and the limiter are
  connected.

### The fourth sound: the sneeze, and the nose rule

- Owner decision (2026-12-07): a tap on his nose keeps its sneeze. **The rule:** a nose tap sneezes 65 % of the
  time and at most once in 8 s; when it does not sneeze, he breathes. Every other tap (head, body) and the Pet
  button always breathe (`src/magic/DragonCharacter.ts:347-357`).
- The nose zone (`DragonCharacter.ts:65-70`, `:563`): a small ball at the tip of his muzzle, placed from the
  jaw bone and scaled with him.
- The sneeze is heard: `sneeze` in `sound.ts:347`, a soft "achoo". A short rising breath in, the sneeze itself
  0.2 s later as a quick falling puff of air, and a small sparkle. Synthesised like the others: no audio file.
- Timing is on the Sneeze clip's own clock (`src/magic/MagicRig.ts:65-66`, `:992-1000`): the sound at 0.7 s, the
  snow puff from his nose at 0.9 s. A sneeze shows no flame.
- So there are four sounds now: `cast`, `potion`, `breath`, `sneeze`. Each is over within 1.5 s
  (`tests/sound.test.ts:366`).

### The bigger breath (owner, 2026-12-07)

- About twice as long: the reach is 2.2 x his height (was 1.1), `MagicRig.ts:986`. The cone is wider.
- A bright blue-white core near his mouth (`--color-on-blue`), a light blue haze about two thirds of the way,
  then ice sparkles and small snowflakes to the end (`src/magic/MagicEffects.ts:312-343`). Blue and its two pale
  tints only. The grey (`tone`) is gone from the breath (review item A6).
- Time is unchanged: emitted from 0.62 s to 1.25 s of the clip, each particle lives 0.55 s at the most, 1.18 s
  in all. The breath sound is unchanged (1.15 s): it still matches, so it was not made longer.
- Pools: 48 snow + 72 sparkle + 128 glow = 248 at the most, scaled down to the budget: never more than 120 on a
  phone, 700 elsewhere (`MagicEffects.ts:216-223`, `MagicRig.ts:169`). Three draw calls, as before.
- Slow devices: a tap's answer runs on the wall clock and has a deadline (the longer of 4.2 s and the planned
  answer + 0.3 s). If he is still at it then, he rests and the particles are cleared, so the canvas is calm
  within 5 s at any frame rate (`MagicRig.ts:755-775`, `:827-829`).

Measured at the peak (headless Edge, this PC; `docs/revamp/redesign/stage2a/round6-numbers.json`):

| | Extra draw calls | Particles alive | Budget |
|---|---|---|---|
| Desktop 1440 x 900, light / dark | 4 / 4 | 140 / 133 | 8 and 700 |
| Phone 390 x 844, DPR 2, light / dark | 3 / 3 | 47 / 52 | 3 and 120 |

Shots, opened: `round6-breath-1440.png`, `round6-breath-390.png` and their `-dark` pairs in
`docs/revamp/redesign/stage2a/`.

### The speaker button

The section menu and the phone menu are gone (owner, 2026-12-07). The speaker button is now the same round 44 px
icon sticker **in the header bar at every width**, right of the seal and left of the dark mode button. The pill
with words in the phone menu no longer exists (`src/components/SoundToggle.tsx`, `SiteHeader.tsx:43`). Name
"Sound on" or "Sound off", `aria-pressed` as before.

### The intro's chime

The intro now opens on every desktop load (owner, 2026-12-07). The chime still needs the visitor's click on the
wizard: nothing sounds when the page loads, and leaving the intro by Skip, Escape or scrolling plays nothing.

### Round 5 statements that are no longer true

- "master gain 0.2" is 0.36 with a limiter.
- "`unlock()` runs on the first `pointerdown`, ..." is `pointerup`, `touchend`, `click`, `keydown`, trusted only.
- "Three sounds" is four.
- "Below 64rem it is not in the bar: the menu sheet has a full-width pill" is the icon button in the bar.
- "glow pool is 64", "48 + 56 + 64 = 168 particles", "101 on a phone" are the numbers above.
- The line numbers and test line numbers in the round 5 sections are from round 5; the tests moved. Current
  ones are in the round 6 report.
- The shot `round5-header-390-menu.png` shows a menu that no longer exists.

### Still not done

**Nobody has heard the sounds**, and they are now 5 dB louder. The limiter and the levels are proven by number
(the node chain, the gains, silence within 100 ms of a mute); how they sound needs the owner's ears. iOS Safari
is still not verified on a device.

Security gate (round 6): PASS. No dependency, no audio file, no network call; the unlock is stricter than
before.
Review: see the round 6 report.
