import {
  app,
  BaseWindow,
  WebContentsView,
  WebContents,
  Menu,
  dialog,
  clipboard,
  nativeImage,
  screen,
  shell as electronShell
} from 'electron'
import * as electronModule from 'electron'
import { join } from 'path'
import { writeFile } from 'fs/promises'
import { pathToFileURL } from 'url'
import type {
  ContentInsets,
  CrtMode,
  HeldPage,
  MenuCommand,
  ScrapCapture,
  ShellEvent,
  TabState
} from '../shared/types'
import { normalizeInput, isAllowedExternal } from '../shared/url'
import { pageUrl } from './page-url'
import { applyAdblock } from './adblock'

/** SSO / OAuth provider hosts. Their window.open popups must stay real popups
 *  (with an intact window.opener) instead of being rerouted to a tab, and they
 *  are the only hosts that get the high-entropy client hints (see index.ts). */
const AUTH_HOSTS =
  /(^|\.)(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com|login\.live\.com|github\.com|www\.facebook\.com|login\.yahoo\.com|www\.linkedin\.com|www\.dropbox\.com|slack\.com)$/i
export function isAuthHost(u: string): boolean {
  try {
    return AUTH_HOSTS.test(new URL(u).hostname)
  } catch {
    return false
  }
}

// Real Chrome exposes window.chrome.{app,csi,loadTimes}; an embedded Chromium
// leaves window.chrome an empty object. Google's sign-in bot-check reads exactly
// those, so with the honest empty object it rejects the login as an "insecure /
// embedded browser" — even with a spotless Chrome user-agent and client hints
// (verified: adding this shim is what turns Google's "browser may not be secure"
// page into the normal sign-in flow). Injected into every document at start.
const CHROME_SHIM = `(() => { try {
  if (!window.chrome) window.chrome = {};
  if (!window.chrome.app) window.chrome.app = { isInstalled: false,
    InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
    RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' },
    getDetails: function getDetails() { return null; },
    getIsInstalled: function getIsInstalled() { return false; },
    runningState: function runningState() { return 'cannot_run'; } };
  if (!window.chrome.csi) window.chrome.csi = function csi() {
    return { onloadT: Date.now(), startE: Date.now(), pageT: performance.now(), tran: 15 }; };
  if (!window.chrome.loadTimes) window.chrome.loadTimes = function loadTimes() {
    var t = performance.timing || {}; var s = function (x) { return (x || Date.now()) / 1000; };
    return { requestTime: s(t.navigationStart), startLoadTime: s(t.navigationStart),
      commitLoadTime: s(t.responseStart), finishDocumentLoadTime: s(t.domContentLoadedEventEnd),
      finishLoadTime: s(t.loadEventEnd), firstPaintTime: s(t.responseStart), firstPaintAfterLoadTime: 0,
      navigationType: 'Other', wasFetchedViaSpdy: true, wasNpnNegotiated: true,
      npnNegotiatedProtocol: 'h2', wasAlternateProtocolAvailable: false, connectionInfo: 'h2' }; };
} catch (e) {} })();`

/** Timestamp out of a Wayback URL — `/web/20010917011416if_/http://…`. */
const WB_TS_RE = /\/web\/(\d{4,14})(?:[a-z]{2}_)?\//i

/**
 * The capture a tab is already displaying, rebuilt banner-free (`if_`), but
 * only when it is within a year of the one being asked for — otherwise the
 * request (e.g. "compare with 2015 instead") would be silently ignored in
 * favour of whatever happens to be on screen.
 */
export function snapshotFromUrl(
  current: string,
  originalUrl: string,
  year: number
): { url: string; year: string } | null {
  const ts = current.match(WB_TS_RE)?.[1]
  if (!ts) return null
  const snapYear = ts.slice(0, 4)
  if (Math.abs(Number(snapYear) - year) > 1) return null
  return { url: `https://web.archive.org/web/${ts}if_/${originalUrl}`, year: snapYear }
}

/** Cache of Archive-Timeline month lookups, keyed "url|year" (10 min TTL). */
const timelineCache = new Map<string, { at: number; months: number[] }>()
/** Hard cap on cached timeline entries — oldest is evicted when full so the map
 *  can't grow without bound over a long session. */
const TIMELINE_CACHE_MAX = 200

/** Runs in a page: resolves once every <img> has loaded (or after 6s). */
const WAIT_IMAGES_JS = `new Promise((resolve) => {
  try {
    const imgs = Array.prototype.slice.call(document.images || []);
    let pending = imgs.filter((i) => !i.complete).length;
    const done = () => resolve(true);
    if (pending === 0) { setTimeout(done, 50); return; }
    const tick = () => { if (--pending <= 0) done(); };
    imgs.forEach((i) => {
      if (!i.complete) {
        i.addEventListener('load', tick, { once: true });
        i.addEventListener('error', tick, { once: true });
      }
    });
    setTimeout(done, 6000);
  } catch (e) { resolve(true); }
})`

/** How long the off-screen share capture may spend loading before we stop it and
 *  shoot whatever has painted. Archive pages can hang for minutes. */
const CAPTURE_DEADLINE_MS = 15_000

interface Tab {
  id: number
  view: WebContentsView
  favicon: string | null
  sleepPending?: boolean
  /** Key of the injected "hide images" stylesheet, when images are off. */
  imagesOffKey?: string
}

const DEFAULT_INSETS: ContentInsets = { top: 78, right: 0, bottom: 26, left: 0 }

/**
 * "Time Warp Modem" — period connection speeds. Throughput is in bytes/sec
 * (CDP units); latency in ms. `full` clears emulation (today's broadband).
 * Real-world-ish: a modem only delivered ~80-90% of its rated line speed.
 */
const SPEEDS: Record<string, { down: number; up: number; latency: number }> = {
  full: { down: -1, up: -1, latency: 0 },
  cable: { down: 187500, up: 48000, latency: 25 }, // ~1.5 Mbit/s cable
  dsl: { down: 32000, up: 12000, latency: 50 }, // ~256 kbit/s ADSL
  isdn: { down: 8000, up: 8000, latency: 80 }, // 64 kbit/s ISDN
  '56k': { down: 7000, up: 4200, latency: 180 }, // 56k down / 33.6k up
  '28.8k': { down: 3500, up: 3500, latency: 320 }
}

