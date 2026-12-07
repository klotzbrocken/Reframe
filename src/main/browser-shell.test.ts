// Two pure rules out of the engine. browser-shell talks to Electron at import
// time, which the test does not have, so the module is stubbed.
import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => ({
  BaseWindow: class {},
  WebContentsView: class {},
  session: { defaultSession: {} },
  shell: {},
  app: { getPath: () => '/tmp' },
  nativeTheme: { on: () => {} },
  screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 0, height: 0 } }) }
}))

const { isAuthHost, snapshotFromUrl } = await import('./browser-shell')

// Which hosts get the high-entropy client hints (exact OS version, CPU) is a
// privacy decision, so the host test is worth having on its own.
describe('isAuthHost', () => {
  it('matches the sign-in providers, subdomains included', () => {
    expect(isAuthHost('https://accounts.google.com/signin')).toBe(true)
    expect(isAuthHost('https://login.microsoftonline.com/common/oauth2')).toBe(true)
    expect(isAuthHost('https://gist.github.com/x')).toBe(true)
  })

  it('does not match an ordinary site', () => {
    expect(isAuthHost('https://news.ycombinator.com/')).toBe(false)
    expect(isAuthHost('https://example.com/accounts.google.com')).toBe(false)
  })

  it('does not match a look-alike host that merely ends in the name', () => {
    expect(isAuthHost('https://accounts.google.com.evil.test/')).toBe(false)
    expect(isAuthHost('https://notgithub.com/')).toBe(false)
  })

  it('treats a URL it cannot parse as not an auth host', () => {
    expect(isAuthHost('about:blank')).toBe(false)
    expect(isAuthHost('')).toBe(false)
  })
})

// The share compares "today" with a capture from a chosen year. If this rule
// slips, it silently compares the wrong year and nothing fails.
describe('snapshotFromUrl', () => {
  const SNAP = 'https://web.archive.org/web/20010917011416if_/http://www.amazon.com/'
  const ORIG = 'http://www.amazon.com/'

  it('rebuilds the capture banner-free when the year is the one asked for', () => {
    expect(snapshotFromUrl(SNAP, ORIG, 2001)).toEqual({
      url: 'https://web.archive.org/web/20010917011416if_/http://www.amazon.com/',
      year: '2001'
    })
  })

  it('accepts one year either side', () => {
    expect(snapshotFromUrl(SNAP, ORIG, 2000)?.year).toBe('2001')
    expect(snapshotFromUrl(SNAP, ORIG, 2002)?.year).toBe('2001')
  })

  it('refuses a capture further away, so the asked-for year is not ignored', () => {
    expect(snapshotFromUrl(SNAP, ORIG, 2003)).toBeNull()
    expect(snapshotFromUrl(SNAP, ORIG, 2015)).toBeNull()
  })

  it('strips an existing banner modifier instead of stacking one', () => {
    const withBanner = 'https://web.archive.org/web/20010917011416/http://www.amazon.com/'
    expect(snapshotFromUrl(withBanner, ORIG, 2001)?.url).toBe(
      'https://web.archive.org/web/20010917011416if_/http://www.amazon.com/'
    )
  })

  it('returns null for a URL that is not a capture at all', () => {
    expect(snapshotFromUrl(ORIG, ORIG, 2001)).toBeNull()
    expect(snapshotFromUrl('', ORIG, 2001)).toBeNull()
  })
})
