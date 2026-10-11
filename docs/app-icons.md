# Per-theme app icons

Reframe swaps the **running app's** icon with the theme: macOS Dock, Windows and
Linux taskbar. `loadAppIcon()` in [`src/main/index.ts`](../src/main/index.ts)
looks for `<theme-id>.png` in `resources/app-icons/` and falls back to
`reframe.png` when a theme has none.

> The static `.app` / `.exe` file icon is baked at build time from
> `build/icon.icns` / `.ico` and **cannot** vary per theme. Only the running
> icon changes.

## File format

| | |
|---|---|
| Path | `resources/app-icons/<theme-id>.png` |
| Size | **512 x 512**, square |
| Artwork | fills **80 %** of the canvas, centred — about a 50 px margin |
| Format | PNG, RGBA, transparent background |

The margin matches `reframe.png`. Edge-to-edge artwork looks about a quarter
larger than the rest, so the Dock jumps when you switch themes.

Period bitmaps of 128 px or less are enlarged by an **integer** factor with
nearest-neighbour, so the original pixel grid stays intact — the same treatment
the themes give their toolbar bitmaps. Larger, smooth artwork is scaled with
Lanczos.

## A note on the marks

These are vendor logos, taken from the original installers. Reframe already
ships period artwork for the same browsers in its theme assets, under the
fan-homage terms in [`TRADEMARKS.md`](../TRADEMARKS.md) — the same reasoning and
the same limits apply here.

---

## The set

| id | Browser | Year · Platform | Icon |
|---|---|---|---|
| `mosaic` | NCSA Mosaic | 1993 · Windows | Globe with an orbit curve across it |
| `netscape1` | Netscape Navigator 1.1 | 1994 · Windows / X11 | The "N" on a dark starfield over a black horizon |
| `ie1` | Internet Explorer 1.0 | 1995 · Windows 95 | Globe under a magnifier |
| `netscape3` | Netscape Navigator 3.04 Gold | 1997 · Windows 95 | The golden ship's helm on a starfield |
| `ie302` | Internet Explorer 3.02 | 1997 · Windows 95 | Globe under a magnifier — the same icon as 1.0, see below |
| `aol40` | AOL Desktop 4.0 | 1998 · Windows | The blue AOL triangle |
| `aol40mac` | AOL Desktop 4.0 (Mac OS 9) | 1998 · Mac OS 9 | The AOL triangle |
| `ie4mac` | Internet Explorer 4.01 (Mac) | 1998 · Mac OS 9 | The blue "e" with its gold ring |
| `ie45mac` | Internet Explorer 4.5 (Mac) | 1999 · Mac OS 8.5 | As above, 4.5 artwork |
| `ie45macmono` | Internet Explorer 4.5 (Mac, 1bit) | 1999 · Mac OS 8.5 · 1-bit | The same mark in pure black and white |
| `omniweb` | OmniWeb 3.0 | 1999 · NeXTSTEP / Rhapsody | Globe in the NeXT house style |
| `ie5macosx` | Internet Explorer 5.1 (Mac OS X) | 2000 · Mac OS X DP4 | The Aqua "e", glossy and lit from above |
| `netpositive` | NetPositive 2.2 (BeOS) | 2000 · BeOS R5 | Globe over yellow pages |
| `netscape6` | Netscape Communicator 6.0 | 2000 · Windows | The "N" on a starfield, in a window frame |
| `netscape4mac` | Netscape Navigator 4.x (Mac) | 2000 · Mac OS 9 | The "N" on teal over a black horizon |
| `opera` | Opera 3.60 | 2000 · Windows | The red **O** |
| `kmeleon` | K-Meleon 0.2 | 2000 · Windows 2000 | A green chameleon in a red disc |
| `ie6` | Internet Explorer 6.0 | 2001 · Windows XP | The light blue "e" with its orbit ring |
| `safari` | Safari 1.0 | 2003 · Mac OS X | The compass: metal ring, red and white needle |
| `ns7modern` | Netscape 7.02 (Mac) | 2003 · Mac OS X | The "N" in a dark glossy Aqua disc |
| `firefox` | Firefox 1.0 | 2004 · cross-platform | The fox wrapped around a blue globe |
| `ie8` | Internet Explorer 8 | 2009 · Windows 7 | The blue "e" with its gold orbit — supplied directly, already cut out |
| `ie7` | Internet Explorer 7.0 | 2006 · Windows Vista | The glossy "e" crossed by a gold swoosh |
| `camino` | Camino 2.0 | 2009 · Mac OS X | A pale wireframe globe |
| `netscape9` | Netscape Navigator 9 | 2007 · Windows Vista | The glossy "N" orb |
| `netscape9mac` | Netscape Navigator 9 (Mac) | 2007 · Mac OS X | The same orb — supplied directly rather than from an installer; its flat grey backdrop was masked off |

Plus `ie5` and `netscape`, which were already there, and the `reframe` fallback.

## Complete

All 28 themes have their own icon. `reframe.png` stays as the fallback for any
theme added later.

## Two pairs are identical, and that is correct

`ie1` and `ie302` are byte-identical, `aol40` and `aol40mac` are, and so are
`netscape9` and `netscape9mac`. All were checked and all are right: Internet Explorer carried the same
globe-and-magnifier icon from 1.0 through 3.02, and AOL and Netscape each used
one mark across both platforms. Nothing to fix — noted so nobody "corrects" it later.

---

## Adding one

Drop the file in `resources/app-icons/` named after the theme id. Nothing to
register — `loadAppIcon()` finds it by filename, the icon changes on the next
theme switch, and in development it is read fresh each time, so there is no need
to restart.
