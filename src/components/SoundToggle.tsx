/**
 * The speaker button (owner, 2026-12-07): the magic sounds are on by default, this mutes them, and the choice is
 * remembered (src/magic/sound.ts). A sticker: a round icon button in the header, at every width (it was a pill in
 * the phone menu until the menu went).
 *
 * A toggle button: aria-pressed is true while the sound is on, and its name says the state ("Sound on" or
 * "Sound off"). Both states take the same box, so nothing in the header moves when it is pressed. The server
 * renders it as on; a stored "off" shows right after hydration.
 *
 * The speaker is drawn here (a 24 px grid, 2 px strokes like the other icons), not copied from an icon set.
 */
import { setMuted, useMuted } from '../magic/sound.ts'

function Speaker({ on }: { on: boolean }) {
  return (
    <svg className="snd-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3.5 9.75H7l5-4.25v13L7 14.25H3.5Z" />
      {on ? (
        <>
          <path d="M15.75 9a4.25 4.25 0 0 1 0 6" />
          <path d="M18.5 6.25a8.1 8.1 0 0 1 0 11.5" />
        </>
      ) : (
        <>
          <path d="M16.25 9.5l5 5" />
          <path d="M21.25 9.5l-5 5" />
        </>
      )}
    </svg>
  )
}

export function SoundToggle() {
  const muted = useMuted()
  const name = muted ? 'Sound off' : 'Sound on'
  return (
    <button
      type="button"
      className="snd"
      data-sound-toggle
      aria-label={name}
      aria-pressed={!muted}
      onClick={() => {
        setMuted(!muted)
      }}
    >
      <Speaker on={!muted} />
    </button>
  )
}
