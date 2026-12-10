import { ChapterLabel } from '../components/ChapterLabel.tsx'
import { PerchStill, Stage } from '../components/Stage.tsx'
import { Seal, Star, sticker } from '../components/Sticker.tsx'
import { about, profile } from '../content/profile.ts'

/** The heading with three of its words set as stickers. The words are looked up, so the sentence stays the content's. */
const PILLS: Record<string, string> = { products: 'pill-blue', useful: 'pill-ink', community: 'pill-white' }

function Highlighted({ text }: { text: string }) {
  const parts = text.split(new RegExp(`\\b(${Object.keys(PILLS).join('|')})\\b`))
  return (
    <>
      {parts.map((part, i) =>
        PILLS[part] ? (
          <span key={`${part}-${String(i)}`} className={`pill ${PILLS[part]}`}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  )
}

/** The Admission Letter: who he is, written as a letter on a sheet, signed and sealed. */
export function About() {
  // the employer is never named (owner rule): the word "Confidential" is a sticker in the line
  const [roleBefore = '', roleAfter = ''] = about.currentRole.split('Confidential')
  return (
    <section id="about" aria-labelledby="about-title" className="about">
      <div className="about-top">
        <ChapterLabel section="about" tilt="l2" />
        {/* Frosty's second perch, on the chapter label: on screen when a jump to About lands (the motto is not) */}
        <Stage section="about" side="corner" perch="spare" className="label-perch" />
      </div>

      <div className="letter" data-letter>
        <div className="letter-head mono">
          <span>
            <Star />
            {profile.name}
          </span>
          <span>{profile.location}</span>
        </div>
        <p className="display letter-now" data-letter-line>
          {roleBefore}
          <span className={sticker({ tilt: 'l2' })}>Confidential</span>
          {roleAfter}
        </p>
        <h2 id="about-title" className="display letter-say" data-letter-line>
          <Highlighted text={about.heading} />
        </h2>
        <div className="letter-cols">
          <p className="letter-lead" data-letter-line>
            {about.lead}
          </p>
          <p className="letter-body" data-letter-line>
            {about.body}
          </p>
        </div>
        <div className="letter-sign" data-letter-line>
          <div>
            <p className="letter-name">{profile.name}</p>
            <p className="letter-role mono">{profile.role}</p>
          </div>
          <Seal large />
        </div>
      </div>

      <div className="rules">
        <div className="motto" data-motto>
          {/* Frosty's perch: on the top edge of the motto */}
          <Stage section="about" side="corner" perch className="motto-perch">
            <PerchStill />
          </Stage>
          {/* two lines, one sentence (owner, 2026-12-10): a real line break between the parts, so it reads and
              copies as one. One inline child, because the sticker is a flex box and would set the parts side by side */}
          <p className={sticker({ tilt: 'l2' })}>
            <span>
              {/* (the space keeps the text one sentence for copy, crawlers and textContent; it is not drawn at a line end) */}
              {about.motto[0]}{' '}
              <br />
              {about.motto[1]}
            </span>
          </p>
        </div>
        <ul className="rules-list" aria-label="How I work">
          {about.principles.map((p) => (
            <li key={p.name}>
              <h3 className={sticker({ size: 'sm' })}>{p.name}</h3>
              <p>{p.copy}</p>
            </li>
          ))}
        </ul>
      </div>

      {/* (the languages have their own section, The Three Tongues, right after this one) */}
      <dl className="glance" aria-label="Education">
        {profile.education.map((e) => (
          <div key={e.what}>
            <dt className="mono">{e.when}</dt>
            <dd>
              {e.what}, <span className="text-soft">{e.where}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
