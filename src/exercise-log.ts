// The vault side of exercise videos (rules in exercise.ts): reading their notes, and logging one on a
// day: the day in the video's Dates, the activity and the minutes in the daily note. Nothing else in
// a note is changed, and no note is ever created.
import { moment, normalizePath, TFile, type App } from 'obsidian'
import type { PlexNotesSettings } from './config'
import { withActivity, type HistoryEntry } from './daily-episodes'
import { ACTIVITY, exerciseEntry, loggedKey, plusMinutes, propertyOf, withDate, withoutActivity, withoutDate, type ExerciseEntry } from './exercise'
import { ratingKeysFromLink } from './notes'

/** How long what was logged is remembered (days). */
const KEPT = 120
type Parsed = { isValid(): boolean, format(f: string): string }
const parse = (input: string, format: string): Parsed => (moment as unknown as (i: string, f: string, strict: boolean) => Parsed)(input, format, true)

export class ExerciseLog {
  constructor(private readonly app: App, private readonly settings: PlexNotesSettings, private readonly where: { folder: string, format: string }) {}

  /** Every exercise video's note (from Obsidian's cache: nothing is read from disk). */
  entries(): ExerciseEntry[] {
    const folder = normalizePath(this.settings.exerciseFolder.trim())
    if (!folder || folder === '/') return []
    const out: ExerciseEntry[] = []
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!file.path.startsWith(`${folder}/`)) continue
      const entry = exerciseEntry(file.path, file.basename, (this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}) as Record<string, unknown>)
      if (entry) out.push(entry)
    }
    return out
  }

  private root(): string {
    return this.where.folder ? `${normalizePath(this.where.folder)}/` : ''
  }

  /** The daily note of a day (YYYY-MM-DD), when it exists. */
  dailyNote(day: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.root()}${parse(day, 'YYYY-MM-DD').format(this.where.format)}.md`))
    return file instanceof TFile ? file : null
  }

  /** The day a daily note is for; null for any other note. */
  dayOf(path: string): string | null {
    const root = this.root()
    if (!path.startsWith(root)) return null
    const inside = path.slice(root.length).replace(/\.md$/i, '')
    const date = parse(inside, this.where.format)
    return date.isValid() ? date.format('YYYY-MM-DD') : null
  }

  /** Whether a day's daily note says yoga in its Activities. */
  notedYoga(day: string): boolean {
    const file = this.dailyNote(day)
    const fm = file ? this.app.metadataCache.getFileCache(file)?.frontmatter as Record<string, unknown> | undefined : undefined
    const value = fm ? propertyOf(fm, this.settings.activitiesProperty).value : undefined
    return (Array.isArray(value) ? value : [value]).some(v => typeof v === 'string' && /\byoga\b/i.test(v))
  }

  /**
   * Logs a video on a day, once: 'missing' without that day's daily note (never created), 'already'
   * when it was logged before, here or by hand. The video's Dates is written first: it's what says
   * "logged" on every device, so the minutes can never be added twice.
   */
  async log(entry: ExerciseEntry, day: string, daily: TFile | null, by: 'plex' | 'hand', finished = 0): Promise<'logged' | 'already' | 'missing'> {
    const key = loggedKey(day, entry.path)
    const before = this.settings.exerciseLogged[key]
    if (before && (by === 'plex' || !before.undone)) return 'already'
    const note = this.app.vault.getAbstractFileByPath(entry.path)
    if (!daily || !(note instanceof TFile)) return 'missing'
    const record = { at: Date.now(), finished, kind: entry.kind, daily: daily.path, date: false, activity: '', minutes: 0, by, seen: by === 'hand', undone: false }
    await this.app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
      const { key: name, value } = propertyOf(fm, 'Dates')
      const next = withDate(value, day)
      if (next) fm[name] = next
      record.date = Boolean(next)
    })
    // Remembered at once: whatever happens next, Plex's history never logs it again.
    this.settings.exerciseLogged[key] = record
    if (!record.date) {
      record.seen = true
      return 'already'
    }
    const activity = this.settings.activitiesProperty.trim() ? ACTIVITY[entry.kind] : ''
    // Meditation is only a day in its Dates: it isn't exercise.
    const minutes = entry.kind === 'meditation' || !this.settings.minutesProperty.trim() ? 0 : entry.minutes ?? 0
    if (activity || minutes) {
      await this.app.fileManager.processFrontMatter(daily, (fm: Record<string, unknown>) => {
        if (activity) {
          const { key: name, value } = propertyOf(fm, this.settings.activitiesProperty.trim())
          const next = withActivity(value, activity)
          if (next) {
            fm[name] = next
            record.activity = activity
          }
        }
        if (minutes) {
          const { key: name, value } = propertyOf(fm, this.settings.minutesProperty.trim())
          const next = plusMinutes(value, minutes)
          if (typeof next === 'number') {
            fm[name] = next
            record.minutes = minutes
          }
        }
      })
    }
    return 'logged'
  }

  /** Takes back exactly what logging a video on a day added (false when nothing was added here). */
  async undo(day: string, path: string): Promise<boolean> {
    const record = this.settings.exerciseLogged[loggedKey(day, path)]
    if (!record || record.undone || !record.date) return false
    const note = this.app.vault.getAbstractFileByPath(path)
    const daily = this.app.vault.getAbstractFileByPath(record.daily)
    // Another video of the same kind that day still needs the activity: it's kept, and is that one's now.
    const other = Object.entries(this.settings.exerciseLogged).find(([k, r]) => k !== loggedKey(day, path) && r.daily === record.daily && r.kind === record.kind && r.date && !r.undone)?.[1]
    if (record.activity && other) {
      other.activity = record.activity
      record.activity = ''
    }
    record.undone = true
    record.seen = true
    if (note instanceof TFile) {
      await this.app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
        const { key: name, value } = propertyOf(fm, 'Dates')
        fm[name] = withoutDate(value, day)
      })
    }
    if (daily instanceof TFile && (record.activity || record.minutes)) {
      await this.app.fileManager.processFrontMatter(daily, (fm: Record<string, unknown>) => {
        if (record.activity) {
          const { key: name, value } = propertyOf(fm, this.settings.activitiesProperty.trim())
          fm[name] = withoutActivity(value, record.activity)
        }
        if (record.minutes) {
          const { key: name, value } = propertyOf(fm, this.settings.minutesProperty.trim())
          const next = plusMinutes(value, -record.minutes)
          if (next !== undefined) fm[name] = next
        }
      })
    }
    return true
  }

  /**
   * Logs the exercise videos Plex says you finished (its owner's viewings, account 1), each on the
   * day it was finished. Returns when the first one without a daily note yet was finished, to look
   * from there again next time (null when none is waiting).
   */
  async fromHistory(history: HistoryEntry[]): Promise<number | null> {
    const byKey = new Map<string, ExerciseEntry>()
    for (const entry of this.entries()) for (const key of ratingKeysFromLink(entry.link)) if (!byKey.has(key)) byKey.set(key, entry)
    let waiting: number | null = null
    for (const h of [...history].sort((a, b) => (a.viewedAt ?? 0) - (b.viewedAt ?? 0))) {
      if (!h.viewedAt || (h.accountID !== undefined && h.accountID !== 1)) continue
      const entry = byKey.get(h.ratingKey !== undefined ? String(h.ratingKey) : /\/library\/metadata\/(\d+)/.exec(h.key ?? '')?.[1] ?? '')
      if (!entry) continue
      const path = normalizePath(`${this.root()}${moment.unix(h.viewedAt).format(this.where.format)}.md`)
      const daily = this.app.vault.getAbstractFileByPath(path)
      const day = moment.unix(h.viewedAt).format('YYYY-MM-DD')
      if (await this.log(entry, day, daily instanceof TFile ? daily : null, 'plex', h.viewedAt) === 'missing') waiting = Math.min(waiting ?? h.viewedAt, h.viewedAt)
    }
    const old = Date.now() - KEPT * 86400 * 1000
    for (const [key, r] of Object.entries(this.settings.exerciseLogged)) if (r.at < old) delete this.settings.exerciseLogged[key]
    return waiting
  }

  /** What Plex logged and no check-in has shown yet, oldest first. */
  unseen(): { day: string, path: string }[] {
    return Object.entries(this.settings.exerciseLogged).filter(([, r]) => r.by === 'plex' && r.date && !r.seen && !r.undone)
      .sort((a, b) => a[1].finished - b[1].finished)
      .map(([key]) => ({ day: key.slice(0, 10), path: key.slice(11) }))
  }
}
