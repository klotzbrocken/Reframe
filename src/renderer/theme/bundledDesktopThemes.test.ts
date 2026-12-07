import { readFileSync, existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { groupForTheme, type ThemeSummary } from './types'
import { sanitizeManifest } from './validate'

const themes = new URL('../public/themes/', import.meta.url)
const catalog: ThemeSummary[] = JSON.parse(readFileSync(new URL('index.json', themes), 'utf8'))

describe('bundled desktop themes', () => {
  it.each([
    ['chrome1', 'win', 'caption'],
    ['konqueror20', 'unix', undefined],
    ['opera92', 'win', 'aboveNavigation']
  ] as const)('%s has a matching picker entry, layout and local assets', (id, group, position) => {
    const folder = new URL(id + '/', themes)
    const raw = JSON.parse(readFileSync(new URL('manifest.json', folder), 'utf8'))
    const manifest = sanitizeManifest(raw, id)
    const entries = catalog.filter((theme) => theme.id === id)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ name: manifest.name, era: manifest.era, group: raw.group })
    expect(groupForTheme(entries[0])).toBe(group)
    expect(manifest.layout?.tabsPosition).toBe(position)
    expect(manifest.layout?.ownCaption).toBe(true)
    const css = readFileSync(new URL('theme.css', folder), 'utf8')
    for (const [, path] of css.matchAll(/url\("([^"]+)"\)/g)) {
      expect(existsSync(new URL(path, folder)), path).toBe(true)
    }
    for (const action of manifest.toolbar ?? []) {
      if (action !== '|') expect(css).toContain('assets/' + action + '.svg')
    }
    if (manifest.layout?.newTabPage) {
      expect(existsSync(new URL('newtab.html', folder))).toBe(true)
    }
    expect(existsSync(new URL('../../about/' + id + '.html', folder))).toBe(true)
  })
})
