// Episodes watched in Plex, written into that day's daily note. No Obsidian imports, so it can be
// unit tested; the vault work is in sync.ts.

/** One viewing from Plex's watch history. */
export interface WatchedEpisode {
  show: string
  /** The show's rating key, to find its note. */
  showKey: string
  season?: number
  episode?: number
  title: string
  /** When it was watched (seconds since 1970). */
  viewedAt: number
}

/** An entry of Plex's watch history (`/status/sessions/history/all`). */
export interface HistoryEntry {
  type?: string
  title?: string
  grandparentTitle?: string
  /** A song's own artist, when it isn't the album's. */
  originalTitle?: string
  grandparentKey?: string
  grandparentRatingKey?: string | number
  parentIndex?: number
  index?: number
  viewedAt?: number
  accountID?: number
  ratingKey?: string | number
  key?: string
  year?: number
  /** The Plex library it's in. */
  librarySectionID?: string | number
}

/** A movie watched in Plex. */
export interface WatchedMovie {
  title: string
  /** Its rating key, to find its note. */
  key: string
  year?: number
  viewedAt: number
}

/** The movies in Plex's watch history watched by the server's owner (account 1). */
export function watchedMovies(history: HistoryEntry[]): WatchedMovie[] {
  const out: WatchedMovie[] = []
  for (const h of history) {
    if (h.type !== 'movie' || !h.viewedAt || !h.title) continue
    if (h.accountID !== undefined && h.accountID !== 1) continue
    const key = h.ratingKey !== undefined ? String(h.ratingKey) : /\/library\/metadata\/(\d+)/.exec(h.key ?? '')?.[1] ?? ''
    out.push({ title: h.title, key, year: h.year, viewedAt: h.viewedAt })
  }
  return out
}

/** The movies watched each day (`dayOf` turns a time into the day's key), each once, in the order watched. */
export function moviesByDay(movies: WatchedMovie[], dayOf: (seconds: number) => string): Map<string, WatchedMovie[]> {
  const byDay = new Map<string, WatchedMovie[]>()
  for (const m of [...movies].sort((a, b) => a.viewedAt - b.viewedAt)) {
    const day = dayOf(m.viewedAt)
    const list = byDay.get(day) ?? []
    if (!list.some(seen => (seen.key || seen.title) === (m.key || m.title))) list.push(m)
    byDay.set(day, list)
  }
  return byDay
}

