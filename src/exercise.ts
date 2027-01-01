// Exercise videos (the owner's notes in "Exercise Videos": yoga, workouts, meditation): what a note
// says, the Randomizer's filters for them, the daily note's three yoga picks, and what logging one
// adds to a list. No Obsidian imports, so it can be unit tested; the vault work is in exercise-log.ts.
import { parseLength } from './randomizer'

export const EXERCISE_KINDS = ['yoga', 'exercise', 'meditation'] as const
export type ExerciseKind = typeof EXERCISE_KINDS[number]

/** What goes in a day's Activities for each kind (the owner's own words; nothing for meditation). */
export const ACTIVITY: Record<ExerciseKind, string> = { yoga: '☮️ yoga', exercise: '👟 exercise', meditation: '' }

/** Days of yoga a week the daily note's card counts towards. */
export const YOGA_GOAL = 3

export interface ExerciseEntry {
  path: string
  title: string
  kind: ExerciseKind
  brand: string
  focus: string[]
  /** Minutes; undefined when the note doesn't say. */
  minutes?: number
  difficulty: string
  rating: string
  highlights: string[]
  equipment: string[]
  /** The days it was done (YYYY-MM-DD), oldest first. */
  dates: string[]
  link: string
  /** The image's link target or address, as written. */
  image: string
}

/** A property in any case ("dates", "Dates"). */
export function propertyOf(fm: Record<string, unknown>, name: string): { key: string, value: unknown } {
  const key = Object.keys(fm).find(k => k.toLowerCase() === name.toLowerCase()) ?? name
  return { key, value: fm[key] }
}

const list = (value: unknown): string[] =>
  (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]).map(v => (typeof v === 'string' ? v : JSON.stringify(v) ?? '').trim()).filter(Boolean)

/** The days in a Dates property, each link one day ("[[2024-01-17]]", "[[2024-01-17|…]]"), oldest first. */
export function datesIn(value: unknown): string[] {
  const days = list(value).map(v => /\d{4}-\d{2}-\d{2}/.exec(v)?.[0]).filter((d): d is string => Boolean(d))
  return [...new Set(days)].sort()
}

