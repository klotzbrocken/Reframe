// Bump WHATS_NEW_VERSION whenever the notes below change — App.tsx shows this
// dialog automatically once per version (tracked in localStorage), and it's also
// reachable any time from the Reframe ▸ What's New menu.
export const WHATS_NEW_VERSION = '1.19.0'

const KOFI = 'https://ko-fi.com/N4N11K1NC'

const NOTES: { title: string; body: string }[] = [
  {
    title: 'Three more browsers',
    body: 'Google Chrome 1.0 from 2008, with the tab sitting up in the window caption and a new‑tab page built from your own history and bookmarks. Konqueror on KDE 2.0, which puts a navigator tree beside the document instead of a tab strip. And Opera 9.2, whose nine Speed Dial slots work the period way — type a bare digit in the address bar and that slot opens. The picker now sorts every theme into Windows, Mac & misc and Unix / KDE.'
  },
  {
    title: 'The toolbars nobody misses, back on purpose',
    body: 'Yahoo! Companion and the eBay band, rebuilt from a period screenshot. Switch them on in Settings — each one only turns up on the browsers that could plausibly have carried it.'
  },
  {
    title: 'Title bars that behave like their era',
    body: 'Windows 98, Luna and Vista glass can now be the bar for every theme that does not draw its own. The bar dims when the window is not the active one, a double‑click on the free title area zooms, and the window controls sit in the order you see them, so the keyboard walks them that way too. The last button finally says what it does: Reframe never closed just a window, it quits or minimises.'
  },
  {
    title: 'Quieter in the background',
    body: 'A tab can be sent to sleep from its right‑click menu and hands its memory back — 97 MiB in the middle of our measurements. The CRT effect has a static mode that costs a fifth of what the animated one does. Dragging a window no longer wakes the window system 58 times a second while the pointer stands still, and the pictures the share sheet takes are a quarter of their old size.'
  },
  {
    title: 'The quick controls and Settings read as one card',
    body: 'Year and month each take a single row in the flyout, and the month bars are the control now — the second slider is gone without anything going with it, and the arrow keys walk the strip. Settings uses the same card, the same type and the same spacing. Also fixed: AOL showed the desktop through its own workspace, and the startup picture is new.'
  }
]

interface Props {
  onClose: () => void
  onOpenExternal: (url: string) => void
}

export function WhatsNewDialog({ onClose, onOpenExternal }: Props) {
  return (
    <div className="ow-dialog-backdrop" onMouseDown={onClose}>
      <div className="ow-dialog" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ow-dialog__title">What’s New in Reframe {WHATS_NEW_VERSION}</div>
        <div className="ow-dialog__body">
          <ul className="ow-whatsnew">
            {NOTES.map((n) => (
              <li key={n.title}>
                <b>{n.title}</b>
                <span>{n.body}</span>
              </li>
            ))}
          </ul>

          <p className="ow-dialog__legal" style={{ marginTop: 0 }}>
            Thanks for using Reframe — a fan-made homage to the browsers we grew up with.
            If it made you smile, you can support the project:
          </p>

          <a
            className="ow-kofi"
            href={KOFI}
            onClick={(e) => {
              e.preventDefault()
              onOpenExternal(KOFI)
            }}
          >
            <img
              src="https://storage.ko-fi.com/cdn/kofi2.png?v=6"
              height={36}
              alt="Buy Me a Coffee at ko-fi.com"
            />
          </a>
        </div>
        <div className="ow-dialog__buttons">
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
