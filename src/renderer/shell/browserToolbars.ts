/**
 * Third-party browser toolbars — the add-on bands that stacked up under the
 * address bar in the early 2000s (Yahoo! Companion, eBay Toolbar, Google
 * Toolbar, Alexa, Ask Jeeves…). Opt-in per toolbar in Settings.
 *
 * Each band is data: a brand mark, a search field and a row of buttons, with
 * real present-day targets behind them. Icons are original SVG drawings made
 * for Reframe — like every other theme here, nothing is extracted from the
 * vendors' own assets.
 *
 * `themes` is the historical gate: a toolbar only appears on the browsers that
 * could actually run it. Both of these shipped as Internet Explorer Browser
 * Helper Objects on Windows first, with Firefox extensions following later —
 * so no Mac theme, no Netscape 4, no Mosaic, and no IE build older than the
 * toolbar itself.
 */

const svg = (w: number, body: string, h = 16): string =>
  'data:image/svg+xml;utf8,' +
  // encodeURIComponent leaves apostrophes alone, and these end up inside a
  // CSS url('…'), so they have to be escaped by hand.
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`).replace(
    /'/g,
    "%27"
  )

/** The red Y! — a heavy serif Y and a tilted exclamation, each sitting on a
 *  maroon copy of itself so the mark reads as extruded, as it did on the bar.
 *  `s` scales the whole thing; the viewBox is 31×20 at s = 1. */
const yMark = (s = 1): string => {
  // Georgia Bold is the heaviest serif that is on every machine, and it is
  // still lighter than the mark on the bar — the stroke fattens it to match.
  const layer = (dx: number, dy: number, fill: string): string =>
    `<g transform="translate(${dx} ${dy})" fill="${fill}" stroke="${fill}"` +
    ` stroke-width="${1.3 * s}" stroke-linejoin="round" font-family="Georgia,serif"` +
    ` font-weight="bold" font-size="${20.5 * s}">` +
    `<g transform="translate(${1 * s} ${18 * s}) scale(1.2 1)"><text x="0" y="0">Y</text></g>` +
    `<g transform="translate(${18.8 * s} ${18 * s}) rotate(10) scale(1.15 1)">` +
    `<text x="0" y="0">!</text></g></g>`
  return layer(0.9 * s, 0.9 * s, '#7d0c0a') + layer(0, 0, '#db0d17')
}

export interface ToolbarMenuEntry {
  label: string
  url: string
}

export interface ToolbarButton {
  label: string
  /** Clicking the button itself goes here. Omit for a pure menu button. */
  url?: string
  /** Data-URI icon drawn at 16×16. */
  icon?: string
  /** Entries behind the drop-down caret. Omit for a plain button. */
  menu?: ToolbarMenuEntry[]
  /** Draw as a raised, black-outlined 3D button instead of a flat one. */
  raised?: boolean
  /** Sit left of the search field rather than in the row after it. */
  beforeField?: boolean
  /** Run the search field's query instead of navigating to `url` (the eBay
   *  band's "Search eBay" button; `url` is where an empty field goes). */
  submit?: boolean
}

export interface BrowserToolbarDef {
  id: string
  /** Shown in Settings. */
  name: string
  /** One line of history, shown under the Settings checkbox. */
  note: string
  /** Theme ids this toolbar was actually available for. */
  themes: readonly string[]
  /** Brand mark at the left of the band (its own width, 16 high). A `menu`
   *  adds the drop-down caret beside it — the eBay band has one, Yahoo's
   *  does not. */
  logo: { src: string; width: number; alt: string; url: string; menu?: ToolbarMenuEntry[] }
  search: {
    /** Set → a raised button sits next to the field (Yahoo!). Omit → the field
     *  is a combo box whose caret is attached to it (eBay). */
    label?: string
    /** Builds the result URL for a typed query. */
    url: (query: string) => string
    menu?: ToolbarMenuEntry[]
  }
  /** Yahoo's second, narrow field: type a ticker, get the quote. */
  quotes?: { url: (symbol: string) => string; menu?: ToolbarMenuEntry[] }
  buttons: ToolbarButton[]
}

const YAHOO: BrowserToolbarDef = {
  id: 'yahoo',
  name: 'Yahoo! Companion Toolbar',
  note: 'Internet Explorer 5–8 and Firefox (Windows), 1999–2000s.',
  themes: ['ie5', 'ie6', 'ie7', 'ie8', 'firefox'],
  logo: {
    src: svg(31, yMark(), 20),
    width: 31,
    alt: 'Yahoo!',
    url: 'https://www.yahoo.com'
  },
  search: {
    label: 'Search',
    url: (q) => `https://search.yahoo.com/search?p=${encodeURIComponent(q)}`,
    menu: [
      { label: 'Search the Web', url: 'https://search.yahoo.com' },
      { label: 'Images', url: 'https://images.search.yahoo.com' },
      { label: 'Video', url: 'https://video.search.yahoo.com' },
      { label: 'News', url: 'https://news.search.yahoo.com' }
    ]
  },
  quotes: {
    url: (sym) => `https://finance.yahoo.com/quote/${encodeURIComponent(sym.toUpperCase())}`,
    menu: [
      { label: 'Finance Home', url: 'https://finance.yahoo.com' },
      { label: 'My Portfolios', url: 'https://finance.yahoo.com/portfolios' }
    ]
  },
  buttons: [
    {
      // The notepad/compose button: icon only and left of the field, as in
      // the original.
      label: '',
      beforeField: true,
      url: 'https://mail.yahoo.com/d/compose',
      icon: svg(
        16,
        '<path d="M3.6 9.8 10.4 3 12.8 5.4 6 12.2z" fill="#f0d24a" stroke="#000" stroke-width="1"/>' +
          '<path d="M5.4 10.6 11.2 4.8" stroke="#fffbe0" stroke-width="1.1"/>' +
          '<path d="M10.4 3 12.8 5.4 14.4 3.8 12 1.4z" fill="#c47b7b" stroke="#000" stroke-width="1"/>' +
          '<path d="M3.6 9.8 6 12.2 1.8 14z" fill="#3a3a3a" stroke="#000" stroke-width=".6"/>' +
          '<path d="M3.4 14.6c2.6.6 5.2-.1 7.2-1.8" fill="none" stroke="#111" stroke-width="1.6"/>'
      ),
      menu: [
        { label: 'Compose Mail', url: 'https://mail.yahoo.com/d/compose' },
        { label: 'Yahoo! Notepad', url: 'https://mail.yahoo.com' }
      ]
    },
    // The one button in the row with no drop-down, and the only raised one.
    { label: 'Sign in', url: 'https://login.yahoo.com', raised: true },
    {
      label: 'My Yahoo!',
      // my.yahoo.com was retired; it redirects to the Yahoo front page.
      url: 'https://my.yahoo.com',
      icon: svg(
        16,
        '<defs><radialGradient id="m" cx="34%" cy="26%"><stop offset="0" stop-color="#e2639c"/>' +
          '<stop offset=".5" stop-color="#c0186f"/><stop offset="1" stop-color="#7d0a40"/>' +
          '</radialGradient></defs>' +
          '<circle cx="8" cy="8" r="7.2" fill="url(#m)" stroke="#3d0520" stroke-width=".6"/>' +
          '<rect x="3.3" y="5.3" width="9.4" height="5.6" rx="1.5" fill="#f0b429"' +
          ' stroke="#8a5e00" stroke-width=".6"/>' +
          '<text x="8" y="10" text-anchor="middle" font-family="Georgia,serif"' +
          ' font-weight="bold" font-size="5.4" fill="#5c2a00">My</text>'
      ),
      menu: [
        { label: 'My Yahoo!', url: 'https://my.yahoo.com' },
        { label: 'Weather', url: 'https://www.yahoo.com/news/weather' },
        { label: 'Finance', url: 'https://finance.yahoo.com' }
      ]
    },
    {
      label: 'HotJobs',
      // Yahoo! HotJobs was folded into Monster in 2010.
      url: 'https://www.monster.com',
      icon: svg(
        16,
        '<g stroke="#6d4215" stroke-width=".7">' +
          '<path d="M2.4 7.6 8 5.3l5.6 2.3L8 9.9z" fill="#dda45c"/>' +
          '<path d="M2.4 7.6 8 9.9v5.1l-5.6-2.3z" fill="#b87a30"/>' +
          '<path d="M13.6 7.6 8 9.9v5.1l5.6-2.3z" fill="#99611d"/></g>' +
          '<path d="M6.6 7.4c-.4-2.6.5-4.6 2-5.6" fill="none" stroke="#2f7d22" stroke-width="1.2"/>' +
          '<path d="M6.3 5.2C5 4.7 3.7 5.1 3.1 6.1c1.2.8 2.5.6 3.3-.3z" fill="#5cbb2e"' +
          ' stroke="#2f7d22" stroke-width=".5"/>' +
          '<path d="M7.4 3c.8-1.1 2.1-1.5 3.3-1.1-.5 1.4-1.7 2.1-2.8 1.9z" fill="#8ad44a"' +
          ' stroke="#2f7d22" stroke-width=".5"/>' +
          '<path d="M12.4 1.4l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="#ffe14d"' +
          ' stroke="#c9a200" stroke-width=".4"/>'
      ),
      menu: [
        { label: 'Find Jobs', url: 'https://www.monster.com/jobs/search' },
        { label: 'Post a Resume', url: 'https://www.monster.com/resume' }
      ]
    },
    {
      label: 'Yahoo!',
      url: 'https://www.yahoo.com',
      icon: svg(16, '<g transform="translate(0.3 3)">' + yMark(0.5) + '</g>'),
      menu: [
        { label: 'Yahoo! Home', url: 'https://www.yahoo.com' },
        { label: 'Sports', url: 'https://sports.yahoo.com' },
        { label: 'Finance', url: 'https://finance.yahoo.com' }
      ]
    },
    {
      label: 'Shopping',
      url: 'https://shopping.yahoo.com',
      icon: svg(
        16,
        '<path d="M6 5.2V3.4a2 2 0 014 0v1.8" fill="none" stroke="#6f5713" stroke-width="1"/>' +
          '<path d="M3.2 5.2h9.6l.8 9.4H2.4z" fill="#f4ecaa" stroke="#6f5713" stroke-width=".8"/>' +
          '<path d="M5.6 5.2 5 14.6" fill="none" stroke="#c9b35e" stroke-width=".8"/>'
      ),
      menu: [
        { label: 'Yahoo! Shopping', url: 'https://shopping.yahoo.com' },
        { label: 'Auctions', url: 'https://www.ebay.com' }
      ]
    },
    {
      label: 'Games',
      url: 'https://games.yahoo.com',
      icon: svg(
        16,
        '<g stroke="#2b2a6b" stroke-width=".7">' +
          '<rect x="1.2" y="2.4" width="7.4" height="11" rx="1" fill="#6a63c8"' +
          ' transform="rotate(-9 4.9 7.9)"/>' +
          '<rect x="6" y="2.8" width="8.2" height="11.4" rx="1" fill="#fff"/></g>' +
          '<path d="M10.1 11.3 7.9 8.6a1.35 1.35 0 012.2-.85 1.35 1.35 0 012.2.85z" fill="#e0347e"/>'
      ),
      menu: [
        { label: 'Yahoo! Games', url: 'https://games.yahoo.com' },
        { label: 'Fantasy Sports', url: 'https://sports.yahoo.com/fantasy' }
      ]
    },
    {
      label: 'Yahoo! Mail',
      url: 'https://mail.yahoo.com',
      icon: svg(
        16,
        '<rect x="1" y="4.4" width="14" height="9.2" fill="#fff" stroke="#000" stroke-width=".9"/>' +
          '<path d="M1 4.4 8 10l7-5.6" fill="none" stroke="#000" stroke-width=".9"/>' +
          '<path d="M1 13.6 6.1 9M15 13.6 9.9 9" fill="none" stroke="#000" stroke-width=".7"/>'
      ),
      menu: [
        { label: 'Inbox', url: 'https://mail.yahoo.com' },
        { label: 'Compose', url: 'https://mail.yahoo.com/d/compose' }
      ]
    },
    {
      label: 'News',
      url: 'https://news.yahoo.com',
      icon: svg(
        16,
        '<g transform="rotate(-38 8 8)">' +
          '<rect x="2.6" y="5.5" width="11.2" height="5.2" rx="2.6" fill="#fff"' +
          ' stroke="#4a4a4a" stroke-width=".9"/>' +
          '<ellipse cx="4.7" cy="8.1" rx="1.9" ry="2.6" fill="#ededed" stroke="#4a4a4a"' +
          ' stroke-width=".9"/>' +
          '<path d="M8.2 6.8h4.6M8.2 9.5h3.6" stroke="#9a9a9a" stroke-width=".8"/></g>'
      ),
      menu: [
        { label: 'Top Stories', url: 'https://news.yahoo.com' },
        { label: 'World', url: 'https://news.yahoo.com/world' },
        { label: 'Finance', url: 'https://finance.yahoo.com' }
      ]
    }
  ]
}

