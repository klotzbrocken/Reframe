import { describe, expect, it } from 'vitest'
import { captionDecision } from './types'

describe('captionDecision', () => {
  it('gives a plain Windows theme the picked style, and glass only for Vista', () => {
    expect(captionDecision('ie5', {}, 'win98')).toEqual({
      style: 'win98',
      ownChrome: false,
      glass: false,
      clearBacking: false
    })
    expect(captionDecision('ie5', {}, 'vista')).toMatchObject({
      style: 'vista',
      glass: true,
      clearBacking: true
    })
  })

  it('leaves a theme with its own caption opaque, whatever is picked', () => {
    // Chrome 1 draws its own blue caption: no glass, no see-through window.
    const chrome1 = captionDecision('chrome1', { ownCaption: true }, 'vista')
    expect(chrome1).toEqual({
      style: 'vista',
      ownChrome: true,
      glass: false,
      clearBacking: false
    })
    // Camino is in the Mac set, so it owns its caption without saying so.
    expect(captionDecision('camino', {}, 'vista').glass).toBe(false)
  })

  it('honours clearBacking on its own', () => {
    // NetPositive's tab leaves part of the top row outside the window; that is
    // not glass, and it does not depend on the picked style.
    expect(captionDecision('netpositive', { clearBacking: true }, 'win98')).toMatchObject({
      glass: false,
      clearBacking: true
    })
  })

  it("pins a theme's own captionStyle over the setting", () => {
    expect(captionDecision('ie8', { captionStyle: 'vista' }, 'win98')).toMatchObject({
      style: 'vista',
      glass: true
    })
  })

  it('falls back to win98 when nothing is picked', () => {
    expect(captionDecision('ie5', undefined, undefined).style).toBe('win98')
  })
})
