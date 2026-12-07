import { describe, expect, it, vi } from 'vitest'

// The page preload is not a pure module: it reads the display mode at import and
// listens for wheel events. Stub the two surfaces it touches, then drive
// applyDisplay directly.
const inserted: string[] = []
const removed: string[] = []
vi.mock('electron', () => ({
  webFrame: {
    insertCSS: (css: string) => {
      inserted.push(css)
      return 'key' + inserted.length
    },
    removeInsertedCSS: (key: string) => {
      removed.push(key)
    }
  },
  ipcRenderer: { sendSync: () => null, on: () => {}, send: () => {} }
}))
;(globalThis as { window?: unknown }).window = { addEventListener: () => {} }
;(globalThis as { document?: unknown }).document = { addEventListener: () => {} }

const { applyDisplay } = await import('./page')

describe('applyDisplay', () => {
  it('replaces only the layer whose CSS changed', () => {
    applyDisplay({ depth: '8bit', typo: 'light', scrollbar: 'w95' })
    expect(inserted).toHaveLength(3) // colour filter, typography, scrollbars
    expect(removed).toHaveLength(0)

    // Same mode again: nothing is touched.
    applyDisplay({ depth: '8bit', typo: 'light', scrollbar: 'w95' })
    expect(inserted).toHaveLength(3)
    expect(removed).toHaveLength(0)

    // A scrollbar-only change must leave the filter and the typography alone.
    applyDisplay({ depth: '8bit', typo: 'light', scrollbar: 'xp' })
    expect(inserted).toHaveLength(4)
    expect(removed).toEqual(['key3'])
    expect(inserted[3]).toContain('scrollbar')
  })

  it('drops a layer that is switched off', () => {
    applyDisplay({ depth: 'off', typo: 'full' })
    inserted.length = 0
    removed.length = 0
    applyDisplay({ depth: 'off' })
    expect(inserted).toHaveLength(0)
    expect(removed).toHaveLength(1) // the typography layer, nothing else
  })
})