/**
 * Owns the real browser engine (Electron WebContentsViews) and presents a
 * small, engine-neutral surface to the chrome UI. The UI never touches Electron
 * directly — this class is the only thing that does. That is what keeps a future
 * Chromium-fork swap cheap: re-implement this file, keep UI + themes untouched.
 */
export class BrowserShell {
  private tabs = new Map<number, Tab>()
  private downloads = new WeakMap<WebContents, number>()
  private sleeping = new Map<number, {
    state: TabState
    entries: Electron.NavigationEntry[]
    index: number
    zoom: number
  }>()
  private order: number[] = []
  private activeId: number | null = null
  private nextId = 1
  private insets: ContentInsets = { ...DEFAULT_INSETS }
  private chromeOnTop = false
  private speed = 'full'
  /**
   * Optional retro display effect applied to page content (not the chrome):
   * reduced colour depth + optional ordered dither. `off` = today's true colour.
   * The page preload (page.cjs) reads this at document-start and applies it via
   * webFrame.insertCSS (before first paint, and immune to the page's CSP).
   */
  // Global default display mode + optional per-origin overrides. A tab resolves
  // to its origin's override (depth/typo) falling back to the global default;
  // dither is always the global setting.
  private globalDisplay: { depth: string; dither: boolean; typo: string } = {
    depth: 'off',
    dither: true,
    typo: 'off'
  }
  private displayBySite: Record<string, { depth?: string; typo?: string }> = {}
  // The active theme's period scrollbar look (sys7 | sys7mono | aqua10 | xp),
  // or '' for the browser default. Set by the renderer on every theme switch and
  // pushed into every page preload with the display mode.
  private scrollbarStyle = ''
  // Global "CRT screen effect" toggle (Settings). Pushed into every page preload
  // with the display mode; the chrome renderer draws its own matching overlay.
  private crtMode: CrtMode = false

  constructor(
    private win: BaseWindow,
    private chromeView: WebContentsView
  ) {}

  // --- engine -> UI events -------------------------------------------------

  private emit(event: ShellEvent): void {
    const wc = this.chromeView.webContents
    if (!wc.isDestroyed()) wc.send('shell-event', event)
  }

  private stateOf(tab: Tab): TabState {
    const wc = tab.view.webContents
    const nav = wc.navigationHistory
    return {
      id: tab.id,
      url: wc.getURL(),
      title: wc.getTitle() || 'Untitled',
      isLoading: wc.isLoadingMainFrame(),
      canGoBack: nav ? nav.canGoBack() : wc.canGoBack(),
      canGoForward: nav ? nav.canGoForward() : wc.canGoForward(),
      favicon: tab.favicon
    }
  }

  // --- window controls -----------------------------------------------------

  private trackDownload = (_event: Electron.Event, item: Electron.DownloadItem, wc: WebContents): void => {
    if (!wc) return
    this.downloads.set(wc, (this.downloads.get(wc) ?? 0) + 1)
    item.once('done', () => this.downloads.set(wc, (this.downloads.get(wc) ?? 1) - 1))
  }

  wireWindow(): void {
    this.chromeView.webContents.session.on('will-download', this.trackDownload)
    const send = (): void =>
      this.emit({ type: 'window-maximize', maximized: this.win.isMaximized() })
    this.win.on('maximize', send)
    this.win.on('unmaximize', send)
    // Focus is reported from the WINDOW, not from the chrome's DOM: clicking
    // into the page content moves DOM focus out of the chrome view while the
    // window stays active, and the caption has to keep saying so.
    this.win.on('focus', () => this.emit({ type: 'window-focus', focused: true }))
    this.win.on('blur', () => {
      // Also the backstop for a drag whose mouseup never reaches the chrome (the
      // pointer ends up over another app, a native menu opens): no focus, no drag.
      this.endWindowDrag()
      this.emit({ type: 'window-focus', focused: false })
    })
  }

  minimizeWindow(): void {
    this.win.minimize()
  }

  /** Name the window what its caption says, so the OS window menu, the app
   *  switcher and the screen reader agree with what is on screen. The caption
   *  is the renderer's to compose (it carries the theme's own rule — AOL is
   *  always "America Online"), so it hands the finished string over.
   *  Clamped: a page title can be a whole paragraph, and a native title that
   *  long is useless in a menu. */
  setWindowTitle(title: string): void {
    const t = title.replace(/\s+/g, ' ').trim().slice(0, 120)
    if (!this.win.isDestroyed()) this.win.setTitle(t || 'Reframe')
  }

  toggleMaximizeWindow(): void {
    if (this.win.isMaximized()) this.win.unmaximize()
    else this.win.maximize()
  }

  /**
   * Drag the window by its title bar, on macOS.
   *
   * `-webkit-app-region: drag` is declared on the caption and measures
   * correctly in the DOM, but the chrome lives in a WebContentsView inside a
   * BaseWindow, and a draggable region declared in a child view does not reach
   * the window on macOS — only the few exposed pixels of window background at
   * the very edge moved it, and AppKit logged "Window move completed without
   * beginning" for every attempt.
   *
   * So the move happens here instead: remember where the cursor and the window
   * were when the press started, then follow the cursor until the renderer says
   * the button came up. The cursor is polled rather than driven by mousemove,
   * because the pointer leaves the view during a fast drag and the events stop
   * arriving. Windows and Linux are left alone — the CSS region works there.
   *
   * Polling does not mean asking the OS to move the window 60 times a second:
   * a press is not a drag until the cursor has really left its starting point,
   * and a position the window already has is not set again. Holding the title
   * bar still now costs no setPosition call at all (it cost 58 a second).
   */
  private dragTimer: NodeJS.Timeout | null = null
  /** How far the cursor must travel before a press counts as a drag, in points
   *  — the same three RetroMac's title bars use. */
  private static DRAG_SLOP = 3

  startWindowDrag(): void {
    if (process.platform !== 'darwin') return
    this.endWindowDrag()
    if (this.win.isDestroyed() || this.win.isMaximized() || this.win.isFullScreen()) return
    const from = screen.getCursorScreenPoint()
    const [wx, wy] = this.win.getPosition()
    let [lastX, lastY] = [wx, wy]
    let dragging = false
    this.dragTimer = setInterval(() => {
      if (this.win.isDestroyed()) return this.endWindowDrag()
      const p = screen.getCursorScreenPoint()
      const dx = p.x - from.x
      const dy = p.y - from.y
      if (!dragging) {
        const slop = BrowserShell.DRAG_SLOP
        if (Math.abs(dx) < slop && Math.abs(dy) < slop) return
        dragging = true
      }
      const x = wx + dx
      const y = wy + dy
      if (x === lastX && y === lastY) return
      lastX = x
      lastY = y
      this.win.setPosition(x, y)
    }, 16)
  }