const EBAY: BrowserToolbarDef = {
  id: 'ebay',
  // IE 5.5+ only, so the 1999 IE 5 theme deliberately predates it.
  name: 'eBay Toolbar',
  note: 'Internet Explorer 6–8 and Firefox (Windows), from 2002.',
  themes: ['ie6', 'ie7', 'ie8', 'firefox'],
  logo: {
    // Four overlapping letters, each with the white halo the original had.
    src: svg(
      32,
      '<g font-family="Arial Black,Helvetica,Arial,sans-serif" font-size="17"' +
        ' font-weight="900" stroke="#fff" stroke-width="3.4" stroke-linejoin="round"' +
        ' paint-order="stroke">' +
        '<text x="0" y="14.4" fill="#e53238">e</text>' +
        '<text x="6.4" y="14.4" fill="#0d3a8f">b</text>' +
        '<text x="13" y="14.4" fill="#f5af02">a</text>' +
        '<text x="19.4" y="14.4" fill="#b7cc1a">Y</text></g>'
    ),
    width: 32,
    alt: 'eBay',
    url: 'https://www.ebay.com',
    menu: [
      { label: 'eBay Home', url: 'https://www.ebay.com' },
      { label: 'All Categories', url: 'https://www.ebay.com/n/all-categories' },
      { label: 'Sell an Item', url: 'https://www.ebay.com/sl/sell' }
    ]
  },
  // No raised button: the eBay band's field is a combo box, and the search is
  // a flat toolbar button like the rest of the row.
  search: {
    url: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`,
    menu: [
      { label: 'Advanced Search', url: 'https://www.ebay.com/sch/ebayadvsearch' },
      { label: 'All Categories', url: 'https://www.ebay.com/n/all-categories' }
    ]
  },
  buttons: [
    {
      label: 'Search eBay',
      submit: true,
      url: 'https://www.ebay.com',
      // A blue glass lens on a gold handle, as the original drew it.
      icon: svg(
        16,
        '<defs><radialGradient id="l" cx="34%" cy="28%">' +
          '<stop offset="0" stop-color="#f2f9ff"/><stop offset="1" stop-color="#5aa3dc"/>' +
          '</radialGradient></defs>' +
          '<path d="M5.4 10.6 1.8 14.2" stroke="#c8a24a" stroke-width="2.6" stroke-linecap="round"/>' +
          '<circle cx="9.2" cy="6.6" r="4.9" fill="url(#l)" stroke="#20557f" stroke-width="1.2"/>'
      ),
      menu: [
        { label: 'Advanced Search', url: 'https://www.ebay.com/sch/ebayadvsearch' },
        { label: 'All Categories', url: 'https://www.ebay.com/n/all-categories' }
      ]
    },
    {
      // The only button in this row without a drop-down.
      label: 'My eBay',
      url: 'https://www.ebay.com/mys/home',
      icon: svg(
        16,
        '<path d="M1 13.2 4.6 9.8" stroke="#333" stroke-width="1.1"/>' +
          '<path d="M5 9.4 3.1 9.8 4.4 11.4z" fill="#333"/>' +
          '<path d="M8.8 2.2 10.5 6l4.1.4-3.1 2.7.9 4-3.6-2.1L5.2 13l.9-4L3 6.4 7.1 6z"' +
          ' fill="#8cc63f" stroke="#3f6b14"/>'
      )
    },
    {
      label: 'Bid Alert',
      url: 'https://www.ebay.com/mye/myebay/bidsoffers',
      // A bidder's paddle, tilted, with its handle to the lower right.
      icon: svg(
        16,
        '<path d="M10 10.8 13 14.4" stroke="#555" stroke-width="1.6" stroke-linecap="round"/>' +
          '<g transform="rotate(-36 8 6)">' +
          '<rect x="3.6" y="1.4" width="8.8" height="8.8" rx="1.4" fill="#a8d2ef" stroke="#2a5f8f"/>' +
          '<path d="M5.8 4.2h4.4M5.8 6.4h4.4" stroke="#4a86bb" stroke-width=".9"/></g>'
      ),
      menu: [
        { label: 'Bids & Offers', url: 'https://www.ebay.com/mye/myebay/bidsoffers' },
        { label: 'Purchase History', url: 'https://www.ebay.com/mye/myebay/purchase' }
      ]
    },
    {
      label: 'Watch Alert',
      url: 'https://www.ebay.com/mye/myebay/watchlist',
      // Binoculars head on: a dark hood over two pale lenses.
      icon: svg(
        16,
        '<path d="M8 2.8c3.1 0 5.5 2.8 6.1 7.6H1.9C2.5 5.6 4.9 2.8 8 2.8z" fill="#2f3d6b"/>' +
          '<path d="M8 3v7.4" stroke="#17203f"/>' +
          '<circle cx="3.9" cy="11.4" r="2.7" fill="#c4e2f4" stroke="#2f3d6b"/>' +
          '<circle cx="12.1" cy="11.4" r="2.7" fill="#c4e2f4" stroke="#2f3d6b"/>'
      ),
      menu: [
        { label: 'Watch List', url: 'https://www.ebay.com/mye/myebay/watchlist' },
        { label: 'Saved Searches', url: 'https://www.ebay.com/mye/myebay/saved' }
      ]
    },
    {
      label: 'Top Picks',
      url: 'https://www.ebay.com/deals',
      // A stick of dynamite with a lit fuse — the original's "hot deals" mark.
      icon: svg(
        16,
        '<g transform="rotate(-32 8 10)">' +
          '<rect x="1.6" y="8" width="9.4" height="5.2" rx="1.2" fill="#f2e6c2" stroke="#8a7540"/>' +
          '<path d="M3.2 9.4h6.4" stroke="#cdbb8c"/></g>' +
          '<path d="M9.6 6.6c1.4-.5 1.6-2 .7-2.6-.9-.6-2 .3-1.5 1.4.6 1.4 2.9 1.7 4.4-.3"' +
          ' fill="none" stroke="#1a1a1a" stroke-width="1.4" stroke-linecap="round"/>'
      ),
      menu: [
        { label: 'Daily Deals', url: 'https://www.ebay.com/deals' },
        { label: 'Trending', url: 'https://www.ebay.com/trending' }
      ]
    },
    {
      label: 'Help',
      url: 'https://www.ebay.com/help/home',
      icon: svg(
        16,
        '<circle cx="8" cy="8" r="6.4" fill="none" stroke="#7d9b8c" stroke-width="1.5"/>' +
          '<text x="8" y="11.8" text-anchor="middle" font-family="Arial,sans-serif"' +
          ' font-size="9.5" font-weight="bold" fill="#7d9b8c">?</text>'
      ),
      menu: [
        { label: 'Help & Contact', url: 'https://www.ebay.com/help/home' },
        { label: 'Buying', url: 'https://www.ebay.com/help/buying' },
        { label: 'Selling', url: 'https://www.ebay.com/help/selling' }
      ]
    }
  ]
}

/** Every toolbar Reframe can show, in the order they stack. */
export const BROWSER_TOOLBARS: readonly BrowserToolbarDef[] = [YAHOO, EBAY]

/**
 * The bands to render: the ones the user switched on that this theme's browser
 * could historically run.
 */
export function toolbarsFor(
  themeId: string,
  enabled: readonly string[] | undefined
): BrowserToolbarDef[] {
  if (!enabled?.length) return []
  return BROWSER_TOOLBARS.filter((t) => enabled.includes(t.id) && t.themes.includes(themeId))
}
