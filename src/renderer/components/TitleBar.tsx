import { useEffect, useRef, type ReactNode } from 'react'

/** The three window controls, in the order the DOM renders them. */
export type WindowControl = 'minimize' | 'maximize' | 'close'
const WIN_ORDER: WindowControl[] = ['minimize', 'maximize', 'close']

/** What the last control actually does — Reframe never just closes the window:
 *  per Settings it quits the app or drops it to the Dock / taskbar. The tooltip
 *  and the accessible name have to say which. */
const CLOSE_LABEL: Record<'close' | 'quit' | 'minimize', string> = {
  close: 'Close window',
  quit: 'Quit Reframe',
  minimize: 'Minimize'
}

/** Everything in the caption that handles its own clicks: the window buttons,
 *  the tab strip with its new-tab button (Chrome 1 puts both in the caption),
 *  Camino's toolbar pill. Dragging and the zoom double-click skip these. */
const PASSTHROUGH = 'button, input, select, a, .ow-tabstrip'

/** macOS is the platform where we move the window ourselves — the same test
 *  App.tsx uses for `data-manual-drag`. */
const MANUAL_DRAG = navigator.userAgent.includes('Macintosh')

interface Props {
  title: string
  maximized: boolean
  /** Override the close button (e.g. quit vs minimize per settings). */
  onClose?: () => void
  /** Which window action `onClose` performs, for the button's name and tooltip. */
  closeAction?: 'close' | 'quit' | 'minimize'
  /** The controls left to right as the theme shows them (Mac themes put the
   *  close box first). The DOM follows it, so Tab walks the caption the way it
   *  looks. Defaults to the Windows order. */
  controlOrder?: WindowControl[]
  /** Optional extra control on the right of the title bar (Camino's toolbar pill). */
  rightExtra?: ReactNode
}

/**
 * The window title bar. The window is frameless, so this is where window
 * controls live. Themes style .ow-titlebar however they like — the IE5 theme
 * renders a Win98 navy gradient bar with raised control buttons.
 *
 * Dragging: `-webkit-app-region: drag` is still declared in CSS and is what
 * moves the window on Windows and Linux. On macOS it never reaches the window
 * — the chrome is a WebContentsView inside a BaseWindow — so the press is
 * handed to the main process, which follows the cursor itself. That call is a
 * no-op off macOS, so the two never both move the window.
 */
export function TitleBar({
  title,
  maximized,
  onClose,
  closeAction = 'close',
  controlOrder,
  rightExtra
}: Props) {
  const dragging = useRef(false)

  // The button can come up anywhere, including outside the window, so the end
  // of the drag is watched on the document rather than on the title bar.
  useEffect(() => {
    const end = (): void => {
      if (!dragging.current) return
      dragging.current = false
      void window.oldweb.endWindowDrag()
    }
    document.addEventListener('mouseup', end)
    window.addEventListener('blur', end)
    return () => {
      document.removeEventListener('mouseup', end)
      window.removeEventListener('blur', end)
      end()
    }
  }, [])

  /** A press on the caption itself, not on something that handles its own. */
  const onFreeArea = (e: React.MouseEvent): boolean =>
    !(e.target as HTMLElement).closest(PASSTHROUGH)

  // Left button only, and never from a control — the window buttons have to
  // stay clickable.
  const beginDrag = (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    if (!onFreeArea(e)) return
    dragging.current = true
    void window.oldweb.startWindowDrag()
  }

  // Double-click the free caption to zoom, as every desktop does. Only on the
  // manual path: Windows and Linux get this from the native drag region, and
  // both would fire. The drag that the first press starts moves nothing, because
  // a press under three points is not a drag (BrowserShell.startWindowDrag).
  const zoomOnDoubleClick = (e: React.MouseEvent): void => {
    if (!MANUAL_DRAG || !onFreeArea(e)) return
    void window.oldweb.toggleMaximizeWindow()
  }

  // A manifest is data out of a theme folder: keep the theme's sequence, drop
  // anything that is not a control, and fall back to the Windows order.
  const wanted = (Array.isArray(controlOrder) ? controlOrder : []).filter(
    (c, i, a) => WIN_ORDER.includes(c) && a.indexOf(c) === i
  )
  const controls = wanted.length ? wanted : WIN_ORDER

  const control = (c: WindowControl): ReactNode => {
    if (c === 'minimize')
      return (
        <button
          key="minimize"
          className="ow-winbtn"
          data-control="minimize"
          title="Minimize"
          aria-label="Minimize"
          onClick={() => window.oldweb.minimizeWindow()}
        />
      )
    if (c === 'maximize') {
      const label = maximized ? 'Restore' : 'Maximize'
      return (
        <button
          key="maximize"
          className="ow-winbtn"
          data-control={maximized ? 'restore' : 'maximize'}
          title={label}
          aria-label={label}
          onClick={() => window.oldweb.toggleMaximizeWindow()}
        />
      )
    }
    const label = CLOSE_LABEL[closeAction]
    return (
      <button
        key="close"
        className="ow-winbtn"
        data-control="close"
        title={label}
        aria-label={label}
        onClick={() => (onClose ? onClose() : window.oldweb.closeWindow())}
      />
    )
  }

  return (
    <div className="ow-titlebar" onMouseDown={beginDrag} onDoubleClick={zoomOnDoubleClick}>
      <span className="ow-titlebar__icon" aria-hidden />
      <span className="ow-titlebar__text">{title}</span>
      {rightExtra}
      <div className="ow-titlebar__controls">{controls.map(control)}</div>
    </div>
  )
}
