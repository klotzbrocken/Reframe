import { useEffect, useRef, useState, type ReactNode } from 'react'
import { requestChromeTop } from '../shell/chromeTop'

export type MenuItem =
  | { type: 'sep' }
  | { type: 'title'; label: string }
  | { type: 'item'; label: string; checked?: boolean; disabled?: boolean; onSelect?: () => void }
  /** A nested menu, opened by hovering the parent — what a period menu did.
   *  Nesting deeper works, but nothing needs more than one level today. */
  | { type: 'submenu'; label: string; items: MenuItem[] }

export interface Menu {
  name: string
  items: MenuItem[]
}

/** One dropdown row. `close` shuts the whole menu after a selection — a click
 *  inside a submenu has to close the parent too. */
function renderItem(it: MenuItem, key: number, close: () => void): ReactNode {
  if (it.type === 'sep') return <div key={key} className="ow-menu__sep" />
  if (it.type === 'title')
    return (
      <div key={key} className="ow-menu__heading">
        {it.label}
      </div>
    )
  // The submenu is a SIBLING of its parent row, not a child of it. Every theme
  // styles `.ow-menu__item:hover` with `color: #fff` for the highlight bar, and
  // the submenu is only ever visible while that parent is hovered — nested
  // inside, it inherited the white and its text vanished against the dropdown.
  if (it.type === 'submenu')
    return (
      <div key={key} className="ow-menu__subwrap">
        <div className="ow-menu__item has-sub">
          <span className="ow-menu__check" aria-hidden />
          <span className="ow-menu__text">{it.label}</span>
          <span className="ow-menu__arrow" aria-hidden>
            ▸
          </span>
        </div>
        <div className="ow-menu__dropdown ow-menu__sub">
          {it.items.map((sub, si) => renderItem(sub, si, close))}
        </div>
      </div>
    )
  return (
    <div
      key={key}
      className={
        'ow-menu__item' + (it.disabled ? ' is-disabled' : '') + (it.checked ? ' is-checked' : '')
      }
      onMouseDown={(e) => {
        e.preventDefault()
        if (it.disabled) return
        it.onSelect?.()
        close()
      }}
    >
      <span className="ow-menu__check" aria-hidden>
        {it.checked ? '✔' : ''}
      </span>
      <span className="ow-menu__text">{it.label}</span>
    </div>
  )
}

/**
 * The menu bar. Theme-neutral structure: themes style .ow-menubar / .ow-menu*.
 * Top items open a dropdown (period-correct menu) on mouse-down; an outside
 * click or selecting an item closes it. While one menu is open, hovering a
 * sibling switches to it — exactly like a real Win9x menu bar.
 */
export function MenuBar({ model, right }: { model: Menu[]; right?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(null)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Raise the chrome above the page whenever a menu is open, so its dropdown is
  // never clipped at the page boundary. Ref-counted so it coexists with other
  // open popups (panels, address list) instead of fighting them.
  useEffect(() => {
    requestChromeTop('menu', open !== null)
    return () => requestChromeTop('menu', false)
  }, [open])

  return (
    <div className="ow-menubar" ref={rootRef}>
      {model.map((menu) => (
        <div className={'ow-menu' + (open === menu.name ? ' is-open' : '')} key={menu.name}>
          <span
            className="ow-menu__label"
            onMouseDown={(e) => {
              e.preventDefault()
              setOpen((o) => (o === menu.name ? null : menu.name))
            }}
            onMouseEnter={() => setOpen((o) => (o !== null ? menu.name : o))}
          >
            {menu.name}
          </span>
          {open === menu.name && menu.items.length > 0 && (
            <div className="ow-menu__dropdown">
              {menu.items.map((it, i) => renderItem(it, i, () => setOpen(null)))}
            </div>
          )}
        </div>
      ))}
      {right && <div className="ow-menubar__right">{right}</div>}
    </div>
  )
}
