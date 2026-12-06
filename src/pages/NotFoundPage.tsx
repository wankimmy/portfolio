import { Contact } from '../sections/Contact.tsx'

export function NotFoundPage() {
  return (
    <>
      <main id="main" tabIndex={-1} className="outline-none" data-inert-when-menu>
        <div className="wrap max-w-3xl pt-16 pb-24 lg:pt-24 lg:pb-32">
          <p className="eyebrow">404</p>
          <h1 className="mt-4 text-display">Page not found</h1>
          <p className="mt-6 text-lead text-slate">This page does not exist. It may have moved, or the link may be mistyped.</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a className="btn btn-primary" href="/">
              Go to the home page
            </a>
            <a className="btn btn-secondary" href="/#star-map">
              Browse the Knowledge Universe
            </a>
          </div>
        </div>
      </main>
      <Contact base="/" />
    </>
  )
}
