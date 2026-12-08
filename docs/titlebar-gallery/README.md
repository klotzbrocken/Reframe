# Title-bar gallery

Small reference images of real rendered captions, one per theme and window
state. They come out of the running app, drawn by the shipped CSS — not from a
mock-up and not from a hand-made screenshot.

Start the app with both debug ports, then run the gallery:

```bash
npm run dev -- -- --remote-debugging-port=9222 --inspect=5858
```

```bash
npm run gallery
```

It writes the PNGs and [index.md](index.md) into this folder and ends with a
count. The script is [build/titlebar-gallery.mjs](../../build/titlebar-gallery.mjs).

## What it shoots

The first matrix is seven captions — the three Windows styles on IE 5 (Windows
95/98, XP Luna, Vista glass), Camino, Chrome 1, Konqueror 2.0 and Opera 9.2 —
each one normal and maximized, active and inactive. Two extras follow: the
narrowest allowed window (480 px) and Chrome 1 with a caption full of tabs.

Every image reaches 14 pixels below the caption, so a theme that puts its tab
strip there (Opera 9.2) shows the seam.

## What the run proves, and what it does not

Each capture is counted for distinct colours. Below eight the caption is flat —
art that did not load, a window backing that stayed transparent, a style that
never applied — and the run fails naming the cell. The window state is read back
from the chrome as well, so an image can never claim a state the window was not
actually in; a cell that comes out wrong is shot again, up to three times.

**Fidelity is not checked.** Nothing here compares a caption against a period
reference, so a wrong gradient or a button two pixels off passes. That is the
next step, and for Konqueror 2.0 it needs a contemporary KDE 2.0 screenshot to
compare against. RetroMac's `docs/fidelity` is the method to follow.

## Notes for whoever runs it

- Captures are at the display's scale factor, noted at the top of `index.md`.
  For the 1x pass, launch with `--force-device-scale-factor=1` and run
  `npm run gallery -- --suffix=1x`.
- An **active** caption needs the window to be key, so the script takes the
  screen focus while it runs. Leave the machine alone for the two or three
  minutes it takes, or some cells will be shot again before they come out right.
- The script drives the live dev profile: it switches theme and caption style
  through `localStorage` and puts the settings back when it is done.
- macOS reports `isMaximized()` false for a window that is not key, even while
  it is zoomed, so the script judges maximization by the window's size. Reframe's
  own caption follows the maximize/unmaximize events and keeps its Restore glyph
  while inactive — which the `*-max-inactive` images show.
