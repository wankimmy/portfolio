import { ChapterLabel } from '../components/ChapterLabel.tsx'
import { PerchStill, Stage } from '../components/Stage.tsx'
import { sticker, type StickerTilt } from '../components/Sticker.tsx'
import { profile } from '../content/profile.ts'

/**
 * A greeting in each language, as the decorative line of its card, with the language code a screen reader and
 * the browser's font fallback need. Only for the languages in profile.languages: a language without an entry
 * shows its name alone. No fluency levels, flags or certificates: none of that is in his content.
 */
const GREETINGS: Record<string, { hello: string; lang: string }> = {
  Mandarin: { hello: '你好', lang: 'zh-Hans' },
  English: { hello: 'Hello', lang: 'en' },
  'Bahasa Melayu': { hello: 'Apa khabar', lang: 'ms' },
}
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five']
const TILTS: readonly StickerTilt[] = ['l2', 'r2', 'l2']

/** The Three Tongues: the languages he speaks, one card each, in the Admission Letter's style. */
export function Languages() {
  const spoken = profile.languages
  return (
    <section id="languages" aria-labelledby="languages-title" className="tongues">
      <ChapterLabel section="languages" tilt="r2" />
      <h2 id="languages-title" className="display tongues-title">
        I speak {COUNT[spoken.length] ?? String(spoken.length)} languages.
      </h2>
      <ul className="tongues-list">
        {spoken.map((name, i) => {
          const g = GREETINGS[name]
          return (
            <li key={name} className="tongue" data-tongue>
              {/* Frosty's perch: on the top edge of the first card (the cards stack on phones, and only the first
                  has free room above it), never on its words */}
              {i === 0 && (
                <Stage section="languages" side="corner" perch className="tongue-perch">
                  <PerchStill />
                </Stage>
              )}
              {g && (
                <p className="display tongue-hello" lang={g.lang}>
                  {g.hello}
                </p>
              )}
              <h3 className={sticker({ size: 'sm', tilt: TILTS[i % TILTS.length] })}>{name}</h3>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
