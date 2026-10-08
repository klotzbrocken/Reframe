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

## In place

| id | Browser | Year · Platform | Icon |
|---|---|---|---|
| `mosaic` | NCSA Mosaic | 1993 · Windows | Globe with an orbit curve across it |
| `netscape1` | Netscape Navigator 1.1 | 1994 · Windows / X11 | The "N" on a dark starfield over a black horizon |
| `ie1` | Internet Explorer 1.0 | 1995 · Windows 95 | Globe under a magnifier |
| `netscape3` | Netscape Navigator 3.04 Gold | 1997 · Windows 95 | The golden ship's helm on a starfield |
| `ie302` | Internet Explorer 3.02 | 1997 · Windows 95 | **See "Worth a second look"** |
| `aol40` | AOL Desktop 4.0 | 1998 · Windows | The blue AOL triangle |
| `aol40mac` | AOL Desktop 4.0 (Mac OS 9) | 1998 · Mac OS 9 | The AOL triangle |
| `ie4mac` | Internet Explorer 4.01 (Mac) | 1998 · Mac OS 9 | The blue "e" with its gold ring |
| `ie45mac` | Internet Explorer 4.5 (Mac) | 1999 · Mac OS 8.5 | As above, 4.5 artwork |
| `ie45macmono` | Internet Explorer 4.5 (Mac, 1bit) | 1999 · Mac OS 8.5 · 1-bit | The same mark in pure black and white |
| `omniweb` | OmniWeb 3.0 | 1999 · NeXTSTEP / Rhapsody | Globe in the NeXT house style |
| `ie5macosx` | Internet Explorer 5.1 (Mac OS X) | 2000 · Mac OS X DP4 | The Aqua "e", glossy and lit from above |
| `netpositive` | NetPositive 2.2 (BeOS) | 2000 · BeOS R5 | Globe over yellow pages |
| `netscape6` | Netscape Communicator 6.0 | 2000 · Windows | The "N" on a starfield, in a window frame |
| `opera` | Opera 3.60 | 2000 · Windows | The red **O** |
| `kmeleon` | K-Meleon 0.2 | 2000 · Windows 2000 | **See "Worth a second look"** |
| `safari` | Safari 1.0 | 2003 · Mac OS X | The compass: metal ring, red and white needle |
| `ns7modern` | Netscape 7.02 (Mac) | 2003 · Mac OS X | The "N" in a dark glossy Aqua disc |
| `firefox` | Firefox 1.0 | 2004 · cross-platform | The fox wrapped around a blue globe |
| `camino` | Camino 2.0 | 2009 · Mac OS X | A pale wireframe globe |

Plus `ie5` and `netscape`, which were already there, and the `reframe` fallback.

## Still missing

Nothing in the research folder covers these; they fall back to `reframe.png`.

| id | Browser | Year · Platform | Where it stands |
|---|---|---|---|
| `ie6` | Internet Explorer 6.0 | 2001 · Windows XP | No source present at all |
| `ie7` | Internet Explorer 7.0 | 2006 · Windows Vista | No source present at all |
| `netscape4mac` | Netscape Navigator 4.x (Mac) | 2000 · Mac OS 9 | The installer is there (`extracted/netscape4mac`) but its icons sit in classic Mac **resource forks** that were never decoded — the `icl8` / `ICN#` resources still need extracting |

## Worth a second look

Three that are in place but look wrong or suspicious.

**`ie302` is byte-identical to `ie1`.** Both installers yield the same bitmap
from resource group 32528, and the extracted set for 3.02 contains **no blue
"e"** anywhere — only globe-and-magnifier, document, folder and padlock icons.
Either both really shipped the same application icon, or one extraction came
from the wrong binary. A separate source for the 3.x "e" would settle it.

**`aol40` and `aol40mac` are byte-identical.** Plausible — the same mark on both
platforms — but worth confirming the Mac build had no rendering of its own.

**`kmeleon` shows a computer and a red arrow**, not a chameleon. The research
folder holds only one candidate (`kmeleon-installer-group103`), and it looks
like an installer or file-type icon rather than the application's. The browser's
own mark is a green chameleon.

---

## Adding one

Drop the file in `resources/app-icons/` named after the theme id. Nothing to
register — `loadAppIcon()` finds it by filename, the icon changes on the next
theme switch, and in development it is read fresh each time, so there is no need
to restart.
