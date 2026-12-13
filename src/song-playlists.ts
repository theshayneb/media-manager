// Songs' Plex playlists in their notes' Playlist property, and taking a song out of one by taking
// the playlist's name out of that property. Pure.
//
// A full sync adds the name of every (not smart) Plex music playlist a song is in to its note's
// Playlist property, and remembers the names it saw there (`settings.playlistsSeen`, by path). A
// name that was seen and is gone was taken out by you: remembered for good
// (`settings.playlistsLeftOut`), so it isn't added back from Plex, the song is offered to be taken
// out of that Plex playlist, and a Base sending that playlist leaves it out, even when its filter
// (Tempo, say) still fits. Typing the name back in undoes it.

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const has = (list: readonly string[] | undefined, name: string) => (list ?? []).some(n => same(n, name))

/** The names seen before and gone from the note now: taken out by you. */
export function takenOut(seen: readonly string[] | undefined, now: readonly string[]): string[] {
  return (seen ?? []).filter(name => !has(now, name))
}

/** The playlists a note is kept out of, after `removed` were taken out of it now: names back in the note count again. */
export function leftOutAfter(leftOut: readonly string[] | undefined, removed: readonly string[], now: readonly string[]): string[] {
  const out: string[] = []
  for (const name of [...leftOut ?? [], ...removed]) if (!has(now, name) && !has(out, name)) out.push(name)
  return out
}

/** The Plex playlists a song is in that its note doesn't name yet (and you didn't take out). */
export function namesToAdd(now: readonly string[], inPlex: readonly string[], leftOut: readonly string[] | undefined): string[] {
  const out: string[] = []
  for (const name of inPlex) if (!has(now, name) && !has(leftOut, name) && !has(out, name)) out.push(name)
  return out
}

/** Whether a Base sending playlist `name` leaves this note out: you took the name out of its Playlist. */
export function keptOut(name: string, now: readonly string[], seen: readonly string[] | undefined, leftOut: readonly string[] | undefined): boolean {
  return !has(now, name) && (has(seen, name) || has(leftOut, name))
}
