import { About } from '../sections/About.tsx'
import { Certificates } from '../sections/Certificates.tsx'
import { Contact } from '../sections/Contact.tsx'
import { Experience } from '../sections/Experience.tsx'
import { Hero } from '../sections/Hero.tsx'
import { Knowledge } from '../sections/Knowledge.tsx'
import { Pricing } from '../sections/Pricing.tsx'
import { Projects } from '../sections/Projects.tsx'
import { Services } from '../sections/Services.tsx'
import { Skills } from '../sections/Skills.tsx'

export function HomePage() {
  return (
    <>
      <main id="main" tabIndex={-1} className="outline-none" data-inert-when-menu>
        <Hero />
        <About />
        <Experience />
        <Skills />
        <Knowledge />
        <Projects />
        <Services />
        <Pricing />
        <Certificates />
      </main>
      <Contact base="" />
    </>
  )
}
