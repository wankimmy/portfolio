/// <reference types="vite/client" />

/** true when public/images/fallback/wizard-cutout.webp exists at build time (vite.config.ts) */
declare const __HERO_FALLBACK__: boolean
/** the year the site was built, for the footer (stable between server render and hydration) */
declare const __BUILD_YEAR__: number

interface ImportMetaEnv {
  readonly VITE_OLLAMA_MODEL?: string
}
