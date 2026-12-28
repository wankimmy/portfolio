/** The link preview: one versioned image URL for Open Graph and Twitter, and a file of the declared size. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { headFor } from '../src/seo/head.ts'

/** Width and height from the first start-of-frame marker of a JPEG. */
function jpegSize(file: Buffer): { width: number; height: number } {
  let at = 2
  while (at < file.length) {
    const marker = file[at + 1]!
    // SOF0-SOF15, except DHT (C4), JPG (C8) and DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: file.readUInt16BE(at + 5), width: file.readUInt16BE(at + 7) }
    }
    at += 2 + file.readUInt16BE(at + 2)
  }
  throw new Error('no JPEG frame header')
}

describe('share image', () => {
  it('uses one versioned URL for og:image and twitter:image', () => {
    const head = headFor({ kind: 'home' })
    const og = /property="og:image" content="([^"]+)"/.exec(head)?.[1]
    const twitter = /name="twitter:image" content="([^"]+)"/.exec(head)?.[1]
    expect(og).toMatch(/\/images\/og-cover\.jpg\?v=\d+$/)
    expect(twitter).toBe(og)
  })

  it('is a 1200x630 JPEG', () => {
    const file = readFileSync(new URL('../public/images/og-cover.jpg', import.meta.url))
    expect(jpegSize(file)).toEqual({ width: 1200, height: 630 })
  })
})
