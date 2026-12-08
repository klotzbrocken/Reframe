export interface ThemeSummary {
  group?: ThemeGroup
  id: string
  name: string
  era: string
}

/**
 * Known toolbar actions — the single runtime source of truth, used both to
 * derive the `ToolbarItem` type and to validate a fetched manifest's toolbar
 * (see theme/validate.ts). '|' is a separator and is handled separately.
 */
export const TOOLBAR_ITEMS = [
  'back',
  'forward',
  'stop',
  'refresh',
  'home',
  'search',
  'favorites',
  'history',
  'mail',
  'print',
  'edit',
  'netscape',
  'security',
  'shop',
  // Opera 3.x toolbar set
  'new',
  'open',
  'save',
  'copy',
  'url',
  'hotlist',
  'tile',
  'cascade',
  // Internet Explorer 1.0 toolbar set
  'favadd',
  'fontup',
  'fontdown',
  'cut',
  'paste',
  // Internet Explorer 4.01 (Mac) toolbar set
  'preferences',
  // Internet Explorer 6.0 (Windows XP) toolbar set
  'messenger',
  // Netscape Navigator 9 (Mac) toolbar set
  'fas',
  'sitemail',
  // NCSA Mosaic toolbar set
  'help',
  'loaddisk',
  // Netscape Navigator 3.04 toolbar set
  'nsedit',
  'find',
  'images',
  // AOL Desktop 4.0 toolbar set (the colourful icon band). Several are inert /
  // greyed in Reframe because they'd need the real AOL service (mail, chat…).
  'read',
  'write',
  'mailcenter',
  'myfiles',
  'myaol',
  'internet',
  'channels',
  'people',
  'quotes',
  'perks',
  'weather'
] as const

/** Toolbar entries. Known actions render as buttons; '|' is a separator. */
export type ToolbarItem = (typeof TOOLBAR_ITEMS)[number] | '|'

export interface ThemeManifest {
  group?: ThemeGroup
  id: string
  name: string
  era?: string
  /** Period scrollbar look injected into page content (the web view's own
   *  scrollbars, styled via ::-webkit-scrollbar in the page preload). Omitted =
   *  the browser default. One of the shared OS looks in page.ts. */
  scrollbar?: 'sys7mono' | 'sys8' | 'aqua10' | 'xp' | 'w95' | 'vista'
  /** The exact toolbar button row for this theme, in order. */
  toolbar?: ToolbarItem[]
  /** The exact menu-bar labels for this theme, in order. */
  menus?: string[]
  /** Home / Search target for this theme (era-appropriate; archived if needed). */
  homeUrl?: string
  /** Wayback Machine timestamp for the "Old Web" toggle — YYYY, YYYYMM or
   *  YYYYMMDD (theme era). Defaults to 2002. */
  oldWebDate?: string
  /** Layout hints the structural UI reads (visuals stay in theme.css). */
  layout?: {
    tabsPosition?: 'top' | 'bottom' | 'caption' | 'aboveNavigation'
    /** Use the bundled themes/<id>/newtab.html on explicit new tabs. */
    newTabPage?: boolean
    ownCaption?: boolean
    showStatusBar?: boolean
    showMenuBar?: boolean
    showTabs?: boolean
    /** Put the address field (and a search box) on the nav-button row itself,
     *  instead of on its own line below — the Firefox 1.0 / early-2000s layout. */
    unifiedToolbar?: boolean
    /** Show the live page favicon in the address field (over the dummy icon). */
    showFavicon?: boolean
    /** Whether this theme has a bookmark / personal toolbar at all. The bar
     *  itself always renders the app-wide DEFAULT_LINKS plus the user's own
     *  bookmarks (see barItems in App.tsx) — this only decides if it exists. */
    showBookmarkBar?: boolean
    /** NCSA Mosaic: show a read-only "Document Title:" row above the URL row. */
    documentTitle?: boolean
    /** Where the address bar sits: 'top' (default) or 'bottom' (Opera 3.x, the
     *  URL lives in the status bar at the foot of the window). */
    addressPosition?: 'top' | 'bottom'
    /** Dock a left side panel beside the page (Opera 3.x HotList). */
    sidePanel?: 'hotlist' | 'explorer' | 'navigator'
    /** The window controls left to right as this theme's caption shows them.
     *  The DOM follows it so Tab walks the caption the way it looks — Mac
     *  themes put the close box first. Defaults to minimize/maximize/close. */
    controlOrder?: ('minimize' | 'maximize' | 'close')[]
    /** Pin the window caption to one era instead of following the user's
     *  menu-style setting. For a theme whose whole point is a particular
     *  window frame — IE 8 is Windows 7, a Win98 caption on it is wrong. */
    captionStyle?: 'win98' | 'luna' | 'vista'
    /** Show a live clock at the right of the toolbar (Opera 3.x). */
    showClock?: boolean
    /** Render this theme's menus in the real macOS menu bar instead of an
     *  in-window menu bar (Camino had no in-window menus). macOS only; other
     *  platforms fall back to the in-window menu bar. */
    nativeMenus?: boolean
    /** Leave the window's backing CLEAR instead of filling it opaque grey, for
     *  chrome that deliberately does not paint the whole window: the Vista glass
     *  caption, and NetPositive's BeOS tab, which leaves the rest of the top row
     *  outside the window altogether. The theme's own bars stay opaque. */
    clearBacking?: boolean
    /** IE7: render a command bar (Home / Feeds / Print / Page / Tools / Help) at
     *  the right of the tab strip, and a Favorites cluster (star + add) at its
     *  left — the Internet Explorer 7 tab-row layout. Only wired when true. */
    commandBar?: boolean
  }
  throbber?: {
    /** 'css' = animated purely in theme.css; 'image' = animated background. */
    kind?: 'css' | 'image'
    label?: string
  }
  labels?: {
    address?: string
    go?: string
    back?: string
    forward?: string
    stop?: string
    reload?: string
    home?: string
    newTab?: string
    search?: string
    favorites?: string
    history?: string
    mail?: string
    print?: string
    edit?: string
    netscape?: string
    security?: string
    shop?: string
    new?: string
    open?: string
    save?: string
    copy?: string
    url?: string
    hotlist?: string
    tile?: string
    cascade?: string
    favadd?: string
    fontup?: string
    fontdown?: string
    cut?: string
    paste?: string
    preferences?: string
    messenger?: string
    fas?: string
    sitemail?: string
    help?: string
    loaddisk?: string
    nsedit?: string
    find?: string
    images?: string
    read?: string
    write?: string
    mailcenter?: string
    myfiles?: string
    myaol?: string
    internet?: string
    channels?: string
    people?: string
    quotes?: string
    perks?: string
    weather?: string
  }
  /** Event name -> sound file (relative to the theme's sounds/ dir). */
  sounds?: Record<string, string>
  /** CSS custom properties applied to :root. */
  vars?: Record<string, string>
}

