import { useCallback, useEffect, useRef, useState } from 'react'
import type { HeldPage, ScrapCapture } from '../../shared/types'
import type { PanelEntry } from './Panel'

/**
 * Internet Explorer 5 for Mac OS X — the Explorer Bar.
 *
 * A panel docked at the left edge with five sections, opened from a vertical
 * tab strip. Favorites and History read the stores the rest of the app already
 * keeps. Search navigates the main view. Scrapbook and Page Holder are the two
 * that had no equivalent anywhere else: Scrapbook kept thumbnails of pages you
 * wanted back later, and Page Holder pinned one page so you could follow its
 * links without losing it.
 *
 * The bar is chrome, so it sits inside the measured content box — App reports
 * `.ow-content`'s rect as the engine's insets, which means docking this beside
 * it moves the page view across on its own, with no main-process change.
 *
 * Everything reaching this component from a page — held titles, link text,
 * hrefs — is page-authored. It is rendered as text only, never as markup.
 */

export type ExplorerSection = 'favorites' | 'history' | 'search' | 'scrapbook' | 'holder'

const SECTIONS: { id: ExplorerSection; label: string }[] = [
  { id: 'favorites', label: 'Favorites' },
  { id: 'history', label: 'History' },
  { id: 'search', label: 'Search' },
  { id: 'scrapbook', label: 'Scrapbook' },
  { id: 'holder', label: 'Page Holder' }
]

export interface Scrap {
  title: string
  url: string
  thumb: string
  saved: string
}

/** Scrapbook entries live in localStorage, so the list is capped — a thumbnail
 *  is a few KB and the quota is not ours alone. */
const SCRAP_KEY = 'reframe.scrapbook'
const SCRAP_MAX = 24

function loadScraps(): Scrap[] {
  try {
    return JSON.parse(localStorage.getItem(SCRAP_KEY) || '[]') as Scrap[]
  } catch {
    return []
  }
}

