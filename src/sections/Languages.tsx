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

/**
 * The Three Tongues: the languages he speaks, one card each, in the Admission Letter's style. Under them, set apart
 * with its own label, list and card (owner, 2026-12-11), the ones he is still learning (profile.learning): a dashed
 * practice sheet with the app's owl as its picture, so it never reads as a fourth spoken language. No level, streak
 * or percentage: none of that is in his content. The owl is decoration; the words carry the meaning.
 */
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
      <div className="practice-block">
        <p className="practice-kicker">Currently learning</p>
        <ul className="practice-list">
          {profile.learning.map((l) => (
            <li key={l.name} className="practice" data-tongue-learning>
              <img
                className="practice-owl"
                src={`/images/brand/${l.art}@1x.webp`}
                srcSet={`/images/brand/${l.art}@1x.webp 1x, /images/brand/${l.art}@2x.webp 2x`}
                width={144}
                height={144}
                alt=""
                loading="lazy"
                decoding="async"
              />
              <div className="practice-words">
                <h3 className="display practice-name">{l.name}</h3>
                <p className="display tongue-hello" lang={l.lang}>
                  {l.hello}
                </p>
                <p className={sticker({ size: 'sm', tilt: 'r2' })}>Learning on {l.where}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