export const DEFAULT_LABELS: Required<NonNullable<ThemeManifest['labels']>> = {
  address: 'Address',
  go: 'Go',
  back: 'Back',
  forward: 'Forward',
  stop: 'Stop',
  reload: 'Refresh',
  home: 'Home',
  newTab: 'New Tab',
  search: 'Search',
  favorites: 'Favorites',
  history: 'History',
  mail: 'Mail',
  print: 'Print',
  edit: 'Edit',
  netscape: 'My Netscape',
  security: 'Security',
  shop: 'Shop',
  new: 'New',
  open: 'Open',
  save: 'Save',
  copy: 'Copy',
  url: 'URL',
  hotlist: 'Hot List',
  tile: 'Tile',
  cascade: 'Cascade',
  favadd: 'Add To Favorites',
  fontup: 'Use Larger Font',
  fontdown: 'Use Smaller Font',
  cut: 'Cut',
  paste: 'Paste',
  preferences: 'Preferences',
  messenger: 'Messenger',
  fas: "Friends' Activity",
  sitemail: 'Sitemail',
  help: 'Help',
  loaddisk: 'Load to Disk',
  nsedit: 'Edit',
  find: 'Find',
  images: 'Images',
  read: 'Read',
  write: 'Write',
  mailcenter: 'Mail Center',
  myfiles: 'My Files',
  myaol: 'My AOL',
  internet: 'Internet',
  channels: 'Channels',
  people: 'People',
  quotes: 'Quotes',
  perks: 'Perks',
  weather: 'Weather'
}

export const DEFAULT_TOOLBAR: ToolbarItem[] = ['back', 'forward', 'refresh', 'home']

export const DEFAULT_MENUS: string[] = ['File', 'Edit', 'View', 'Favorites', 'Tools', 'Help']

/**
 * The non-Windows themes: Mac/NeXT lineage plus the odd one out (BeOS), which
 * is why the picker calls the group "Mac & misc". Drives the dial-up GIF +
 * backdrop of the modem overlay, the Windows/Mac split in the theme pickers,
 * and (together with Mosaic's X11 frame) which themes keep their own window
 * caption instead of base.css's win98/luna/vista title bars.
 */
export const MAC_THEMES: ReadonlySet<string> = new Set([
  'safari',
  'ie4mac',
  'ie45mac',
  'ie45macmono',
  'ie5macosx',
  'camino',
  'omniweb',
  'netscape4mac',
  'ns7modern',
  'netscape9mac',
  'aol40mac',
  'netpositive'
])

export const THEME_GROUPS = { win: 'Windows', mac: 'Mac & misc', unix: 'Unix / KDE' } as const
export type ThemeGroup = keyof typeof THEME_GROUPS
export const themeGroups = Object.keys(THEME_GROUPS) as ThemeGroup[]
export const groupForTheme = (theme: Pick<ThemeSummary, 'id' | 'group'> | undefined): ThemeGroup =>
  theme?.group ?? (theme && MAC_THEMES.has(theme.id) ? 'mac' : 'win')

/** Themes that paint their own window caption — the Mac ones plus Mosaic's
 *  X11 frame. base.css skips these when a Windows title-bar style is picked
 *  (`.ow-root[data-own-chrome]`). */
export const ownChrome = (themeId: string): boolean =>
  MAC_THEMES.has(themeId) || themeId === 'mosaic'

export type CaptionStyle = 'win98' | 'luna' | 'vista'

/**
 * What the window caption IS — for the CSS and for the native window at once.
 *
 * These were two decisions made apart, and they disagreed: base.css drops the
 * Windows caption styles on a theme that paints its own
 * (`:not([data-own-chrome])`), while the backing call only looked at the picked
 * style. So Chrome 1 with the global Vista setting drew its own blue bar over a
 * see-through window — and asked Windows for acrylic behind it.
 *
 * A theme's `clearBacking` stays an independent reason to go see-through:
 * NetPositive's BeOS tab leaves the rest of the top row outside the window, and
 * that has nothing to do with glass.
 */
export function captionDecision(
  themeId: string,
  layout: ThemeManifest['layout'] | undefined,
  menuStyle: CaptionStyle | undefined
): { style: CaptionStyle; ownChrome: boolean; glass: boolean; clearBacking: boolean } {
  const own = ownChrome(themeId) || layout?.ownCaption === true
  const style = layout?.captionStyle || menuStyle || 'win98'
  // Glass only where the glass caption is actually drawn.
  const glass = !own && style === 'vista'
  return { style, ownChrome: own, glass, clearBacking: glass || layout?.clearBacking === true }
}