export function ExplorerBar({
  section,
  onSection,
  favorites,
  history,
  activeTabId,
  onNavigate,
  onClose
}: {
  /** null = collapsed: the tab strip shows, the panel does not. */
  section: ExplorerSection | null
  onSection: (s: ExplorerSection) => void
  favorites: PanelEntry[]
  history: PanelEntry[]
  activeTabId: number | null
  onNavigate: (url: string) => void
  onClose: () => void
}) {
  const [scraps, setScraps] = useState<Scrap[]>(loadScraps)
  const [held, setHeld] = useState<HeldPage | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      localStorage.setItem(SCRAP_KEY, JSON.stringify(scraps))
    } catch {
      /* quota or private mode — the bar still works, it just forgets */
    }
  }, [scraps])

  useEffect(() => {
    if (section === 'search') searchRef.current?.focus()
  }, [section])

  const addScrap = useCallback(async () => {
    if (activeTabId == null || busy) return
    setBusy(true)
    try {
      const r: ScrapCapture = await window.oldweb.captureThumb(activeTabId)
      if (r.thumb && r.url)
        setScraps((s) =>
          [
            { title: r.title || r.url || '', url: r.url || '', thumb: r.thumb || '', saved: today() },
            ...s.filter((x) => x.url !== r.url)
          ].slice(0, SCRAP_MAX)
        )
    } finally {
      setBusy(false)
    }
  }, [activeTabId, busy])

  const holdPage = useCallback(async () => {
    if (activeTabId == null || busy) return
    setBusy(true)
    try {
      setHeld(await window.oldweb.pageLinks(activeTabId))
    } finally {
      setBusy(false)
    }
  }, [activeTabId, busy])

  const runSearch = (): void => {
    const q = query.trim()
    if (q) onNavigate('https://duckduckgo.com/?q=' + encodeURIComponent(q))
  }

  return (
    <div className="ow-exbar">
      <div className="ow-exbar__tabs" role="tablist">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            className={'ow-exbar__tab' + (section === s.id ? ' is-sel' : '')}
            onClick={() => (section === s.id ? onClose() : onSection(s.id))}
          >
            <span className="ow-exbar__tabtext">{s.label}</span>
          </button>
        ))}
      </div>

      {section !== null && (
      <div className="ow-exbar__panel">
        <div className="ow-exbar__hd">
          <span className="ow-exbar__title">
            {SECTIONS.find((s) => s.id === section)?.label}
          </span>
          <button
            type="button"
            className="ow-exbar__close"
            title="Close the Explorer Bar"
            aria-label="Close the Explorer Bar"
            onClick={onClose}
          />
        </div>

        <div className="ow-exbar__body">
          {section === 'favorites' && <LinkList entries={favorites} onNavigate={onNavigate} />}
          {section === 'history' && <LinkList entries={history} onNavigate={onNavigate} showLast />}

          {section === 'search' && (
            <div className="ow-exbar__search">
              <input
                ref={searchRef}
                type="text"
                className="ow-exbar__field"
                value={query}
                placeholder="Search the web"
                aria-label="Search the web"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runSearch()}
              />
              <button type="button" className="ow-exbar__go" onClick={runSearch}>
                Search
              </button>
              <p className="ow-exbar__note">
                Results open in the main window, with the bar still beside them.
              </p>
            </div>
          )}

          {section === 'scrapbook' && (
            <>
              <button
                type="button"
                className="ow-exbar__action"
                disabled={activeTabId == null || busy}
                onClick={() => void addScrap()}
              >
                {busy ? 'Saving…' : 'Add this page'}
              </button>
              {scraps.length === 0 ? (
                <p className="ow-exbar__empty">
                  Nothing saved yet. A scrap keeps a picture of the page so you can find it
                  again by sight.
                </p>
              ) : (
                <div className="ow-exbar__scraps">
                  {scraps.map((s) => (
                    <div key={s.url} className="ow-exbar__scrap">
                      <img
                        src={s.thumb}
                        alt=""
                        className="ow-exbar__shot"
                        onClick={() => onNavigate(s.url)}
                      />
                      <div className="ow-exbar__scrapmeta">
                        <span className="ow-exbar__scraptitle" onClick={() => onNavigate(s.url)}>
                          {s.title}
                        </span>
                        <span className="ow-exbar__scrapdate">{s.saved}</span>
                      </div>
                      <button
                        type="button"
                        className="ow-exbar__drop"
                        title="Remove"
                        aria-label={'Remove ' + s.title}
                        onClick={() => setScraps((all) => all.filter((x) => x.url !== s.url))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {section === 'holder' && (
            <>
              <button
                type="button"
                className="ow-exbar__action"
                disabled={activeTabId == null || busy}
                onClick={() => void holdPage()}
              >
                {busy ? 'Reading…' : held ? 'Hold this page instead' : 'Hold this page'}
              </button>
              {held?.error && <p className="ow-exbar__empty">{held.error}</p>}
              {!held && (
                <p className="ow-exbar__empty">
                  Hold a page and its links stay here while you follow them in the main
                  window — the page you came from never scrolls away.
                </p>
              )}
              {held && !held.error && (
                <>
                  <div className="ow-exbar__heldhd" title={held.url}>
                    {held.title || held.url}
                  </div>
                  {held.links?.length === 0 ? (
                    <p className="ow-exbar__empty">No links on that page.</p>
                  ) : (
                    <div className="ow-exbar__rows">
                      {held.links?.map((l, i) => (
                        <button
                          key={l.href + i}
                          type="button"
                          className="ow-exbar__row"
                          title={l.href}
                          onClick={() => onNavigate(l.href)}
                        >
                          {l.text}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
      )}
    </div>
  )
}

function today(): string {
  return new Date().toLocaleDateString(undefined, { day: '2-digit', month: 'short' })
}

function LinkList({
  entries,
  onNavigate,
  showLast
}: {
  entries: PanelEntry[]
  onNavigate: (url: string) => void
  showLast?: boolean
}) {
  if (entries.length === 0) return <p className="ow-exbar__empty">Nothing here yet.</p>
  return (
    <div className="ow-exbar__rows">
      {entries.map((e, i) => (
        <button
          key={e.url + i}
          type="button"
          className="ow-exbar__row"
          title={e.url}
          onClick={() => onNavigate(e.url)}
        >
          <span className="ow-exbar__rowtitle">{e.title || e.url}</span>
          {showLast && e.last && <span className="ow-exbar__rowlast">{e.last}</span>}
        </button>
      ))}
    </div>
  )
}
