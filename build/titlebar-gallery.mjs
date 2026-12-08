/**
 * Title-bar gallery — small reference images of REAL rendered captions.
 *
 * Reframe's captions are drawn by CSS in a renderer, so a gallery needs a live
 * browser; the unit tests run in plain node and cannot produce a pixel. This is
 * therefore a script you run against the app, not a vitest test. It drives the
 * running app over the two debug ports:
 *
 *   npm run dev -- -- --remote-debugging-port=9222 --inspect=5858
 *   npm run gallery
 *
 * The renderer port switches theme, caption style and tabs; the main port moves
 * the window between normal/maximized and active/inactive and takes the shot
 * with Electron's own capturePage, so every image is the shipped drawing code.
 * Each capture is also counted for distinct colours: a blank or flat caption —
 * art that failed to load, a transparent window backing, a style that did not
 * apply — is what that catches. Fidelity needs a comparison against a period
 * reference, which this does NOT do (see docs/titlebar-gallery/README.md).
 *
 * Captures come out at the display's scale factor. For the 1x pass, launch with
 * --force-device-scale-factor=1 and run again with --suffix=1x.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const RENDERER_PORT = 9222
const MAIN_PORT = 5858
const ROOT = new URL('..', import.meta.url).pathname
const OUT = join(ROOT, 'docs/titlebar-gallery')
/** Below this many distinct colours a caption is flat — nothing was drawn. */
const MIN_COLOURS = 8
/** Pixels captured below the caption, so a theme that puts its tabs there
 *  (Opera 9.2) shows the seam between the two. */
const BELOW = 14

const suffix = (process.argv.find((a) => a.startsWith('--suffix=')) ?? '').split('=')[1] ?? ''

