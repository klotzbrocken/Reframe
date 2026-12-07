import { describe, expect, it } from 'vitest'
import { BROWSER_TOOLBARS, toolbarsFor } from './browserToolbars'

const ids = (themeId: string, enabled?: string[]): string[] =>
  toolbarsFor(themeId, enabled).map((t) => t.id)

describe('toolbarsFor', () => {
  it('shows nothing until the user opts in', () => {
    expect(ids('ie6')).toEqual([])
    expect(ids('ie6', [])).toEqual([])
  })

  it('shows an enabled toolbar on a browser that could run it', () => {
    expect(ids('ie6', ['yahoo', 'ebay'])).toEqual(['yahoo', 'ebay'])
    expect(ids('firefox', ['yahoo', 'ebay'])).toEqual(['yahoo', 'ebay'])
  })

  it('hides it on browsers that never had it', () => {
    // Mac, pre-toolbar and non-IE/Firefox lineages.
    for (const theme of ['safari', 'ie4mac', 'netscape4mac', 'mosaic', 'opera', 'aol40']) {
      expect(ids(theme, ['yahoo', 'ebay'])).toEqual([])
    }
  })

  it('respects each toolbar s own start date', () => {
    // Yahoo! Companion predates IE 5; the eBay Toolbar needed IE 5.5+.
    expect(ids('ie5', ['yahoo', 'ebay'])).toEqual(['yahoo'])
  })

  it('every button has either a target or a menu', () => {
    for (const t of BROWSER_TOOLBARS) {
      for (const b of t.buttons) expect(Boolean(b.url || b.menu)).toBe(true)
    }
  })
})