  endWindowDrag(): void {
    if (this.dragTimer) {
      clearInterval(this.dragTimer)
      this.dragTimer = null
    }
  }

  closeWindow(): void {
    this.win.close()
  }

  isWindowMaximized(): boolean {
    return this.win.isMaximized()
  }

  /** WebContents id of the chrome UI — the ONLY sender allowed on IPC channels
   *  (page tabs have no preload, so this is a defence-in-depth check). */
  chromeWebContentsId(): number | null {
    const wc = this.chromeView.webContents
    return wc.isDestroyed() ? null : wc.id
  }

  // --- layout --------------------------------------------------------------

  tabCount(): number {
    return this.order.length
  }

  setInsets(insets: ContentInsets): void {
    this.insets = insets
    this.layoutActiveTab()
  }

  layoutActiveTab(): void {
    if (this.activeId == null) return
    const tab = this.tabs.get(this.activeId)
    if (!tab) return
    const [w, h] = this.win.getContentSize()
    const { top, right, bottom, left } = this.insets
    // When maximized, keep the view 1px inside the right/bottom window edge: a
    // WebContentsView flush with the screen edge can't receive clicks in that
    // final column on macOS, which made the page scrollbar dead at the edge.
    const edge = this.win.isMaximized() ? 1 : 0
    tab.view.setBounds({
      x: Math.round(left),
      y: Math.round(top),
      width: Math.max(0, Math.round(w - left - right - edge)),
      height: Math.max(0, Math.round(h - top - bottom - edge))
    })
  }

  // --- tab lifecycle -------------------------------------------------------

  createTab(url = 'about:blank'): number {
    const id = this.nextId++
    const tab = this.createLiveTab(id)
    this.order.push(id)
    this.emit({ type: 'tab-created', tab: this.stateOf(tab) })
    this.activateTab(id)

    // Always commit a document — a real URL, or about:blank for a blank new tab.
    // Without this the view stays empty, and on the born-transparent window (Vista
    // glass) an empty view has nothing to paint, so the content area shows straight
    // through to the desktop. about:blank commits a white page over the opaque
    // white backing set above, keeping the new tab solid.
    const target = normalizeInput(url)
    tab.view.webContents.loadURL(target || 'about:blank').catch(() => {})
    return id
  }

  private createLiveTab(id: number): Tab {
    const view = new WebContentsView({
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        // Tiny sandboxed preload: only turns a 2-finger swipe into back/forward.
        // It exposes nothing to the page (no window.oldweb here). CommonJS (.cjs)
        // because sandboxed preloads can't be ESM.
        preload: join(__dirname, '../preload/page.cjs')
      }
    })
    // Opaque page backing: the main window is born transparent (for the Vista
    // Aero glass title bar), so a blank/loading tab with no painted content would
    // otherwise show the see-through window straight to the desktop. A white
    // backing keeps every tab's content area solid, like a real browser page.
    view.setBackgroundColor('#ffffff')
    const tab: Tab = { id, view, favicon: null }
    this.tabs.set(id, tab)
    this.win.contentView.addChildView(view)
    this.wire(tab)
    // Register the Chrome shim before the first navigation commits.
    void this.applySpeed(tab)

