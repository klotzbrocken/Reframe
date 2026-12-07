/**
 * Page preload (runs in every tab's WebContentsView, sandboxed). Two jobs:
 *  1. Turn a two-finger horizontal trackpad swipe into history back/forward, the
 *     way every native macOS browser does.
 *  2. Apply the optional retro "display" effect (reduced colour depth + ordered
 *     dither) to the page content. Done here — at document-start, via
 *     webFrame.insertCSS — so it lands BEFORE the first paint (no colour flash)
 *     and is immune to the page's Content-Security-Policy (which is why it works
 *     on locked-down sites like Gmail, unlike a script-injected <style>).
 *
 * The swipe navigate only fires when the page cannot scroll further that way
 * (i.e. it's at the edge), mirroring Chromium's own overscroll-to-navigate.
 */
import { ipcRenderer, webFrame } from 'electron'

// --- retro display effect (colour-depth reduction + ordered dither) ----------

// 8x8 Bayer ordered-dither threshold map, as a tiny greyscale PNG data URI.
const BAYER =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAAAAADhZOFXAAAAU0lEQVR4nAFIALf/AAKBIqEKiSqpAMFC4WLJSulqADKxEpE6uRqZAPFy0VL5etlaAA6NLq0GhSalAM1O7W7FRuVmAD69Hp02tRaVAP1+3V71dtVWPQQf4Vd81wgAAAAASUVORK5CYII='

const LUMA =
  "<feColorMatrix type='matrix' values='0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0 0 0 1 0' result='g'/>"
// Same luminance, but with strong contrast baked in (out = 2.3*L - 0.72): tones
// below L≈0.31 clamp to solid black and above L≈0.75 to white, leaving only the
// midtones to dither. So 1-bit text strokes stay solid black (legible, not grey
// stipple) and photos stop looking washed out, while mid greys still dither.
// Coefficients = 0.299/0.587/0.114 × 2.3; the 5th column carries the -0.72 offset.
const LUMA_CONTRAST =
  "<feColorMatrix type='matrix' values='0.6877 1.3501 0.2622 0 -0.72 0.6877 1.3501 0.2622 0 -0.72 0.6877 1.3501 0.2622 0 -0.72 0 0 0 1 0' result='g'/>"
const BAYER_TILE =
  "<feImage href='" + BAYER + "' x='0' y='0' width='8' height='8' result='b0'/><feTile in='b0' result='b'/>"

/** `n` evenly-spaced levels in [0,1] for a feFunc `discrete` tableValues list. */
function levels(n: number): string {
  const a: string[] = []
  for (let k = 0; k < n; k++) a.push((k / (n - 1)).toFixed(4))
  return a.join(' ')
}

/** Wrap a filter primitive chain into a `url("data:svg#d")` CSS filter value. */
function filterUrl(body: string): string {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg'><filter id='d' color-interpolation-filters='sRGB' x='0' y='0' width='100%' height='100%'>" +
    body +
    '</filter></svg>'
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '#d")'
}

/** 1-bit: contrast-boosted greyscale, then (optionally dithered) threshold. */
function monoBody(dither: boolean): string {
  const th =
    "<feComponentTransfer in='@'><feFuncR type='discrete' tableValues='0 1'/><feFuncG type='discrete' tableValues='0 1'/><feFuncB type='discrete' tableValues='0 1'/></feComponentTransfer>"
  if (!dither) return LUMA_CONTRAST + th.replace('@', 'g')
  // s = luminance - bayer + 0.5, thresholded at 0.5 → white when lum >= bayer.
  return (
    LUMA_CONTRAST +
    BAYER_TILE +
    "<feComposite in='g' in2='b' operator='arithmetic' k1='0' k2='1' k3='-1' k4='0.5' result='s'/>" +
    th.replace('@', 's')
  )
}

/** Reduce colour depth to r/g/b levels per channel, with optional pre-dither. */
function posterBody(r: number, g: number, b: number, amp: number, dither: boolean): string {
  let src = 'SourceGraphic'
  let pre = ''
  if (dither) {
    // Perturb every channel by (bayer-0.5)*amp (~one quantisation step) so the
    // subsequent quantisation dithers instead of banding.
    pre =
      BAYER_TILE +
      "<feComposite in='SourceGraphic' in2='b' operator='arithmetic' k1='0' k2='1' k3='" +
      amp.toFixed(4) +
      "' k4='" +
      (-amp / 2).toFixed(4) +
      "' result='s'/>"
    src = 's'
  }
  return (
    pre +
    "<feComponentTransfer in='" +
    src +
    "'><feFuncR type='discrete' tableValues='" +
    levels(r) +
    "'/><feFuncG type='discrete' tableValues='" +
    levels(g) +
    "'/><feFuncB type='discrete' tableValues='" +
    levels(b) +
    "'/></feComponentTransfer>"
  )
}

