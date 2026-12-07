/**
 * "Pet Frosty": the keyboard path to the dragon's reactions (main chunk). A real button placed in the hero's tab
 * order (portal into #home), drawn just above the dragon's head wherever it is (never over the sticker it sits on),
 * invisible until focused or hovered.
 * Hidden (and out of the tab order) while the dragon is off screen.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { live, sendMagic } from '../store/magic.ts'

export function PetButton() {
  const [host] = useState(() => document.getElementById('home'))
  const ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let raf = 0
    const tick = (): void => {
      const el = ref.current
      if (el) {
        const d = live.dragon
        const show = d.visible && d.box.w > 0
        if (el.hidden === show) el.hidden = !show
        if (show) {
          const x = Math.round(d.x)
          const y = Math.round(Math.max(8, d.box.y - 40))
          el.style.transform = `translate(${String(x)}px, ${String(y)}px) translateX(-50%)`
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
    }
  }, [])

  if (!host) return null
  return createPortal(
    <button
      ref={ref}
      type="button"
      hidden
      className="pet-frosty"
      onClick={() => {
        sendMagic('pet')
      }}
    >
      Pet Frosty
    </button>,
    host,
  )
}