/** A link's target: "[[Lost (2004)|Lost]]" → "Lost (2004)". */
export function linkTarget(link: string): string {
  return link.replace(/^\s*\[\[|\]\]\s*$/g, '').split(/[|#]/)[0].trim()
}

/** How a Related link offered for a daily note is remembered: the note's path and the link's target, any case. */
export function relatedKey(path: string, link: string): string {
  return `${path}|${linkTarget(link).toLowerCase()}`
}

/**
 * A list property (such as Related) with `links` added that it doesn't have yet (`same` says
 * whether an entry already is that link), keeping what's there; null when there's nothing to add.
 */
export function withRelated(existing: unknown, links: string[], same: (entry: string, link: string) => boolean): string[] | null {
  const now = (Array.isArray(existing) ? existing : existing === undefined || existing === null || existing === '' ? [] : [existing]).map(String)
  const next = [...now]
  for (const link of links) {
    if (!next.some(entry => same(entry, link))) next.push(link)
  }
  return next.length > now.length ? next : null
}

/**
 * A list property (such as Activities) with `activity` added at the end, keeping everything there;
 * null when it's already there (any case, spaces around it aside) or there's nothing to add.
 */
export function withActivity(existing: unknown, activity: string): string[] | null {
  const wanted = activity.trim()
  if (!wanted) return null
  const now = (Array.isArray(existing) ? existing : existing === undefined || existing === null || existing === '' ? [] : [existing]).map(String)
  if (now.some(entry => entry.trim().toLowerCase() === wanted.toLowerCase())) return null
  return [...now, wanted]
}

/** The episodes in Plex's watch history watched by the server's owner (account 1). */
export function watchedEpisodes(history: HistoryEntry[]): WatchedEpisode[] {
  const out: WatchedEpisode[] = []
  for (const h of history) {
    if (h.type !== 'episode' || !h.viewedAt || !h.grandparentTitle) continue
    if (h.accountID !== undefined && h.accountID !== 1) continue
    const showKey = h.grandparentRatingKey !== undefined ? String(h.grandparentRatingKey) : /\/library\/metadata\/(\d+)/.exec(h.grandparentKey ?? '')?.[1] ?? ''
    out.push({ show: h.grandparentTitle, showKey, season: h.parentIndex, episode: h.index, title: h.title ?? '', viewedAt: h.viewedAt })
  }
  return out
}

const two = (n: number): string => String(n).padStart(2, '0')

/** "S02E05 – Title" (or just the title when Plex has no numbers). */
export function episodeLabel(e: WatchedEpisode): string {
  const code = e.season !== undefined && e.episode !== undefined ? `S${two(e.season)}E${two(e.episode)}` : ''
  return [code, e.title].filter(Boolean).join(' – ')
}

/**
 * A show's episodes watched on one day (`dayOf` turns a time into the day's key), for a reaction:
 * "S02E01 – Title, S02E02 – Title", in the order watched, each once. The show is found by its
 * rating keys, else (when its note has none) by its name, any case.
 */
export function episodesOn(episodes: WatchedEpisode[], keys: Set<string>, name: string, day: string, dayOf: (seconds: number) => string): string {
  const labels: string[] = []
  for (const e of [...episodes].sort((a, b) => a.viewedAt - b.viewedAt)) {
    const isShow = keys.size ? keys.has(e.showKey) : e.show.trim().toLowerCase() === name.trim().toLowerCase()
    if (!isShow || dayOf(e.viewedAt) !== day) continue
    const label = episodeLabel(e)
    if (label && !labels.includes(label)) labels.push(label)
  }
  return labels.join(', ')
}

/**
 * The episodes to write, by day (`dayOf` turns a time into the day's key): each show's episodes
 * watched that day, in the order watched, the shows in the order they were first watched.
 */
export function episodesByDay(episodes: WatchedEpisode[], dayOf: (seconds: number) => string): Map<string, WatchedEpisode[][]> {
  const byDay = new Map<string, Map<string, WatchedEpisode[]>>()
  for (const e of [...episodes].sort((a, b) => a.viewedAt - b.viewedAt)) {
    const day = dayOf(e.viewedAt)
    const shows = byDay.get(day) ?? new Map<string, WatchedEpisode[]>()
    const key = e.showKey || e.show
    const list = shows.get(key) ?? []
    // An episode watched twice that day is listed once.
    if (!list.some(seen => episodeLabel(seen) === episodeLabel(e))) list.push(e)
    shows.set(key, list)
    byDay.set(day, shows)
  }
  return new Map([...byDay.entries()].map(([day, shows]) => [day, [...shows.values()]]))
}

/** One show's line: "▶️ [[Show]]:" and its episodes, each "S02E05 – Title". */
export interface DailyEntry { lead: string, parts: string[] }

/** The line for a show's episodes: "▶️ [[Show]]: S02E05 – Title, S02E06 – Title". */
export function episodeEntry(link: string, episodes: WatchedEpisode[]): DailyEntry {
  return { lead: `▶️ ${link}:`, parts: episodes.map(episodeLabel) }
}

/** The first line whose text (without callout or quote markers) starts with `anchor` (any case). */
function anchorLine(lines: string[], anchor: string): number {
  const want = anchor.replace(/^[>\s]*/, '').trim().toLowerCase()
  if (!want) return -1
  return lines.findIndex(line => line.replace(/^[>\s]*/, '').trim().toLowerCase().startsWith(want))
}

/**
 * A daily note with entries added under the anchor line: after the anchor and the empty quote line
 * right below it, and after entries added before, each line starting with `quote` (by default that
 * empty line's quote markers, else the anchor's; earlier entries there are given the same ones)
 * ("> >- ▶️ [[Show]]: S02E05 – Title"). A show that already has a line (anywhere) gets the
 * episodes it lacks added at its end ("…, S02E06 – Title"); nothing is changed or removed.
 * `found` is false when the anchor isn't there.
 */
export function insertEntries(text: string, anchor: string, entries: DailyEntry[], quote?: string): { text: string, added: number, found: boolean } {
  const lines = text.split('\n')
  const at = anchorLine(lines, anchor)
  if (at < 0) return { text, added: 0, found: false }
  // The quote markers of the empty quote line under the anchor (inside the callout), else the anchor's.
  const markers = (line: string): string => /^[>\s]*/.exec(line)![0].replace(/\s+$/, '')
  const below = at + 1 < lines.length && /^[>\s]*$/.test(lines[at + 1]) && lines[at + 1].includes('>')
  const prefix = quote?.trim() ?? markers(below ? lines[at + 1] : lines[at])
  let added = 0
  const fresh: string[] = []
  for (const { lead, parts } of entries) {
    const existing = lines.findIndex(line => line.includes(lead))
    if (existing >= 0) {
      const missing = parts.filter(part => !lines[existing].includes(part))
      if (missing.length) {
        lines[existing] = `${lines[existing].replace(/\s+$/, '')}, ${missing.join(', ')}`
        added += missing.length
      }
      continue
    }
    fresh.push(`${prefix}- ${lead} ${parts.join(', ')}`)
    added += parts.length
  }
  let to = at + 1
  // The empty line under the anchor (inside the callout: only quote markers).
  if (below) to++
  // Earlier entries (written with other quote markers by older versions get these ones).
  let fixed = false
  while (to < lines.length && /^[>\s]*-\s*▶️/.test(lines[to])) {
    const line = `${prefix}${lines[to].slice(markers(lines[to]).length)}`
    if (line !== lines[to]) {
      lines[to] = line
      fixed = true
    }
    to++
  }
  lines.splice(to, 0, ...fresh)
  return { text: added || fixed ? lines.join('\n') : text, added, found: true }
}

/** Minutes after midnight of "22:00" or "7:30" (null when it isn't a time). */
export function minutesOf(time: string): number | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*$/.exec(time)
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null
  return Number(m[1]) * 60 + Number(m[2] ?? 0)
}

/** Whether a time (seconds since 1970, local time) falls between `from` and `to`, across midnight when `from` is later. */
export function inWindow(at: number, from: string, to: string): boolean {
  const start = minutesOf(from)
  const end = minutesOf(to)
  if (start === null || end === null || start === end) return false
  const d = new Date(at * 1000)
  const now = d.getHours() * 60 + d.getMinutes()
  return start < end ? now >= start && now < end : now >= start || now < end
}

/** Whether a show is one of these, by name (any case; "Futurama" also covers "Futurama (1999)"). */
export function isListedShow(title: string, shows: string[]): boolean {
  const name = title.trim().toLowerCase()
  return shows.some(s => {
    const want = s.trim().toLowerCase()
    return Boolean(want) && (name === want || name.startsWith(`${want} (`))
  })
}

/** A Steam game as seen now: its key (`steam-<appid>`), total playtime in minutes, and when Steam says it was last played. */
export interface GameSeen { key: string, title: string, playtime: number, lastPlayed?: number }

/**
 * The games played since last time: more playtime than `previous` remembered (a game new to the
 * list counts once it has playtime), with the day Steam last saw it played. Steam keeps no history,
 * so a game played on several days between two looks counts only on the last. `previous` null (the
 * first look) has nothing to compare with: only games last played since `today` (seconds) count, so
 * nothing old is offered. `seen` is what to remember now.
 */
export function gamesPlayed(games: GameSeen[], previous: Record<string, number> | null, today: number): { played: (GameSeen & { lastPlayed: number })[], seen: Record<string, number> } {
  const seen = Object.fromEntries(games.map(g => [g.key, g.playtime]))
  const played = games.filter((g): g is GameSeen & { lastPlayed: number } => Boolean(g.lastPlayed) && g.playtime > 0
    && (previous ? g.playtime > (previous[g.key] ?? 0) : (g.lastPlayed ?? 0) >= today))
  return { played, seen }
}