/** Build the `html{…}` rule for a display mode, or '' for no effect. */
/**
 * The colour-depth effect is painted by a fixed, click-through overlay that
 * BACKDROP-filters the viewport — never by `filter` on <html>.
 *
 * Filtering the root element forces the whole document into one composited
 * layer and makes that element the containing block for every position:fixed
 * descendant — the same trap the CRT overlay above already documents. On big,
 * layer-heavy pages (ebay.com, yahoo.com) Chromium gave up compositing it
 * entirely: the page painted once and then went blank.
 *
 * A backdrop-filter on a fixed overlay only ever processes one viewport, no
 * matter how tall or complex the page, and leaves the page's own layers alone.
 * Chromium accepts an SVG `url()` filter there (verified), and the overlay goes
 * into the top layer via the popover trick, exactly like the CRT one.
 */
const DISPLAY_ID = '__reframe_display'

function displayCss(mode: { depth?: string; dither?: boolean } | null): string {
  const depth = mode?.depth ?? 'off'
  const dither = mode?.dither !== false
  let f: string
  let extra = ''
  if (depth === '1bit') {
    f = filterUrl(monoBody(dither))
    // 1-bit paper look: force a white backdrop so empty areas stay white.
    extra = 'html{background:#fff !important}'
  } else if (depth === '16bit') {
    f = filterUrl(posterBody(32, 64, 32, 1 / 32, dither)) // RGB 5-6-5
  } else if (depth === '216') {
    // Netscape "web-safe" palette: exactly 6 levels/channel (00,33,…,FF) = 216.
    f = filterUrl(posterBody(6, 6, 6, 1 / 6, dither))
  } else if (depth === '8bit') {
    f = filterUrl(posterBody(8, 8, 4, 1 / 8, dither)) // RGB 3-3-2 (256 colours)
  } else {
    return ''
  }
  return (
    extra +
    '#' +
    DISPLAY_ID +
    '{position:fixed!important;inset:0!important;margin:0!important;border:0!important;padding:0!important;' +
    'width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;' +
    'background:transparent!important;pointer-events:none!important;' +
    'z-index:2147483646!important;outline:0!important;' +
    '-webkit-backdrop-filter:' + f + '!important;backdrop-filter:' + f + '!important}' +
    '#' + DISPLAY_ID + '::backdrop{background:transparent!important}'
  )
}

/** The overlay the colour-depth backdrop-filter is painted on. Mirrors the CRT
 *  one: a manual popover so it lands in the top layer above every page
 *  stacking context, and click-through so the page stays usable. */
let displayEl: HTMLDivElement | null = null
function applyDisplayOverlay(on: boolean): void {
  if (on) {
    if (displayEl) return
    try {
      const el = document.createElement('div')
      el.id = DISPLAY_ID
      el.setAttribute('popover', 'manual')
      el.setAttribute('aria-hidden', 'true')
      ;(document.body || document.documentElement).appendChild(el)
      ;(el as unknown as { showPopover?: () => void }).showPopover?.()
      displayEl = el
    } catch {
      /* popover unsupported / not connectable yet — the z-index fallback helps */
    }
  } else if (displayEl) {
    try {
      ;(displayEl as unknown as { hidePopover?: () => void }).hidePopover?.()
    } catch {
      /* ignore */
    }
    displayEl.remove()
    displayEl = null
  }
}