/** An exercise note, or null for one that isn't a video to do (archived, a machine, a game, a "Self-Guided" session). */
export function exerciseEntry(path: string, title: string, fm: Record<string, unknown>): ExerciseEntry | null {
  const value = (name: string) => propertyOf(fm, name).value
  const tags = list(value('tags')).map(t => t.replace(/^#/, '').toLowerCase())
  const kind = EXERCISE_KINDS.find(k => tags.includes(k))
  if (!kind || tags.includes('archive') || /^(treadmill|elliptical|stair-stepper|fitness vr game)$|^self-guided/i.test(title.trim())) return null
  const text = (name: string) => list(value(name))[0] ?? ''
  return {
    path, title, kind,
    brand: text('Brand'),
    focus: list(value('Focus')),
    minutes: parseLength(value('Duration')),
    difficulty: text('Difficulty'),
    rating: text('Rating'),
    highlights: list(value('Highlights')),
    equipment: list(value('Equipment')),
    dates: datesIn(value('Dates')),
    link: text('Link'),
    image: text('Image').replace(/^!?\[\[|\]\]$/g, '').split('|')[0].trim(),
  }
}

// ------------------------------------------------------------------ the Randomizer

/** What the Randomizer's Exercise is narrowed to; '' is "any", and 'none' for equipment is none at all. */
export interface ExerciseFilter {
  type: string
  focus: string
  length: string
  highlight: string
  equipment: string
}

/** It starts on yoga (the owner's choice). */
export const START_FILTER: ExerciseFilter = { type: 'yoga', focus: '', length: '', highlight: '', equipment: '' }
export const EXERCISE_LENGTHS = ['10', '20', '30', '45']
export const NO_EQUIPMENT = 'none'

const has = (values: string[], wanted: string) => values.some(v => v.toLowerCase() === wanted.toLowerCase())

export function fitsExercise(e: ExerciseEntry, f: ExerciseFilter): boolean {
  if (f.type && e.kind !== f.type) return false
  if (f.focus && !has(e.focus, f.focus)) return false
  if (f.highlight && !has(e.highlights, f.highlight)) return false
  if (f.equipment && (f.equipment === NO_EQUIPMENT ? e.equipment.length > 0 : !has(e.equipment, f.equipment))) return false
  return !f.length || (e.minutes !== undefined && e.minutes <= Number(f.length))
}

/** The values to choose from, most common first. */
export function exerciseChoices(entries: ExerciseEntry[]): { types: string[], focus: string[], highlights: string[], equipment: string[] } {
  const tally = (of: (e: ExerciseEntry) => string[]) => {
    const counts = new Map<string, number>()
    for (const v of entries.flatMap(of)) counts.set(v, (counts.get(v) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v)
  }
  return { types: EXERCISE_KINDS.filter(k => entries.some(e => e.kind === k)), focus: tally(e => e.focus), highlights: tally(e => e.highlights), equipment: tally(e => e.equipment) }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "last done Nov 2023" ('' when never). */
export function lastDone(dates: string[]): string {
  const last = dates[dates.length - 1]
  return last ? `last done ${MONTHS[Number(last.slice(5, 7)) - 1]} ${last.slice(0, 4)}` : ''
}

/** "relaxation · 20m · ⭐⭐ · last done Nov 2023", without what the note doesn't say. */
export function exerciseDetail(e: ExerciseEntry, withMinutes = true): string {
  return [e.focus.join(', '), withMinutes && e.minutes ? `${e.minutes}m` : '', e.rating, lastDone(e.dates)].filter(Boolean).join(' · ')
}

/** Where its link plays: "Play in Plex", "Play on YouTube", or "Open video" ('' with no web link). */
export function playText(link: string): string {
  if (!/^https?:\/\//i.test(link)) return ''
  return /\/\/(app|watch)\.plex\.tv/i.test(link) ? 'Play in Plex' : /\/\/(www\.|m\.)?(youtube\.com|youtu\.be)/i.test(link) ? 'Play on YouTube' : 'Open video'
}

// ------------------------------------------------------------------ the daily note's picks

export const PICK_ROWS = [['short', 'Short'], ['gentle', 'Gentle'], ['ages', 'Haven\'t done in ages']] as const
export type PickRow = typeof PICK_ROWS[number][0]

/** "Short" is at most this many minutes. */
const SHORT = 20
/** "Haven't done in ages" is one of this many, done longest ago. */
const OLDEST = 15

/** The same number for the same text, on every device. */
function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0
  return h
}

/** Every video a row could show that day, in that day's order (so it stays the same all day). */
export function rowOrder(entries: ExerciseEntry[], row: PickRow, day: string): ExerciseEntry[] {
  // Days before this one only: doing a video today doesn't change today's picks.
  const before = (e: ExerciseEntry) => e.dates.filter(d => d < day)
  const yoga = entries.filter(e => e.kind === 'yoga' && !e.rating.includes('💣'))
  const fit = row === 'short' ? yoga.filter(e => e.minutes !== undefined && e.minutes <= SHORT)
    : row === 'gentle' ? yoga.filter(e => e.difficulty.includes('💤') || has(e.highlights, 'low-energy') || has(e.highlights, 'bedtime'))
    : yoga.filter(e => before(e).length).sort((a, b) => before(a).pop()!.localeCompare(before(b).pop()!) || a.path.localeCompare(b.path)).slice(0, OLDEST)
  const at = new Map(fit.map(e => [e.path, hash(`${day}|${row}|${e.path}`)]))
  return fit.sort((a, b) => at.get(a.path)! - at.get(b.path)! || a.path.localeCompare(b.path))
}

/** The day's picks, one per row, never the same video twice; `swapped` has the rows you swapped (row → path). */
export function yogaPicks(entries: ExerciseEntry[], day: string, swapped: Partial<Record<PickRow, string>> = {}): { row: PickRow, entry: ExerciseEntry }[] {
  const base = new Map<PickRow, ExerciseEntry>()
  for (const [row] of PICK_ROWS) {
    const pick = rowOrder(entries, row, day).find(e => ![...base.values()].some(b => b.path === e.path))
    if (pick) base.set(row, pick)
  }
  return PICK_ROWS.flatMap(([row]) => {
    const entry = entries.find(e => e.path === swapped[row]) ?? base.get(row)
    return entry ? [{ row, entry }] : []
  })
}

/** What "Swap" puts in a row: the next in its order that isn't shown already (undefined when there's no other). */
export function nextPick(entries: ExerciseEntry[], day: string, row: PickRow, shown: { row: PickRow, entry: ExerciseEntry }[]): string | undefined {
  const order = rowOrder(entries, row, day)
  const at = order.findIndex(e => e.path === shown.find(s => s.row === row)?.entry.path)
  for (let i = 1; i <= order.length; i++) {
    const next = order[(at + i) % order.length]
    if (!shown.some(s => s.entry.path === next.path)) return next.path
  }
  return undefined
}

const plusDays = (day: string, n: number): string => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** The days of the week (Sunday to Saturday) a day is in. */
export function weekOf(day: string): string[] {
  const [y, m, d] = day.split('-').map(Number)
  const sunday = plusDays(day, -new Date(Date.UTC(y, m - 1, d)).getUTCDay())
  return Array.from({ length: 7 }, (_, i) => plusDays(sunday, i))
}

/** How many days of that week had yoga: a yoga video's Dates, or (`noted`) a daily note's Activities. */
export function yogaDays(entries: ExerciseEntry[], day: string, noted: (day: string) => boolean = () => false): number {
  const done = new Set(entries.filter(e => e.kind === 'yoga').flatMap(e => e.dates))
  return weekOf(day).filter(d => done.has(d) || noted(d)).length
}

// ------------------------------------------------------------------ logging

/** What logging a video on a day added, kept so it's never added twice and can be taken back exactly. */
export interface ExerciseLogged {
  /** When it was logged (ms), and when Plex said it was finished (seconds). */
  at: number
  finished: number
  kind: ExerciseKind
  /** The daily note's path. */
  daily: string
  /** Whether the day was added to the video's Dates; false: it was there already (logged by hand), and nothing was added. */
  date: boolean
  /** The activity added ('' when it was there already, or there's none). */
  activity: string
  /** The minutes added. */
  minutes: number
  by: 'plex' | 'hand'
  /** Shown in a check-in. */
  seen: boolean
  /** Taken back: Plex's history never logs it again. */
  undone: boolean
}

export const loggedKey = (day: string, path: string): string => `${day}|${path}`

/** A Dates property with a day added; null when it's there already. */
export function withDate(existing: unknown, day: string): unknown[] | null {
  if (datesIn(existing).includes(day)) return null
  const now: unknown[] = Array.isArray(existing) ? existing as unknown[] : existing === undefined || existing === null || existing === '' ? [] : [existing]
  return [...now, `[[${day}]]`]
}

/** A Dates property without the day `withDate` added. */
export function withoutDate(existing: unknown, day: string): unknown[] {
  return (Array.isArray(existing) ? existing as unknown[] : existing ? [existing] : []).filter(v => v !== `[[${day}]]`)
}

/** Minutes with more added, or taken back (null: none left, the property is emptied). Text that isn't a number is left alone (undefined). */
export function plusMinutes(existing: unknown, minutes: number): number | null | undefined {
  const empty = existing === undefined || existing === null || existing === ''
  const now = empty ? 0 : Number(existing)
  if (!Number.isFinite(now)) return undefined
  const next = now + minutes
  return next > 0 ? next : null
}

/** An activity list without one activity (any case). */
export function withoutActivity(existing: unknown, activity: string): string[] {
  return list(existing).filter(v => v.toLowerCase() !== activity.trim().toLowerCase())
}
