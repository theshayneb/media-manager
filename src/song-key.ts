// Songs compared across Plex and other services. No Obsidian imports, so it can be unit tested.

import { firstArtist, withoutFeatured } from './notes'

/** An artist's name for comparing: lower case, letters and digits only ("The" kept). */
export const artistKey = (artist: string): string =>
  firstArtist(artist).normalize('NFKD').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '')

/**
 * A song for comparing: its first artist, and its title without featured artists, versions in
 * brackets or after a dash ("- Remastered 2011", "(Radio Edit)").
 */
export function songKey(artist: string, title: string): string {
  const bare = withoutFeatured(title)
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/\s+-\s+.*$/, '')
    .trim() || title
  return `${artistKey(artist)}|${bare.normalize('NFKD').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '')}`
}