// --- Classic Web Typography & Controls -------------------------------------
// A pure-CSS layer that makes modern pages *read* older: period link colours,
// dotted focus rings and beveled native form controls at both levels, plus a
// serif body + system UI font at 'full' (older eras). No pixel processing.
function typographyCss(level: string | undefined): string {
  if (level !== 'light' && level !== 'full') return ''
  const rules: string[] = [
    // Period hyperlink colours, always underlined.
    'a:link{color:#0000ee!important;text-decoration:underline!important}',
    'a:visited{color:#551a8b!important}',
    'a:active{color:#ff0000!important}',
    // Pre-modern dotted focus ring.
    ':focus{outline:1px dotted #000!important;outline-offset:0!important}',
    // Beveled push-buttons (outset, inset while pressed).
    'button,input[type=button],input[type=submit],input[type=reset]{' +
      '-webkit-appearance:auto!important;appearance:auto!important;' +
      'border:2px outset #d4d0c8!important;border-radius:0!important;' +
      'background:#d4d0c8!important;color:#000!important;padding:1px 7px!important;' +
      "font-family:'Geneva','MS Sans Serif',Tahoma,Geneva,sans-serif!important;box-shadow:none!important}",
    'button:active,input[type=button]:active,input[type=submit]:active,input[type=reset]:active{' +
      'border-style:inset!important}',
    // Sunken text fields + selects.
    'input[type=text],input[type=search],input[type=email],input[type=url],' +
      'input[type=password],input[type=tel],input[type=number],textarea,select{' +
      '-webkit-appearance:auto!important;appearance:auto!important;' +
      'border:2px inset #d4d0c8!important;border-radius:0!important;' +
      'background:#fff!important;color:#000!important;box-shadow:none!important}'
  ]
  if (level === 'full') {
    // Older eras: Times body + a classic UI/monospace stack. (Icon-font glyphs
    // may fall back to letters — that's the 'era' trade-off; the milder 'light'
    // level leaves fonts untouched.)
    rules.push(
      "html,body,p,div,span,li,dd,dt,td,th,blockquote,figcaption{font-family:'Times New Roman',Times,Georgia,serif!important}",
      "h1,h2,h3,h4,h5,h6{font-family:'Times New Roman',Times,serif!important}",
      "code,pre,kbd,samp,tt{font-family:'Courier New',Courier,monospace!important}"
    )
  }
  return rules.join('')
}

// --- Period scrollbars (::-webkit-scrollbar) --------------------------------
// The web view's OWN scrollbars, restyled to a chosen OS look. Old browsers
// always showed a chunky, opaque scrollbar (never today's fading overlay), so
// we force a classic 16px bar and paint the track, thumb and arrow buttons to
// match the theme's era. The shapes follow the survey at
// https://scrollbars.matoseb.com, redrawn here as original CSS + inline SVG so
// no third-party sprite art ships. `!important` beats a site's own scrollbar
// rules (best-effort — a site's `!important` still wins, like the display FX).

/** Wrap an SVG body into a `url("data:…")` background value (w×h default 16). */
function svgBg(body: string, w = 16, h = 16): string {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='" + w + "' height='" + h + "'>" + body + '</svg>'
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")'
}
const triUp = (c: string): string => svgBg("<path d='M8 5 4 11h8z' fill='" + c + "'/>")
const triDn = (c: string): string => svgBg("<path d='M8 11 4 5h8z' fill='" + c + "'/>")
const triLf = (c: string): string => svgBg("<path d='M5 8 11 4v8z' fill='" + c + "'/>")
const triRt = (c: string): string => svgBg("<path d='M11 8 5 4v8z' fill='" + c + "'/>")
// A 3-line grip: horizontal lines for a vertical thumb, vertical for horizontal.
const gripH = (c: string): string =>
  svgBg(
    "<g fill='" + c + "'><rect x='4' y='6' width='8' height='1'/><rect x='4' y='8' width='8' height='1'/><rect x='4' y='10' width='8' height='1'/></g>"
  )
const gripV = (c: string): string =>
  svgBg(
    "<g fill='" + c + "'><rect x='6' y='4' width='1' height='8'/><rect x='8' y='4' width='1' height='8'/><rect x='10' y='4' width='1' height='8'/></g>"
  )
// A 4×4 stipple tile at 25% density (the System 7 track texture).
const stipple = (c: string): string =>
  svgBg(
    "<g fill='" +
      c +
      "'><rect width='1' height='1'/><rect x='2' y='1' width='1' height='1'/><rect y='2' width='1' height='1'/><rect x='2' y='3' width='1' height='1'/></g>",
    4,
    4
  )
// A 2×2 checkerboard at 50% density (the Windows 95 track texture).
const dither = (c: string): string =>
  svgBg("<g fill='" + c + "'><rect width='1' height='1'/><rect x='1' y='1' width='1' height='1'/></g>", 2, 2)
// The CRT scanline, baked onto scrollbar parts when the effect is on — a native
// scrollbar paints above the page DOM, so the page's CRT overlay can't cover it.
const CRT_SCAN = 'linear-gradient(rgba(0,0,0,0) 50%,rgba(0,0,0,.22) 50%)'
/** Background declaration for N image layers, with the CRT scanline optionally
 *  layered on top. `reps` matches `imgs`; layers get centred/auto sizing. */
