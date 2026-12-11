#!/usr/bin/env node
/**
 * Generates public/og-image.png — the default social card.
 *
 * Every page that does not supply its own image falls back to this file, so a
 * missing or stale copy shows up as a blank card on WhatsApp, LinkedIn and X.
 * Keeping it generated rather than hand-drawn means the brand colour and the
 * wording live in one place and can be re-rendered when either changes.
 *
 *   node scripts/generate-og-image.mjs
 */
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'og-image.png')

// Sampled from public/logo-blue.png so the card and the mark agree.
const BRAND = '#1E193D'
const BRAND_LIGHT = '#2C2557'
const INK = '#FFFFFF'
const MUTED = '#B8B3D1'
const ACCENT = '#C9A227'

const WIDTH = 1200
const HEIGHT = 630

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${BRAND}"/>
      <stop offset="100%" stop-color="${BRAND_LIGHT}"/>
    </linearGradient>
  </defs>

  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <rect x="0" y="0" width="${WIDTH}" height="8" fill="${ACCENT}"/>

  <text x="96" y="286" font-family="Georgia, 'Times New Roman', serif" font-size="132" letter-spacing="6" fill="${INK}">LAWYARD</text>
  <line x1="98" y1="336" x2="258" y2="336" stroke="${ACCENT}" stroke-width="5"/>
  <text x="96" y="412" font-family="Helvetica, Arial, sans-serif" font-size="40" fill="${MUTED}">Legal news, opinion and analysis</text>
  <text x="96" y="470" font-family="Helvetica, Arial, sans-serif" font-size="40" fill="${MUTED}">from Nigeria and beyond</text>

  <text x="96" y="560" font-family="Helvetica, Arial, sans-serif" font-size="30" letter-spacing="3" fill="${ACCENT}">LAWYARD.ORG</text>
</svg>`

const buffer = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer()
await sharp(buffer).toFile(out)

const meta = await sharp(out).metadata()
console.log(`wrote ${out} — ${meta.width}x${meta.height}, ${(buffer.length / 1024).toFixed(1)} KB`)
