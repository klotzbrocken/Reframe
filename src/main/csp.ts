/*
 * Content-Security-Policy rewriting for the retro display effect. Its own file
 * because this is the one place Reframe weakens a site's own security rules,
 * and index.ts cannot be imported by a test (it talks to Electron).
 */

/** Add `data:` to a single CSP directive value's source list (idempotent). */
export function withDataSource(value: string): string {
  if (/\bdata:/.test(value)) return value
  // `'none'` must stand alone — replace it rather than appending.
  if (/^'none'$/i.test(value.trim())) return 'data:'
  return value.trim() + ' data:'
}

/**
 * While the retro display effect is on, the page's ordered-dither tile is a
 * `data:` image referenced by the injected filter. Strict sites (e.g. Gmail)
 * set `img-src` without `data:`, which would blank the tile and wash out the
 * effect. This relaxes ONLY `img-src` to also allow `data:` images, and ONLY
 * while the effect is active — nothing else about the site's CSP changes.
 */
export function relaxImgDataCsp(csp: string): string {
  const dirs = csp.split(';').map((d) => d.trim()).filter(Boolean)
  let hasImg = false
  let defaultVal: string | null = null
  for (let i = 0; i < dirs.length; i++) {
    const m = /^([a-zA-Z-]+)\s*(.*)$/.exec(dirs[i])
    if (!m) continue
    const name = m[1].toLowerCase()
    if (name === 'img-src') {
      hasImg = true
      dirs[i] = 'img-src ' + withDataSource(m[2])
    } else if (name === 'default-src') {
      defaultVal = m[2]
    }
  }
  // No img-src but a default-src fallback governs images — add an explicit one.
  if (!hasImg && defaultVal != null) dirs.push('img-src ' + withDataSource(defaultVal))
  return dirs.join('; ')
}