    return tab
  }

  private canSleep(tab: Tab): boolean {
    const wc = tab.view.webContents
    return !tab.sleepPending && !wc.isDestroyed() && !wc.isLoadingMainFrame() && !this.downloads.get(wc)
  }

  showTabMenu(id: number): void {
    const sleeping = this.sleeping.has(id)
    const tab = this.tabs.get(id)
    if (!tab && !sleeping) return
    Menu.buildFromTemplate([{
      label: sleeping ? 'Wake tab' : 'Put tab to sleep (reload on wake)',
      enabled: sleeping || (!!tab && this.canSleep(tab)),
      click: () => sleeping ? this.activateTab(id) : this.sleepTab(id)
    }]).popup()
  }

  private sleepTab(id: number): void {
    const tab = this.tabs.get(id)
    if (!tab || !this.canSleep(tab)) return
    const wc = tab.view.webContents
    const state = {
      ...this.stateOf(tab),
      sleeping: true,
      isLoading: false,
      canGoBack: false,
      canGoForward: false
    }
    const saved = {
      state,
      entries: wc.navigationHistory.getAllEntries(),
      index: wc.navigationHistory.getActiveIndex(),
      zoom: wc.getZoomFactor()
    }
    tab.sleepPending = true
    const finish = (): void => {
      if (this.tabs.get(id) !== tab) return
      this.tabs.delete(id)
      this.sleeping.set(id, saved)
      if (this.win.contentView.children.includes(tab.view)) this.win.contentView.removeChildView(tab.view)
      this.emit({ type: 'tab-updated', tab: state })
    }
    wc.once('destroyed', finish)
    wc.once('will-prevent-unload', (event) => {
      const choice = dialog.showMessageBoxSync({
        type: 'question', buttons: ['Keep tab open', 'Put tab to sleep'],
        defaultId: 0, cancelId: 0, message: 'This page asked to stay open.',
        detail: 'Putting it to sleep may discard unsaved changes.'
      })
      if (choice === 1) event.preventDefault()
      else {
        tab.sleepPending = false
        wc.removeListener('destroyed', finish)
      }
    })
    wc.close({ waitForBeforeUnload: true })
  }

  private wakeTab(id: number): Tab | undefined {
    const saved = this.sleeping.get(id)
    if (!saved) return this.tabs.get(id)
    const tab = this.createLiveTab(id)
    this.sleeping.delete(id)
    tab.favicon = saved.state.favicon
    const wc = tab.view.webContents
    wc.setZoomFactor(saved.zoom)
    // Electron 43 restores serialized page state and the back/forward index.
    // Older development runtimes can still reopen the saved URL.
    const history = wc.navigationHistory as Electron.NavigationHistory & {
      restore?: (options: { entries: Electron.NavigationEntry[]; index: number }) => Promise<void>
    }
    const load = typeof history.restore === 'function' && saved.entries.length
      ? history.restore({ entries: saved.entries, index: saved.index })
      : wc.loadURL(saved.state.url || 'about:blank')
    void load.catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ERR_ABORTED' && this.tabs.get(id) === tab && !wc.isDestroyed() && !wc.isLoading() && !wc.getURL()) {
        void wc.loadURL(saved.state.url || 'about:blank').catch(() => {})
      }
    })
    return tab
  }

  /** The window is closing: close every page's WebContents plus the chrome
   *  view's. BaseWindow does not release child WebContentsViews on its own, and
   *  the `tabs` map here (plus the module-level `shell` reference in index.ts)
   *  would pin them regardless. No events are emitted — the chrome that would
   *  receive them is going away in the same breath. */
  dispose(): void {
    this.endWindowDrag()
    if (!this.chromeView.webContents.isDestroyed()) {
      this.chromeView.webContents.session.removeListener('will-download', this.trackDownload)
    }
    this.sleeping.clear()
    const liveTabs = [...this.tabs.values()]
    this.tabs.clear()
    for (const tab of liveTabs) {
      try {
        tab.view.webContents.close()
      } catch {
        /* already gone */
      }
    }
    this.order = []
    this.activeId = null
    try {
      this.chromeView.webContents.close()
    } catch {
      /* already gone */
    }
  }

  closeTab(id: number): void {
    const tab = this.tabs.get(id)
    if (!this.sleeping.delete(id) && !tab) return
    if (tab) {
      this.tabs.delete(id)
      this.win.contentView.removeChildView(tab.view)
      try {
        tab.view.webContents.close()
      } catch {
        /* already gone */
      }
    }
    const idx = this.order.indexOf(id)
    this.order = this.order.filter((t) => t !== id)
    this.emit({ type: 'tab-closed', id })

    // Never leave the window without a tab. The chrome keeps the closed tab's
    // id, so the address bar would go on addressing a tab that no longer
    // exists and nothing would load — the browser would look frozen.
    if (this.order.length === 0) {
      this.activeId = null
      this.createTab()
      return
    }

    if (this.activeId === id) {
      this.activeId = null
      // The neighbour, as every real browser does: whichever tab slid into the
      // closed one's place, or the new last one when the closed tab was last.
      this.activateTab(this.order[idx] ?? this.order[this.order.length - 1])
    }
  }

  activateTab(id: number): void {
    const tab = this.wakeTab(id)
    if (!tab) return
    for (const [tid, t] of this.tabs) {
      const isActive = tid === id
      t.view.setVisible(isActive)
      // Mute background tabs so audio/video in a hidden tab doesn't keep burning
      // CPU and battery; the active tab plays normally.
      if (!t.view.webContents.isDestroyed()) t.view.webContents.setAudioMuted(!isActive)
    }
    // Raise the active view above the chrome view (chrome stays at index 0).
    this.win.contentView.addChildView(tab.view)
    // …unless the chrome is meant to float on top (open menu, dialog, splash):
    // keep it above the freshly-raised page.
    if (this.chromeOnTop) this.win.contentView.addChildView(this.chromeView)
    this.activeId = id
    this.layoutActiveTab()
    this.emit({ type: 'tab-activated', id })
    this.emit({ type: 'tab-updated', tab: this.stateOf(tab) })
  }

  // --- navigation ----------------------------------------------------------

  private navigationContents(id: number): WebContents | undefined {
    if (this.sleeping.has(id)) {
      if (this.activeId === id) this.activateTab(id)
      else {
        const tab = this.wakeTab(id)
        tab?.view.setVisible(false)
        tab?.view.webContents.setAudioMuted(true)
      }
    }
    return this.tabs.get(id)?.view.webContents
  }

  navigate(id: number, input: string): void {
    const target = normalizeInput(input)
    if (!target) return
    void this.navigationContents(id)?.loadURL(target).catch(() => {})
  }

  goBack(id: number): void {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc) return
    if (wc.navigationHistory) wc.navigationHistory.goBack()
    else wc.goBack()
  }

  goForward(id: number): void {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc) return
    if (wc.navigationHistory) wc.navigationHistory.goForward()
    else wc.goForward()
  }

  /** Load a theme's bundled "About <browser>" history page in the given tab. */
  openAbout(id: number, themeId: string): void {
    const safe = /^[a-z0-9-]+$/i.test(themeId) ? themeId : ''
    if (!safe) return
    const wc = this.navigationContents(id)
    if (!wc || wc.isDestroyed()) return
    void wc.loadURL(pageUrl(`about/${safe}.html`))
  }

  /** Load a bundled per-theme page (e.g. AOL's Channels directory) in a tab.
   *  Both ids are gated to plain slugs so the path can't escape the bundle. */
  openThemePage(id: number, themeId: string, page: string): void {
    const slug = /^[a-z0-9-]+$/i
    if (!slug.test(themeId) || !slug.test(page)) return
    const wc = this.navigationContents(id)
    if (!wc || wc.isDestroyed()) return
    void wc.loadURL(pageUrl(`themes/${themeId}/${page}.html`))
  }

  /** A 2-finger swipe came from a page view: navigate the owning tab's history.
   *  Matching by sender id keeps a page from steering any other tab. */
  swipeNavigate(senderWebContentsId: number, dir: 'back' | 'forward'): void {
    for (const tab of this.tabs.values()) {
      if (tab.view.webContents.id === senderWebContentsId) {
        if (dir === 'back') this.goBack(tab.id)
        else this.goForward(tab.id)
        return
      }
    }
  }

  /** Step the page zoom up/down (the themes' Font +/- buttons), clamped. */
  zoomStep(id: number, dir: number): void {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc || wc.isDestroyed()) return
    const next = Math.min(2.5, Math.max(0.5, wc.getZoomFactor() + (dir >= 0 ? 0.1 : -0.1)))
    wc.setZoomFactor(next)
  }

  reload(id: number): void {
    if (this.sleeping.has(id)) return this.activateTab(id)
    this.tabs.get(id)?.view.webContents.reload()
  }

  stop(id: number): void {
    this.tabs.get(id)?.view.webContents.stop()
  }

  /** Clipboard / selection commands targeting the page itself, so the themes'
   *  Edit menus and Cut/Copy/Paste toolbar buttons act on the live web page. */
  editCommand(id: number, cmd: 'cut' | 'copy' | 'paste' | 'selectAll'): void {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc || wc.isDestroyed()) return
    if (cmd === 'cut') wc.cut()
    else if (cmd === 'copy') wc.copy()
    else if (cmd === 'paste') wc.paste()
    else wc.selectAll()
  }


  print(id: number): void {
    const wc = this.tabs.get(id)?.view.webContents
    if (wc && !wc.isDestroyed()) wc.print()
  }

  /** "Today vs {year}" share: capture the live viewport (Today) plus a real
   *  Wayback Machine snapshot of the same page for {year}. Returns both as raw
   *  PNG bytes; the renderer composes the final image. */
  async shareSources(
    id: number,
    opts: {
      source: 'wayback'
      year: number
      /** Wayback month 1–12 (snapshot targeted mid-month); defaults to September. */
      month?: number
      originalUrl?: string
    }
  ): Promise<{
    today?: Uint8Array
    year?: Uint8Array
    snapYear?: string
    suggestYear?: string
    error?: string
  }> {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc || wc.isDestroyed()) return { error: 'No active page' }
    try {
      // "Today" must be the LIVE page. If the tab is currently showing an
      // archived snapshot (Time-Travel via the slider), capturePage() would grab
      // the OLD page — so load the live original off-screen for the Today shot.
      const onWayback = /(^|\/\/)web\.archive\.org\//i.test(wc.getURL())
      const todayPng =
        onWayback && opts.originalUrl
          ? await this.captureUrl(opts.originalUrl)
          : this.toCssPng(await wc.capturePage())

      if (!opts.originalUrl) return { error: 'No page URL' }
      // If the tab is ALREADY showing a capture, THAT capture is the one to
      // compare against: it provably exists, and it is the page the user is
      // actually looking at. Only ask the availability API when there is no
      // capture in hand — it answers with an empty archived_snapshots for
      // plenty of URLs that demonstrably have captures (http://www.amazon.com/
      // among them), which would claim "no snapshot" about a page visibly on
      // screen.
      const snap =
        (onWayback ? snapshotFromUrl(wc.getURL(), opts.originalUrl, opts.year) : null) ??
        (await this.findSnapshot(opts.originalUrl, opts.year, opts.month))
      if (!snap) {
        return { error: 'No archive snapshot found for this page.' }
      }
      // Respect the chosen year: the availability API returns the closest
      // snapshot across ALL time (1999 often resolves to 2015). Within ±1 year
      // use it; otherwise don't silently jump — hand the closest back so the
      // renderer can ASK the user to confirm it (one-click OK).
      if (Math.abs(Number(snap.year) - opts.year) > 1) {
        return { suggestYear: snap.year }
      }
      const yearPng = await this.captureUrl(snap.url)
      // Raw bytes, not a base64 data URL: base64 adds a third to everything that
      // follows it — the string here, the IPC copy, the string in the renderer.
      return { today: todayPng, year: yearPng, snapYear: snap.year }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Share failed' }
    }
  }

  /** Ask the Wayback availability API for the closest real snapshot to
   *  mid-{month} {year} (month defaults to September). */
  private async findSnapshot(
    url: string,
    year: number,
    month?: number
  ): Promise<{ url: string; year: string } | null> {
    try {
      const ts = `${year}${String(month ?? 9).padStart(2, '0')}15`
      const res = await fetch(
        `https://archive.org/wayback/available?url=${encodeURIComponent(url)}&timestamp=${ts}`
      )
      if (!res.ok) return null
      const j = (await res.json()) as {
        archived_snapshots?: { closest?: { available?: boolean; timestamp?: string } }
      }
      const c = j.archived_snapshots?.closest
      if (!c?.available || !c.timestamp) return null
      // banner-free `if_` snapshot at the exact resolved timestamp
      return { url: `https://web.archive.org/web/${c.timestamp}if_/${url}`, year: c.timestamp.slice(0, 4) }
    } catch {
      return null
    }
  }

  /**
   * Archive Timeline: which months of `year` actually have a Wayback snapshot of
   * `url`. Uses the Wayback calendar API (`calendarcaptures/2`) — fast and bounded
   * to a single year, unlike a CDX `collapse` query which scans every capture and
   * routinely times out. Each `items[i][0]` encodes the capture time within the
   * year as `MMDDhhmmss` (leading zero stripped), so the first two digits give the
   * month. Cached per url+year; failures / non-http return no months.
   */
  async waybackMonths(url: string, year: number): Promise<number[]> {
    if (!/^https?:\/\//i.test(url) || !Number.isInteger(year)) return []
    const key = `${url}|${year}`
    const hit = timelineCache.get(key)
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.months
    try {
      const api =
        'https://web.archive.org/__wb/calendarcaptures/2?date=' +
        year +
        '&url=' +
        encodeURIComponent(url)
      const res = await fetch(api, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'Mozilla/5.0 (Reframe)' }
      })
      if (!res.ok) return []
      const j = (await res.json()) as { items?: Array<[number, ...unknown[]]> }
      const counts = new Array(12).fill(0) as number[]
      for (const it of j.items ?? []) {
        const m = Number(String(it[0]).padStart(10, '0').slice(0, 2))
        if (m >= 1 && m <= 12) counts[m - 1]++
      }
      // Evict the oldest entry when full (Map preserves insertion order).
      if (timelineCache.size >= TIMELINE_CACHE_MAX) {
        const oldest = timelineCache.keys().next().value
        if (oldest !== undefined) timelineCache.delete(oldest)
      }
      timelineCache.set(key, { at: Date.now(), months: counts })
      return counts
    } catch {
      return []
    }
  }

  /** Load `url` in a temporary view hidden BEHIND the active page (no flicker)
   *  and return its screenshot, then tear the view down. */
  private async captureUrl(url: string): Promise<Buffer> {
    const [w, h] = this.win.getContentSize()
    const { top, right, bottom, left } = this.insets
    const view = new WebContentsView({
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    })
    this.win.contentView.addChildView(view)
    view.setBounds({
      x: Math.round(left),
      y: Math.round(top),
      width: Math.max(0, Math.round(w - left - right)),
      height: Math.max(0, Math.round(h - top - bottom))
    })
    // Keep it invisible: raise the active page (and chrome, if floating) on top.
    const active = this.activeId != null ? this.tabs.get(this.activeId) : undefined
    if (active) this.win.contentView.addChildView(active.view)
    if (this.chromeOnTop) this.win.contentView.addChildView(this.chromeView)
    let timedOut = false
    const deadline = setTimeout(() => {
      timedOut = true
      if (!view.webContents.isDestroyed()) view.webContents.stop()
    }, CAPTURE_DEADLINE_MS)
    try {
      try {
        await view.webContents.loadURL(url)
      } catch (e) {
        // Our own stop() aborts the load — shoot what painted. Anything else is
        // a real failure and belongs in the share's error message.
        if (!timedOut) throw e
      }
      // Waiting for images on a page we just gave up on would only burn the
      // settle time twice over.
      if (!timedOut) await view.webContents.executeJavaScript(WAIT_IMAGES_JS).catch(() => {})
      await new Promise((r) => setTimeout(r, 400)) // final paint settle
      return this.toCssPng(await view.webContents.capturePage())
    } finally {
      clearTimeout(deadline)
      this.win.contentView.removeChildView(view)
      if (!view.webContents.isDestroyed()) view.webContents.close()
    }
  }

  /** PNG bytes of a capture, downscaled to the size it was shown at.
   *
   *  capturePage() returns DEVICE pixels — four times the data on a 2× display —
   *  and both consumers show the shot no larger than the page area it came from:
   *  the share image draws it 900 px wide, the compare slider fills the window.
   *  Shrinking it here shrinks the PNG buffer, the IPC copy and the renderer's
   *  canvas in one go. */
  private toCssPng(img: Electron.NativeImage): Buffer {
    const [w] = this.win.getContentSize()
    const cssW = Math.max(1, Math.round(w - this.insets.left - this.insets.right))
    return (img.getSize().width > cssW ? img.resize({ width: cssW, quality: 'good' }) : img).toPNG()
  }

  /** Save a base64 PNG data URL via a native dialog, then reveal it. */
  async saveShareImage(dataUrl: string, name: string): Promise<{ path?: string; error?: string }> {
    try {
      const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: name,
        filters: [{ name: 'PNG image', extensions: ['png'] }]
      })
      if (canceled || !filePath) return {}
      await writeFile(filePath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'))
      electronShell.showItemInFolder(filePath)
      return { path: filePath }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Save failed' }
    }
  }

  /** Copy a base64 PNG data URL to the system clipboard.
   *
   *  Electron 44 replaced the synchronous `clipboard.writeImage` with the
   *  W3C-modelled async `clipboard.write([ClipboardItem])`. Both are handled
   *  here so the app runs on either runtime — note that `ClipboardItem` must be
   *  read off the module NAMESPACE: as a named ESM import it is a hard
   *  SyntaxError on a runtime that doesn't export it, and the main process
   *  would not even boot. */
  async copyShareImage(dataUrl: string): Promise<void> {
    const img = nativeImage.createFromDataURL(dataUrl)
    const cb = clipboard as unknown as {
      writeImage?: (image: unknown) => void
      write?: (items: unknown[]) => Promise<void>
    }
    if (typeof cb.writeImage === 'function') {
      cb.writeImage(img) // Electron ≤ 43
      return
    }
    const Item = (electronModule as unknown as { ClipboardItem?: new (d: unknown) => unknown })
      .ClipboardItem
    if (!Item || !cb.write) return
    // toPNG() hands back a Node Buffer; Blob wants a plain ArrayBuffer view.
    const png = new Uint8Array(img.toPNG())
    await cb.write([new Item({ 'image/png': new Blob([png], { type: 'image/png' }) })])
  }

  /**
   * "Time Warp Modem" — throttle the network to a period connection speed so
   * pages crawl in and images paint top-to-bottom, like the dial-up days.
   * Applied to every tab (current + future) via the Chrome DevTools Protocol.
   */
  setNetworkSpeed(profile: string): void {
    this.speed = SPEEDS[profile] ? profile : 'full'
    for (const tab of this.tabs.values()) void this.applySpeed(tab)
  }

  /** Attach the CDP debugger (idempotent) and register the window.chrome shim so
   *  it runs at the start of every future document. Only the Page domain is
   *  enabled here; the heavier Network domain (which buffers per-request data) is
   *  turned on lazily by applySpeed, only while the modem is actually throttling.
   *  Returns false when the debugger can't be attached (e.g. DevTools is open) so
   *  callers degrade. */
  ensureDebugger(wc: WebContents): boolean {
    if (wc.isDestroyed()) return false
    try {
      if (!wc.debugger.isAttached()) {
        wc.debugger.attach('1.3')
        void wc.debugger.sendCommand('Page.enable')
        void wc.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', {
          source: CHROME_SHIM
        })
      }
      return true
    } catch {
      return false
    }
  }

  private async applySpeed(tab: Tab): Promise<void> {
    const wc = tab.view.webContents
    if (wc.isDestroyed()) return
    const p = SPEEDS[this.speed] ?? SPEEDS.full
    if (!this.ensureDebugger(wc)) return
    // `full` maps to down/up = -1 (no throttle). Only enable the Network domain
    // while actually throttling; at full speed disable it again so Chromium stops
    // buffering per-request data for every tab.
    const throttled = p.down >= 0
    try {
      if (throttled) {
        await wc.debugger.sendCommand('Network.enable')
        await wc.debugger.sendCommand('Network.emulateNetworkConditions', {
          offline: false,
          latency: p.latency,
          downloadThroughput: p.down,
          uploadThroughput: p.up
        })
      } else {
        await wc.debugger.sendCommand('Network.disable').catch(() => {})
      }
    } catch {
      /* debugger unavailable — skip throttling */
    }
  }

  /** Toggle uBlock-Origin-style ad/tracker blocking on the page session, then
   *  reload every tab so the change takes effect right away (not just the active
   *  one — otherwise background tabs stay inconsistent until their next reload). */
  async setAdblock(enabled: boolean): Promise<void> {
    await applyAdblock(enabled)
    for (const tab of this.tabs.values()) {
      const wc = tab.view.webContents
      if (!wc.isDestroyed()) wc.reload()
    }
  }

  /**
   * IE 5 Mac "Scrapbook": a small JPEG of the page plus its title and URL.
   * Scaled down hard on purpose — these are kept in localStorage, where a
   * full-size PNG would exhaust the quota after a handful of entries.
   */
  async captureThumb(id: number): Promise<ScrapCapture> {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc || wc.isDestroyed()) return { error: 'No active page' }
    try {
      const small = (await wc.capturePage()).resize({ width: 320, quality: 'good' })
      return {
        thumb: 'data:image/jpeg;base64,' + small.toJPEG(60).toString('base64'),
        title: wc.getTitle() || '',
        url: wc.getURL()
      }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Capture failed' }
    }
  }

  /**
   * IE 5 Mac "Page Holder": the links on the page, so one page can be held in
   * the bar while you follow its links in the main view.
   *
   * Everything here is page-authored text. It crosses back as DATA — the panel
   * renders it as text and never as markup — and is capped and trimmed so a
   * hostile page cannot push an unbounded payload into the chrome.
   */
  async pageLinks(id: number): Promise<HeldPage> {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc || wc.isDestroyed()) return { error: 'No active page' }
    try {
      const links = (await wc.executeJavaScript(
        `Array.from(document.querySelectorAll('a[href]'))
           .map(a => ({ text: (a.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
                        href: a.href }))
           .filter(l => l.text && /^https?:/i.test(l.href))
           .slice(0, 600)`,
        true
      )) as { text: string; href: string }[]
      const seen = new Set<string>()
      const unique = links.filter((l) => !seen.has(l.href) && seen.add(l.href)).slice(0, 200)
      return { title: wc.getTitle() || '', url: wc.getURL(), links: unique }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Could not read the page' }
    }
  }

  /** Opera "Save to file": save the page as a complete HTML file. */
  async savePage(id: number): Promise<void> {
    const wc = this.tabs.get(id)?.view.webContents
    if (!wc || wc.isDestroyed()) return
    const safe = (wc.getTitle() || 'page').replace(/[^\w.\- ]+/g, '_').trim().slice(0, 60)
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: `${safe || 'page'}.html`,
      filters: [{ name: 'Web page, complete', extensions: ['html'] }]
    })
    if (canceled || !filePath) return
    try {
      await wc.savePage(filePath, 'HTMLComplete')
    } catch {
      /* user cancelled or save failed — ignore */
    }
  }

  /**
   * Show the native Open-File dialog and load the chosen local file into the
   * active tab. file:// URLs are constructed and loaded here in the main
   * process only — they are never accepted from renderer input or bookmarks
   * (normalizeInput rejects them), so local-file access is gated by this dialog.
   */
  async openLocalFile(): Promise<void> {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Web pages', extensions: ['html', 'htm', 'mht', 'mhtml'] },
        { name: 'All files', extensions: ['*'] }
      ]
    })
    if (canceled || !filePaths.length) return
    const id = this.activeId
    const wc = id != null ? this.navigationContents(id) : undefined
    if (!wc || wc.isDestroyed()) return
    wc.loadURL(pathToFileURL(filePaths[0]).toString()).catch(() => {})
  }

  /** Opera image toggle: hide/show all images on the current page. */
  async setImagesEnabled(id: number, enabled: boolean): Promise<void> {
    const tab = this.tabs.get(id)
    if (!tab) return
    const wc = tab.view.webContents
    if (wc.isDestroyed()) return
    // Always clear any previous key first (it may be stale after a navigation,
    // which drops injected CSS), then re-inject when images should stay hidden.
    if (tab.imagesOffKey) {
      await wc.removeInsertedCSS(tab.imagesOffKey).catch(() => {})
      tab.imagesOffKey = undefined
    }
    if (!enabled) {
      // Hide image elements (keeps layout, like Opera's "no images") and strip
      // CSS background images too, so the page genuinely shows no imagery.
      tab.imagesOffKey = await wc
        .insertCSS(
          'img,picture,svg,video,canvas,object,embed,iframe{visibility:hidden!important}' +
            '*{background-image:none!important}'
        )
        .catch(() => undefined)
    }
  }

  /** Push a command from the native menu / context menu to the chrome UI. */
  sendMenuCommand(cmd: MenuCommand): void {
    const wc = this.chromeView.webContents
    if (!wc.isDestroyed()) wc.send('menu-command', cmd)
  }

  /** Right-click "Send to" menu on a page. */
  private showPageMenu(tab: Tab): void {
    const wc = tab.view.webContents
    const url = wc.getURL()
    const title = wc.getTitle() || url
    const menu = Menu.buildFromTemplate([
      {
        label: 'Open in default browser',
        click: () => {
          if (isAllowedExternal(url)) void electronShell.openExternal(url)
        }
      },
      {
        label: 'Save as bookmark',
        click: () => this.sendMenuCommand({ cmd: 'add-bookmark', title, url })
      },
      { type: 'separator' },
      { label: 'Put tab to sleep (reload on wake)', enabled: this.canSleep(tab), click: () => this.sleepTab(tab.id) },
      { label: 'Reload', click: () => wc.reload() },
      {
        label: 'Reload (Wayback)',
        click: () => this.sendMenuCommand({ cmd: 'reload-wayback', id: tab.id, url })
      }
    ])
    menu.popup()
  }

  /**
   * Raise the chrome UI above the page so DOM popups (menus) are fully visible.
   * The page is a separate native WebContentsView stacked above the chrome view,
   * so a dropdown extending into the content area would otherwise be clipped by
   * it. While a menu is open we float the chrome on top; closing restores the
   * active page on top.
   */
  setChromeOnTop(onTop: boolean): void {
    this.chromeOnTop = onTop
    if (onTop) {
      this.win.contentView.addChildView(this.chromeView)
    } else if (this.activeId != null) {
      const tab = this.tabs.get(this.activeId)
      if (tab) this.win.contentView.addChildView(tab.view)
    }
  }

  getSnapshot(): { tabs: TabState[]; activeId: number | null } {
    return {
      tabs: this.order.map((id) => this.sleeping.get(id)?.state ?? this.stateOf(this.tabs.get(id)!)),
      activeId: this.activeId
    }
  }

  // --- internals -----------------------------------------------------------

  private push(tab: Tab): void {
    if (this.tabs.get(tab.id) === tab && !tab.view.webContents.isDestroyed()) {
      this.emit({ type: 'tab-updated', tab: this.stateOf(tab) })
    }
  }

  private wire(tab: Tab): void {
    const wc = tab.view.webContents

    // F12 opens DevTools on the page. No menu entry — a browser needs a way to
    // look at a page, but the retro chrome has nowhere honest to put it. The CDP
    // debugger (modem throttling, the chrome shim) and DevTools cannot both be
    // attached, so the debugger is detached first; it re-attaches on the next
    // speed change or new tab.
    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown' || input.key !== 'F12') return
      e.preventDefault()
      if (wc.isDevToolsOpened()) {
        wc.closeDevTools()
        return
      }
      try {
        if (wc.debugger.isAttached()) wc.debugger.detach()
      } catch {
        /* already detached */
      }
      wc.openDevTools({ mode: 'detach' })
    })

    wc.on('did-start-loading', () => {
      tab.favicon = null // clear stale favicon while the next page loads
      this.emit({ type: 'load-start', id: tab.id })
      this.push(tab)
    })
    wc.on('page-favicon-updated', (_e, favicons) => {
      tab.favicon = favicons?.[0] ?? null
      this.push(tab)
    })
    wc.on('did-stop-loading', () => {
      this.emit({ type: 'load-stop', id: tab.id })
      this.push(tab)
    })
    wc.on('did-navigate', () => this.push(tab))
    wc.on('did-navigate-in-page', () => this.push(tab))
    wc.on('page-title-updated', () => this.push(tab))
    wc.on('did-fail-load', () => this.push(tab))

    // Hovering a link -> show target in the status bar (period-accurate detail).
    wc.on('update-target-url', (_e, url) => {
      this.emit({ type: 'status-text', id: tab.id, text: url })
    })

    // right-click "Send to" menu
    wc.on('context-menu', () => this.showPageMenu(tab))

    // target=_blank / window.open -> open as a new tab instead of a new window,
    // EXCEPT single-sign-on popups. Providers like Google open their sign-in in a
    // real popup and hand the result back through window.opener.postMessage; if we
    // reroute that to a plain tab the opener link is lost and the login can't
    // complete. So auth-provider popups are allowed as genuine child windows
    // (they inherit the Chrome UA + client-hint headers from the shared session).
    wc.setWindowOpenHandler(({ url }) => {
      if (isAuthHost(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 500,
            height: 650,
            autoHideMenuBar: true,
            webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
          }
        }
      }
      this.createTab(url)
      return { action: 'deny' }
    })

    // An allowed auth popup is its own window, so give it the Chrome shim too —
    // Google's bot-check runs inside the sign-in popup as well.
    wc.on('did-create-window', (win) => {
      this.ensureDebugger(win.webContents)
    })
  }

  /**
   * Set the retro display effect for all page content. `depth` is one of
   * off | 16bit | 8bit | 1bit; `dither` toggles ordered (Bayer) dithering on the
   * quantised modes. The page preload reads the current value at document-start
   * (page:getDisplay) and applies live changes (page:setDisplay) without a reload.
   */
  setPageDisplay(depth: string, dither: boolean, typo: string): void {
    this.globalDisplay = { depth, dither, typo }
    this.broadcastDisplay()
  }

  /** Replace the per-origin override map (e.g. `{ "https://x.com": {depth,typo} }`). */
  setDisplayBySite(bySite: Record<string, { depth?: string; typo?: string }>): void {
    this.displayBySite = bySite || {}
    this.broadcastDisplay()
  }

  /** Set the period scrollbar look for page content, and push it live. Called by
   *  the renderer on every theme switch ('' clears it to the browser default). */
  setScrollbarStyle(style: string): void {
    this.scrollbarStyle = style || ''
    this.broadcastDisplay()
  }

  /** Toggle the CRT screen effect for page content, and push it live. */
  setCrt(mode: CrtMode): void {
    if (mode === this.crtMode) return
    this.crtMode = mode
    this.broadcastDisplay()
  }

  /** Toggle the see-through window backdrop for the Vista (Aero) title-bar style.
   *  The window is born transparent; here we simply set its backing OPAQUE for
   *  every non-glass theme (so win98/luna etc. keep a solid grey window) and CLEAR
   *  it for Vista, letting the desktop show through the translucent title-bar CSS.
   *  The transparent chrome view over the opaque page view means only the title-bar
   *  + border bands become see-through — the page content stays opaque. Windows 11
   *  additionally gets DWM acrylic for a real frosted blur. */
  setGlass(on: boolean): void {
    const win = this.win as unknown as {
      setBackgroundMaterial?: (t: string) => void
      setBackgroundColor: (c: string) => void
    }
    try {
      // Born-transparent window: alpha in the backgroundColor is honoured, so
      // '#00000000' = clear (desktop shows through translucent CSS), '#c0c0c0' =
      // solid grey backing. This is the whole effect on macOS / Linux.
      win.setBackgroundColor(on ? '#00000000' : '#c0c0c0')
      if (process.platform === 'win32') {
        // Windows 11: add DWM acrylic behind the clear backing for a frosted blur.
        win.setBackgroundMaterial?.(on ? 'acrylic' : 'none')
      }
    } catch {
      /* window gone / API unsupported on this platform — ignore */
    }
  }

  /** Effective mode for an origin: its override (depth/typo) over the global
   *  default; dither + scrollbar + crt are global. */
  getPageDisplay(origin?: string): {
    depth: string
    dither: boolean
    typo: string
    scrollbar: string
    crt: boolean
    crtStatic: boolean
  } {
    const o = origin ? this.displayBySite[origin] : undefined
    return {
      depth: o?.depth ?? this.globalDisplay.depth,
      dither: this.globalDisplay.dither,
      typo: o?.typo ?? this.globalDisplay.typo,
      scrollbar: this.scrollbarStyle,
      crt: !!this.crtMode,
      crtStatic: this.crtMode === 'static'
    }
  }

  /** Push each open tab the mode resolved for ITS current origin. */
  private broadcastDisplay(): void {
    for (const tab of this.tabs.values()) {
      const wc = tab.view.webContents
      if (wc.isDestroyed()) continue
      let origin = ''
      try {
        origin = new URL(wc.getURL()).origin
      } catch {
        /* about:blank / no URL — global default applies */
      }
      wc.send('page:setDisplay', this.getPageDisplay(origin))
    }
  }

}


