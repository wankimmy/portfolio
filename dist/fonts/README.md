# Fonts

Self-hosted WOFF2, Latin subset. All three are under the SIL Open Font License 1.1 (OFL-1.1), which allows
bundling and self-hosting. The files come unchanged from the Fontsource packages (version 5.3.1 of each), fetched
with `npm pack`; no font package is a dependency of this project.

| File | Family | Use | Source package | Copyright |
|---|---|---|---|---|
| `young-serif-latin-400-normal.woff2` | Young Serif 400 | display: headings, stickers | `@fontsource/young-serif` | 2023 The Young Serif Project Authors (https://github.com/noirblancrouge/YoungSerif) |
| `geist-latin-wght-normal.woff2` | Geist (variable; the site uses 400 to 600) | body | `@fontsource-variable/geist` | 2024 The Geist Project Authors (https://github.com/vercel/geist-font) |
| `geist-mono-latin-wght-normal.woff2` | Geist Mono (variable; the site uses 400 and 500) | labels | `@fontsource-variable/geist-mono` | 2024 The Geist Project Authors (https://github.com/vercel/geist-font) |

The licence text of each, as shipped in its package, is beside the fonts: `OFL-young-serif.txt`, `OFL-geist.txt`,
`OFL-geist-mono.txt`.

`index.html` preloads Young Serif and Geist (the first screen needs both). Geist Mono loads when its first label
renders. The `@font-face` rules and the metric-matched fallbacks are in `src/styles.css`.
