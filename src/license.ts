import text from '../LICENSE?raw'

/**
 * The license as the game shows it in a downloaded app (the title's MIT License link, mode `note`):
 * the repository's own LICENSE, its heading as the page's title and its paragraphs unwrapped.
 */
const [title, ...paragraphs] = text.trim().split(/\n\s*\n/).map(part => part.replace(/\s*\n\s*/g, ' '))
export const LICENSE_PAGE = { title, paragraphs }