function scanN(crt: boolean | undefined, imgs: string[], reps: string[]): string {
  if (crt) {
    return (
      'background-image:' + [CRT_SCAN, ...imgs].join(',') + '!important;' +
      'background-repeat:' + ['repeat', ...reps].join(',') + '!important;' +
      'background-position:' + ['0 0', ...imgs.map(() => 'center')].join(',') + '!important;' +
      'background-size:' + ['100% 3px', ...imgs.map(() => 'auto')].join(',') + '!important'
    )
  }
  return (
    'background-image:' + imgs.join(',') + '!important;' +
    'background-repeat:' + reps.join(',') + '!important;background-position:center!important'
  )
}
/** Append the scanline over a solid-colour part (a `background:<color>` decl). */
const scanSolid = (crt: boolean | undefined): string =>
  crt
    ? 'background-image:' + CRT_SCAN + '!important;background-repeat:repeat!important;background-position:0 0!important;background-size:100% 3px!important;'
    : ''
/** Two stacked background layers (glyph over fill) for a thumb or button. */
function layer(top: string, bottom: string, crt?: boolean): string {
  return scanN(crt, [top, bottom], ['no-repeat', 'repeat'])
}

function scrollbarCss(style: string | undefined, crt?: boolean): string {
  if (!style) return ''
  // Force a classic bar and set up one arrow button at each end (hide the extra
  // double-button slots so we don't get paired arrows).
  const base =
    '::-webkit-scrollbar{width:16px!important;height:16px!important}' +
    '::-webkit-scrollbar-button:vertical:start:increment,::-webkit-scrollbar-button:vertical:end:decrement,' +
    '::-webkit-scrollbar-button:horizontal:start:increment,::-webkit-scrollbar-button:horizontal:end:decrement{display:none!important}' +
    '::-webkit-scrollbar-button:vertical:decrement,::-webkit-scrollbar-button:vertical:increment{display:block!important;height:16px!important}' +
    '::-webkit-scrollbar-button:horizontal:decrement,::-webkit-scrollbar-button:horizontal:increment{display:block!important;width:16px!important}'

  // Mac OS 8/9 Platinum: a flat grey track, one arrow at each end, and a
  // periwinkle thumb with grip ridges. Colours sampled from the reference chart
  // (track #aaa, thumb #ccccff→#9896ff highlight, grip #6563cf, grey raised arrows).
  if (style === 'sys8') {
    const track = '#aaaaaa'
    const thumbV = 'linear-gradient(to bottom,#ccccff,#9896ff 52%,#8785e6)'
    const thumbHb = 'linear-gradient(to right,#ccccff,#9896ff 52%,#8785e6)'
    const btnFace = 'linear-gradient(to bottom,#ececec,#c8c8c8)'
    const btn = (sel: string, glyph: string): string =>
      sel +
      '{background:' +
      btnFace +
      '!important;border:1px solid #000!important;box-shadow:inset 1px 1px #fff,inset -1px -1px #808080!important;' +
      scanN(crt, [glyph], ['no-repeat']) +
      '}'
    return (
      base +
      '::-webkit-scrollbar{background:' + track + '!important}' +
      '::-webkit-scrollbar-track{background:' + track + '!important;' + scanSolid(crt) + 'box-shadow:inset 1px 0 #000,inset -1px 0 #000!important}' +
      '::-webkit-scrollbar-corner{background:' + track + '!important}' +
      '::-webkit-scrollbar-thumb{border:1px solid #000!important;min-height:20px!important}' +
      '::-webkit-scrollbar-thumb:vertical{' + layer(gripH('#6563cf'), thumbV, crt) + ';border:1px solid #000!important}' +
      '::-webkit-scrollbar-thumb:horizontal{' + layer(gripV('#6563cf'), thumbHb, crt) + ';border:1px solid #000!important}' +
      btn('::-webkit-scrollbar-button:vertical:decrement', triUp('#000')) +
      btn('::-webkit-scrollbar-button:vertical:increment', triDn('#000')) +
      btn('::-webkit-scrollbar-button:horizontal:decrement', triLf('#000')) +
      btn('::-webkit-scrollbar-button:horizontal:increment', triRt('#000'))
    )
  }

  // Mac OS X Aqua (after the community "Mac OS X Style" / Snow Leopard set): a
  // light-grey rounded trough and a glossy azure-gel capsule thumb — a soft
  // top-lit sheen over a bright azure body, edges rounded off. Both arrows paired
  // at the bottom. Blue tuned to the fig's Aqua controls (bright, not navy).
  if (style === 'aqua10') {
    // Measured off 10.x screenshots rather than guessed.
    //
    // The TUBE is not flat grey: across its width it runs from a dark hairline
    // at the near edge to near-white about four fifths over, then eases back —
    // which is what makes it read as concave.
    const tube =
      (d: string): string =>
        'linear-gradient(to ' + d + ',#b8b8b9 0,#c0c0c1 6%,#d3d4d3 22%,#e4e4e5 44%,#f5f6f6 64%,#fcfbfb 80%,#f3f4f5 92%,#efefef 100%)'
    // The capsule is SMOOTH — measured along its length the blue channel varies
    // by 3 steps out of 255 with no periodicity, so the ridges it seems to have
    // at a glance are not there. Do not add a ribbing layer.
    //
    // The GEL, straight off a cross-section of the real capsule (23 samples at
    // 2x, normalised): a navy rim, a light band, the characteristic darker WAIST
    // at two fifths, then a steady climb to the gloss at four fifths and a grey
    // rim on the far side. Aqua lights these capsules from the far edge, not the
    // near one. Stops are the measured values — not eyeballed approximations.
    const gel =
      (d: string): string =>
        'linear-gradient(to ' + d + ',#1438ad 0,#1539ac 5%,#7fa4d9 9%,#9fbee5 14%,#9bbbe6 23%,#94b6e6 32%,#6092dc 41%,#73a3e9 50%,#83b3f8 55%,#97c6fb 64%,#a5d8fb 73%,#b1e3fb 82%,#a8d9fb 91%,#5c5c5b 96%,#5c5c5c 100%)'
    // Arrows sit one at EACH end, on the same near-white as the tube — no boxes.
    const btnBox =
      'background:#fafafa!important;background-repeat:no-repeat!important;background-position:center!important'
    return (
      '::-webkit-scrollbar{width:16px!important;height:16px!important;background:#fafafa!important}' +
      // single arrow per end: hide the other half of each double-button pair
      '::-webkit-scrollbar-button:start:increment,::-webkit-scrollbar-button:end:decrement{display:none!important}' +
      '::-webkit-scrollbar-button:vertical:start:decrement,::-webkit-scrollbar-button:vertical:end:increment{display:block!important;height:15px!important;' + btnBox + '}' +
      '::-webkit-scrollbar-button:horizontal:start:decrement,::-webkit-scrollbar-button:horizontal:end:increment{display:block!important;width:15px!important;' + btnBox + '}' +
      '::-webkit-scrollbar-button:vertical:start:decrement{' + scanN(crt, [triUp('#555')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-button:vertical:end:increment{' + scanN(crt, [triDn('#555')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-button:horizontal:start:decrement{' + scanN(crt, [triLf('#555')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-button:horizontal:end:increment{' + scanN(crt, [triRt('#555')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-track{border-radius:8px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,.10)!important}' +
      '::-webkit-scrollbar-track:vertical{' + scanN(crt, [tube('right')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-track:horizontal{' + scanN(crt, [tube('bottom')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-corner{background:#fafafa!important}' +
      '::-webkit-scrollbar-thumb{border-radius:8px!important;min-height:30px!important;box-shadow:inset 0 0 0 1px rgba(21,56,172,.55)!important}' +
      '::-webkit-scrollbar-thumb:vertical{' + scanN(crt, [gel('right')], ['no-repeat']) + '}' +
      '::-webkit-scrollbar-thumb:horizontal{' + scanN(crt, [gel('bottom')], ['no-repeat']) + '}'
    )
  }

  // Windows XP Luna: cool light-blue gel with a grip, in a warm-grey tube.
  if (style === 'xp') {
    const grad = 'linear-gradient(to right,#8ea6ec 0,#c3d4fe 22%,#dcebff 45%,#bcd0f9 72%,#93abec 100%)'
    const trackGrad = 'linear-gradient(to right,#e9e6dc,#fbfbf7 55%,#efece4)'
    const bd = '#5f7fc8'
    const arrow = '#3f56a0'
    const grip = '#5872b8'
    const btn = (glyph: string, sel: string): string =>
      sel + '{' + layer(glyph, grad, crt) + ';border:1px solid ' + bd + '!important}'
    return (
      base +
      '::-webkit-scrollbar{background:#efece4!important}' +
      '::-webkit-scrollbar-track{' + scanN(crt, [trackGrad], ['repeat']) + '}::-webkit-scrollbar-corner{background:' + trackGrad + '!important}' +
      '::-webkit-scrollbar-thumb{border:1px solid ' + bd + '!important;min-height:28px!important}' +
      '::-webkit-scrollbar-thumb:vertical{' + layer(gripH(grip), grad, crt) + '}' +
      '::-webkit-scrollbar-thumb:horizontal{' + layer(gripV(grip), grad, crt) + '}' +
      btn(triUp(arrow), '::-webkit-scrollbar-button:vertical:decrement') +
      btn(triDn(arrow), '::-webkit-scrollbar-button:vertical:increment') +
      btn(triLf(arrow), '::-webkit-scrollbar-button:horizontal:decrement') +
      btn(triRt(arrow), '::-webkit-scrollbar-button:horizontal:increment')
    )
  }

  // Windows Vista / 7 "Aero" (2007): a pale glossy blue-white gel thumb with soft
  // rounded ends and a faint grip, in a near-white bluish track; light glass arrow
  // buttons with slim blue-grey chevrons. Lighter, rounder and glossier than XP
  // Luna. Colours tuned to the Aero scrollbar (matoseb chart + the Figma set).
  if (style === 'vista') {
    // Cross-section gel: bright glass edge → pale azure body. Vertical thumb reads
    // left→right, horizontal thumb top→bottom; buttons use the top-lit vertical gel.
    const gelV = 'linear-gradient(to right,#fbfdff 0,#e6f0fb 28%,#d3e2f7 52%,#c3d6f1 74%,#dcebfb 100%)'
    const gelH = 'linear-gradient(to bottom,#fbfdff 0,#e6f0fb 28%,#d3e2f7 52%,#c3d6f1 74%,#dcebfb 100%)'
    const trackV = 'linear-gradient(to right,#edf3fa,#fbfdff 50%,#edf3fa)'
    const trackH = 'linear-gradient(to bottom,#edf3fa,#fbfdff 50%,#edf3fa)'
    const bd = '#9fbbdf'
    const arrow = '#54708f'
    const grip = '#a2b6d4'
    const btn = (glyph: string, sel: string): string =>
      sel + '{' + layer(glyph, gelH, crt) + ';border:1px solid ' + bd + '!important}'
    return (
      base +
      '::-webkit-scrollbar{background:#f2f6fb!important}' +
      '::-webkit-scrollbar-track{' + scanN(crt, [trackV], ['repeat']) + '}' +
      '::-webkit-scrollbar-track:horizontal{' + scanN(crt, [trackH], ['repeat']) + '}' +
      '::-webkit-scrollbar-corner{background:#edf3fa!important}' +
      '::-webkit-scrollbar-thumb{border:1px solid ' + bd + '!important;border-radius:3px!important;min-height:28px!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.6)!important}' +
      '::-webkit-scrollbar-thumb:vertical{' + layer(gripH(grip), gelV, crt) + '}' +
      '::-webkit-scrollbar-thumb:horizontal{' + layer(gripV(grip), gelH, crt) + '}' +
      btn(triUp(arrow), '::-webkit-scrollbar-button:vertical:decrement') +
      btn(triDn(arrow), '::-webkit-scrollbar-button:vertical:increment') +
      btn(triLf(arrow), '::-webkit-scrollbar-button:horizontal:decrement') +
      btn(triRt(arrow), '::-webkit-scrollbar-button:horizontal:increment')
    )
  }

  // Windows 95/98/2000: a silver 50%-dithered track over white, a plain raised
  // silver thumb + arrow buttons with the canonical two-tone 3D bevel.
  if (style === 'w95') {
    const silver = '#c0c0c0'
    // The classic raised bevel: white/silver top-left, grey/black bottom-right.
    const raise =
      'box-shadow:inset -1px -1px #000,inset 1px 1px #c0c0c0,inset -2px -2px #808080,inset 2px 2px #fff!important;'
    const box = 'background:' + silver + '!important;' + raise
    const btn = (sel: string, glyph: string): string =>
      sel + '{' + box + scanN(crt, [glyph], ['no-repeat']) + '}'
    return (
      base +
      '::-webkit-scrollbar{background:#fff!important}' +
      '::-webkit-scrollbar-track{background:#fff!important;' + scanN(crt, [dither(silver)], ['repeat']) + '}' +
      '::-webkit-scrollbar-corner{background:' + silver + '!important}' +
      '::-webkit-scrollbar-thumb{' + box + scanSolid(crt) + 'min-height:20px!important}' +
      btn('::-webkit-scrollbar-button:vertical:decrement', triUp('#000')) +
      btn('::-webkit-scrollbar-button:vertical:increment', triDn('#000')) +
      btn('::-webkit-scrollbar-button:horizontal:decrement', triLf('#000')) +
      btn('::-webkit-scrollbar-button:horizontal:increment', triRt('#000'))
    )
  }

  // Classic Mac looks (System 7, and its 1-bit monochrome sibling for System 6).
  // Palette sampled from the reference sprite: a 25% grey stippled track, a grey
  // thumb with periwinkle grip ridges and bevel, lighter-grey boxed arrows. The
  // monochrome sibling reduces the same shapes to pure black on white.
  const mono = style === 'sys7mono'
  const ink = '#000'
  // Thumb: grey face, periwinkle grip + 3D bevel (light #ccccff / dark #333366).
  const thumbFace = mono ? '#fff' : '#aaaaaa'
  const ridge = mono ? '#000' : '#666699'
  const thumbBevel = mono ? '' : 'box-shadow:inset 1px 1px #ccccff,inset -1px -1px #333366!important;'
  // Arrow buttons: lighter grey face with a white/grey bevel.
  const btnFace = mono ? '#fff' : '#dddddd'
  const btnBevel = mono ? '' : 'box-shadow:inset 1px 1px #fff,inset -1px -1px #777!important;'
  // Stipple dots over an OPAQUE base (white for mono, #ddd for colour) — without
  // the base colour the 75%-transparent tile lets the page show through.
  const trackBase = mono ? '#fff' : '#dddddd'
  const trackFill = mono ? stipple('#000') : stipple('#777777')
  const btn = (sel: string, glyph: string): string =>
    sel +
    '{background:' +
    btnFace +
    '!important;border:1px solid ' +
    ink +
    '!important;' +
    btnBevel +
    scanN(crt, [glyph], ['no-repeat']) +
    '}'
  const thumb =
    'background:' + thumbFace + '!important;border:1px solid ' + ink + '!important;' + thumbBevel
  return (
    base +
    '::-webkit-scrollbar{background:' + trackBase + '!important}' +
    '::-webkit-scrollbar-track{background:' + trackBase + '!important;' + scanN(crt, [trackFill], ['repeat']) + ';box-shadow:inset 1px 0 #000,inset -1px 0 #000!important}' +
    '::-webkit-scrollbar-corner{background:' + thumbFace + '!important}' +
    '::-webkit-scrollbar-thumb{' + thumb + 'min-height:24px!important}' +
    '::-webkit-scrollbar-thumb:vertical{' + layer(gripH(ridge), thumbFace, crt) + ';' + thumbBevel + 'border:1px solid ' + ink + '!important}' +
    '::-webkit-scrollbar-thumb:horizontal{' + layer(gripV(ridge), thumbFace, crt) + ';' + thumbBevel + 'border:1px solid ' + ink + '!important}' +
    btn('::-webkit-scrollbar-button:vertical:decrement', triUp(ink)) +
    btn('::-webkit-scrollbar-button:vertical:increment', triDn(ink)) +
    btn('::-webkit-scrollbar-button:horizontal:decrement', triLf(ink)) +
    btn('::-webkit-scrollbar-button:horizontal:increment', triRt(ink))
  )
}

// --- CRT screen effect ------------------------------------------------------
// The per-page overlay must sit above ALL page content. A fixed pseudo-element
// on <html> loses to pages that establish their own stacking contexts, so we
// instead mount a real element into the browser TOP LAYER via the Popover API —
// it paints above everything without a `filter` (a filter on html would break
// the page's own position:fixed). pointer-events:none keeps the page clickable.
// The scanline / RGB-mask / vignette live on ::before/::after of that element
// (which also render in the top layer). The chrome renderer draws a matching
// overlay so the whole window reads as one CRT.
const CRT_ID = '__reframe_crt'
const CRT_CSS =
  '#' +
  CRT_ID +
  '{position:fixed!important;inset:0!important;margin:0!important;border:0!important;padding:0!important;' +
  'width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;' +
  'background:transparent!important;pointer-events:none!important;overflow:hidden!important;' +
  'z-index:2147483647!important;outline:0!important}' +
  '#' +
  CRT_ID +
  '::backdrop{background:transparent!important}' +
  '#' +
  CRT_ID +
  '::before{content:"";position:absolute;inset:0;pointer-events:none;' +
  'background:linear-gradient(rgba(18,16,16,0) 50%,rgba(0,0,0,.16) 50%),' +
  'linear-gradient(90deg,rgba(255,0,0,.05),rgba(0,255,0,.015),rgba(0,0,255,.05));' +
  'background-size:100% 3px,4px 100%;opacity:.96}' +
  '#' +
  CRT_ID +
  '::after{content:"";position:absolute;inset:0;pointer-events:none;' +
  'background:radial-gradient(ellipse at center,rgba(18,16,16,0) 55%,rgba(0,0,0,.16) 78%,rgba(0,0,0,.4) 100%)}' +
  '@keyframes reframe-crt-flicker{0%{opacity:.92}100%{opacity:1}}'

let crtEl: HTMLDivElement | null = null
function applyCrt(on: boolean | undefined): void {
  if (on) {
    if (crtEl) return
    try {
      const el = document.createElement('div')
      el.id = CRT_ID
      el.setAttribute('popover', 'manual')
      el.setAttribute('aria-hidden', 'true')
      ;(document.body || document.documentElement).appendChild(el)
      // Moves the element into the top layer, above every page stacking context.
      ;(el as unknown as { showPopover?: () => void }).showPopover?.()
      crtEl = el
    } catch {
      /* Popover unsupported / not connectable yet — the z-index fallback in
         CRT_CSS still helps on simple pages */
    }
  } else if (crtEl) {
    try {
      ;(crtEl as unknown as { hidePopover?: () => void }).hidePopover?.()
    } catch {
      /* ignore */
    }
    crtEl.remove()
    crtEl = null
  }
}

/** One inserted-CSS layer. `css` is what is in the frame right now, or null
 *  while nothing is — including after a failed insert, so the next broadcast
 *  installs it instead of believing it is already there. */
type Layer = { key: string | null; css: string | null }
const layers: Record<'filter' | 'typo' | 'scroll' | 'crt', Layer> = {
  filter: { key: null, css: null },
  typo: { key: null, css: null },
  scroll: { key: null, css: null },
  crt: { key: null, css: null }
}

/**
 * Swap a layer only when its OWN css changed.
 *
 * Every display broadcast reaches every open tab, and this used to drop all four
 * styles and rebuild the active ones — so changing the scrollbar look also
 * re-made the colour filter and the typography on every page. The four layers
 * target disjoint selectors, so re-inserting one of them last does not change
 * how the cascade resolves.
 */
function setLayer(l: Layer, css: string): void {
  if (l.css === css) return
  if (l.key) {
    try {
      webFrame.removeInsertedCSS(l.key)
    } catch {
      /* frame gone — ignore */
    }
    l.key = null
  }
  l.css = css
  if (!css) return
  try {
    l.key = webFrame.insertCSS(css)
  } catch {
    /* insertCSS unavailable this early — forget it so the next call retries */
    l.css = null
  }
}

export function applyDisplay(
  mode: {
    depth?: string
    dither?: boolean
    typo?: string
    scrollbar?: string
    crt?: boolean
    crtStatic?: boolean
  } | null
): void {
  const fcss = displayCss(mode)
  setLayer(layers.filter, fcss)
  applyDisplayOverlay(!!fcss)
  setLayer(layers.typo, typographyCss(mode?.typo))
  setLayer(layers.scroll, scrollbarCss(mode?.scrollbar, mode?.crt))
  setLayer(
    layers.crt,
    mode?.crt
      ? mode.crtStatic
        ? CRT_CSS
        : CRT_CSS +
          '#' +
          CRT_ID +
          '::before{animation:reframe-crt-flicker .12s steps(2) infinite}'
      : ''
  )
  applyCrt(mode?.crt)
}

// Read the mode for THIS origin synchronously at document-start (before first
// paint) so a per-site override lands without a flash.
try {
  applyDisplay(ipcRenderer.sendSync('page:getDisplay', location.origin))
} catch {
  /* main handler not ready — the broadcast below will catch us up */
}
// At document-start there is nothing to hang the overlays on yet, so only their
// CSS can land; mount the elements as soon as the document exists. Without this
// the colour effect and the CRT stay invisible on a freshly loaded page until
// the next broadcast happens to come along.
try {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      applyDisplayOverlay(!!layers.filter.css)
      applyCrt(!!layers.crt.css)
    },
    { once: true }
  )
} catch {
  /* no document (never in a real preload) — the broadcast below still applies */
}
// …and react to live changes (Settings toggles) without a reload.
ipcRenderer.on('page:setDisplay', (_e, mode) => applyDisplay(mode))

let accumX = 0
let accumY = 0
let last = 0
let fired = false

const RESET_MS = 220 // a pause this long starts a fresh gesture
const TRIGGER_PX = 110 // horizontal travel needed to navigate

window.addEventListener(
  'wheel',
  (e: WheelEvent) => {
    const now = Date.now()
    if (now - last > RESET_MS) {
      accumX = 0
      accumY = 0
      fired = false
    }
    last = now
    accumX += e.deltaX
    accumY += e.deltaY
    if (fired) return
    // clearly horizontal, and far enough
    if (Math.abs(accumX) < TRIGGER_PX) return
    if (Math.abs(accumX) < Math.abs(accumY) * 1.6) return
    // don't steal the gesture while the page can still scroll that way
    const el = document.scrollingElement || document.documentElement
    const canLeft = el ? el.scrollLeft > 0 : false
    const canRight = el ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : false
    if (accumX < 0 && canLeft) return
    if (accumX > 0 && canRight) return
    fired = true
    // swipe right (deltaX < 0) → Back; swipe left (deltaX > 0) → Forward
    ipcRenderer.send('page:swipe', accumX < 0 ? 'back' : 'forward')
  },
  { passive: true, capture: true }
)
