import { useEffect, useRef, useState } from 'react'
import type { BrowserToolbarDef, ToolbarMenuEntry } from '../shell/browserToolbars'
import { requestChromeTop } from '../shell/chromeTop'

/**
 * One third-party toolbar band (Yahoo! Companion, eBay Toolbar…). Which bands
 * exist is decided in App via `toolbarsFor`; this only draws one.
 *
 * Two shapes, both from the period screenshot this was rebuilt from: Yahoo!
 * puts a raised, black-outlined Search button beside the field, eBay makes the
 * field a combo box and searches from a flat button in the button row.
 *
 * Drop-downs are positioned `fixed` at the button's screen box, like the
 * bookmark-bar folders, so the band's own overflow can't clip them.
 */
export function BrowserToolbar({
  def,
  onNavigate
}: {
  def: BrowserToolbarDef
  onNavigate: (url: string) => void
}) {
  const [query, setQuery] = useState('')
  const [ticker, setTicker] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [overflow, setOverflow] = useState(false)
  const bandRef = useRef<HTMLDivElement>(null)

  // The band clips its overflow, so watch for the row no longer fitting.
  useEffect(() => {
    const el = bandRef.current
    if (!el) return
    const check = (): void => setOverflow(el.scrollWidth > el.clientWidth + 1)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Float the chrome above the page while a drop-down is open. Each band keeps
  // its own reason, so two bands can't switch each other's float off.
  const topReason = `xbar:${def.id}`
  useEffect(() => {
    requestChromeTop(topReason, open !== null)
  }, [topReason, open])
  // Release on unmount too: a drop-down open when the band disappears (theme
  // switch, Settings) would otherwise leave the chrome floating above the page
  // for good, with the page unclickable behind it.
  useEffect(() => () => requestChromeTop(topReason, false), [topReason])

  useEffect(() => {
    if (open === null) return
    const close = (): void => setOpen(null)
    // Escape as well: a menu opened from the keyboard has to close without a mouse.
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  /** Position a drop-down at its button and toggle it. */
  const toggleAt = (el: HTMLElement, key: string): void => {
    const r = el.getBoundingClientRect()
    setPos({ left: Math.round(r.left), top: Math.round(r.bottom) })
    setOpen((o) => (o === key ? null : key))
  }

  // Enter/Space on a focused button arrives as a click with detail 0; a real
  // mouse click has already opened the menu on mousedown.
  const keyActivated = (e: React.MouseEvent): boolean => e.detail === 0

  const go = (url: string): void => {
    setOpen(null)
    onNavigate(url)
  }

  /** Run the field's query; an empty field falls back to the given page. */
  const runSearch = (fallback?: string): void => {
    const q = query.trim()
    if (q) go(def.search.url(q))
    else if (fallback) go(fallback)
  }

  const dropdown = (menu: ToolbarMenuEntry[]) => (
    <div
      className="ow-xbar-menu"
      style={pos ? { position: 'fixed', left: pos.left, top: pos.top } : undefined}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {menu.map((m) => (
        <button key={m.url} type="button" className="ow-xbar-menu__item" onClick={() => go(m.url)}>
          {m.label}
        </button>
      ))}
    </div>
  )

  const caret = (
    key: string,
    menu: ToolbarMenuEntry[],
    title: string,
    combo = false,
    raised = false
  ) => (
    <>
      <button
        type="button"
        className={
          'ow-xbar-caret' +
          (combo ? ' ow-xbar-caret--combo' : '') +
          (raised ? ' ow-xbar-caret--raised' : '')
        }
        title={`${title} options`}
        aria-label={`${title} options`}
        aria-expanded={open === key}
        onMouseDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation() // don't let the document-close handler fire first
          toggleAt(e.currentTarget, key)
        }}
        onClick={(e) => keyActivated(e) && toggleAt(e.currentTarget, key)}
      >
        <span className="ow-xbar-caret__mark" aria-hidden />
      </button>
      {/* After the button, so Tab walks into the menu. It is positioned
          `fixed`, so where it sits in the flex row makes no difference. */}
      {open === key && dropdown(menu)}
    </>
  )

  const renderButton = (b: (typeof def.buttons)[number]) => (
    <span className="ow-xbar-item" key={b.label || b.url}>
      <button
        type="button"
        className={
          'ow-xbar-btn' +
          (b.raised ? ' ow-xbar-btn--raised' : '') +
          (b.label ? '' : ' ow-xbar-btn--icon')
        }
        title={b.label || def.logo.alt}
        aria-label={b.label || undefined}
        onClick={b.submit ? () => runSearch(b.url) : b.url ? () => go(b.url as string) : undefined}
      >
        {b.icon && (
          <span
            className="ow-xbar-btn__icon"
            style={{ backgroundImage: `url("${b.icon}")` }}
            aria-hidden
          />
        )}
        {b.label}
      </button>
      {b.menu && caret(b.label || 'more', b.menu, b.label || def.logo.alt)}
    </span>
  )

  const field = (
    <input
      className="ow-xbar-field"
      type="text"
      value={query}
      aria-label={`Search ${def.logo.alt}`}
      onChange={(e) => setQuery(e.target.value)}
    />
  )

  /** The overflow menu hangs left of its button, unlike the carets' menus. */
  const openMore = (el: HTMLElement): void => {
    const r = el.getBoundingClientRect()
    setPos({ left: Math.round(r.left) - 120, top: Math.round(r.bottom) })
    setOpen((o) => (o === 'more' ? null : 'more'))
  }

  /** Every button's primary target, for the overflow chevron's menu. */
  const allEntries = def.buttons
    .filter((b) => b.url)
    .map((b) => ({ label: b.label || def.logo.alt, url: b.url as string }))

  return (
    <div className="ow-xbar" data-toolbar={def.id} ref={bandRef}>
      <span className="ow-xbar-grip" aria-hidden />

      <button
        type="button"
        className="ow-xbar-logo"
        title={def.logo.alt}
        aria-label={def.logo.alt}
        style={{ backgroundImage: `url("${def.logo.src}")`, width: def.logo.width }}
        onClick={() => go(def.logo.url)}
      />
      {def.logo.menu && caret('logo', def.logo.menu, def.logo.alt)}

      {def.buttons.filter((b) => b.beforeField).map(renderButton)}

      <form
        className="ow-xbar-search"
        onSubmit={(e) => {
          e.preventDefault()
          runSearch()
        }}
      >
        {/* Yahoo's is a plain field; eBay's is a combo box, so its drop-down
            button sits inside the sunken frame, flush to the right edge. */}
        {def.search.label ? (
          field
        ) : (
          <span className="ow-xbar-combo">
            {field}
            {def.search.menu && caret('search', def.search.menu, 'Search', true)}
          </span>
        )}
        {def.search.label && (
          <button type="submit" className="ow-xbar-btn ow-xbar-btn--raised">
            {def.search.label}
          </button>
        )}
      </form>
      {def.search.label &&
        def.search.menu &&
        caret('search', def.search.menu, def.search.label, false, true)}

      {def.quotes && (
        <form
          className="ow-xbar-search"
          onSubmit={(e) => {
            e.preventDefault()
            const t = ticker.trim()
            if (t) go(def.quotes!.url(t))
          }}
        >
          <input
            className="ow-xbar-field ow-xbar-field--quotes"
            type="text"
            value={ticker}
            aria-label="Stock quote symbol"
            onChange={(e) => setTicker(e.target.value)}
          />
        </form>
      )}
      {def.quotes?.menu && caret('quotes', def.quotes.menu, 'Quotes')}

      {def.buttons.filter((b) => !b.beforeField).map(renderButton)}

      {/* The ">>" chevron the originals showed once the row ran out of room. */}
      {overflow && (
        <>
          <button
            type="button"
            className="ow-xbar-more"
            title="More"
            aria-label="More toolbar buttons"
            aria-expanded={open === 'more'}
            onMouseDown={(e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              openMore(e.currentTarget)
            }}
            onClick={(e) => keyActivated(e) && openMore(e.currentTarget)}
          >
            »
          </button>
          {open === 'more' && dropdown(allEntries)}
        </>
      )}
    </div>
  )
}
