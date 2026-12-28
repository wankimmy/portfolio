/*
 * Runs before the first paint (a plain script in <head>, no defer): a visitor who chose dark mode never sees the
 * light page first. Light is the default for everyone, whatever the system setting; only a stored choice of
 * "dark" changes it (src/store/theme.ts writes it). A file of its own because the site's CSP allows no inline
 * script. The prerendered HTML is the light page: this only sets one attribute on <html>, which React never
 * renders, so hydration is not touched.
 */
try {
  if (localStorage.getItem('theme') === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark')
    // the browser's own bar too: the dark ground (--color-white under data-theme="dark" in src/styles.css)
    var bar = document.querySelector('meta[name="theme-color"]')
    if (bar) bar.setAttribute('content', '#06070c')
  }
} catch {
  /* storage is blocked: the page stays light */
}
