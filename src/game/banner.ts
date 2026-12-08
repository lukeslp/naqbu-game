/**
 * Naqbu's title banner (October 7): the name lettered in stylus wedges, as if pressed into clay.
 * Every stroke starts with a flat-topped wedge head (◥██◤) and ends in a point (◥◤), with even
 * two-column stems; seven rows. ◢◣◤◥ are written for reading and drawn with the full-cell
 * WEDGE_GLYPHS. BANNER and
 * BANNER_FROM below are Selfawarewolf's, which decodes HERO into WOLF.
 */
export const WEDGE_BANNER: readonly string[] = [
  '◥██◤ ◥██◤     ◢██◣     ◥████████◤  ◥███████◣   ◥██◤  ◥██◤',
  ' ██◣  ██     ◢█◤◥█◣     ██    ██    ██    ██    ██    ██ ',
  ' ██◥◣ ██     ██  ██     ██    ██    ██▄▄▄▄█◤    ██    ██ ',
  ' ██ ◥◣██    ◢█◤  ◥█◣    ██    ██    ██▀▀▀▀█◣    ██    ██ ',
  ' ██  ◥██    ██▄▄▄▄██    ██  ◥◣██    ██    ██    ██    ██ ',
  ' ██   ██   ◢█◤    ◥█◣   ████████◣   ███████◤    ◥██████◤ ',
  ' ◥◤   ◥◤   ◥◤      ◥◤          ◥◤   ◥◤                   ',
]

/**
 * The name as an Akkadian scribe would write it, NA-AQ-BU (na-aq-bu, "the deep"), drawn in the
 * banner's own strokes from Noto Sans Cuneiform's NA (U+12226), AK (U+1201D, read aq) and BU
 * (U+1204D). A review against the font corrected AQ and BU on October 7; the title presses the
 * name into these signs now and then (src/game/logoPress.ts).
 */
export const CUNEIFORM_NAQBU: readonly string[] = [
  '    ◥██◤          ◣▄▄▄ ◣▄▄▄◥██◤      ◢█◣   ◢█◣',
  '     ██      ◥◣             ██        ◥◣  ◢◤ ◥◣',
  '◣    ██       ◥◣  ◣▄▄▄ ◣▄▄▄ ██◣        ◥◣◢◤   ◥◣ ◣',
  '██████████◤    ██           ███████◤    ██     █████████◤',
  '◤    ██       ◢◤  ◤▀▀▀ ◤▀▀▀ ██◤        ◢◤◥◣   ◢◤ ◤',
  '     ██      ◢◤             ██        ◢◤  ◥◣ ◢◤',
  '     ◥◤           ◤▀▀▀ ◤▀▀▀ ◥◤       ◥█◤   ◥█◤',
]

/**
 * The title's banner: the name in block letters with a box-drawing shadow, and the word it decodes
 * from. Generated with pyfiglet (font ansi_shadow); regenerate both if the name changes.
 */
export const BANNER_FROM: string[] = [
  '███╗   ███╗ ██████╗ ██████╗ ██╗ █████╗',
  '████╗ ████║██╔═══██╗██╔══██╗██║██╔══██╗',
  '██╔████╔██║██║   ██║██████╔╝██║███████║',
  '██║╚██╔╝██║██║   ██║██╔══██╗██║██╔══██║',
  '██║ ╚═╝ ██║╚██████╔╝██║  ██║██║██║  ██║',
  '╚═╝     ╚═╝ ╚═════╝ ╚═╝  ╚═╝╚═╝╚═╝  ╚═╝',
]

export const BANNER: string[] = [
  '███╗   ██╗ █████╗  ██████╗ ██████╗ ██╗   ██╗',
  '████╗  ██║██╔══██╗██╔═══██╗██╔══██╗██║   ██║',
  '██╔██╗ ██║███████║██║   ██║██████╔╝██║   ██║',
  '██║╚██╗██║██╔══██║██║▄▄ ██║██╔══██╗██║   ██║',
  '██║ ╚████║██║  ██║╚██████╔╝██████╔╝╚██████╔╝',
  '╚═╝  ╚═══╝╚═╝  ╚═╝ ╚══▀▀═╝ ╚═════╝  ╚═════╝',
]
