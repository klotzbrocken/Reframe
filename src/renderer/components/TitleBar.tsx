import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  maximized: boolean
  /** Override the close button (e.g. quit vs minimize per settings). */
  onClose?: () => void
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
export function TitleBar({ title, maximized, onClose, rightExtra }: Props) {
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

  // Left button only, and never from a control — the window buttons have to
  // stay clickable.
  const beginDrag = (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('button, input, select, a, .ow-tabstrip')) return
    dragging.current = true
    void window.oldweb.startWindowDrag()
  }

  return (
    <div className="ow-titlebar" onMouseDown={beginDrag}>
      <span className="ow-titlebar__icon" aria-hidden />
      <span className="ow-titlebar__text">{title}</span>
      {rightExtra}
      <div className="ow-titlebar__controls">
        <button
          className="ow-winbtn"
          data-control="minimize"
          title="Minimize"
          onClick={() => window.oldweb.minimizeWindow()}
        />
        <button
          className="ow-winbtn"
          data-control={maximized ? 'restore' : 'maximize'}
          title={maximized ? 'Restore' : 'Maximize'}
          onClick={() => window.oldweb.toggleMaximizeWindow()}
        />
        <button
          className="ow-winbtn"
          data-control="close"
          title="Close"
          onClick={() => (onClose ? onClose() : window.oldweb.closeWindow())}
        />
      </div>
    </div>
  )
}
