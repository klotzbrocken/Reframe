// Bump WHATS_NEW_VERSION whenever the notes below change — App.tsx shows this
// dialog automatically once per version (tracked in localStorage), and it's also
// reachable any time from the Reframe ▸ What's New menu.
export const WHATS_NEW_VERSION = '1.16.0'

const KOFI = 'https://ko-fi.com/N4N11K1NC'

const NOTES: { title: string; body: string }[] = [
  {
    title: 'Three more browsers',
    body: 'Netscape Navigator 9 arrives twice — once for Mac OS X in brushed silver, once for Windows Vista behind Aero glass. Same release, same engine underneath, two completely different ideas of what a window is. Alongside them, Internet Explorer 8 on Windows 7: the Back and Forward pearls, Refresh and Stop tucked into the address field, and the tab row sharing its line with the command bar.'
  },
  {
    title: 'Every theme brings its own icon',
    body: 'Switch theme and the icon in the Dock or the taskbar changes with it — all 28 of them now, drawn from the original installers wherever one survives. The app’s own file icon is unchanged; only the running one follows the theme.'
  },
  {
    title: 'The Explorer Bar',
    body: 'Internet Explorer 5.1 for Mac gets the side panel back: Favorites, History, Search, Scrapbook and Page Holder, opened from the vertical tabs at the left edge. Scrapbook keeps a picture of a page so you can find it again by sight; Page Holder pins one page’s links while you follow them in the main window.'
  },
  {
    title: 'A shorter theme menu',
    body: 'The theme list in each browser’s Help menu is now two submenus, Windows and Mac & misc, instead of one list longer than the screen. A submenu with no room to its right opens to the left.'
  },
  {
    title: 'The flyout holds still',
    body: 'The month slider used to appear out of nowhere when you started time‑travelling, which moved the year slider out from under the pointer. It is always there now, greyed out until you pick a year. The year readout is smaller, and the selected platform tab is no longer easy to miss.'
  },
  {
    title: 'Fixes',
    body: 'A stray pixel column in the Internet Explorer 5.1 artwork drew a thin line beside the spinning “e” whenever it was at rest. Colour depth no longer blanks big pages. And the address bar in the Netscape 9 themes no longer takes on the colour of whatever site you are looking at.'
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
