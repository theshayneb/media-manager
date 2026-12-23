// What "Apply to the rest of this group" and "Apply to all the rest" carry to the notes after the
// one you answered. Pure.
//
// Lines are remembered by key, and also by property: a property you turned down on that note
// (every line about it unticked) stays turned down on the rest, even where its line has another
// kind of key there (Genre is `add:Genre` in a note without one and `fix:Genre` in a note with
// another; a song's Progress is `update:Progress` or `count:steam:` / `count:steamapp:Playtime`).
// A property you changed only partly there (a value edited, some of the offered genres or tags
// taken away) can't be repeated on notes whose values differ, so those notes are shown again.

export interface RememberedChoice {
  /** Lines left unticked, by key. */
  keys: Set<string>
  /** Properties (line labels) turned down altogether. */
  labels: Set<string>
  /** Properties (line labels) you changed partly: a later note with one of them is shown again. */
  askAgain: Set<string>
  /** Properties (line labels) you locked there ("never for this note"): locked on the rest too. */
  locks: Set<string>
}

/** What to remember from a note's lines and the keys left unticked there. */
export function rememberChoice(lines: { key: string, label: string }[], unticked: Set<string>, edits: Record<string, unknown> = {}, locks: Iterable<string> = []): RememberedChoice {
  const labels = new Set<string>()
  for (const label of new Set(lines.map(l => l.label))) {
    if (lines.filter(l => l.label === label).every(l => unticked.has(l.key))) labels.add(label)
  }
  const askAgain = new Set(lines.filter(l => !unticked.has(l.key) && l.key in edits).map(l => l.label))
  for (const label of locks) labels.add(label)
  return { keys: new Set(unticked), labels, askAgain, locks: new Set(locks) }
}

/** Whether a later note must be shown rather than answered: it would get a property you changed partly. */
export function mustAskAgain(lines: { key: string, label: string }[], excluded: Set<string>, remembered: RememberedChoice): boolean {
  return lines.some(l => remembered.askAgain.has(l.label) && !excluded.has(l.key))
}

/** The keys of a later note's lines that a remembered choice leaves out. */
export function excludedByChoice(lines: { key: string, label: string }[], remembered: RememberedChoice): string[] {
  return lines.filter(l => remembered.keys.has(l.key) || remembered.labels.has(l.label)).map(l => l.key)
}
