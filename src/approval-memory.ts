// What "Apply to the rest of this group" and "Apply to all the rest" carry to the notes after the
// one you answered. Pure.
//
// Lines are remembered by key, and also by property: a property you turned down on that note
// (every line about it unticked) stays turned down on the rest, even where its line has another
// kind of key there (Genre is `add:Genre` in a note without one and `fix:Genre` in a note with
// another; a song's Progress is `update:Progress` or `count:plex:` / `count:lastfm:Progress`).

export interface RememberedChoice {
  /** Lines left unticked, by key. */
  keys: Set<string>
  /** Properties (line labels) turned down altogether. */
  labels: Set<string>
}

/** What to remember from a note's lines and the keys left unticked there. */
export function rememberChoice(lines: { key: string, label: string }[], unticked: Set<string>): RememberedChoice {
  const labels = new Set<string>()
  for (const label of new Set(lines.map(l => l.label))) {
    if (lines.filter(l => l.label === label).every(l => unticked.has(l.key))) labels.add(label)
  }
  return { keys: new Set(unticked), labels }
}

/** The keys of a later note's lines that a remembered choice leaves out. */
export function excludedByChoice(lines: { key: string, label: string }[], remembered: RememberedChoice): string[] {
  return lines.filter(l => remembered.keys.has(l.key) || remembered.labels.has(l.label)).map(l => l.key)
}