/** Themes/styles of the first matrix, each shot in all four window states. */
const CELLS = [
  { id: 'win98', theme: 'ie5', menuStyle: 'win98', note: 'Windows 95/98 caption on IE 5' },
  { id: 'luna', theme: 'ie5', menuStyle: 'luna', note: 'Windows XP Luna caption on IE 5' },
  { id: 'vista', theme: 'ie5', menuStyle: 'vista', note: 'Windows Vista glass caption on IE 5' },
  { id: 'camino', theme: 'camino', note: 'Aqua traffic lights, left' },
  { id: 'chrome1', theme: 'chrome1', note: 'tabs in the caption, own caption' },
  { id: 'konqueror20', theme: 'konqueror20', note: 'KDE 2.0 title bar' },
  { id: 'opera92', theme: 'opera92', note: 'caption with the tab strip below it' }
]
const STATES = [
  { id: 'normal-active', max: false, focus: true },
  { id: 'normal-inactive', max: false, focus: false },
  { id: 'max-active', max: true, focus: true },
  { id: 'max-inactive', max: true, focus: false }
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** One CDP connection, reduced to "evaluate this and give me the value". */
async function connect(port, pick, what) {
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())
  const target = list.find(pick)
  if (!target) throw new Error(`no ${what} target on port ${port} — is the app running with it?`)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = () => rej(new Error(`cannot attach to ${what} on port ${port}`))
  })
  let id = 0
  const pending = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    pending.get(m.id)?.(m)
    pending.delete(m.id)
  }
  const send = (method, params) =>
    new Promise((res) => {
      const i = ++id
      pending.set(i, res)
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  return {
    async eval(expression, ms = 30000) {
      const m = await Promise.race([
        // includeCommandLineAPI is what puts `require` in reach: the main
        // process is bundled as ESM and has no require of its own.
        send('Runtime.evaluate', {
          expression,
          returnByValue: true,
          awaitPromise: true,
          includeCommandLineAPI: true
        }),
        sleep(ms).then(() => {
          throw new Error(`${what}: evaluate timed out after ${ms} ms`)
        })
      ])
      const bad = m.result?.exceptionDetails
      if (bad) throw new Error(`${what}: ${bad.exception?.description ?? bad.text}`)
      return m.result.result.value
    },
    /** For an expression that kills its own answer — a reload tears the
     *  execution context down before the reply can come back. */
    fire(expression) {
      void send('Runtime.evaluate', { expression, includeCommandLineAPI: true })
      return sleep(300)
    },
    close: () => ws.close()
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const ui = await connect(
    RENDERER_PORT,
    (t) => t.type === 'page' && /index\.html/.test(t.url),
    'chrome renderer'
  )
  const app = await connect(MAIN_PORT, () => true, 'main process')

  // Remember the user's own settings — this script writes into the live profile.
  const saved = await ui.eval(`localStorage.getItem('reframe.settings')`)
  const scale = await ui.eval(`window.devicePixelRatio`)
  const results = []

  /** Put the app on a theme/caption style and wait for the reload. */
  const configure = async (theme, menuStyle) => {
    await ui.fire(`(() => {
      const k = 'reframe.settings'
      const s = JSON.parse(localStorage.getItem(k) || '{}')
      s.lastTheme = ${JSON.stringify(theme)}
      s.rememberTheme = true
      ${menuStyle ? `s.menuStyle = ${JSON.stringify(menuStyle)}` : ''}
      localStorage.setItem(k, JSON.stringify(s))
      location.reload()
      return 1
    })()`)
    await sleep(5000)
  }

  /** Put the window in the state a cell claims, and report what it really is.
   *  `unmaximize` alone is not enough: a window zoomed by an earlier run has no
   *  frame to restore, so the normal size is set explicitly. And a background
   *  app's window cannot be made key without taking the screen focus — which is
   *  the only way to shoot a caption that is genuinely ACTIVE. */
  const windowState = (max, focus) =>
    app.eval(`(() => {
      const { BaseWindow, app: a } = require('electron')
      const w = BaseWindow.getAllWindows()[0]
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
      return (async () => {
        if (${max}) w.maximize()
        else { w.unmaximize(); w.setContentSize(1100, 760) }
        await sleep(700)
        // Activating a background app takes a moment, and right after a reload
        // it can take several: keep asking until the window is really key.
        for (let i = 0; i < 12 && !w.isFocused(); i++) {
          a.focus({ steal: true })
          w.focus()
          await sleep(300)
        }
        await sleep(400)
        if (!${focus}) { w.blur(); await sleep(700) }
        const size = w.getContentSize()
        // Not isMaximized(): macOS reports isZoomed() false for a window that
        // is not key, so an inactive-but-zoomed window would deny being
        // maximized. The geometry is the honest answer. (Reframe's own caption
        // follows the maximize/unmaximize events, so its Restore glyph stays.)
        return { maximized: size[0] > 1200, focused: w.isFocused(), size }
      })()
    })()`)

  /** Shoot the caption with Electron's own capturePage, straight to disk. The
   *  window state is read back from the chrome too, so an image can never claim
   *  a state the window was not actually in. */
  const shoot = async (name, want = {}, state = {}) => {
    const rect = await ui.eval(`(() => {
      const el = document.querySelector('.ow-titlebar')
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: 0, y: 0, width: Math.ceil(r.right), height: Math.ceil(r.bottom) + ${BELOW} }
    })()`)
    if (!rect) throw new Error(`${name}: no .ow-titlebar in the chrome`)
    const readInactive = () =>
      ui.eval(`document.querySelector('.ow-root').hasAttribute('data-window-inactive')`)
    // macOS hands the screen focus back to whatever app the developer is using,
    // so for an ACTIVE cell the window is made key again right before the shot.
    // The focus change then travels engine -> chrome -> paint, which is what the
    // short poll waits for. The inactive direction needs none of this: nobody
    // fights us for NOT having the focus.
    if (want.focus) {
      await app.eval(`(() => {
        const { BaseWindow, app: a } = require('electron')
        a.focus({ steal: true })
        BaseWindow.getAllWindows()[0].focus()
        return 1
      })()`)
      await sleep(500)
    }
    let inactive = await readInactive()
    for (let i = 0; i < 6 && want.focus !== undefined && inactive === want.focus; i++) {
      await sleep(200)
      inactive = await readInactive()
    }
    const wrong = []
    if (want.focus !== undefined && inactive === want.focus) wrong.push('focus')
    if (want.max !== undefined && state.maximized !== undefined && state.maximized !== want.max)
      wrong.push('maximized')
    const shot = await app.eval(`(async () => {
      const { webContents } = require('electron')
      const wc = webContents.getAllWebContents().find((c) => /index\\.html/.test(c.getURL()))
      const img = await wc.capturePage(${JSON.stringify(rect)})
      const bmp = img.getBitmap()
      const seen = new Set()
      for (let i = 0; i + 4 <= bmp.length; i += 28) seen.add(bmp.readUInt32LE(i))
      return { size: img.getSize(), colours: seen.size, png: img.toPNG().toString('base64') }
    })()`)
    writeFileSync(join(OUT, name + '.png'), Buffer.from(shot.png, 'base64'))
    const record = {
      name,
      ...shot.size,
      colours: shot.colours,
      state: (state.maximized ? 'maximized' : 'normal') + (inactive ? ', inactive' : ', active'),
      flat: shot.colours < MIN_COLOURS,
      wrong
    }
    results.push(record)
    console.log(
      `${name.padEnd(30)} ${shot.size.width}x${shot.size.height}  ${shot.colours} colours` +
        (shot.colours < MIN_COLOURS ? '  <-- FLAT' : '') +
        (wrong.length ? `  <-- NOT ${wrong.join('/')}` : '')
    )
    return record
  }

  /** Shoot a cell, and give the window another go if it came out in the wrong
   *  state — on macOS the screen focus goes back to whatever app the developer
   *  is using, and an "active" caption that is not key is the wrong picture. */
  const shootWithRetries = async (name, want, make) => {
    for (let attempt = 1; ; attempt++) {
      const state = await make()
      const r = await shoot(name, want, state)
      if (!r.wrong.length || attempt === 3) return
      results.pop()
      console.log(`  retrying ${name} (${r.wrong.join('/')})`)
    }
  }

  try {
    for (const cell of CELLS) {
      await configure(cell.theme, cell.menuStyle)
      for (const st of STATES) {
        await shootWithRetries(`${cell.id}-${st.id}${suffix ? '-' + suffix : ''}`, st, async () => {
          const state = await windowState(st.max, st.focus)
          await sleep(600) // the zoom animation has to finish before the shot
          return state
        })
      }
    }

    // Narrowest allowed window, with a real page title long enough to clip.
    await configure('ie5', 'win98')
    await shootWithRetries(
      `extra-narrow-480${suffix ? '-' + suffix : ''}`,
      { focus: true },
      async () => {
        const narrow = await app.eval(`(() => {
          const { BaseWindow, app: a } = require('electron')
          const w = BaseWindow.getAllWindows()[0]
          w.unmaximize(); w.setContentSize(480, 760); a.focus({ steal: true }); w.focus()
          return { maximized: false, size: w.getContentSize() }
        })()`)
        await sleep(1500)
        return narrow
      }
    )
    await app.eval(
      `require('electron').BaseWindow.getAllWindows()[0].setContentSize(1100, 760), 1`
    )

    // Chrome 1 with a full caption of tabs: is there any free drag area left?
    await configure('chrome1')
    await ui.eval(`(async () => {
      for (let i = 0; i < 6; i++) await window.oldweb.createTab('https://example.com')
      return 1
    })()`)
    await sleep(2500)
    await shootWithRetries(
      `extra-chrome1-many-tabs${suffix ? '-' + suffix : ''}`,
      { focus: true },
      () => windowState(false, true)
    )
    await ui.eval(`(async () => {
      const { tabs, activeId } = await window.oldweb.getTabs()
      for (const t of tabs) if (t.id !== activeId) await window.oldweb.closeTab(t.id)
      return 1
    })()`)
  } finally {
    // Hand the profile and the window back the way they were.
    if (saved) await ui.eval(`localStorage.setItem('reframe.settings', ${JSON.stringify(saved)})`)
    await app.eval(`(() => {
      const w = require('electron').BaseWindow.getAllWindows()[0]
      w.unmaximize(); w.setContentSize(1100, 760); w.focus(); return 1
    })()`)
    await ui.fire(`location.reload()`)
    ui.close()
    app.close()
  }

  const rows = results
    .map(
      (r) =>
        `| ${r.name} | ${r.state} | ${r.width}x${r.height} | ${r.colours} | ![](${r.name}.png) |`
    )
    .join('\n')
  writeFileSync(
    join(OUT, 'index.md'),
    `# Title-bar gallery\n\nRendered by the shipped CSS in the running app at ${scale}x, ` +
      `captured with Electron's capturePage. Written by \`npm run gallery\` — see README.md.\n\n` +
      `| Cell | Window state as shot | Size (device px) | Distinct colours | Image |\n` +
      `|---|---|---|---:|---|\n${rows}\n`
  )

  const flat = results.filter((r) => r.flat)
  const mislabelled = results.filter((r) => r.wrong.length)
  console.log(
    `\n${results.length} captures in docs/titlebar-gallery, ` +
      `${flat.length} flat, ${mislabelled.length} not in the state they claim`
  )
  if (flat.length) {
    console.error('flat captions (nothing drawn?): ' + flat.map((r) => r.name).join(', '))
    process.exitCode = 1
  }
  if (mislabelled.length) {
    console.error(
      'window refused the state: ' + mislabelled.map((r) => `${r.name} (${r.wrong})`).join(', ')
    )
    process.exitCode = 1
  }
}

main().catch((e) => {
  console.error(String(e.message || e))
  process.exitCode = 1
})
