// Opt-in ad / tracker blocking, uBlock-Origin-style. The real uBO extension does
// not run in Electron, so we use @ghostery/adblocker-electron with the same
// filter lists (EasyList + uBO's): it blocks network requests and injects the
// cosmetic (element-hiding) filters. The engine is built the first time blocking
// is switched on — the lists are fetched once, then cached on disk.
//
// @ghostery/adblocker-electron is imported *lazily* (dynamic import below): at
// module load it resolves the path of its companion preload package, which is
// only present in the packaged app when enabling is actually attempted. Keeping
// the import out of the startup path means a user who never turns blocking on
// pays nothing — and never risks a launch-time crash if the package is missing.
import { app, session as electronSession } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { ElectronBlocker } from '@ghostery/adblocker-electron'

let engine: Promise<ElectronBlocker> | null = null
/** The blocker currently blocking on `hooked`, or null while blocking is off. */
let active: ElectronBlocker | null = null
/** Extra response-header work Reframe does on top of blocking. */
let rewrite: HeaderRewrite | null = null
/** The session our onHeadersReceived listener is installed on. */
let hooked: Electron.Session | null = null

/** Rewrites a response's headers in place; returns true if it changed any. */
type HeaderRewrite = (url: string, headers: Record<string, string | string[]>) => boolean

/**
 * Reframe's single onHeadersReceived listener.
 *
 * Electron allows only ONE listener per event per session. The blocker installs
 * its own on enable (replacing whatever was there) and calls
 * `onHeadersReceived(null)` on disable, which clears every listener — so a
 * second owner would be switched off by the first adblock toggle and never come
 * back. Reframe therefore owns the slot and calls the blocker from inside it.
 * Re-run after every enable/disable.
 */
function installHeaderHook(target: Electron.Session): void {
  hooked = target
  const blocker = active
  target.webRequest.onHeadersReceived((details, cb) => {
    const finish = (res: Electron.HeadersReceivedResponse): void => {
      const headers = res.responseHeaders ?? details.responseHeaders
      if (!rewrite || !headers || !rewrite(details.url, headers)) return cb(res)
      cb({ ...res, responseHeaders: headers })
    }
    if (blocker) blocker.onHeadersReceived(details, finish)
    else finish({})
  })
}

/** Register the header rewriting Reframe does on top of blocking (the retro
 *  display effect's CSP relax). Call once at startup. */
export function setHeaderRewrite(
  fn: HeaderRewrite,
  target = electronSession.defaultSession
): void {
  rewrite = fn
  installHeaderHook(target)
}

function getEngine(): Promise<ElectronBlocker> {
  engine ??= (async () => {
    const { ElectronBlocker } = await import('@ghostery/adblocker-electron')
    return ElectronBlocker.fromPrebuiltAdsAndTracking((url: string) => fetch(url), {
      path: join(app.getPath('userData'), 'adblock-engine.bin'),
      read: readFile,
      write: writeFile
    })
  })()
  return engine
}

/**
 * Enable or disable blocking on a session (defaults to the one the page views
 * use). Building the engine — and fetching the lists — only happens on the first
 * enable, so a user who never turns it on pays nothing. Any failure to load the
 * engine degrades gracefully to "no blocking" rather than crashing the app.
 */
export async function applyAdblock(
  enabled: boolean,
  target = electronSession.defaultSession
): Promise<void> {
  try {
    if (!enabled) {
      if (engine) {
        const blocker = await engine
        if (blocker.isBlockingEnabled(target)) blocker.disableBlockingInSession(target)
      }
      active = null
      return
    }
    const blocker = await getEngine()
    if (!blocker.isBlockingEnabled(target)) blocker.enableBlockingInSession(target)
    active = blocker
  } catch (err) {
    console.warn('[adblock] blocking unavailable — continuing without it:', err)
    engine = null // allow a later retry after a transient failure
    active = null
  } finally {
    // Enabling takes the session's single onHeadersReceived slot and disabling
    // clears it, so put ours back either way.
    if (hooked === target) installHeaderHook(target)
  }
}
