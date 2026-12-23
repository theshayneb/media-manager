import { App, moment, normalizePath, TFile, TFolder } from 'obsidian'
import { withTimeout } from './timeout'
import { FILE_NAME } from './check-modal'
import { describeValue, editKind, parseEdit, type ApprovalLine, type ApprovalRequest, type UnchangedLine, type Approver, type OwnerChooser } from './approval-modal'
import {
  BOOKS_LIBRARY,
  ensureSteamLibrary,
  hasSource,
  mergeLibraries,
  plexReady,
  STEAM_LIBRARY,
  steamReady,
  type LibrarySetting,
  type PlexNotesSettings,
  type RelatedOffer,
} from './config'
import {
  addToIndex,
  ambiguousNotes,
  emptyIndex,
  findNote,
  hasNote,
  normalizeTitle,
  isNamedAs,
  planRenames,
  plexWebLink,
  isSearchLink,
  itemKeys,
  songNameVariants,
  ratingKeyFromLink,
  renderFileName,
  sanitizeFileName,
  steamStoreUrl,
  displayName,
  type ExistingNotes,
  type FileNaming,
  type MediaKind,
  type PlexItem,
  trackArtist,
  compareTitles,
} from './notes'
import { lookUpBook } from './discover'
import { viewedOutsideHistory, watchEvents, type WatchEvent } from './insights-data'
import { addGameDay, addReaction, finishedKey, finishSeen, gameDaysToAsk, playedText, reactedSince, type Finished, type Reaction, type ReactionProperties } from './reactions'
import { episodeEntry, episodesByDay, episodesOn, withActivity, type WatchedEpisode, gamesPlayed, inWindow, isListedShow, insertEntries, linkTarget, moviesByDay, relatedKey, watchedEpisodes, watchedMovies, withRelated, type HistoryEntry, type WatchedMovie } from './daily-episodes'
import { PlexClient } from './plex'
import { HltbClient } from './hltb'
import { excludedByChoice, mustAskAgain, rememberChoice, type RememberedChoice } from './approval-memory'
import { buildFrontmatter, FIELD_SOURCES, DEFAULT_TAGS, playCount, CHECKED_SOURCES, HLTB_SOURCES, LENGTH_SOURCES, sameLengthOtherForm, linkPropertyNames, checkValue, listOf, PLAY_SOURCES, MIRRORED_SOURCES, noteStars, ratingDirection, ratingLabel, RATING_SOURCES, starEmoji, type RatingScale, sameLyrics, sameValue, sourceValue, userStars, vagueDate, playtimeShrinks, STATUS_SOURCES, statusMovesForward, collectionStatus, gameStarted, UNCHECKED_SOURCES, usesSource, type FieldSource, type PropertyMapping } from './properties'
import { SteamClient } from './steam'
import { gameItem } from './steam-data'
import { leftOutAfter, namesToAdd, takenOut } from './song-playlists'
import { localPlaytimeFile, readLocalPlaytimes, readSteamCollections } from './steam-local'
import { lyricsOf, readFileTags, writeOwnTag } from './music-files'
import { fileNotesText, fileTagList, isSongNotesRow, isSongTagsRow, songTagDiff, unionTags, withFileNotes } from './song-tags'
import { userPlayCounts } from './lastfm'
import { songKey, versionKey } from './lastfm-data'
import { steamGridCovers, type CoverChoice } from './steamgriddb'

export interface SyncResult {
  created: string[]
  renamed: { from: string, to: string }[]
  /** Existing notes that got empty properties filled in. */
  filled: string[]
  /** Existing notes whose play count changed. */
  playCounts: string[]
  /** Creations and changes you said no to. */
  declined: number
  /** You pressed Stop. */
  stopped: boolean
  /** Items passed over because "Skip every time" was chosen for them, now or before. */
  ignored: number
  /** Items "Skip every time" was chosen for in this sync. */
  newlyIgnored: string[]
  /** Existing notes chosen with "Use an existing note" in this sync. */
  merged: string[]
  /** Existing notes whose link was replaced with the item's own (when you ticked it). */
  links: string[]
  /** Existing notes with a value corrected to the source's (durations; anything in a check). */
  corrected: string[]
  /** Notes in the libraries' folders that no item matched (full syncs and checks). */
  unmatched: string[]
  /** Notes a check compared with their source (whether or not anything differed). */
  checked: string[]
  /** Why some of the unmatched notes match nothing, by path (when their link says). */
  unmatchedWhy: Record<string, string>
  /** Notes whose rating was sent to Plex. */
  sentRatings: string[]
  /** Notes whose value was written to their music file's tag or lyrics file. */
  sentToFiles: string[]
  /** Links and values you chose to keep in this sync. */
  keptLinks: number
  skipped: number
  failed: { title: string, error: string }[]
}

export type ProgressFn = (message: string) => void

/** 'full' creates, renames and fills in notes; 'playCounts' only refreshes play counts (and ratings, if kept up to date) in existing notes. */
/** 'check' is "Check existing notes against sources": it only compares the chosen properties, always asking. */
export type SyncMode = 'full' | 'playCounts' | 'check'

type ActiveLibrary = LibrarySetting & { target: MediaKind }

/**
 * Movies, shows and documentaries can match each other's notes (an item may move by genre);
 * music only matches music, and games only games.
 */
type Family = 'video' | 'music' | 'game' | 'book'
const FAMILIES: Family[] = ['video', 'music', 'game', 'book']
const familyOf = (lib: ActiveLibrary): Family =>
  (lib.target === 'music' || lib.target === 'game' || lib.target === 'book' ? lib.target : 'video')

/** What was approved: the lines unticked, and the new values edited. */
interface Approval {
  excluded: Set<string>
  edits: Record<string, string | string[]>
  /** "Use an existing note": the note chosen instead of creating one. */
  mergeWith?: string
}

/** Movies' and episodes' lengths in minutes, by rating key, while Obsidian runs (see `lengths`). */
const KNOWN_LENGTHS = new Map<string, number>()
/** Each played track's own artist, by rating key (Plex's history only gives the album artist), kept while Obsidian runs. */
const KNOWN_ARTISTS = new Map<string, string>()

/** Runs at most `n` of the tasks given to it at a time, the rest waiting their turn. */
function limited(n: number): <T>(task: () => Promise<T>) => Promise<T> {
  let running = 0
  const waiting: (() => void)[] = []
  return <T>(task: () => Promise<T>) => new Promise<T>((resolve, reject) => {
    const run = () => {
      running++
      task().then(resolve, reject).finally(() => {
        running--
        waiting.shift()?.()
      })
    }
    if (running < n) run()
    else waiting.push(run)
  })
}

/** A value for the approval pop-up, editable as text, a number or a list. */
function editable(value: unknown): Pick<ApprovalLine, 'value' | 'edit' | 'items'> {
  const edit = editKind(value)
  return {
    value: describeValue(value),
    edit,
    items: edit === 'list' ? (value as unknown[]).map(String) : undefined,
  }
}

/** Sources holding an image. */
const IMAGE_SOURCES: FieldSource[] = ['poster', 'wideImage']

/** An image property you set yourself: a link to a file in the vault, "[[…]]" or "![[…]]" (also as a list's first entry). */
export function isOwnImage(value: unknown): boolean {
  const first: unknown = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' && /^!?\[\[/.test(first.trim())
}

/** A note's ratings in an older scale, and the same ratings in the star scale, to offer. */
interface Rescale {
  names: string[]
  from: Record<string, unknown>
  to: Record<string, string>
}

/** Values in a note that differ from the source's, offered to fix; `sameLength` names those offered ticked. */
interface Checks {
  names: string[]
  from: Record<string, unknown>
  to: Record<string, unknown>
  sameLength: Set<string>
  /** Those always offered unticked: a status or rating of yours, a length the source doesn't know. */
  yours?: Set<string>
}

/** A song's play count from Plex and from Last.fm, to choose between (see `planCountChoices`). */
interface CountChoice {
  name: string
  current: unknown
  plex: number
  lastfm: number
  /** Which are offered: those the note doesn't already have. */
  offer: { plex: boolean, lastfm: boolean }
  /** The one that starts ticked, if any. */
  ticked: 'plex' | 'lastfm' | null
}

/** A Plex music playlist a song is in, with the entry Plex removes it by. */
interface SongPlaylist {
  key: string
  title: string
  itemId: number
}

/** A game's playtime from Steam's web service and from the Steam app on this computer, to choose between (see `planPlaytimeChoices`). */
interface PlaytimeChoice {
  name: string
  current: unknown
  /** Hours: Steam's web service, and the Steam app here. */
  steam: number
  steamapp: number
  /** Which are offered: those different from the note's. */
  offer: { steam: boolean, steamapp: boolean }
}

/** A note's value to write to its music file's own tag (see `planFileWrites`). Lyrics are never written. */
interface FileWrite {
  name: string
  /** The music file. */
  path: string
  /** The tag's name. */
  tag: string
  /** What's in the file now. */
  from: string
  /** The note's value. */
  to: string
  /** A song's tags: the file's tags with the note's added, written as one value each (`to` shows them). */
  tags?: { values: string[], expected: string[], create: boolean }
}


interface FillPlan {
  item: PlexItem
  /** For a game, the property its cover link goes in (offered with other covers to pick from). */
  coverProperty?: string
  additions: [string, unknown][]
  /** The property the poster goes in, if it's wanted and Plex has one; downloaded only once approved. */
  imageProperty: string | null
}

/** Items from Plex have numeric keys; the rest (Steam, IMDb, Open Library, HowLongToBeat) link their covers. */
function fromPlex(item: PlexItem): boolean {
  return /^\d+$/.test(item.ratingKey)
}

/** Whether Plex has a poster to download for this item. Games link their cover instead. */
function hasImage(item: PlexItem): boolean {
  return Boolean(item.type === 'track' ? item.parentThumb ?? item.thumb : item.thumb)
}

/** Sources whose properties should hold a plain number (minutes, pages). */
const NUMBER_SOURCES: FieldSource[] = ['durationMinutes', 'pages']

const POSTER_PREVIEW = 'poster downloaded from Plex'

interface Entry {
  item: PlexItem
  lib: ActiveLibrary
}

export class PlexSync {
  private readonly albums = new Map<string, Promise<PlexItem | null>>()
  /**
   * The daily check-in's update also reads songs' music files (lyrics and tags, desktop only), so
   * their changes come up then too; other background updates never do.
   */
  readMusicFiles = false
  /** Music files a sync couldn't read (their lyrics and tags left as they are), said at the end. */
  unreadFiles: string[] = []
  private plex: PlexClient | null = null
  private machineId = ''
  /** Connected beforehand (a check-in started by hand, maybe through Plex's relay): `prepare` uses it. */
  private connected = false

  /** Uses a server connection made beforehand, for every Plex request this sync makes. */
  useConnection(client: PlexClient, machineId: string): void {
    this.plex = client
    this.machineId = machineId
    this.connected = true
  }

  /**
   * The Steam games played since the last look, offered for daily notes' Related and remembered as
   * game days, without Plex (a check-in started by hand on the road).
   */
  async offerGamesNow(): Promise<void> {
    if (!(this.settings.dailyRelated || this.settings.reactToEpisodes) || !steamReady(this.settings)) return
    const { folder, format } = this.dailyNotes()
    await this.offerGamesPlayed(seconds => normalizePath(`${folder ? `${folder}/` : ''}${moment.unix(seconds).format(format)}.md`))
    await this.saveSettings()
  }
  private steam: SteamClient | null = null
  private hltb: HltbClient | null = null

  /** "Apply to all the rest" was chosen, per kind of approval, with the lines unticked then. */
  private readonly approvedAll: Record<ApprovalRequest['action'], RememberedChoice | null> = { create: null, change: null }

  constructor(
    private readonly app: App,
    private readonly settings: PlexNotesSettings,
    private readonly saveSettings: () => Promise<void>,
    /** Asks before each creation or change when "Ask before every change" is on. */
    private readonly approve?: Approver,
    /** Asks which item an existing note is for, when its name matches several. */
    private readonly chooseOwner?: OwnerChooser,
  ) {}

  /**
   * For each note whose name matches several items, asks which item it's for (in a full sync with
   * asking on). The index is updated so the chosen item matches the note through its link (and so
   * is offered renaming and filling in like any matched note), and the others get their own notes.
   */
  private async resolveAmbiguous(entries: Entry[], index: ExistingNotes, result: SyncResult): Promise<void> {
    if (!this.chooseOwner || !this.settings.askBeforeChanges) return
    const matches = entries.map(({ item, lib }) => ({ item, match: findNote(index, item, this.naming(lib), lib.matchBy) }))
    const libOf = new Map(entries.map(e => [e.item, e.lib]))
    for (const { path, items } of ambiguousNotes(matches)) {
      if (result.stopped) break
      const choice = await this.chooseOwner({
        path,
        candidates: items.map(item => ({ key: item.ratingKey, name: displayName(item), library: libOf.get(item)!.title })),
      })
      if (choice === null) continue
      const baseName = path.split('/').pop()!.replace(/\.md$/, '')
      // Tie the note to the chosen item (or to none), so name matching stops offering it to the others.
      addToIndex(index, path, baseName, [choice === 'none' ? `none:${path}` : choice])
      if (choice !== 'none') index.ratingKeys.set(choice, path)
    }
  }

  /**
   * Whether to go ahead with one creation or change, and which of its lines were unticked
   * (those parts are left out). Null means no.
   */
  /** Ask before every change even with asking switched off (for "Check existing notes against sources"). */
  private alwaysAsk = false
  /** The run in progress, and whether it was told to stop (the plugin was reloaded or updated). */
  private running: SyncResult | null = null
  private stopping = false

  /** Stops this sync at its next step, as "Stop" in a pop-up does: nothing more is asked or written. */
  stop(): void {
    this.stopping = true
    if (this.running) this.running.stopped = true
  }

  /** A check of only some libraries: their settings keys (null: every library). */
  private onlyLibraries: Set<string> | null = null
  /** "Apply to the rest of this group": the lines left unticked then, by group. */
  private readonly approvedGroups = new Map<string, RememberedChoice>()
  /** Songs (`songKey`) the music libraries have more than one version of, for `planCountChoices`. */
  private songsWithVersions = new Set<string>()

  /**
   * A song's play count properties where Last.fm's count (from `counts`, by `versionKey`) differs
   * from Plex's: `replaced` names them (their usual Plex line is left out, so a count you chose
   * isn't changed back), and `choices` offers whichever of the two the note doesn't have yet,
   * the higher one ticked when it has neither. A check only looks at the properties chosen. A
   * choice turned down isn't offered again while the note and both counts stay the same.
   * A song with other versions in the library (`songsWithVersions`: a remix, an acoustic one) whose
   * note has more plays than both sources is offered the higher of them anyway, unticked: before
   * 0.0.165 every version was given Last.fm's plays of all of them added together.
   */
  private planCountChoices(file: TFile, item: PlexItem, lib: LibrarySetting, counts: Map<string, number>, chosen: Set<string> | null): { replaced: Set<string>, choices: CountChoice[] } | null {
    const artist = trackArtist(item)
    if (lib.target !== 'music' || item.type !== 'track' || !artist) return null
    const lastfm = counts.get(versionKey(artist, item.title))
    const plex = playCount(item)
    if (lastfm === undefined) return null
    const versioned = this.songsWithVersions.has(songKey(artist, item.title))
    if (lastfm === plex && !versioned) return null
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const locked = this.settings.lockedProperties[file.path] ?? []
    const replaced = new Set<string>()
    const choices: CountChoice[] = []
    for (const m of lib.properties) {
      const name = m.name.trim()
      if (m.source !== 'viewCount' || !name || (chosen && !chosen.has(name)) || locked.includes(name)) continue
      // Last.fm's count turned down for this song: left out (Plex's updates it as usual) until Last.fm
      // gains plays Plex doesn't know about, its lead over Plex growing past what it was then.
      const gap = this.settings.lastfmGaps[`${item.ratingKey}|${name}`]
      if (gap !== undefined && lastfm - plex <= gap) continue
      replaced.add(name)
      const current: unknown = frontmatter[name]
      const now = typeof current === 'number' ? current : typeof current === 'string' && current.trim() ? Number(current) : NaN
      if (this.isKept(`${item.ratingKey}|count:${name}`, current, `${plex}/${lastfm}`)) continue
      // Never a lower count than the note's (it may count plays neither source knows about).
      const higher = (count: number) => !Number.isFinite(now) || count > now
      const offer = { plex: now !== plex && higher(plex), lastfm: lastfm !== plex && now !== lastfm && higher(lastfm) }
      // Counted together with its other versions before: the right count, lower, for you to tick.
      const fixing = versioned && Number.isFinite(now) && now > Math.max(plex, lastfm)
      if (fixing) {
        if (lastfm >= plex) offer.lastfm = true
        else offer.plex = true
      }
      if (!offer.plex && !offer.lastfm) continue
      const ticked = fixing ? null : offer.plex && offer.lastfm ? (lastfm > plex ? 'lastfm' : 'plex') : null
      choices.push({ name, current, plex, lastfm, offer, ticked })
    }
    return { replaced, choices }
  }

  /** Every song in a (not smart) Plex music playlist, by its rating key: the playlists it's in. */
  private async readSongPlaylists(): Promise<Map<string, SongPlaylist[]>> {
    const out = new Map<string, SongPlaylist[]>()
    for (const p of await this.plex!.audioPlaylists()) {
      if (p.smart === true || p.smart === 1 || p.smart === '1') continue
      for (const entry of await this.plex!.playlistEntries(p.ratingKey)) {
        if (!entry.ratingKey) continue
        const key = String(entry.ratingKey)
        out.set(key, [...out.get(key) ?? [], { key: p.ratingKey, title: p.title, itemId: entry.playlistItemID }])
      }
    }
    return out
  }

  /** Remembers the playlist names now in a song's note, to tell later that you took one out. */
  private notePlaylists(path: string, names: string[]): void {
    const before = this.settings.playlistsSeen[path] ?? []
    if (before.length === names.length && before.every((n, i) => n === names[i])) return
    if (names.length) this.settings.playlistsSeen[path] = [...names]
    else delete this.settings.playlistsSeen[path]
    this.ratingsChanged = true
  }

  /**
   * A song's Plex playlists against its note's Playlist property: names you took out since the
   * last sync are remembered for good (and the song offered to be taken out of those playlists in
   * Plex), and the playlists it's in that the note doesn't name are offered to be added. Null when
   * there's nothing to ask.
   */
  private planSongPlaylists(file: TFile, item: PlexItem, playlists: Map<string, SongPlaylist[]>): { property: string, now: string[], add: string[], remove: SongPlaylist[] } | null {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const wanted = this.settings.collectionsProperty.trim() || 'Playlist'
    const property = Object.keys(fm).find(k => k.toLowerCase() === wanted.toLowerCase()) ?? wanted
    if ((this.settings.lockedProperties[file.path] ?? []).includes(property)) return null
    const now = listOf(fm[property])
    const inPlex = playlists.get(item.ratingKey) ?? []
    const removed = takenOut(this.settings.playlistsSeen[file.path], now)
    const before = this.settings.playlistsLeftOut[file.path] ?? []
    const leftOut = leftOutAfter(before, removed, now)
    if (leftOut.length !== before.length || leftOut.some((n, i) => n !== before[i])) {
      if (leftOut.length) this.settings.playlistsLeftOut[file.path] = leftOut
      else delete this.settings.playlistsLeftOut[file.path]
      this.ratingsChanged = true
    }
    this.notePlaylists(file.path, now)
    const add = namesToAdd(now, inPlex.map(p => p.title), leftOut)
    const lower = removed.map(n => n.trim().toLowerCase())
    const remove = inPlex.filter(p => lower.includes(p.title.trim().toLowerCase()))
    return add.length || remove.length ? { property, now, add, remove } : null
  }

  /**
   * A game's playtime properties where Steam's web service and the Steam app on this computer
   * disagree: both are shown to choose from (neither ticked; you know which is right), in place of
   * the property's usual line (`replaced`). Either may be lower than the note's. A check only looks
   * at the properties chosen. Turned down, not offered again while the note and both stay the same.
   */
  private planPlaytimeChoices(file: TFile, item: PlexItem, lib: LibrarySetting, chosen: Set<string> | null): { replaced: Set<string>, choices: PlaytimeChoice[] } | null {
    if (lib.target !== 'game' || item.type !== 'game' || item.localPlaytimeMinutes === undefined) return null
    const steam = Math.round((item.playtimeMinutes ?? 0) / 6) / 10
    const steamapp = Math.round(item.localPlaytimeMinutes / 6) / 10
    if (steam === steamapp) return null
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const locked = this.settings.lockedProperties[file.path] ?? []
    const replaced = new Set<string>()
    const choices: PlaytimeChoice[] = []
    for (const m of lib.properties) {
      const name = m.name.trim()
      if (m.source !== 'playtime' || !name || (chosen && !chosen.has(name)) || locked.includes(name)) continue
      replaced.add(name)
      const current: unknown = frontmatter[name]
      if (this.isKept(`${item.ratingKey}|count:${name}`, current, `${steam}/${steamapp}`)) continue
      const now = typeof current === 'number' ? current : typeof current === 'string' && current.trim() ? parseFloat(current.replace(',', '.')) : NaN
      const offer = { steam: now !== steam, steamapp: now !== steamapp }
      choices.push({ name, current, steam, steamapp, offer })
    }
    return { replaced, choices }
  }

  /**
   * The music file's own tags (TXXX ones already in the file) and lyrics file whose value differs
   * from the note's, to offer writing the note's value there (a check: only the properties chosen).
   * Never offered for an empty note value, a tag the file lacks or has several values in, a lyrics
   * file that isn't there, or a difference you turned down before.
   */
  private planFileWrites(file: TFile, item: PlexItem, lib: LibrarySetting, chosen: Set<string> | null): FileWrite[] {
    const path = item.Media?.[0]?.Part?.[0]?.file
    // Only MP3s' ID3 tags are ever written; FLAC files are only read.
    if (lib.target !== 'music' || !path || /\.flac$/i.test(path)) return []
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const writes: FileWrite[] = []
    for (const mapping of lib.properties) {
      const name = mapping.name.trim()
      // A song's notes only ever go from the file to the note (the note's are longer, with your own words).
      if (!name || (chosen && !chosen.has(name)) || isSongNotesRow(mapping)) continue
      const value: unknown = frontmatter[name]
      if (typeof value !== 'string' && typeof value !== 'number' && !(Array.isArray(value) && isSongTagsRow(mapping))) continue
      let write: FileWrite | null = null
      if (isSongTagsRow(mapping) && item.fileTags) {
        // The note's tags the music file lacks (type tags aside), offered to be added to the file.
        const tag = mapping.text!.trim().replace(/^TXXX[/:]/i, '')
        const inFile = this.fileSongTags(item, mapping)
        const { toFile } = songTagDiff(frontmatter[name], inFile, this.typeTags())
        const raw = item.fileTags[`TXXX:${tag.toLowerCase()}`] ?? []
        if (toFile.length) {
          const values = [...inFile, ...toFile]
          write = { name, path, tag, from: inFile.join(', '), to: values.join(', '), tags: { values, expected: raw, create: !raw.length } }
        }
      } else if (mapping.source === 'fileTag' && mapping.text?.trim()) {
        const tag = mapping.text.trim().replace(/^TXXX[/:]/i, '')
        const values = item.fileTags?.[`TXXX:${tag.toLowerCase()}`]
        const to = String(value).trim()
        if (values?.length === 1 && to && to !== values[0]) write = { name, path, tag, from: values[0], to }
      }
      if (write && !this.isKept(`${item.ratingKey}|file:${name}`, write.to, write.from)) writes.push(write)
    }
    return writes
  }

  /** Writes approved values to music files (as edited, the note then taking the edit too). */
  private async applyFileWrites(file: TFile, item: PlexItem, writes: FileWrite[], edits: Record<string, string | string[]>, result: SyncResult): Promise<void> {
    const edited: Record<string, string> = {}
    let sent = false
    for (const write of writes) {
      const typed = edits[`file:${write.name}`]
      if (write.tags) {
        // A song's tags: as edited (separated by commas or spaces), else the file's and the note's.
        const values = typeof typed === 'string' ? fileTagList(typed.split(/[\s,;]+/)) : write.tags.values
        if (!values.length) continue
        const refusedTags = writeOwnTag(write.path, write.tag, values, write.tags.expected, write.tags.create)
        if (refusedTags) result.failed.push({ title: item.title, error: `${write.name} wasn't written to the music file: ${refusedTags}` })
        else sent = true
        continue
      }
      const value = typeof typed === 'string' ? typed.trim() : write.to
      if (!value) continue
      const refused = writeOwnTag(write.path, write.tag, value, write.from)
      if (refused) {
        result.failed.push({ title: item.title, error: `${write.name} wasn't written to the music file: ${refused}` })
        continue
      }
      sent = true
      if (value !== write.to) edited[write.name] = value
    }
    if (Object.keys(edited).length) {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => Object.assign(fm, edited))
    }
    if (sent) result.sentToFiles.push(file.path)
  }

  /**
   * Whether you chose to keep a note's value over this offer before. Remembered with the offer you
   * turned down, so a different offer (the source corrected, say) is made again; older entries
   * only have the value kept.
   */
  private isKept(key: string, current: unknown, offer: unknown): boolean {
    const entry = this.settings.keptValues[key]
    if (entry === undefined) return false
    const kept = keptEntry(entry)
    return kept ? kept.kept === String(current) && kept.offered === offerText(offer) : entry === String(current)
  }

  /** Remembers keeping a note's value over an offer (see `isKept`). */
  private keep(key: string, current: unknown, offer: unknown): void {
    this.settings.keptValues[key] = JSON.stringify({ kept: String(current), offered: offerText(offer) })
  }

  /**
   * The request with each line saying where its value comes from and where it's written, so lines
   * about the same data from several places (a play count from Plex and from Last.fm, your rating
   * for the note and for Plex) can't be taken for different properties.
   */
  private withSources(request: ApprovalRequest, item: PlexItem, lib: LibrarySetting): ApprovalRequest {
    const sourceOf = (name: string): string => {
      const m = lib.properties.find(p => p.name.trim() === name)
      if (m?.source === 'fileTag') return 'Music file'
      if (m?.source === 'lyricsFile') return 'Music file'
      if (m?.source === 'text') return 'Your fixed value (library settings)'
      if (m?.source === 'steamCollections') return 'Steam collections'
      if (m && (HLTB_SOURCES.includes(m.source) || (lib.target === 'game' && LENGTH_SOURCES.includes(m.source)))) return 'HowLongToBeat'
      if (item.ratingKey.startsWith('hltb-')) return 'HowLongToBeat'
      if (item.ratingKey.startsWith('imdb-')) return 'OMDb'
      if (lib.target === 'game') return 'Steam'
      if (lib.target === 'book') return m?.source === 'summary' || m?.source === 'releaseDate' ? 'Google Books or Open Library' : item.ratingKey.startsWith('gb-') ? 'Google Books' : 'Open Library'
      return 'Plex'
    }
    const where = (line: ApprovalLine): Pick<ApprovalLine, 'source' | 'writesTo'> => {
      const { key } = line
      if (key === 'plexRating') return { source: 'This note', writesTo: 'Plex' }
      if (key.startsWith('file:')) return { source: 'This note', writesTo: 'Music file' }
      if (key.startsWith('rescale:')) return { source: 'This note, in the star scale', writesTo: 'This note' }
      if (key === 'rename') return { source: 'The library\'s file name format', writesTo: 'This note\'s file name' }
      if (key === 'file') return { source: 'The library\'s file name format' }
      const name = key.slice(key.indexOf(':') + 1).replace(/^(plex|lastfm|steam|steamapp):/, '')
      return { source: sourceOf(name), writesTo: 'This note' }
    }
    return { ...request, lines: request.lines.map(line => {
      const found = where(line)
      // A new note's lines all go in the new note: only where each value comes from is said.
      return { ...line, source: line.source ?? found.source, ...request.action === 'change' ? { writesTo: line.writesTo ?? found.writesTo } : {} }
    }) }
  }

  /** The lines of a change that are about something you said never to change in that note. */
  private lockedLines(request: ApprovalRequest): string[] {
    const locked = request.action === 'change' ? this.settings.lockedProperties[request.path] : undefined
    return locked?.length ? request.lines.filter(l => locked.includes(l.label)).map(l => l.key) : []
  }

  private async ask(request: ApprovalRequest, result: SyncResult, item: PlexItem, lib: LibrarySetting): Promise<Approval | null> {
    if (result.stopped) return null
    // What you said never to change in this note is left out, unasked, however the rest is decided.
    const locked = this.lockedLines(request)
    if (locked.length) {
      const lines = request.lines.filter(l => !locked.includes(l.key))
      if (!lines.length) return { excluded: new Set(locked), edits: {} }
      request = { ...request, lines }
    }
    if ((!this.settings.askBeforeChanges && !this.alwaysAsk) || !this.approve) return { excluded: new Set(locked), edits: {} }
    const remembered = this.approvedAll[request.action] ?? (request.groupKey ? this.approvedGroups.get(request.groupKey) : undefined)
    // "All the rest" leaves out what was unticked then, and anything that would start unticked here
    // (a link, status, rating or image of your own): those are never changed without being seen.
    if (remembered) {
      // A property locked on the note answered is locked on this one too ("never for this note").
      const lockHere = [...new Set(request.lines.filter(l => remembered.locks.has(l.label)).map(l => l.label))]
      if (lockHere.length) {
        this.settings.lockedProperties[request.path] = [...new Set([...this.settings.lockedProperties[request.path] ?? [], ...lockHere])]
        await this.saveSettings()
        locked.push(...request.lines.filter(l => lockHere.includes(l.label)).map(l => l.key))
      }
      const out = new Set([...excludedByChoice(request.lines, remembered), ...locked, ...request.lines.filter(l => l.unticked).map(l => l.key)])
      if (!mustAskAgain(request.lines, out, remembered)) return { excluded: out, edits: {} }
      // A property you changed only partly on the note answered: this one is shown, with the rest as answered there.
      request = { ...request, lines: request.lines.map(l => out.has(l.key) ? { ...l, unticked: true } : l) }
    }
    const shown = this.withSources(request.action === 'change' ? this.withWholeNote(request, lib) : request, item, lib)
    const { choice, excluded, edits, mergeWith, locked: lockedNow, asOffered } = await this.approve(shown)
    // "Never for this note": remembered for this note whatever was chosen.
    const newlyLocked = request.lines.filter(l => lockedNow?.includes(l.label))
    if (newlyLocked.length) {
      const names = new Set([...this.settings.lockedProperties[request.path] ?? [], ...newlyLocked.map(l => l.label)])
      this.settings.lockedProperties[request.path] = [...names]
      // Saved straight away, so the lock holds even if Obsidian is closed before the run ends.
      await this.saveSettings()
    }
    const lockedKeys = new Set(newlyLocked.map(l => l.key))
    // "All the rest" repeats the unticked lines, and a property locked here is left alone in the rest
    // too (as turned down there, not locked for those notes), not this note's edits.
    const unticked = new Set([...excluded, ...lockedKeys])
    const skipped = new Set([...excluded, ...locked, ...lockedKeys])
    // Nothing locked is written, edited or not.
    if (edits) for (const key of lockedKeys) delete edits[key]
    // Only your own changes count as a partly changed property (a list as shown isn't one).
    const changedByYou = Object.fromEntries(Object.entries(edits ?? {}).filter(([key]) => !asOffered?.includes(key)))
    // Locks carry over as locks: whatever you did to this note, the rest get.
    const lockLabels = request.action === 'change' ? newlyLocked.map(l => l.label) : []
    if (choice === 'all') this.approvedAll[request.action] = rememberChoice(request.lines, unticked, changedByYou, lockLabels)
    if (choice === 'group' && request.groupKey) this.approvedGroups.set(request.groupKey, rememberChoice(request.lines, unticked, changedByYou, lockLabels))
    if (choice === 'stop') result.stopped = true
    if (choice === 'apply' || choice === 'all' || choice === 'group') {
      try {
        await this.applyOwnEdits(shown, edits ?? {}, result)
      } catch (err) {
        result.failed.push({ title: request.path, error: `your edits failed: ${errorText(err)}` })
      }
      return { excluded: skipped, edits: edits ?? {} }
    }
    if (choice === 'merge' && mergeWith) return { excluded: new Set(), edits: {}, mergeWith }
    if (choice === 'ignore') {
      this.settings.ignored[item.ratingKey] = { name: displayName(item), library: lib.title, since: Date.now() }
      result.newlyIgnored.push(displayName(item))
      result.ignored++
      return null
    }
    result.declined++
    return null
  }

  /**
   * A change pop-up with the rest of the note: its file name and every property no line is about,
   * in the note's order, and a warning on each duration (or page count) that isn't a number.
   */
  private withWholeNote(request: ApprovalRequest, lib: LibrarySetting): ApprovalRequest {
    const file = this.app.vault.getAbstractFileByPath(request.path)
    if (!(file instanceof TFile)) return request
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const numbers = new Set(lib.properties.filter(m => NUMBER_SOURCES.includes(m.source)).map(m => m.name.trim()))
    const warnOf = (name: string): string | undefined => {
      const value: unknown = frontmatter[name]
      return numbers.has(name) && !isBlank(value) && typeof value !== 'number' ? 'Not a number' : undefined
    }
    const lines = request.lines.map(line => line.key === 'rename' || !warnOf(line.label) ? line : { ...line, warn: warnOf(line.label) })
    const shown = new Set(lines.map(line => line.label))
    const rest: UnchangedLine[] = Object.entries(frontmatter)
      .filter(([name]) => !shown.has(name))
      .map(([name, value]) => {
        // Anything but a nested object can be edited here.
        const plain = value === null || typeof value !== 'object' || Array.isArray(value)
        const editing = plain ? { key: `own:${name}`, ...editable(value) } : {}
        // A duration or page count typed as a number is saved as one.
        if (numbers.has(name) && 'edit' in editing && editing.edit === 'text') editing.edit = 'number'
        return { label: name, value: describeValue(value), warn: warnOf(name), ...editing }
      })
    const unchanged = lines.some(line => line.key === 'rename') ? rest : [{ label: 'File name', value: file.basename, key: 'own-file', edit: 'text' as const }, ...rest]
    return { ...request, lines, unchanged }
  }

  /**
   * The edits you made in a change pop-up to properties (or the file name) it wasn't changing:
   * written as soon as you approve, before the pop-up's own changes.
   */
  private async applyOwnEdits(request: ApprovalRequest, edits: Record<string, string | string[]>, result: SyncResult): Promise<void> {
    const own = (request.unchanged ?? []).filter(line => line.key && line.edit && line.key in edits)
    if (!own.length) return
    const file = this.app.vault.getAbstractFileByPath(request.path)
    if (!(file instanceof TFile)) return
    const properties = own.filter(line => line.key !== 'own-file')
    if (properties.length) {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        for (const line of properties) fm[line.label] = parseEdit(edits[line.key!], line.edit!) ?? (line.edit === 'list' ? [] : null)
      })
    }
    const renamed = own.find(line => line.key === 'own-file')
    if (renamed) {
      const from = file.path
      const to = this.renameTargetFor(file, sanitizeFileName(String(edits['own-file']), this.settings.fileNameReplacements))
      if (to) {
        await this.app.fileManager.renameFile(file, to)
        result.renamed.push({ from, to })
      }
    }
    if (!result.corrected.includes(file.path)) result.corrected.push(file.path)
  }

  private naming(lib: LibrarySetting): FileNaming {
    return { format: lib.fileNameFormat, replacements: this.settings.fileNameReplacements }
  }

  /** The library whose settings make this item's note: always its own (documentaries only come from documentary libraries). */
  private libraryFor(_item: PlexItem, lib: ActiveLibrary): { lib: ActiveLibrary, kind: MediaKind } {
    return { lib, kind: lib.target }
  }

  /**
   * Connects to Plex and Steam, refreshes the library list (unless only play counts are wanted),
   * reads every active library and indexes the notes already in their folders.
   */
  private async prepare(progress: ProgressFn, refresh: boolean, readTags = true): Promise<{ active: [string, ActiveLibrary][], indexes: Record<Family, ExistingNotes>, entries: Entry[] }> {
    // Limited to some libraries (say, "Check this note" on a book): Plex and Steam are only asked when
    // one of them needs it, so a book can be checked on a phone away from the Plex server.
    const wanted = (key: string) => !this.onlyLibraries || this.onlyLibraries.has(key)
    const plexWanted = !this.onlyLibraries || [...this.onlyLibraries].some(key => key !== STEAM_LIBRARY && key !== BOOKS_LIBRARY)
    const usePlex = plexReady(this.settings) && plexWanted
    const useSteam = steamReady(this.settings) && wanted(STEAM_LIBRARY)
    if (!usePlex && !useSteam && !this.onlyLibraries) throw new Error('Set up Plex or Steam in the plugin settings first')

    if (usePlex && !this.connected) {
      const { serverUrl, token } = this.settings
      this.plex = new PlexClient(serverUrl, token)
      progress('Connecting to Plex…')
      this.machineId = await withTimeout(this.plex.machineIdentifier(), PLEX_CONNECT_WAIT, `Plex at ${serverUrl} didn't answer within ${PLEX_CONNECT_WAIT / 1000} seconds (away from home, or the server is off?)`)
      if (refresh) mergeLibraries(this.settings, await this.plex.libraries())
    }
    if (useSteam) {
      const { apiKey, account, includeFreeGames } = this.settings.steam
      this.steam = new SteamClient(apiKey.trim(), account.trim(), includeFreeGames)
      if (refresh) ensureSteamLibrary(this.settings)
    }
    if (refresh) await this.saveSettings()

    const active = Object.entries(this.settings.libraries)
      .filter((e): e is [string, ActiveLibrary] => e[1].target !== 'skip')
      .filter(([key]) => hasSource(key) && (key === STEAM_LIBRARY ? useSteam : usePlex))
      .filter(([key]) => !this.onlyLibraries || this.onlyLibraries.has(key))
    const indexes = Object.fromEntries(FAMILIES.map(family =>
      [family, this.indexExistingNotes(active.map(([, lib]) => lib).filter(lib => familyOf(lib) === family))])) as Record<Family, ExistingNotes>
    for (const family of FAMILIES) this.addMerged(indexes[family], family)

    const entries: Entry[] = []
    for (const [key, lib] of active) {
      progress(`Reading ${lib.title}…`)
      if (key === STEAM_LIBRARY) {
        const games = await this.steam!.ownedGames()
        // Your collections are only on this computer's Steam files (desktop only), so a game gets
        // them only when they could be read; otherwise its collections property is left alone.
        // Collections are also read when they set games' statuses.
        const collections = usesSource(lib.properties, 'steamCollections') || (usesSource(lib.properties, 'status') && lib.values.collectionStatus?.length)
          ? readSteamCollections(await this.steam!.steamId(), this.settings.steam.folder ?? '')
          : null
        // Steam leaves free games you haven't played out of your list, so a note already linked to a
        // Steam game counts it as yours anyway: named as the note is (so it's never renamed for it),
        // with no playtime. Its store details are fetched only when a check or fill-in needs them.
        const owned = new Set(games.map(game => game.ratingKey))
        for (const [key, path] of indexes.game.ratingKeys) {
          if (!key.startsWith('steam-') || owned.has(key)) continue
          const name = path.split('/').pop()!.replace(/\.md$/, '')
          games.push({ ratingKey: key, type: 'game', title: name, steamAppId: Number(key.slice(6)), playtimeMinutes: 0 })
        }
        // The playtime the Steam app on this computer shows, to compare with the web service's (desktop only).
        const local = usesSource(lib.properties, 'playtime') ? readLocalPlaytimes(await this.steam!.steamId(), this.settings.steam.folder ?? '') : null
        for (const game of games) {
          let item = collections ? { ...game, steamCollections: collections.get(game.steamAppId ?? 0) ?? [] } : game
          // A game the Steam app here has no time for (played only elsewhere) isn't compared.
          const here = local?.get(item.steamAppId ?? 0)
          if (here !== undefined) item = { ...item, localPlaytimeMinutes: here }
          entries.push({ item, lib })
        }
        continue
      }
      const music = lib.target === 'music'
      // A music file's own tags (tempo and the like) are read from the file Plex has for each track,
      // only when a property uses them (and never in background updates).
      // (A song's genres come from its file too, when it has them.)
      const fileTags = music && readTags && (usesSource(lib.properties, 'fileTag') || usesSource(lib.properties, 'genres'))
      // So are the lyrics, from the music file's own lyrics tag.
      const lyricsFiles = music && readTags && usesSource(lib.properties, 'lyricsFile')
      for (const item of await this.plex!.libraryItems(key, music)) {
        const wanted = music ? item.type === 'track' : item.type === 'movie' || item.type === 'show'
        if (!wanted) continue
        const file = item.Media?.[0]?.Part?.[0]?.file ?? ''
        const read = fileTags || lyricsFiles ? readFileTags(file) : null
        // A file that can't be read here (say, a OneDrive file kept online only) is counted, to say so.
        if ((fileTags || lyricsFiles) && file && !read) this.unreadFiles.push(file)
        const tags = fileTags ? read : null
        const lyrics = lyricsFiles ? lyricsOf(read) : null
        entries.push({ item: tags || lyrics ? { ...item, ...tags ? { fileTags: tags } : {}, ...lyrics ? { lyrics } : {} } : item, lib })
      }
    }
    // A note whose Plex links are all to items Plex no longer lists (say, a track Plex re-added under
    // a new key) is matched by its name again, rather than tied to nothing for good.
    if (usePlex) {
      const listed = new Set(entries.flatMap(({ item }) => itemKeys(item)))
      for (const index of Object.values(indexes)) {
        for (const [path, keys] of index.keysByPath) {
          if (keys.every(key => /^\d+$/.test(key) && !listed.has(key))) index.keysByPath.delete(path)
        }
      }
    }
    return { active, indexes, entries }
  }

  /**
   * @param checking for 'check': the property names to compare, in every library that has them, or
   * per library (settings key; a library left out compares nothing).
   * @param only for 'check': just these notes (say, the open one), not every note.
   * @param libraries for 'check' and 'full': just these libraries (settings keys; `books` for the books), not all.
   */
  async run(progress: ProgressFn, mode: SyncMode = 'full', checking: string[] | Record<string, string[]> = [], only?: Set<string>, libraries?: Set<string>): Promise<SyncResult> {
    // A check or a sync can be limited to some libraries (the background update never is).
    this.onlyLibraries = mode !== 'playCounts' && libraries ? libraries : null
    const { active, indexes, entries } = await this.prepare(progress, mode === 'full', mode !== 'playCounts' || this.readMusicFiles)
    const result: SyncResult = { created: [], renamed: [], filled: [], playCounts: [], skipped: 0, failed: [], declined: 0, stopped: this.stopping, ignored: 0, newlyIgnored: [], merged: [], links: [], corrected: [], sentRatings: [], sentToFiles: [], keptLinks: 0, unmatched: [], checked: [], unmatchedWhy: {} }
    this.running = result
    if (this.unreadFiles.length) console.warn('Media Manager: music files that couldn\'t be read', this.unreadFiles)

    result.ignored = entries.filter(({ item }) => this.isIgnored(item)).length

    const full = mode === 'full'
    // "Check existing notes against sources": only the chosen properties, always asked about.
    const genreCheck = mode === 'check'
    const everywhere = Array.isArray(checking) ? new Set(checking) : null
    const keyOf = new Map(Object.entries(this.settings.libraries).map(([key, lib]) => [lib, key]))
    // The properties chosen for a library.
    const chosenOf = (lib: LibrarySetting): Set<string> =>
      everywhere ?? new Set((checking as Record<string, string[]>)[keyOf.get(lib) ?? ''] ?? [])
    // A sync can also compare chosen properties with their sources, as a check does (since 0.0.194).
    const comparing = full && Object.values(Array.isArray(checking) ? {} : checking).some(names => names.length)
    const compareHere = (lib: LibrarySetting) => genreCheck || (full && chosenOf(lib).size > 0)
    this.alwaysAsk = genreCheck || comparing
    if (full) {
      for (const family of FAMILIES) {
        await this.resolveAmbiguous(entries.filter(e => familyOf(e.lib) === family), indexes[family], result)
      }
    }
    // Notes in the libraries' folders that nothing in Plex or Steam matches, to point out.
    if (full || genreCheck) {
      for (const family of FAMILIES) {
        const matched = entries
          .filter(e => familyOf(e.lib) === family)
          .flatMap(({ item, lib }) => findNote(indexes[family], item, this.naming(lib), lib.matchBy)?.paths ?? [])
        this.listUnmatched(family, active, matched, result)
      }
      if (genreCheck && only) result.unmatched = result.unmatched.filter(path => only.has(path))
      await this.explainUnmatched(result, entries, progress)
    }
    const renaming = full && this.settings.renameExistingNotes
    const filling = full && active.some(([, lib]) => lib.properties.some(m => m.fill))
    // The only values ever replaced in existing notes: play counts and ratings, each when switched on.
    const updating: FieldSource[] = genreCheck ? [] : [
      ...this.settings.updatePlayCounts ? PLAY_SOURCES : [],
      ...this.settings.updateRatings ? RATING_SOURCES : [],
      ...this.settings.updateStatus ? STATUS_SOURCES : [],
      ...MIRRORED_SOURCES,
    ]
    const counting = updating.length > 0
    const sendingRatings = full && this.settings.sendRatings
    // Songs' play counts on Last.fm, offered beside Plex's where a pop-up can ask.
    let lastfmCounts: Map<string, number> | null = null
    const askable = genreCheck || (full && this.settings.askBeforeChanges && Boolean(this.approve))
    const songCounts = active.some(([, lib]) => lib.target === 'music' && lib.properties.some(m => m.source === 'viewCount' && m.name.trim()))
    if (askable && songCounts && this.settings.lastfmKey?.trim() && this.settings.lastfmUser?.trim()) {
      progress('Reading your play counts on Last.fm…')
      try {
        lastfmCounts = await userPlayCounts(this.settings.lastfmKey, this.settings.lastfmUser)
        if (!lastfmCounts) result.failed.push({ title: 'Last.fm', error: `Last.fm doesn't know the user "${this.settings.lastfmUser}"` })
        // Songs the library has more than one version of ("Fantasy" and "Fantasy [Remix]").
        const versions = new Map<string, Set<string>>()
        for (const { item, lib } of entries) {
          const artist = trackArtist(item)
          if (lib.target !== 'music' || item.type !== 'track' || !artist) continue
          const key = songKey(artist, item.title)
          versions.set(key, (versions.get(key) ?? new Set()).add(versionKey(artist, item.title)))
        }
        this.songsWithVersions = new Set([...versions].filter(([, v]) => v.size > 1).map(([key]) => key))
      } catch (err) {
        result.failed.push({ title: 'Last.fm', error: `play counts couldn't be read: ${errorText(err)}` })
      }
    }
    // Songs' Plex playlists, to go in their notes' Playlist property (full syncs only).
    let songPlaylists: Map<string, SongPlaylist[]> | null = null
    if (full && this.plex && active.some(([, lib]) => lib.target === 'music')) {
      progress('Reading your Plex playlists…')
      try {
        songPlaylists = await this.readSongPlaylists()
      } catch (err) {
        result.failed.push({ title: 'Plex playlists', error: errorText(err) })
      }
    }
    if (renaming || filling || counting || genreCheck || comparing || sendingRatings || songPlaylists) {
      progress('Checking existing notes…')
      // Every note's changes are worked out first, then asked about grouped by library and by which
      // properties change, so a run of the same kind of change can be approved one after another.
      const pending: { lib: ActiveLibrary, labels: string[], name: string, file: TFile, mtime: number, decide: (position: number, total: number, group: string, groupKey: string, groupLeft: number) => Promise<void> }[] = []
      for (const family of FAMILIES) {
        const index = indexes[family]
        const matches = entries
          .filter(e => familyOf(e.lib) === family)
          .map(({ item, lib }) => ({ item, lib, match: findNote(index, item, this.naming(lib), lib.matchBy) }))
        const libOf = new Map(matches.map(m => [m.item, m.lib]))
        const plans = planRenames(matches)
        let planned = 0
        for (const { item, path } of plans) {
          planned++
          if (result.stopped) break
          // The pop-ups only start once every note's changes are known, so show how far along it is.
          progress(`Checking existing notes: ${planned} of ${plans.length} (${displayName(item)})…`)
          // Ignored items still count above, so their notes are never taken for another item.
          if (this.isIgnored(item)) continue
          if (genreCheck && only && !only.has(path)) continue
          const { lib, kind } = this.libraryFor(item, libOf.get(item)!)
          const file = this.app.vault.getAbstractFileByPath(path)
          if (!(file instanceof TFile)) continue
          if (compareHere(lib)) result.checked.push(path)

          // Work out every change first, so it can be shown before anything happens.
          let renameTo: string | null = null
          // A note chosen with "Use an existing note" keeps the name you gave it.
          if ((renaming || (compareHere(lib) && chosenOf(lib).has(FILE_NAME))) && !this.isMerged(item)) {
            try {
              renameTo = this.renameTarget(file, item, lib)
            } catch (err) {
              result.failed.push({ title: item.title, error: `rename failed: ${errorText(err)}` })
            }
          }
          let fill: FillPlan | null = null
          if (filling && lib.properties.some(m => m.fill)) {
            try {
              fill = await this.planFill(file, item, lib, kind)
            } catch (err) {
              result.failed.push({ title: item.title, error: `filling in failed: ${errorText(err)}` })
            }
          }
          // A property already being filled in (it's empty) isn't offered a second time as an update.
          const beingFilled = new Set([...fill?.additions.map(([name]) => name) ?? [], ...fill?.imageProperty ? [fill.imageProperty] : []])
          // Ratings: which side changed since the last sync decides which way a difference goes, so a
          // rating changed in the note isn't overwritten with Plex's old one.
          // A rating still in an older scale is offered in the star scale whenever a pop-up can ask.
          const reviewing = genreCheck || (full && this.settings.askBeforeChanges && Boolean(this.approve))
          // A check converts and compares ratings only when its rating property is among those checked.
          const ratingChecked = !genreCheck || lib.properties.some(m => RATING_SOURCES.includes(m.source) && chosenOf(lib).has(m.name.trim()))
          const rescale = reviewing && ratingChecked ? this.planRescale(file, item, lib) : null
          const rating = this.ratingPlan(file, item, lib)
          const notOverwritten = new Set([...beingFilled, ...rescale?.names ?? []])
          if (rating && rating.direction !== 'toNote') rating.names.forEach(name => notOverwritten.add(name))
          let plays = counting ? this.planUpdates(file, item, lib, updating, notOverwritten) : null
          // Only offered when there's a pop-up to choose in: a link already there is never replaced unasked.
          const asking = full && this.settings.askBeforeChanges && Boolean(this.approve)
          // A game's Steam collection sets its status, even backwards, but only when asked.
          const byCollection = asking ? this.planCollectionStatus(file, item, lib, notOverwritten) : null
          if (byCollection) {
            plays = {
              names: [...new Set([...plays?.names ?? [], ...byCollection.names])],
              from: byCollection.from,
              to: { ...plays?.to, ...byCollection.to },
            }
          }
          // A check offers sending your rating to Plex whenever the two differ (you pick which wins);
          // a sync only when the note's is the one that changed.
          // The daily check-in (which reads music files) asks too.
          const checkInAsking = this.readMusicFiles && this.settings.askBeforeChanges && Boolean(this.approve)
          const offerToPlex = genreCheck
            ? ratingChecked && Boolean(rating?.note && rating.note !== rating.plex)
            : (asking || checkInAsking) && this.settings.sendRatings && rating?.direction === 'toPlex'
          const toPlex = offerToPlex && this.plex && rating?.note
            && this.settings.keptValues[`${item.ratingKey}|plexRating`] !== String(rating.note) ? rating.note : null
          // Remembered only when the note and Plex agree (or one was just made to match the other).
          if (rating && (rating.note ?? 0) === rating.plex) this.seeRating(item.ratingKey, rating.plex)
          const links = asking ? this.planLinks(file, item, lib) : null
          // A music file's own tag or lyrics file that differs from the note: offered to be written from the note.
          const fileWrites = genreCheck || asking || checkInAsking ? this.planFileWrites(file, item, lib, genreCheck ? chosenOf(lib) : null) : []
          let checks: Checks | null = null
          try {
            checks = compareHere(lib) ? await this.planFullCheck(file, item, lib, kind, chosenOf(lib)) : asking ? this.planChecks(file, item, lib) : null
            // In a sync, a property already being filled in or updated is offered once, not again as a difference.
            if (checks && !genreCheck) {
              const already = new Set([...fill?.additions.map(([name]) => name) ?? [], ...fill?.imageProperty ? [fill.imageProperty] : [], ...plays?.names ?? []])
              checks.names = checks.names.filter(name => !already.has(name))
              if (!checks.names.length) checks = null
            }
          } catch (err) {
            result.failed.push({ title: item.title, error: `checking failed: ${errorText(err)}` })
          }
          // A song's play count on Last.fm, when it differs from Plex's, is offered beside it to choose
          // from, in place of the usual line for the property.
          const counts = lastfmCounts ? this.planCountChoices(file, item, lib, lastfmCounts, genreCheck ? chosenOf(lib) : null) : null
          if (counts?.replaced.size) {
            if (plays) {
              plays = { ...plays, names: plays.names.filter(n => !counts.replaced.has(n)) }
              if (!plays.names.length) plays = null
            }
            if (checks) {
              checks.names = checks.names.filter(n => !counts.replaced.has(n))
              if (!checks.names.length) checks = null
            }
          }
          const countChoices = counts?.choices ?? []
          // A game's playtime where Steam's web service and the Steam app here disagree: both, to choose from.
          const times = genreCheck || asking || checkInAsking ? this.planPlaytimeChoices(file, item, lib, genreCheck ? chosenOf(lib) : null) : null
          if (times?.replaced.size) {
            if (plays) {
              plays = { ...plays, names: plays.names.filter(n => !times.replaced.has(n)) }
              if (!plays.names.length) plays = null
            }
            if (checks) {
              checks.names = checks.names.filter(n => !times.replaced.has(n))
              if (!checks.names.length) checks = null
            }
          }
          const timeChoices = times?.choices ?? []
          // A song's Plex playlists in its Playlist property, and ones you took out of it taken out in Plex.
          const lists = songPlaylists && lib.target === 'music' && item.type === 'track' ? this.planSongPlaylists(file, item, songPlaylists) : null
          // The rescaled rating is offered once, not again as a difference.
          if (checks && rescale) {
            checks.names = checks.names.filter(name => !rescale.names.includes(name))
            if (!checks.names.length) checks = null
          }
          if (!renameTo && !fill && !plays && !links && !checks && !toPlex && !rescale && !fileWrites.length && !countChoices.length && !timeChoices.length && !lists) continue

          const lines: ApprovalLine[] = []
          const now = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
          if (renameTo) {
            const newName = renameTo.split('/').pop()!.replace(/\.md$/, '')
            lines.push({ key: 'rename', label: 'File name', current: file.basename, value: newName, edit: 'text' })
          }
          for (const [name, value] of fill?.additions ?? []) {
            const choices = name === fill?.coverProperty ? fill.item.coverChoices : undefined
            lines.push({ key: `add:${name}`, label: name, current: describeValue(now[name]), ...editable(value), choices })
          }
          if (fill?.imageProperty) {
            const name = fill.imageProperty
            lines.push({ key: `add:${name}`, label: name, current: describeValue(now[name]), value: POSTER_PREVIEW })
          }
          for (const name of plays?.names ?? []) {
            lines.push({ key: `update:${name}`, label: name, current: describeValue(plays!.from[name]), value: String(plays!.to[name]), edit: editKind(plays!.to[name]) })
          }
          for (const name of links?.names ?? []) {
            // A search page is a stand-in, so replacing it starts ticked; any other link starts unticked.
            lines.push({ key: `link:${name}`, label: name, current: describeValue(links!.from[name]), value: links!.to[name], edit: 'text', unticked: !this.settings.tickDifferences && !links!.placeholders.has(name) })
          }
          for (const name of checks?.names ?? []) {
            // The same length in hours or as text starts ticked; any other difference starts unticked.
            const to = checks!.to[name]
            const shown = to === POSTER_PREVIEW ? { value: POSTER_PREVIEW } : typeof to === 'number' ? { value: String(to), edit: 'number' as const } : editable(to)
            lines.push({ key: `fix:${name}`, label: name, current: describeValue(checks!.from[name]), ...shown, unticked: Boolean(checks!.yours?.has(name)) || (!this.settings.tickDifferences && !checks!.sameLength.has(name)) })
          }
          lines.push(...this.rescaleLines(rescale))
          if (toPlex) {
            lines.push({ key: 'plexRating', label: 'Your rating in Plex', current: rating!.plex ? ratingLabel(rating!.plex, 'stars', (item.userRating ?? 0) / 2) : null, value: ratingLabel(toPlex), edit: 'text', unticked: rating!.plex > 0 && (genreCheck || !this.settings.tickDifferences) })
          }
          if (lists?.add.length) {
            const list = [...lists.now, ...lists.add]
            lines.push({ key: `update:${lists.property}`, label: lists.property, current: lists.now.length ? lists.now.join(', ') : null, value: list.join(', '), items: list, edit: 'list', source: 'Plex playlists' })
          }
          for (const p of lists?.remove ?? []) {
            lines.push({ key: `plexPlaylist:${p.title}`, label: `In the Plex playlist ${p.title}`, current: 'In it', value: 'Taken out', source: `This note (you took ${p.title} out of its ${lists!.property})`, writesTo: 'Plex' })
          }
          for (const c of timeChoices) {
            const sourceName = (from: 'steam' | 'steamapp') => from === 'steam' ? 'Steam (web)' : 'Steam app (this computer)'
            const offered = (['steam', 'steamapp'] as const).filter(from => c.offer[from])
            const also = (['steam', 'steamapp'] as const).filter(from => !c.offer[from]).map(from => ({ source: sourceName(from), value: String(c[from]), note: 'Same as now' }))
            offered.forEach((from, i) => {
              lines.push({ key: `count:${from}:${c.name}`, label: c.name, current: describeValue(c.current), value: String(c[from]), edit: 'number', unticked: true, source: sourceName(from), ...i === 0 && also.length ? { also } : {} })
            })
          }
          for (const c of countChoices) {
            const sourceName = (from: 'plex' | 'lastfm') => from === 'plex' ? 'Plex' : 'Last.fm'
            const offered = (['plex', 'lastfm'] as const).filter(from => c.offer[from])
            // The source not offered is still shown beside the other, for comparison.
            const also = (['plex', 'lastfm'] as const).filter(from => !c.offer[from]).map(from => ({
              source: sourceName(from),
              value: String(c[from]),
              note: String(c[from]) === describeValue(c.current) ? 'Same as now' : 'Lower than now: not offered',
            }))
            offered.forEach((from, i) => {
              lines.push({ key: `count:${from}:${c.name}`, label: c.name, current: describeValue(c.current), value: String(c[from]), edit: 'number', unticked: c.ticked !== from, source: sourceName(from), ...i === 0 && also.length ? { also } : {} })
            })
          }
          for (const write of fileWrites) {
            lines.push({ key: `file:${write.name}`, label: `${write.name} in the music file`, current: write.from, value: write.to, edit: 'text', unticked: true })
          }
          // Lines about what you said never to change in this note are left out unasked (see `ask`).
          const lockedHere = this.settings.lockedProperties[path] ?? []
          const askedLines = lines.filter(line => !lockedHere.includes(line.label))
          if (!askedLines.length) continue
          pending.push({ lib, labels: [...new Set(askedLines.map(line => line.label))].sort(), name: file.basename, file, mtime: mtimeOf(file), decide: async (position, total, group, groupKey, groupLeft) => {
            const approval = await this.ask({ action: 'change', path, lines, position, total, group, groupKey, groupLeft }, result, item, lib)
            if (!approval) return
            const { excluded, edits } = approval
            const sending = Boolean(toPlex) && !excluded.has('plexRating')
            // Reviewed either way: ticked, the note gets the star scale; unticked, its rating already is.
            const rescaleNames = (rescale?.names ?? []).filter(name => !excluded.has(`rescale:${name}`))
            if (toPlex && !sending) {
              // Plex's rating is to stay as it is: don't offer this note's rating again while it's the same.
              this.settings.keptValues[`${item.ratingKey}|plexRating`] = String(toPlex)
              result.keptLinks++
            }
            // A play count from Plex or Last.fm, whichever was ticked (both ticked: the one that started unticked).
            const countValues: Record<string, unknown> = {}
            for (const c of countChoices) {
              // Last.fm's left unticked: not offered for this song again while its lead over Plex stays the same.
              if (c.offer.lastfm && excluded.has(`count:lastfm:${c.name}`)) this.settings.lastfmGaps[`${item.ratingKey}|${c.name}`] = c.lastfm - c.plex
              const ticked = (['plex', 'lastfm'] as const).filter(from => c.offer[from] && !excluded.has(`count:${from}:${c.name}`))
              const from = ticked.length > 1 ? ticked.find(f => f !== c.ticked)! : ticked[0]
              if (!from) {
                this.keep(`${item.ratingKey}|count:${c.name}`, c.current, `${c.plex}/${c.lastfm}`)
                continue
              }
              const edited = edits[`count:${from}:${c.name}`]
              countValues[c.name] = edited === undefined ? c[from] : parseEdit(edited, 'number')
            }
            // A playtime from Steam's web service or the Steam app here, whichever you picked.
            for (const c of timeChoices) {
              const from = (['steam', 'steamapp'] as const).find(f => c.offer[f] && !excluded.has(`count:${f}:${c.name}`))
              if (!from) {
                this.keep(`${item.ratingKey}|count:${c.name}`, c.current, `${c.steam}/${c.steamapp}`)
                continue
              }
              const edited = edits[`count:${from}:${c.name}`]
              countValues[c.name] = edited === undefined ? c[from] : parseEdit(edited, 'number')
            }
            const sendingToFiles = fileWrites.filter(write => !excluded.has(`file:${write.name}`))
            // A file you said not to change isn't offered again while it and the note stay the same.
            for (const write of fileWrites.filter(w => excluded.has(`file:${w.name}`))) {
              this.keep(`${item.ratingKey}|file:${write.name}`, write.to, write.from)
            }
            // Sending the note's value to the file keeps the note's value: the file's isn't brought in too.
            const sentNames = new Set(sendingToFiles.filter(write => !write.tags).map(write => write.name))
            const fixNames = (checks?.names ?? []).filter(name => !excluded.has(`fix:${name}`) && !sentNames.has(name))
            // A value left unticked is yours to keep: don't offer to fix it again while it stays the same.
            for (const name of (checks?.names ?? []).filter(n => excluded.has(`fix:${n}`))) {
              this.keep(`${item.ratingKey}|${name}`, checks!.from[name], checks!.to[name])
              result.keptLinks++
            }
            const linkNames = (links?.names ?? []).filter(name => !excluded.has(`link:${name}`))
            // A link left unticked is yours to keep: don't offer to replace it again while it stays the same.
            const keptLink = (links?.names ?? []).find(name => excluded.has(`link:${name}`))
            if (keptLink) {
              this.settings.keptLinks[item.ratingKey] = String(links!.from[keptLink])
              result.keptLinks++
            }
            // Leave out whatever was unticked, and use whatever was edited.
            if (excluded.has('rename')) renameTo = null
            else if (renameTo && typeof edits.rename === 'string') {
              try {
                renameTo = this.renameTargetFor(file, sanitizeFileName(edits.rename, this.settings.fileNameReplacements))
              } catch (err) {
                renameTo = null
                result.failed.push({ title: item.title, error: `rename failed: ${errorText(err)}` })
              }
            }
            if (fill) {
              fill = {
                ...fill,
                additions: fill.additions
                  .filter(([name]) => !excluded.has(`add:${name}`))
                  .map(([name, value]): [string, unknown] => {
                    const edited = edits[`add:${name}`]
                    return [name, edited === undefined ? value : parseEdit(edited, editKind(value))]
                  })
                  .filter(([, value]) => !isBlank(value)),
                imageProperty: fill.imageProperty && !excluded.has(`add:${fill.imageProperty}`) ? fill.imageProperty : null,
              }
            }
            const playNames = (plays?.names ?? []).filter(name => !excluded.has(`update:${name}`))
            // A status from a collection you left unticked isn't offered again while both stay the same.
            for (const name of (byCollection?.names ?? []).filter(n => excluded.has(`update:${n}`))) {
              this.keep(`${item.ratingKey}|${name}`, byCollection!.from[name], byCollection!.to[name])
            }
            const playValue = (name: string): unknown => {
              const edited = edits[`update:${name}`]
              return edited === undefined ? plays!.to[name] : parseEdit(edited, editKind(plays!.to[name]))
            }
            const addingLists = Boolean(lists?.add.length) && !excluded.has(`update:${lists!.property}`)
            const takingOut = (lists?.remove ?? []).filter(p => !excluded.has(`plexPlaylist:${p.title}`))
            if (!renameTo && !fill?.additions.length && !fill?.imageProperty && !playNames.length && !linkNames.length && !fixNames.length && !sending && !rescaleNames.length && !sendingToFiles.length && !Object.keys(countValues).length && !addingLists && !takingOut.length) {
              result.declined++
              return
            }
            if (lists && (addingLists || takingOut.length)) {
              try {
                if (addingLists) {
                  const edited = edits[`update:${lists.property}`]
                  const list = Array.isArray(edited) ? edited : typeof edited === 'string' ? listOf(edited) : [...lists.now, ...lists.add]
                  await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => { fm[lists.property] = list })
                  this.notePlaylists(file.path, list)
                  if (!result.filled.includes(file.path)) result.filled.push(file.path)
                }
                for (const p of takingOut) await this.plex!.removeFromPlaylist(p.key, p.itemId)
              } catch (err) {
                result.failed.push({ title: item.title, error: `playlists: ${errorText(err)}` })
              }
            }

            try {
              if (renameTo) {
                await this.app.fileManager.renameFile(file, renameTo)
                result.renamed.push({ from: path, to: renameTo })
                addToIndex(index, renameTo, renderFileName(this.naming(lib), item))
              }
              if (fill && await this.applyFill(file, fill, lib)) result.filled.push(file.path)
              if (fixNames.length) {
                // A Plex poster offered for an empty image property is downloaded now that it's approved.
                const posters = new Map<string, string | null>()
                for (const name of fixNames.filter(n => checks!.to[n] === POSTER_PREVIEW)) {
                  posters.set(name, await this.imageFor(item, normalizePath(lib.folder), renderFileName(this.naming(lib), item)))
                }
                await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                  for (const name of fixNames) {
                    const edited = edits[`fix:${name}`]
                    if (posters.has(name)) {
                      const image = posters.get(name)
                      if (image) fm[name] = image
                      continue
                    }
                    fm[name] = edited === undefined ? checks!.to[name] : parseEdit(edited, editKind(checks!.to[name]))
                  }
                })
                result.corrected.push(file.path)
              }
              if (linkNames.length) {
                await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                  for (const name of linkNames) {
                    const edited = edits[`link:${name}`]
                    fm[name] = typeof edited === 'string' ? edited.trim() : links!.to[name]
                  }
                })
                result.links.push(file.path)
              }
              if (plays && playNames.length) {
                await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                  for (const name of playNames) fm[name] = playValue(name)
                })
                result.playCounts.push(file.path)
                if (rating && playNames.some(name => rating.names.includes(name))) {
                  this.seeRating(item.ratingKey, rating.plex)
                  // Written by the plugin, so in the star scale now.
                  this.reviewRating(item.ratingKey)
                }
              }
              if (await this.applyRescale(file, item.ratingKey, rescale, excluded, edits)) result.corrected.push(file.path)
              if (sending && toPlex) {
                const level = this.plexRatingToSend(toPlex, rescale, excluded, edits)
                await this.plex!.rate(item.ratingKey, level * 2)
                this.seeRating(item.ratingKey, level)
                result.sentRatings.push(file.path)
              }
              if (Object.keys(countValues).length) {
                await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => Object.assign(fm, countValues))
                if (!result.playCounts.includes(file.path)) result.playCounts.push(file.path)
              }
              if (sendingToFiles.length) await this.applyFileWrites(file, item, sendingToFiles, edits, result)
            } catch (err) {
              result.failed.push({ title: item.title, error: errorText(err) })
            }
          } })
        }
      }
      const libraryOrder = active.map(([, l]) => l.title)
      const groupOf = (p: typeof pending[number]) => p.labels.join(', ')
      pending.sort((a, b) => libraryOrder.indexOf(a.lib.title) - libraryOrder.indexOf(b.lib.title)
        || a.labels.length - b.labels.length || groupOf(a).localeCompare(groupOf(b)) || compareTitles(a.name, b.name))
      let position = 0
      for (const p of pending) {
        position++
        if (result.stopped) break
        // Changed since it was looked at (most often Obsidian Sync bringing in what another device
        // already did): what was planned may be out of date, so it isn't asked now; the next sync
        // looks at it afresh.
        if (mtimeOf(p.file) !== p.mtime) {
          console.log(`Media Manager: ${p.file.path} changed while waiting to be asked about; left for next time`)
          continue
        }
        const same = pending.filter(q => q.lib.title === p.lib.title && groupOf(q) === groupOf(p))
        const place = same.indexOf(p) + 1
        // The corner message says the looking is done and it's your turn, not the last item looked at.
        progress(`Your choices: ${position} of ${pending.length} (${p.lib.title})…`)
        await p.decide(position, pending.length, `${p.lib.title} · ${groupOf(p)} (${place} of ${same.length})`, `${p.lib.title}|${groupOf(p)}`, same.length - place)
      }
    }
    const books = this.settings.libraries[BOOKS_LIBRARY] as LibrarySetting | undefined
    // Books are compared in a check, or in a sync with Books switched on and properties ticked.
    const comparingBooks = Boolean(books) && (genreCheck || (full && chosenOf(books!).size > 0 && (!this.onlyLibraries || this.onlyLibraries.has(BOOKS_LIBRARY))))
    if (comparingBooks && !result.stopped && books) await this.checkBooks(chosenOf(books), result, progress, only)
    // A sync renames book notes too (no sync reads the Books library otherwise), from what each note
    // says (its name, author and date), with nothing looked up.
    if (renaming && !comparingBooks && !result.stopped && books) await this.checkBooks(new Set([FILE_NAME]), result, progress, undefined, false)
    if (!full) return this.finish(result)

    const toCreate = entries.filter(({ item, lib }) =>
      !this.isIgnored(item) && !hasNote(indexes[familyOf(lib)], item, this.naming(lib), lib.matchBy))
    result.skipped = entries.length - toCreate.length - result.ignored
    let position = 0
    for (const { item: listed, lib: listedLib } of toCreate) {
      position++
      if (result.stopped) break
      const index = indexes[familyOf(listedLib)]
      // An item listed twice (in two libraries) gets one note.
      if (hasNote(index, listed, this.naming(listedLib), listedLib.matchBy)) {
        result.skipped++
        continue
      }
      try {
        progress(`Creating ${listed.title}…`)
        const item = await this.fullItem(listed, listedLib)
        const { lib, kind } = this.libraryFor(item, listedLib)
        const preview = this.previewNote(item, lib, kind)
        // Why you want it, as "Add something new" asks: optional, written only when you type a reason.
        const whyName = this.settings.whyProperty || 'Why'
        // A library with a Why property of its own already shows it: asked once, not twice.
        const hasWhy = preview.lines.some(l => l.label.trim().toLowerCase() === whyName.trim().toLowerCase())
        const lines: ApprovalLine[] = hasWhy ? preview.lines : [...preview.lines, { key: 'why', label: whyName, value: '', edit: 'text', source: 'You (optional: why you want it)' }]
        const approval = await this.ask({ action: 'create', path: preview.path, lines, position, total: toCreate.length }, result, item, lib)
        if (!approval) continue
        if (approval.mergeWith) {
          await this.mergeInto(item, lib, kind, approval.mergeWith, index, result, position, toCreate.length)
          continue
        }
        const { excluded, edits } = approval
        const left = new Set([...excluded].filter(k => k.startsWith('prop:')).map(k => k.slice(5)))
        const overrides: Record<string, unknown> = {}
        for (const [key, edited] of Object.entries(edits)) {
          if (!key.startsWith('prop:')) continue
          const name = key.slice(5)
          overrides[name] = parseEdit(edited, editKind(preview.values[name]))
        }
        const fileName = typeof edits.file === 'string'
          ? sanitizeFileName(edits.file, this.settings.fileNameReplacements) || undefined
          : undefined
        const path = await this.createNote(item, lib, kind, left, overrides, fileName)
        const why = typeof edits.why === 'string' && !excluded.has('why') ? edits.why.trim() : ''
        const created = why ? this.app.vault.getAbstractFileByPath(path) : null
        if (created instanceof TFile) await this.app.fileManager.processFrontMatter(created, (fm: Record<string, unknown>) => { fm[whyName] = why })
        result.created.push(path)
        const baseName = path.split('/').pop()!.replace(/\.md$/, '')
        addToIndex(index, path, renderFileName(this.naming(lib), item), [item.ratingKey])
        addToIndex(index, path, baseName)
      } catch (err) {
        result.failed.push({ title: listed.title, error: errorText(err) })
      }
    }
    return this.finish(result)
  }

  /**
   * Explains, without changing anything, what a sync does with the items a Plex or Steam link
   * points to, or whose title contains the text: one report (a list of paragraphs) per item.
   */
  /**
   * The items in Plex and Steam that have no note yet (and aren't skipped every time), with the
   * library each is in, for recommendations. Reads the libraries; changes nothing.
   */
  async withoutNotes(progress: ProgressFn): Promise<{ item: PlexItem, libraryKey: string, kind: MediaKind }[]> {
    return (await this.libraryItems(progress)).withoutNotes
  }

  /**
   * Every item in Plex and Steam: those with a note (one note only), by its path, and those with
   * none yet. For recommendations, which take a note's people (director, cast…) from its item.
   * Reads the libraries; changes nothing.
   */
  /** Where daily notes are: the plugin's own settings, else Obsidian's Daily notes plugin's. */
  private dailyNotes(): { folder: string, format: string } {
    const core = (this.app as unknown as { internalPlugins?: { getPluginById?: (id: string) => { instance?: { options?: { folder?: string, format?: string } } } | null } })
      .internalPlugins?.getPluginById?.('daily-notes')?.instance?.options
    return {
      folder: (this.settings.dailyFolder || core?.folder || '').trim(),
      format: (this.settings.dailyFormat || core?.format || 'YYYY-MM-DD').trim(),
    }
  }

  /**
   * Adds the episodes watched in Plex since the last time to each day's daily note, under the
   * anchor line (`insertEntries`: never changing or removing anything, never twice). A daily note
   * that doesn't exist (or lacks the anchor) isn't created or touched; its day is tried again next
   * time, for up to a week. `wholeWeek` (the command) looks through the last week again, whatever
   * was added before. Returns the daily notes changed.
   */
  /**
   * Each show's and movie's note by rating key (through its link, or a tie), and whether a show or
   * movie is left out: set to "Skip every time" (by key, or by name in its kind of library), or its
   * note ignored as unmatched.
   */
  private watchNotes(): { notes: Map<string, TFile>, byName: (title: string, year: number | undefined, targets: string[]) => TFile | undefined, ignoredShow: (key: string, title: string) => boolean, ignoredMovie: (key: string, title: string) => boolean } {
    const notes = new Map<string, TFile>()
    // A note with no Plex link is found by its name: "Title" or "Title (Year)", in that kind's folders.
    const named = new Map<string, { file: TFile, target: string }[]>()
    const video = Object.values(this.settings.libraries).filter(lib => lib.target === 'tv' || lib.target === 'movie' || lib.target === 'documentary')
    const linkNames = [...new Set(video.flatMap(lib => linkPropertyNames(lib.properties)))]
    const folders = video.map(lib => normalizePath(lib.folder))
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!folders.some(f => file.path.startsWith(`${f}/`))) continue
      for (const lib of video.filter(l => file.path.startsWith(`${normalizePath(l.folder)}/`))) {
        const name = file.basename.toLowerCase()
        named.set(name, [...named.get(name) ?? [], { file, target: lib.target }])
      }
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      for (const name of linkNames) {
        const key = ratingKeyFromLink(frontmatter[name])
        if (key && !notes.has(key)) notes.set(key, file)
      }
    }
    for (const [key, merged] of Object.entries(this.settings.merged)) {
      const file = this.app.vault.getAbstractFileByPath(merged.path)
      if (file instanceof TFile) notes.set(key, file)
    }
    const ignoredNames = (targets: string[]) => {
      const titles = new Set(Object.values(this.settings.libraries).filter(lib => targets.includes(lib.target)).map(lib => lib.title))
      return Object.values(this.settings.ignored).filter(entry => titles.has(entry.library)).map(entry => entry.name.toLowerCase())
    }
    const ignored = (names: string[]) => (key: string, title: string): boolean => {
      if (key && key in this.settings.ignored) return true
      const name = title.toLowerCase()
      if (names.some(n => n === name || n.startsWith(`${name} (`))) return true
      const note = notes.get(key)
      return !!note && this.settings.unmatchedIgnored.includes(note.path)
    }
    const byName = (title: string, year: number | undefined, targets: string[]): TFile | undefined => {
      const pick = (name: string) => {
        const found = [...new Set((named.get(name.toLowerCase()) ?? []).filter(n => targets.includes(n.target)).map(n => n.file))]
        return found.length === 1 ? found[0] : undefined
      }
      return (year ? pick(`${title} (${year})`) : undefined) ?? pick(title)
    }
    return { notes, byName, ignoredShow: ignored(ignoredNames(['tv'])), ignoredMovie: ignored(ignoredNames(['movie', 'documentary'])) }
  }

  /**
   * Whether an episode of this show watched then is someone else's bedtime viewing (one of
   * `settings.bedtimeShows`, between `bedtimeFrom` and `bedtimeTo`), which isn't counted anywhere.
   */
  private bedtime(show: string, at: number): boolean {
    return isListedShow(show, this.settings.bedtimeShows) && inWindow(at, this.settings.bedtimeFrom, this.settings.bedtimeTo)
  }

  /**
   * Movies and shows you finished in the last two weeks (a show once every episode is watched),
   * that have a note and that you haven't reacted to or set aside, newest first.
   */
  /**
   * Plex's watch history without what's watched in libraries set to "Skip" (say, a yoga and
   * exercise library): those aren't movies or shows of yours, so nothing counts them. An entry
   * that doesn't say its library is kept.
   */
  private counted(history: HistoryEntry[]): HistoryEntry[] {
    return history.filter(h => {
      if (h.librarySectionID === undefined || h.librarySectionID === null || h.librarySectionID === '') return true
      const lib = this.settings.libraries[String(h.librarySectionID)] as LibrarySetting | undefined
      return Boolean(lib && lib.target !== 'skip')
    })
  }

  async finishedItems(withoutPlex = false): Promise<Finished[]> {
    const now = Math.floor(Date.now() / 1000)
    // Without Plex (not set up, or out of reach, say on a phone away from home): only games, from
    // Steam's collections and the game days already remembered.
    let history: HistoryEntry[] = []
    if (plexReady(this.settings) && !withoutPlex) {
      const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
      try {
        history = this.counted(await withTimeout(plex.history(now - 14 * 86400), PLEX_CONNECT_WAIT, 'Plex didn\'t answer'))
      } catch (err) {
        console.warn('Media Manager: reading Plex\'s history for Just finished failed', err)
        withoutPlex = true
      }
    } else withoutPlex = true
    const plex = withoutPlex ? null : this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const { notes, byName, ignoredShow, ignoredMovie } = this.watchNotes()
    const done = (key: string, at: number, note: TFile) => this.finishedDone(key, at, note)
    const out: Finished[] = []
    const movies = watchedMovies(history)
    // Movies marked as watched by hand aren't in the history: Plex's libraries say when each was last watched.
    if (plex) {
      for (const lib of Object.entries(this.settings.libraries).filter(([key, l]) => /^\d+$/.test(key) && (l.target === 'movie' || l.target === 'documentary'))) {
        try {
          const viewed = await withTimeout(plex.viewedSince(lib[0], now - 14 * 86400), PLEX_CONNECT_WAIT, 'Plex didn\'t answer')
          for (const item of viewed) {
            if (!movies.some(m => m.key === item.ratingKey)) movies.push({ key: item.ratingKey, title: item.title, year: item.year, viewedAt: item.lastViewedAt ?? now })
          }
        } catch (err) {
          console.warn(`Media Manager: reading what was last watched in ${lib[1].title} failed`, err)
        }
      }
    }
    for (const m of movies) {
      const note = notes.get(m.key) ?? byName(m.title, m.year, ['movie', 'documentary'])
      if (!note || ignoredMovie(m.key, m.title) || done(m.key, m.viewedAt, note) || out.some(f => f.key === m.key || f.path === note.path)) continue
      out.push({ key: m.key, title: note.basename, kind: 'movie', viewedAt: m.viewedAt, path: note.path })
    }
    const lastSeen = new Map<string, number>()
    const episodes = watchedEpisodes(history).filter(e => e.showKey && !ignoredShow(e.showKey, e.show) && !this.bedtime(e.show, e.viewedAt))
    for (const e of episodes) lastSeen.set(e.showKey, Math.max(lastSeen.get(e.showKey) ?? 0, e.viewedAt))
    if (this.settings.reactToEpisodes) {
      // Each day you watched a show, with that day's episodes, finished or not. Only a reaction dated
      // that very day (or "Not this one") answers it, so each day is asked about on its own.
      const dayOf = (seconds: number) => moment.unix(seconds).format('YYYY-MM-DD')
      const byDay = new Map<string, WatchedEpisode[]>()
      for (const e of episodes) {
        const id = `${e.showKey}|${dayOf(e.viewedAt)}`
        byDay.set(id, [...byDay.get(id) ?? [], e])
      }
      for (const [id, watched] of byDay) {
        const key = id.split('|')[0]
        const note = notes.get(key)
        const at = Math.max(...watched.map(e => e.viewedAt))
        if (!note || this.finishedDone(key, at, note, true)) continue
        out.push({ key, title: note.basename, kind: 'show', viewedAt: at, path: note.path, episodes: episodesOn(watched, new Set([key]), note.basename, dayOf(at), dayOf) })
      }
      lastSeen.clear()
    }
    for (const [key, at] of lastSeen) {
      const note = notes.get(key)
      if (!note || done(key, at, note)) continue
      // Finished: every episode Plex has is watched.
      const show = plex ? await plex.item(key).catch(() => null) : null
      if (!show?.leafCount || (show.viewedLeafCount ?? 0) < show.leafCount) continue
      out.push({ key, title: note.basename, kind: 'show', viewedAt: at, path: note.path })
    }
    // Games moved into a Steam collection that finishes them (desktop only).
    const finished: Finished[] = []
    try {
      // Steam can be slow to answer on a phone: not waited for more than 20 seconds.
      finished.push(...await withTimeout(this.finishedGames(), PLEX_CONNECT_WAIT, 'Steam didn\'t answer'))
    } catch (err) {
      console.warn('Media Manager: reading Steam collections for finished games failed', err)
    }
    out.push(...finished)
    if (this.settings.reactToEpisodes) out.push(...this.gameDayItems(finished))
    return out.sort((a, b) => b.viewedAt - a.viewedAt)
  }

  /**
   * Plex's watch history from `since` on (the owner's), for the dashboard, with each movie's and
   * show's note by rating key.
   */
  async watchHistory(since: number): Promise<{ events: WatchEvent[], notes: Map<string, TFile> }> {
    if (!plexReady(this.settings)) return { events: [], notes: new Map() }
    const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const { notes, ignoredShow, ignoredMovie } = this.watchNotes()
    // What you said to skip or ignore in syncs and checks is left out here too.
    const fromHistory = watchEvents(this.counted(await plex.history(since, 500, 100_000)))
    // Movies and episodes marked as watched by hand aren't in the history: each library says when
    // they were last watched (only that once, so an earlier viewing of one isn't known).
    const viewed: Parameters<typeof viewedOutsideHistory>[1] = []
    for (const [key, lib] of Object.entries(this.settings.libraries).filter(([key, l]) => /^\d+$/.test(key) && ['movie', 'documentary', 'tv'].includes(l.target))) {
      try {
        const tv = lib.target === 'tv'
        for (const item of await plex.viewedSince(key, since, tv ? 4 : 1)) {
          viewed.push(tv
            ? { kind: 'episode', key: item.ratingKey, title: item.grandparentTitle ?? '', parent: item.grandparentRatingKey !== undefined ? String(item.grandparentRatingKey) : undefined, lastViewedAt: item.lastViewedAt }
            : { kind: 'movie', key: item.ratingKey, title: item.title, lastViewedAt: item.lastViewedAt })
        }
      } catch (err) {
        console.warn(`Media Manager: reading what was last watched in ${lib.title} failed`, err)
      }
    }
    const events = [...fromHistory, ...viewedOutsideHistory(fromHistory, viewed)].filter(e =>
      e.kind === 'movie' ? !ignoredMovie(e.key, e.title) : e.kind === 'episode' ? !ignoredShow(e.parent ?? '', e.title) && !this.bedtime(e.title, e.viewedAt) : !(e.key in this.settings.ignored))
    // Songs are counted under the track's own artist, which the history leaves out (it has the album artist).
    const missing = [...new Set(events.filter(e => e.kind === 'track' && e.key && !KNOWN_ARTISTS.has(e.key)).map(e => e.key))]
    if (missing.length) {
      const items = await plex.items(missing).catch(() => [])
      for (const item of items) KNOWN_ARTISTS.set(item.ratingKey, trackArtist(item) ?? '')
      for (const key of missing) if (!KNOWN_ARTISTS.has(key)) KNOWN_ARTISTS.set(key, '')
    }
    for (const e of events) if (e.kind === 'track' && KNOWN_ARTISTS.get(e.key)) e.parent = KNOWN_ARTISTS.get(e.key)
    return { events, notes }
  }

  /**
   * Every link in your daily notes' Related property (`settings.dailyRelated`) to a note: the day
   * (from the daily note's name, in the daily notes' format) and the note linked.
   */
  relatedDays(): { day: string, path: string }[] {
    const name = (this.settings.dailyRelated || 'Related').toLowerCase()
    const out: { day: string, path: string }[] = []
    for (const { file, day } of this.dailyNoteFiles()) {
      for (const link of this.app.metadataCache.getFileCache(file)?.frontmatterLinks ?? []) {
        // The property's name in any case ("related", "Related"); a list's items are "Related.0", "Related.1"…
        const key = link.key.toLowerCase()
        if (key !== name && !key.startsWith(`${name}.`)) continue
        const target = this.app.metadataCache.getFirstLinkpathDest(link.link.split('#')[0].split('|')[0], file.path)
        if (target) out.push({ day, path: target.path })
      }
    }
    return out
  }

  /**
   * Every daily note and its day: the note's path inside the daily notes folder (without ".md")
   * read with the daily notes' format, so formats with folders in them ("YYYY/MM/YYYY-MM-DD") are
   * read as they're written; else its name alone.
   */
  dailyNoteFiles(): { file: TFile, day: string }[] {
    const { folder, format } = this.dailyNotes()
    const parse = moment as unknown as (input: string, format: string, strict: boolean) => { isValid(): boolean, format(f: string): string }
    const root = folder ? `${normalizePath(folder)}/` : ''
    const out: { file: TFile, day: string }[] = []
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (root && !file.path.startsWith(root)) continue
      const inside = file.path.slice(root.length).replace(/\.md$/i, '')
      let date = parse(inside, format, true)
      if (!date.isValid() && inside !== file.basename) date = parse(file.basename, format, true)
      if (date.isValid()) out.push({ file, day: date.format('YYYY-MM-DD') })
    }
    return out
  }

  /** Where daily notes are looked for, to say so when none are found. */
  dailyNotesWhere(): { folder: string, format: string } {
    return this.dailyNotes()
  }

  /** How long movies and episodes are, in minutes, by rating key (asked of Plex a few at a time, kept while Obsidian runs). */
  async lengths(keys: string[]): Promise<Map<string, number>> {
    const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const slot = limited(4)
    await Promise.all([...new Set(keys)].filter(key => key && !KNOWN_LENGTHS.has(key)).map(key => slot(async () => {
      const item = await plex.item(key).catch(() => null)
      KNOWN_LENGTHS.set(key, item?.duration ? Math.round(item.duration / 60000) : 0)
    })))
    return KNOWN_LENGTHS
  }

  /**
   * Whether a finishing needs no reaction any more: answered or set aside here, or its note
   * already has a reaction from that day or later (however it got there).
   */
  finishedDone(key: string, viewedAt: number, note: TFile, thatDay = false): boolean {
    const day = moment.unix(viewedAt).format('YYYY-MM-DD')
    if (finishedKey(key, day) in this.settings.reactionsDone) return true
    const fm = this.app.metadataCache.getFileCache(note)?.frontmatter ?? {}
    const name = (this.settings.reactionsProperty || 'Reactions').toLowerCase()
    const prop = Object.keys(fm).find(k => k.toLowerCase() === name)
    if (!prop) return false
    // A day's episodes: only a reaction from that very day answers them.
    if (thatDay) return listOf(fm[prop]).some(line => line.trim().startsWith(day))
    return reactedSince(fm[prop], day)
  }

  /** Remembers a finishing as answered or set aside, so it isn't offered again (forgetting those over a month old). */
  async setFinishedDone(item: Finished): Promise<void> {
    const cutoff = Date.now() - 31 * 86400 * 1000
    for (const [key, at] of Object.entries(this.settings.reactionsDone)) if (at < cutoff) delete this.settings.reactionsDone[key]
    this.settings.reactionsDone[finishedKey(item.key, moment.unix(item.viewedAt).format('YYYY-MM-DD'))] = Date.now()
    await this.saveSettings()
  }

  /** The properties a note's reactions go in: the settings' names, and its library's rating property. */
  reactionProperties(file: TFile): ReactionProperties {
    const lib = Object.values(this.settings.libraries).find(l => file.path.startsWith(`${normalizePath(l.folder)}/`))
    const ratingOf = (l: LibrarySetting | undefined) => l?.properties.find(m => m.source === 'userRatingEmoji' && m.name.trim())?.name.trim()
    const rating = ratingOf(lib) ?? Object.values(this.settings.libraries).map(ratingOf).find(Boolean) ?? 'Rating'
    return { reactions: this.settings.reactionsProperty || 'Reactions', feelings: this.settings.feelingsProperty || 'Feelings', themes: this.settings.themesProperty || 'Themes', rating }
  }

  /** Tags that say what a note is (movie, tv_show, music, song…): never compared with a music file's. */
  private typeTags(): Set<string> {
    return new Set([...Object.values(DEFAULT_TAGS), 'song', ...Object.values(this.settings.libraries).map(l => l.values.tag)]
      .filter(Boolean).map(t => t.replace(/^#/, '').toLowerCase()))
  }

  /** A song's tags in its music file's own tag of tags (Music Manager's "Obsidian Tags"). */
  private fileSongTags(item: PlexItem, m: PropertyMapping): string[] {
    const name = (m.text ?? '').trim().replace(/^TXXX[/:]/i, '').toLowerCase()
    return fileTagList(item.fileTags?.[`TXXX:${name}`])
  }

  /** A song's notes in its music file (Music Manager's "Obsidian Notes"), as one text. */
  private fileNotes(item: PlexItem, m: PropertyMapping): string {
    const name = (m.text ?? '').trim().replace(/^TXXX[/:]/i, '').toLowerCase()
    return fileNotesText(item.fileTags?.[`TXXX:${name}`])
  }

  /** Whether a note is a TV show's (tagged as the TV library's notes are, tv_show by default). */
  isShowNote(file: TFile): boolean {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const showTags = new Set([DEFAULT_TAGS.tv, ...Object.values(this.settings.libraries).filter(l => l.target === 'tv').map(l => l.values.tag)]
      .filter(Boolean).map(t => t.replace(/^#/, '').toLowerCase()))
    return listOf(fm.tags).some(t => showTags.has(String(t).trim().replace(/^#/, '').toLowerCase()))
  }

  /**
   * The episodes of a show's note watched on a day (YYYY-MM-DD), from Plex's history, for its
   * reaction: "S02E01 – Title, …", empty when there are none (or no Plex). Bedtime viewing and
   * other libraries' skipped plays aren't counted, as everywhere.
   */
  async episodesWatchedOn(file: TFile, day: string): Promise<string> {
    if (!plexReady(this.settings)) return ''
    const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const names = [...new Set(Object.values(this.settings.libraries).flatMap(l => linkPropertyNames(l.properties)))]
    const keys = new Set([
      ...names.map(name => ratingKeyFromLink(fm[name])).filter((k): k is string => !!k),
      ...Object.entries(this.settings.merged).filter(([, m]) => m.path === file.path).map(([key]) => key),
    ])
    const [y, m, d] = day.split('-').map(Number)
    const start = Math.floor(new Date(y, m - 1, d).getTime() / 1000)
    const episodes = watchedEpisodes(this.counted(await plex.history(start))).filter(e => !this.bedtime(e.show, e.viewedAt))
    return episodesOn(episodes, keys, file.basename, day, seconds => moment.unix(seconds).format('YYYY-MM-DD'))
  }

  /** Adds a reaction to a note (nothing in it is removed; a rating picked becomes its rating, in the star scale). */
  async addReactionTo(file: TFile, reaction: Reaction): Promise<void> {
    const names = this.reactionProperties(file)
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => addReaction(fm, reaction, names))
    // A rating given here is in the star scale: the note doesn't need converting.
    if (reaction.rating) {
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      const lib = Object.values(this.settings.libraries).find(l => file.path.startsWith(`${normalizePath(l.folder)}/`))
      const keys = [
        ...linkPropertyNames(lib?.properties ?? []).map(name => ratingKeyFromLink(fm[name])),
        ...Object.entries(this.settings.merged).filter(([, m]) => m.path === file.path).map(([key]) => key),
        lib?.target === 'book' ? `book:${file.path}` : null,
      ]
      for (const key of keys) if (key) this.reviewRating(key)
    }
    await this.saveSettings()
  }

  async writeDailyEpisodes(wholeWeek = false): Promise<string[]> {
    if (!this.settings.dailyEpisodes || !plexReady(this.settings)) return []
    const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const now = Math.floor(Date.now() / 1000)
    const midnight = new Date()
    midnight.setHours(0, 0, 0, 0)
    const today = Math.floor(midnight.getTime() / 1000)
    // By hand, the whole last week is looked through again (so a line you deleted comes back);
    // otherwise only what was watched since last time.
    const since = wholeWeek ? now - 7 * 86400 : Math.max(this.settings.dailyEpisodesSince || today, now - 7 * 86400)
    const { folder, format } = this.dailyNotes()
    const pathOf = (seconds: number) => normalizePath(`${folder ? `${folder}/` : ''}${moment.unix(seconds).format(format)}.md`)
    const { notes: shows, ignoredShow, ignoredMovie } = this.watchNotes()
    const history = this.counted(await plex.history(since))
    const episodes = watchedEpisodes(history).filter(e => !ignoredShow(e.showKey, e.show) && !this.bedtime(e.show, e.viewedAt))
    const movies = this.settings.dailyRelated ? watchedMovies(history).filter(m => !ignoredMovie(m.key, m.title)) : []
    const episodeDays = episodesByDay(episodes, pathOf)
    const movieDays = moviesByDay(movies, pathOf)
    const changed: string[] = []
    let retryFrom = now
    for (const path of new Set([...episodeDays.keys(), ...movieDays.keys()])) {
      const list = episodeDays.get(path) ?? []
      const watchedMovies = movieDays.get(path) ?? []
      const file = this.app.vault.getAbstractFileByPath(path)
      const firstSeen = Math.min(...list.flat().map(e => e.viewedAt), ...watchedMovies.map(m => m.viewedAt))
      if (!(file instanceof TFile)) {
        retryFrom = Math.min(retryFrom, firstSeen)
        continue
      }
      const linkTo = (key: string, title: string): string => {
        const note = shows.get(key) ?? this.app.metadataCache.getFirstLinkpathDest(title, path)
        return note ? `[[${this.app.metadataCache.fileToLinktext(note, path, true)}]]` : `[[${title}]]`
      }
      const showLinks = list.map(eps => linkTo(eps[0].showKey, eps[0].show))
      const entries = list.map((eps, i) => episodeEntry(showLinks[i], eps))
      let found = true
      let added = 0
      // Only written when something is added (a day looked at again changes nothing).
      const preview = entries.length ? insertEntries(await this.app.vault.cachedRead(file), this.settings.dailyAnchor, entries, this.settings.dailyQuote) : null
      if (preview) found = preview.found
      if (preview?.added) {
        await this.app.vault.process(file, text => {
          const result = insertEntries(text, this.settings.dailyAnchor, entries, this.settings.dailyQuote)
          found = result.found
          added = result.added
          return result.text
        })
      }
      if (!found) retryFrom = Math.min(retryFrom, firstSeen)
      // Every show and movie watched that day, offered for the Related property: nothing goes in
      // until you say yes (`relatedOffers`, `addRelated`); one you said no to isn't offered again.
      const related = this.settings.dailyRelated
      if (related) {
        const has: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.[related]
        const same = this.relatedSame(path)
        const offered = [
          ...showLinks.map((link, i) => ({ link, title: list[i][0].show, kind: 'show' as const, viewedAt: Math.min(...list[i].map(e => e.viewedAt)) })),
          ...watchedMovies.map((m: WatchedMovie) => ({ link: linkTo(m.key, m.title), title: m.title, kind: 'movie' as const, viewedAt: m.viewedAt })),
        ]
        for (const offer of offered) this.offerRelated(path, has, same, offer)
      }
      if (added) changed.push(path)
    }
    this.settings.dailyEpisodesSince = retryFrom
    // Games played: offered for Related, and remembered by day for "Just finished".
    if ((this.settings.dailyRelated || this.settings.reactToEpisodes) && steamReady(this.settings)) {
      try {
        await this.offerGamesPlayed(pathOf)
      } catch (err) {
        console.warn('Media Manager: reading Steam for games played failed', err)
      }
    }
    await this.saveSettings()
    return changed
  }

  /** Lines up a link for a daily note's Related property, unless it's there, waiting already, or turned down. */
  private offerRelated(path: string, has: unknown, same: (entry: string, link: string) => boolean, offer: Omit<RelatedOffer, 'path'>): void {
    const key = relatedKey(path, offer.link)
    if (this.settings.relatedDeclined.includes(key) || key in this.settings.relatedAnswered || this.settings.relatedPending.some(p => relatedKey(p.path, p.link) === key)) return
    if (!withRelated(has, [offer.link], same)) return
    this.settings.relatedPending.push({ path, ...offer })
  }

  /** Whether a note is a book note (in a Books library's folder) that nothing told the plugin to skip. */
  isBookNote(file: TFile): boolean {
    const folders = Object.values(this.settings.libraries).filter(lib => lib.target === 'book').map(lib => normalizePath(lib.folder))
    return folders.some(f => file.path.startsWith(`${f}/`))
      && !(`book:${file.path}` in this.settings.ignored) && !this.settings.unmatchedIgnored.includes(file.path)
  }

  /**
   * A book read in a sitting that started at `start` (seconds), offered for the Related property of
   * that day's daily note, unless it's there, waiting already or turned down. 'missing' when the
   * daily note doesn't exist (yet): never created, so the caller tries again later.
   */
  async offerBookRead(note: TFile, start: number): Promise<'offered' | 'missing' | 'skipped'> {
    const related = this.settings.dailyRelated
    if (!related || !this.settings.relatedBooks || !this.isBookNote(note)) return 'skipped'
    const { folder, format } = this.dailyNotes()
    const path = normalizePath(`${folder ? `${folder}/` : ''}${moment.unix(start).format(format)}.md`)
    const daily = this.app.vault.getAbstractFileByPath(path)
    if (!(daily instanceof TFile)) return 'missing'
    const has: unknown = this.app.metadataCache.getFileCache(daily)?.frontmatter?.[related]
    const link = `[[${this.app.metadataCache.fileToLinktext(note, path, true)}]]`
    const before = this.settings.relatedPending.length
    this.offerRelated(path, has, this.relatedSame(path), { link, title: note.basename, kind: 'book', viewedAt: start })
    if (this.settings.relatedPending.length === before) return 'skipped'
    await this.saveSettings()
    return 'offered'
  }

  /**
   * Steam games played since the last look (their playtime went up), offered for the Related property
   * of the day Steam says each was last played. A game whose daily note isn't there yet is looked at
   * again next time.
   */
  private async offerGamesPlayed(pathOf: (seconds: number) => string): Promise<void> {
    const related = this.settings.dailyRelated
    const { apiKey, account, includeFreeGames } = this.settings.steam
    const owned = await new SteamClient(apiKey.trim(), account.trim(), includeFreeGames).ownedGames()
    const { played, seen } = gamesPlayed(owned.map(g => ({ key: g.ratingKey, title: g.title, playtime: g.playtimeMinutes ?? 0, lastPlayed: g.lastViewedAt })), this.settings.gamePlaytimes, Math.floor(new Date().setHours(0, 0, 0, 0) / 1000))
    const notes = this.gameNotes()
    const keepFrom = moment.unix(Math.floor(Date.now() / 1000) - 30 * 86400).format('YYYY-MM-DD')
    for (const game of played) {
      const note = notes.get(game.key)
      if (!note || game.key in this.settings.ignored || this.settings.unmatchedIgnored.includes(note.path)) continue
      const path = pathOf(game.lastPlayed)
      const daily = this.app.vault.getAbstractFileByPath(path)
      // The day it was played, and how long since the last look, for "Just finished" (once: a game
      // looked at again later, below, isn't counted now).
      const remember = () => {
        const before = this.settings.gamePlaytimes?.[game.key]
        const minutes = before === undefined ? 0 : game.playtime - before
        this.settings.gameDays = addGameDay(this.settings.gameDays, game.key, moment.unix(game.lastPlayed).format('YYYY-MM-DD'), minutes, keepFrom)
      }
      if (!related) {
        remember()
        continue
      }
      if (!(daily instanceof TFile)) {
        // Not there yet: looked at again next time.
        const before = this.settings.gamePlaytimes?.[game.key]
        if (before === undefined) delete seen[game.key]
        else seen[game.key] = before
        continue
      }
      remember()
      const has: unknown = this.app.metadataCache.getFileCache(daily)?.frontmatter?.[related]
      const link = `[[${this.app.metadataCache.fileToLinktext(note, path, true)}]]`
      this.offerRelated(path, has, this.relatedSame(path), { link, title: note.basename, kind: 'game', viewedAt: game.lastPlayed })
    }
    this.settings.gamePlaytimes = seen
  }

  /**
   * What a sync would see in a song note's music file, step by step, to tell why its tags or lyrics
   * don't come in: the Music library's tags row, the Plex item the note is tied to, the file Plex
   * gives for it, whether it can be read here, and what's in it compared with the note.
   */
  /**
   * What Media Manager sees about a game note's playtime, without changing anything: which of the
   * library's properties hold Steam's playtime, Steam's web service's number, and the Steam app's
   * own on this computer (where it looked, whether it was read).
   */
  /**
   * "What does Plex's history say about this note?": every entry of the last 30 days for the note's
   * movie or show (by its Plex link, tie or name), whose account and library, and whether the
   * dashboard and Just finished count it and why not.
   */
  async watchReport(file: TFile): Promise<string[]> {
    if (!plexReady(this.settings)) return ['Plex isn\'t set up in the settings.']
    const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const { notes, ignoredShow, ignoredMovie } = this.watchNotes()
    const keys = [...notes].filter(([, f]) => f.path === file.path).map(([k]) => k)
    const out: string[] = []
    out.push(keys.length ? `✓ This note is tied to Plex item ${keys.join(', ')} (by its link or a tie).` : '✗ This note has no Plex link or tie, so it\'s matched by its name only.')
    const since = Math.floor(Date.now() / 1000) - 30 * 86400
    const history = await plex.history(since, 500, 20_000)
    const name = file.basename.replace(/\s*\(\d{4}\)$/, '').toLowerCase()
    const mine = history.filter(h => {
      const key = h.ratingKey !== undefined ? String(h.ratingKey) : ''
      const show = h.grandparentRatingKey !== undefined ? String(h.grandparentRatingKey) : /\/library\/metadata\/(\d+)/.exec(h.grandparentKey ?? '')?.[1] ?? ''
      return keys.includes(key) || keys.includes(show) || (h.type === 'movie' ? h.title : h.grandparentTitle)?.toLowerCase() === name
    })
    out.push(`Plex's history has ${history.length} entries in the last 30 days, ${mine.length} of them for this note.`)
    const counted = new Set(this.counted(mine))
    for (const h of mine) {
      const when = h.viewedAt ? moment.unix(h.viewedAt).format('ddd D MMM, HH:mm') : 'no time'
      const what = h.type === 'episode' ? `S${String(h.parentIndex ?? 0).padStart(2, '0')}E${String(h.index ?? 0).padStart(2, '0')} ${h.title ?? ''}` : h.title ?? ''
      const lib = h.librarySectionID !== undefined ? this.settings.libraries[String(h.librarySectionID)] as LibrarySetting | undefined : undefined
      const why = h.accountID !== undefined && h.accountID !== 1 ? `not counted: watched on another Plex account (account ${h.accountID}; only the server owner's, account 1, counts)`
        : !counted.has(h) ? `not counted: its Plex library (${h.librarySectionID}) is ${lib ? `set to Skip (${lib.title})` : 'not in the settings\' libraries'}`
        : h.type === 'episode' && this.bedtime(h.grandparentTitle ?? '', h.viewedAt ?? 0) ? 'not counted: a bedtime show watched at bedtime'
        : h.type === 'episode' ? (ignoredShow(String(h.grandparentRatingKey ?? ''), h.grandparentTitle ?? '') ? 'not counted: the show is ignored' : 'counted')
        : ignoredMovie(String(h.ratingKey ?? ''), h.title ?? '') ? 'not counted: the movie is ignored' : 'counted'
      out.push(`${why === 'counted' ? '✓' : '✗'} ${when} · ${what} · ${why}`)
    }
    for (const key of keys) {
      const item = await plex.item(key).catch(() => null)
      if (!item) continue
      out.push(`Plex says ${item.title}: watched ${item.viewCount ?? 0} times${item.lastViewedAt ? `, last on ${moment.unix(item.lastViewedAt).format('ddd D MMM, HH:mm')}` : ''}${item.leafCount ? `, ${item.viewedLeafCount ?? 0} of ${item.leafCount} episodes watched` : ''}.`)
    }
    if (!mine.length) out.push('✗ Nothing in the history for it: Plex adds a viewing only once about 90% of it has played, on the server owner\'s account; items marked as watched by hand aren\'t added (the dashboard now reads those from the library instead).')
    return out
  }

  async gamePlaytimeReport(file: TFile): Promise<string[]> {
    const out: string[] = []
    const lib = this.settings.libraries[STEAM_LIBRARY] as LibrarySetting | undefined
    if (!lib) return ['There\'s no Steam library in the settings.']
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const rows = lib.properties.filter(m => m.source === 'playtime' && m.name.trim())
    for (const m of lib.properties.filter(m => m.name.trim())) {
      if (m.source === 'playtime') out.push(`✓ ${m.name.trim()} holds Steam's playtime (now ${describeValue(fm[m.name.trim()]) ?? 'empty'}).`)
    }
    if (!rows.length) out.push(`✗ None of ${lib.title}'s properties has the source "Game: total playtime in hours (Steam)", so no playtime is read or compared.`)
    for (const name of Object.keys(fm).filter(n => /progress|playtime|play time/i.test(n) && !rows.some(r => r.name.trim() === n))) {
      const row = lib.properties.find(m => m.name.trim().toLowerCase() === name.toLowerCase())
      out.push(row ? `✗ This note's ${name} (${describeValue(fm[name]) ?? 'empty'}) comes from the source "${FIELD_SOURCES[row.source] ?? row.source}", not Steam's playtime.` : `✗ This note's ${name} (${describeValue(fm[name]) ?? 'empty'}) isn't one of ${lib.title}'s properties, so nothing reads or compares it.`)
    }
    const key = [...linkPropertyNames(lib.properties), 'Link'].map(name => ratingKeyFromLink(fm[name])).find(k => k?.startsWith('steam-'))
      ?? Object.entries(this.settings.merged).find(([k, m]) => m.path === file.path && k.startsWith('steam-'))?.[0]
    if (!key) return [...out, '✗ This note has no Steam store link (or tie), so it isn\'t known which game it is.']
    const appId = Number(key.slice(6))
    out.push(`Steam app ${appId}.`)
    const { apiKey, account, includeFreeGames, folder } = this.settings.steam
    if (!apiKey?.trim() || !account?.trim()) return [...out, '✗ Steam isn\'t set up (API key and account).']
    const steam = new SteamClient(apiKey.trim(), account.trim(), includeFreeGames)
    const hoursOf = (minutes: number) => `${Math.round(minutes / 6) / 10} hours (${minutes} min)`
    let owned: PlexItem[] = []
    try {
      const raw = await steam.ownedGamesRaw()
      owned = raw.map(gameItem)
      const game = owned.find(g => g.steamAppId === appId)
      out.push(game ? `Steam (web): ${hoursOf(game.playtimeMinutes ?? 0)}.` : '✗ Steam (web) doesn\'t list this game among yours (a Family Sharing game, or not owned on this account), so it has no playtime for it.')
      const entry = raw.find(g => g.appid === appId)
      if (entry) {
        const times = Object.entries(entry).filter(([k]) => k.startsWith('playtime_')).map(([k, v]) => `${k} ${String(v)}`)
        out.push(`Steam (web) sends, in minutes: ${times.join(', ')}.`)
      }
    } catch (err) {
      out.push(`✗ Steam (web) couldn't be asked: ${errorText(err)}`)
    }
    // A demo has its own app ID and keeps its own playtime.
    let demos: number[] = []
    try {
      demos = await steam.demoIds(appId)
    } catch (err) {
      out.push(`✗ The Steam Store couldn't be asked about demos: ${errorText(err)}`)
    }
    const local = localPlaytimeFile(await steam.steamId(), folder ?? '')
    if (!local.tried.length) out.push('✗ The Steam app\'s own files can only be read on the desktop.')
    else if (!local.path) {
      out.push(`✗ The Steam app's playtime file wasn't found. Looked in: ${local.tried.join(' · ')}${local.error ? ` (${local.error})` : ''}. If Steam is installed elsewhere, set its folder in the Steam settings.`)
    } else {
      out.push(`✓ Read ${local.path} (${local.times?.size ?? 0} games with playtime).`)
      const here = local.times?.get(appId)
      out.push(here === undefined ? '✗ The Steam app here has no playtime for this game (played only on another device?), so nothing is compared.' : `Steam app (this computer): ${hoursOf(here)}.`)
    }
    for (const demo of demos) {
      const web = owned.find(g => g.steamAppId === demo)?.playtimeMinutes
      const here = local.times?.get(demo)
      out.push(`Its demo (Steam app ${demo}), counted separately: Steam (web) ${web === undefined ? 'doesn\'t list it' : hoursOf(web)}; Steam app (this computer) ${here === undefined ? 'has no time for it' : hoursOf(here)}.`)
    }
    if (!demos.length) out.push('It has no demo on the Steam Store.')
    return out
  }

  async songFileReport(file: TFile): Promise<string[]> {
    const out: string[] = []
    const music = Object.values(this.settings.libraries).filter(l => l.target === 'music')
    const lib = music.find(l => file.path.startsWith(`${normalizePath(l.folder)}/`)) ?? music[0]
    if (!lib) return ['There\'s no music library in the settings.']
    const row = lib.properties.find(m => m.name.trim().toLowerCase() === 'tags' && m.source === 'fileTag')
    if (!row) out.push(`✗ ${lib.title} has no "tags" row whose source is "Song: a tag in the music file, by name", so no tags are read from music files. Add one, named Obsidian Tags.`)
    else if (!row.text?.trim()) out.push(`✗ ${lib.title}'s tags row has the source "Song: a tag in the music file, by name" but no tag name in the box beside it. Type Obsidian Tags there.`)
    else out.push(`✓ ${lib.title}'s tags row reads the file's tag "${row.text.trim()}".`)
    const notesRow = lib.properties.find(isSongNotesRow)
    out.push(notesRow ? `✓ ${lib.title}'s ${notesRow.name.trim()} row reads the file's "Obsidian Notes".` : `✗ ${lib.title} has no row reading the file's "Obsidian Notes" (source "Song: a tag in the music file, by name", Obsidian Notes in the box beside it).`)
    if (!plexReady(this.settings)) return [...out, '✗ Plex isn\'t set up.']
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const keys = [
      ...linkPropertyNames(lib.properties).map(name => ratingKeyFromLink(fm[name])),
      ...Object.entries(this.settings.merged).filter(([, m]) => m.path === file.path).map(([key]) => key),
    ].filter((k): k is string => Boolean(k && /^\d+$/.test(k)))
    if (!keys.length) return [...out, '✗ This note has no Plex link (or tie) to a song, so its file isn\'t known. A sync matches it by name; "Tie this note to a Plex item…" ties it for good.']
    const plex = this.plex ?? new PlexClient(this.settings.serverUrl, this.settings.token)
    const item = await plex.item(keys[0])
    if (!item) return [...out, `✗ Plex has no item ${keys[0]} (the note's link). It may have been re-added: a sync matches the note by name again.`]
    out.push(`✓ Tied to "${displayName(item)}" in Plex.`)
    const path = item.Media?.[0]?.Part?.[0]?.file
    if (!path) return [...out, '✗ Plex gives no file for this song.']
    out.push(`File, as Plex gives it: ${path}`)
    const tags = readFileTags(path)
    if (!tags) return [...out, '✗ That file can\'t be read here: it isn\'t at that path on this computer (Plex may run elsewhere, or see the drive under another name), it isn\'t an MP3 with an ID3 tag or a FLAC file, or this is a phone.']
    out.push('✓ The file was read.')
    const own = Object.keys(tags).filter(k => k.startsWith('TXXX:')).map(k => k.slice(5))
    out.push(own.length ? `Its own tags: ${own.join(', ')}` : 'It has no tags of its own (TXXX).')
    out.push(tags.USLT?.length ? '✓ It has lyrics.' : 'It has no lyrics.')
    if (row?.text?.trim()) {
      const fromFile = fileTagList(tags[`TXXX:${row.text.trim().replace(/^TXXX[/:]/i, '').toLowerCase()}`])
      if (!fromFile.length) out.push(`✗ It has no "${row.text.trim()}" tag. Save the song's tags again in Music Manager.`)
      else {
        out.push(`✓ "${row.text.trim()}": ${fromFile.join(', ')}`)
        const { toNote, toFile } = songTagDiff(fm[row.name.trim()], fromFile, this.typeTags())
        out.push(toNote.length ? `A sync would offer to add to this note: ${toNote.join(', ')}` : 'This note already has all of them.')
        if (toFile.length) out.push(`In this note but not the file (offered for the file): ${toFile.join(', ')}`)
      }
    }
    if (notesRow) {
      const text = this.fileNotes({ fileTags: tags } as PlexItem, notesRow)
      const name = notesRow.name.trim()
      if (!text) out.push(`It has no "Obsidian Notes" (nothing to add to ${name}).`)
      else out.push(`✓ "Obsidian Notes": ${text.length > 80 ? `${text.slice(0, 80)}…` : text}`, withFileNotes(fm[name], text) === null ? `This note's ${name} already holds them.` : `A sync would add them to the end of this note's ${name}.`)
    }
    if ((this.settings.lockedProperties[file.path] ?? []).some(l => l.toLowerCase() === 'tags')) out.push('✗ You locked "tags" for this note ("never change"), so it\'s never offered. Undo under Settings → Remembered choices → Never changed.')
    // What a new note for this song would get from a sync, property by property.
    this.plex ??= plex
    const full = await this.fullItem({ ...item, fileTags: tags, ...lyricsOf(tags) ? { lyrics: lyricsOf(tags)! } : {} }, lib)
    const ctx = { kind: 'music' as MediaKind, link: this.linkFor(full), image: null, values: lib.values, genres: this.settings.allowedGenres, leaveOut: lib.leaveOutGenres }
    const fresh = buildFrontmatter(full, lib.properties, ctx)
    out.push('A new note for this song would get:')
    for (const [name, value] of Object.entries(fresh)) {
      const shown = describeValue(value)
      out.push(`${shown === null ? '✗' : '·'} ${name}: ${shown === null ? 'nothing' : shown.length > 80 ? `${shown.slice(0, 80)}…` : shown}`)
    }
    // Why a genre or the type tag might be missing.
    const genreRow = lib.properties.find(m => m.source === 'genres' && m.name.trim())
    if (genreRow && isBlank(fresh[genreRow.name.trim()])) {
      const plexGenres = [...(full.Genre ?? []), ...(full.album?.Genre ?? [])].map(g => g.tag)
      out.push(plexGenres.length
        ? `✗ Plex has the genres ${plexGenres.join(', ')}, but none is kept: "Genres to keep" (Settings → New notes) or ${lib.title}'s "Genres to leave out" leaves them all out.`
        : '✗ Plex has no genre for this song or its album.')
    }
    if (!lib.properties.some(m => m.source === 'typeTag' && m.name.trim()) && !row?.text?.trim()) out.push(`✗ ${lib.title} has no row for its type tag (${lib.values.tag || 'none set'}): add a "tags" row whose source is the type tag.`)
    return out
  }

  /** Each game's note, by the Steam link in it (or a tie), by `steam-<appid>`. */
  private gameNotes(): Map<string, TFile> {
    const games = Object.values(this.settings.libraries).filter(lib => lib.target === 'game')
    const linkNames = [...new Set(games.flatMap(lib => linkPropertyNames(lib.properties)))]
    const folders = games.map(lib => normalizePath(lib.folder))
    const notes = new Map<string, TFile>()
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!folders.some(f => file.path.startsWith(`${f}/`))) continue
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      for (const name of linkNames) {
        const key = ratingKeyFromLink(frontmatter[name])
        if (key && !notes.has(key)) notes.set(key, file)
      }
    }
    for (const [key, merged] of Object.entries(this.settings.merged)) {
      const file = this.app.vault.getAbstractFileByPath(merged.path)
      if (key.startsWith('steam-') && file instanceof TFile) notes.set(key, file)
    }
    return notes
  }

  /**
   * Games you moved into a Steam collection that finishes them (one the Steam library's "Status
   * from Steam collections" maps to completed or abandoned), for "Just finished": dated the day
   * the plugin first saw them there, within two weeks; games already there at the very first look
   * are offered for a month, and only when their note has no reaction yet. Desktop only (Steam's
   * collections are in its files on this computer); none on a phone.
   */
  /**
   * Each day you played a game in the last 14 days, to react to: the days Steam's playtime went up
   * (`settings.gameDays`, with how long) and the days your daily notes' Related links a game note.
   * A game finished that same day (`finished`) is asked about once: the finished one gets the time
   * played. Only a reaction dated that very day, or "Not this one", answers a day.
   */
  private gameDayItems(finished: Finished[]): Finished[] {
    const notes = this.gameNotes()
    const keyOf = new Map([...notes].map(([key, note]) => [note.path, key]))
    const folders = Object.values(this.settings.libraries).filter(lib => lib.target === 'game').map(lib => normalizePath(lib.folder))
    const fromDay = moment.unix(Math.floor(Date.now() / 1000) - 14 * 86400).format('YYYY-MM-DD')
    let linked: { key: string, day: string }[] = []
    try {
      linked = this.relatedDays()
        .filter(l => l.day >= fromDay && folders.some(f => l.path.startsWith(`${f}/`)))
        .map(l => ({ key: keyOf.get(l.path) ?? `game:${l.path}`, day: l.day }))
    } catch (err) {
      // Daily notes unreadable: Steam's days are still asked about.
      console.warn('Media Manager: reading daily notes for games played failed', err)
    }
    const dayOf = (seconds: number) => moment.unix(seconds).format('YYYY-MM-DD')
    // One game note and day is asked about once, even when it comes under two keys (Steam's game
    // and the one its note is found by, say a tie to another Steam entry for the same game).
    const byNoteDay = new Map<string, { note: TFile, day: string, keys: string[], minutes: number }>()
    for (const { key, day, minutes } of gameDaysToAsk(this.settings.gameDays, linked, fromDay)) {
      const fromPath = key.startsWith('game:') ? key.slice(5) : null
      const note = fromPath ? this.app.vault.getAbstractFileByPath(fromPath) : notes.get(key)
      if (!(note instanceof TFile) || key in this.settings.ignored || this.settings.unmatchedIgnored.includes(note.path)) continue
      const id = `${note.path}|${day}`
      const entry = byNoteDay.get(id) ?? { note, day, keys: [], minutes: 0 }
      // The key with Steam's time first, so answering it is remembered under that one.
      if (minutes > entry.minutes) entry.keys.unshift(key)
      else entry.keys.push(key)
      entry.minutes = Math.max(entry.minutes, minutes)
      byNoteDay.set(id, entry)
    }
    const out: Finished[] = []
    for (const { note, day, keys, minutes } of byNoteDay.values()) {
      const played = playedText(minutes)
      const same = finished.find(f => (keys.includes(f.key) || f.path === note.path) && dayOf(f.viewedAt) === day)
      if (same) {
        same.played = played
        continue
      }
      // Midday, so the day reads the same whatever the time zone's quirks.
      const at = Math.floor(new Date(`${day}T12:00:00`).getTime() / 1000)
      // Answered or set aside under any of its keys: done.
      if (keys.some(key => this.finishedDone(key, at, note, true))) continue
      out.push({ key: keys[0], title: note.basename, kind: 'game', viewedAt: at, path: note.path, played })
    }
    return out
  }

  private async finishedGames(): Promise<Finished[]> {
    const lib = this.settings.libraries[STEAM_LIBRARY] as LibrarySetting | undefined
    if (!lib || lib.target === 'skip' || !steamReady(this.settings)) return []
    const { apiKey, account, includeFreeGames } = this.settings.steam
    const steam = new SteamClient(apiKey.trim(), account.trim(), includeFreeGames)
    const collections = readSteamCollections(await steam.steamId(), this.settings.steam.folder ?? '')
    if (!collections) return []
    const finishing = new Set(['completed', 'abandoned', lib.values.watched.trim().toLowerCase()].filter(Boolean))
    const now: Record<string, string> = {}
    for (const [appid, names] of collections) {
      const status = collectionStatus(names, lib.values.collectionStatus, true)
      if (status && finishing.has(status.toLowerCase())) now[`steam-${appid}`] = status
    }
    const seconds = Math.floor(Date.now() / 1000)
    const seen = finishSeen(now, this.settings.gameFinishSeen, seconds)
    this.settings.gameFinishSeen = seen
    await this.saveSettings()
    const notes = this.gameNotes()
    const reactions = (this.settings.reactionsProperty || 'Reactions').toLowerCase()
    const candidates: Finished[] = []
    for (const [key, { status, at, existing }] of Object.entries(seen)) {
      const note = notes.get(key)
      if (!note || key in this.settings.ignored || this.settings.unmatchedIgnored.includes(note.path)) continue
      if (seconds - at > (existing ? 30 : 14) * 86400) continue
      if (existing) {
        // Already there at the first look: only if the note has no reaction at all.
        const fm = this.app.metadataCache.getFileCache(note)?.frontmatter ?? {}
        const prop = Object.keys(fm).find(k => k.toLowerCase() === reactions)
        if (prop && listOf(fm[prop]).length) continue
      }
      if (this.finishedDone(key, at, note)) continue
      candidates.push({ key, title: note.basename, kind: 'game', viewedAt: at, path: note.path, status })
    }
    if (candidates.length) {
      // How long you played each, when Steam says (one request).
      const owned = await steam.ownedGames().catch(() => [] as PlexItem[])
      for (const game of candidates) {
        const minutes = owned.find(g => g.ratingKey === game.key)?.playtimeMinutes
        if (minutes) game.playtime = minutes
      }
    }
    return candidates
  }

  /** Whether a Related entry already is that link (the same note, else the same name). */
  private relatedSame(path: string): (entry: string, link: string) => boolean {
    const fileOf = (link: string) => this.app.metadataCache.getFirstLinkpathDest(linkTarget(link), path)
    return (entry, link) => {
      const a = fileOf(entry)
      const b = fileOf(link)
      return a && b ? a.path === b.path : linkTarget(entry).toLowerCase() === linkTarget(link).toLowerCase()
    }
  }

  /**
   * The Related links waiting for your yes, oldest day first, leaving out (and forgetting) those
   * whose daily note is gone or already has them.
   */
  relatedOffers(): RelatedOffer[] {
    const related = this.settings.dailyRelated
    const keep = this.settings.relatedPending.filter(offer => {
      const file = this.app.vault.getAbstractFileByPath(offer.path)
      if (!related || !(file instanceof TFile) || relatedKey(offer.path, offer.link) in this.settings.relatedAnswered) return false
      const has: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.[related]
      return withRelated(has, [offer.link], this.relatedSame(offer.path)) !== null
    })
    this.settings.relatedPending = keep
    return [...keep].sort((a, b) => a.viewedAt - b.viewedAt || compareTitles(a.title, b.title))
  }

  /** Adds the links you said yes to to their daily notes' Related property; the rest aren't offered again. The notes changed. */
  async addRelated(yes: RelatedOffer[], no: RelatedOffer[]): Promise<string[]> {
    const related = this.settings.dailyRelated
    const changed: string[] = []
    const byPath = new Map<string, string[]>()
    for (const offer of yes) byPath.set(offer.path, [...byPath.get(offer.path) ?? [], offer.link])
    // A book you read also puts your reading activity ("📖 reading") at the end of that day's activities.
    const reading = this.settings.readingActivity.trim()
    const activities = this.settings.activitiesProperty.trim()
    const readOn = new Set(reading && activities ? yes.filter(o => o.kind === 'book').map(o => o.path) : [])
    const activityKey = (fm: Record<string, unknown>) => Object.keys(fm).find(k => k.toLowerCase() === activities.toLowerCase()) ?? activities
    for (const [path, links] of byPath) {
      const file = this.app.vault.getAbstractFileByPath(path)
      if (!related || !(file instanceof TFile)) continue
      const same = this.relatedSame(path)
      const cached = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      // Already there (added on another device, say): the note isn't touched.
      const addsLink = Boolean(withRelated(cached[related], links, same))
      const addsActivity = readOn.has(path) && Boolean(withActivity(cached[activityKey(cached)], reading))
      if (!addsLink && !addsActivity) continue
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        const next = withRelated(fm[related], links, same)
        if (next) fm[related] = next
        const key = activityKey(fm)
        const activity = readOn.has(path) ? withActivity(fm[key], reading) : null
        if (activity) fm[key] = activity
        if (next || activity) changed.push(path)
      })
    }
    const answered = new Set([...yes, ...no].map(o => relatedKey(o.path, o.link)))
    this.settings.relatedPending = this.settings.relatedPending.filter(o => !answered.has(relatedKey(o.path, o.link)))
    // Answered either way, never offered again (nor brought back by another device's older copy).
    const now = Date.now()
    for (const [key, at] of Object.entries(this.settings.relatedAnswered)) if (now - at > RELATED_ANSWERED_KEPT) delete this.settings.relatedAnswered[key]
    for (const key of answered) this.settings.relatedAnswered[key] = now
    this.settings.relatedDeclined = [...this.settings.relatedDeclined, ...no.map(o => relatedKey(o.path, o.link)).filter(k => !this.settings.relatedDeclined.includes(k))].slice(-1000)
    await this.saveSettings()
    return changed
  }

  async libraryItems(progress: ProgressFn): Promise<{
    withNotes: { item: PlexItem, path: string, kind: MediaKind }[]
    withoutNotes: { item: PlexItem, libraryKey: string, kind: MediaKind }[]
  }> {
    const { active, indexes, entries } = await this.prepare(progress, false, false)
    const withNotes: { item: PlexItem, path: string, kind: MediaKind }[] = []
    const withoutNotes: { item: PlexItem, libraryKey: string, kind: MediaKind }[] = []
    for (const { item, lib } of entries) {
      if (this.isIgnored(item)) continue
      const match = findNote(indexes[familyOf(lib)], item, this.naming(lib), lib.matchBy)
      if (match?.paths.length === 1) withNotes.push({ item, path: match.paths[0], kind: lib.target })
      else if (!match) withoutNotes.push({ item, kind: lib.target, libraryKey: active.find(([, l]) => l === lib)?.[0] ?? '' })
    }
    return { withNotes, withoutNotes }
  }

  async explain(query: string, progress: ProgressFn): Promise<string[][]> {
    const { indexes, entries } = await this.prepare(progress, true, false)
    const key = ratingKeyFromLink(query)
    if (key) {
      const found = entries.filter(e => e.item.ratingKey === key)
      if (found.length) return found.map(e => this.explainEntry(e, indexes, entries))
      return [await this.explainMissing(key)]
    }
    const wanted = normalizeTitle(query)
    if (!wanted) return [['Paste a Plex or Steam link, or type part of a title.']]
    const found = entries.filter(e => normalizeTitle(displayName(e.item)).includes(wanted))
    if (!found.length) {
      return [[`Nothing in the libraries being synced has a title containing "${query.trim()}". If it's in Plex, paste its link instead (in Plex Web, the address of its page): that also shows which library it's in.`]]
    }
    const reports = found.slice(0, 10).map(e => this.explainEntry(e, indexes, entries))
    if (found.length > 10) reports.push([`…and ${found.length - 10} more. Type more of the title to narrow it down.`])
    return reports
  }

  /**
   * Why each unmatched note with a link matches nothing: what its link points to, and why that
   * isn't synced (or that another note already has it).
   */
  private async explainUnmatched(result: SyncResult, entries: Entry[], progress: ProgressFn): Promise<void> {
    const names = [...new Set(Object.values(this.settings.libraries).flatMap(lib => linkPropertyNames(lib.properties)))]
    const listed = new Map(entries.flatMap(({ item }) => itemKeys(item).map((key): [string, PlexItem] => [key, item])))
    // Enough to explain a long list without a request per note on a huge one.
    for (const path of result.unmatched.slice(0, 200)) {
      const file = this.app.vault.getAbstractFileByPath(path)
      if (!(file instanceof TFile)) continue
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      const key = names.map(name => ratingKeyFromLink(frontmatter[name])).find((k): k is string => Boolean(k))
      if (!key) {
        result.unmatchedWhy[path] = 'It has no Plex or Steam link, and its file name matches no item\'s.'
        continue
      }
      const item = listed.get(key)
      if (item) {
        result.unmatchedWhy[path] = `Its link is to ${displayName(item)}, but another note is matched to that.`
        continue
      }
      if (key.startsWith('imdb-') || key.startsWith('ol-') || key.startsWith('gb-') || key.startsWith('hltb-')) continue
      progress(`Looking into ${file.basename}…`)
      try {
        result.unmatchedWhy[path] = (await this.explainMissing(key)).join(': ')
      } catch {
        // Just not explained.
      }
    }
  }

  /** Why an item a link points to isn't in any library being synced. */
  private async explainMissing(key: string): Promise<string[]> {
    if (key.startsWith('steam-')) {
      return [
        `Steam app ${key.slice(6)}`,
        'This game isn\'t in the games list Steam gives for your account. It may be a game you don\'t own, or a free game you haven\'t played (Steam leaves those out; a note linked to it counts it as yours), or the Steam library is set to Skip.',
      ]
    }
    if (!this.plex) return ['That\'s a Plex link, but Plex isn\'t set up in the plugin settings.']
    const item = await this.plex.item(key).catch(() => null)
    if (!item) return ['Plex has no item with that link. Check the address, or that it\'s on the server set up in the plugin.']
    const name = displayName(item)
    if (item.type === 'episode' || item.type === 'season') {
      return [name, `That's a link to ${item.type === 'episode' ? 'an episode' : 'a season'}. Notes are made for whole shows: paste the show's link instead.`]
    }
    if (item.type === 'album' || item.type === 'artist') {
      return [name, `That's a link to ${item.type === 'album' ? 'an album' : 'an artist'}. Music notes are made for each track.`]
    }
    const section = item.librarySectionID === undefined ? '' : String(item.librarySectionID)
    const lib = this.settings.libraries[section]
    const where = item.librarySectionTitle ?? lib?.title ?? 'a Plex library'
    if (!lib) return [name, `It's in "${where}", which isn't in the plugin's settings yet. Press "Load libraries" in the settings, then choose its type.`]
    if (lib.target === 'skip') return [name, `It's in "${lib.title}", which is set to Skip, so no notes are made for it. Choose a type for that library in the settings.`]
    return [name, `It's in "${lib.title}", but wasn't in what Plex listed for that library just now. If it was added very recently, Plex may still be processing it; try again in a few minutes.`]
  }

  /** What a sync does with one listed item, and why. */
  private explainEntry({ item, lib }: Entry, indexes: Record<Family, ExistingNotes>, entries: Entry[]): string[] {
    const name = displayName(item)
    const report = [`${name} (in ${lib.title})`]
    if (this.isIgnored(item)) {
      report.push('You chose "Skip every time" for it, so every sync passes over it. Un-ignore it under Settings → Skipped every time.')
      return report
    }
    const { lib: noteLib } = this.libraryFor(item, lib)
    const merged = this.settings.merged[item.ratingKey]
    if (merged) {
      report.push(`You chose "Use an existing note" for it: ${merged.path}. Syncs treat that as its note and never rename it. Undo this under Settings → Merged with existing notes.`)
      return report
    }
    const index = indexes[familyOf(lib)]
    const match = findNote(index, item, this.naming(lib), lib.matchBy)
    if (!match) {
      const path = this.freePath(normalizePath(noteLib.folder), renderFileName(this.naming(noteLib), item), 'md')
      report.push(`It has no note yet. The next sync will ${this.settings.askBeforeChanges ? 'offer to create' : 'create'} ${path}.`)
      return report
    }
    if (match.byRatingKey) {
      report.push(`It already has a note, which links to it: ${match.paths[0]}. A sync only changes that note if renaming, filling in or play counts call for it.`)
      return report
    }
    const notes = match.paths.join(', ')
    report.push(match.paths.length > 1
      ? `It counts as already having a note, because these notes' names match its title: ${notes}. So no new note is made for it.`
      : `It counts as already having a note, because this note's name matches its title: ${notes}. So no new note is made for it.`)
    const rivals = entries
      .filter(e => e.item !== item && familyOf(e.lib) === familyOf(lib))
      .filter(e => findNote(index, e.item, this.naming(e.lib), e.lib.matchBy)?.paths.some(p => match.paths.includes(p)))
      .map(e => displayName(e.item))
    if (rivals.length) {
      report.push(`${rivals.join(', ')} ${rivals.length > 1 ? 'match' : 'matches'} the same note, so the plugin can't tell whose note it is and leaves it alone (no renaming or filling in).`)
    }
    report.push(`If that note is for something else, rename it (adding the year, say) or give it a Link to the right item; this one then gets its own note on the next sync. Or set "Match existing notes by" for ${lib.title} to "Link or file name", so a bare title no longer counts.`)
    return report
  }

  /**
   * Adds one item found with "Add something new" to a library: asks first (as for a sync) and
   * makes the note, unless a note already matches it (then that note's path is returned).
   */
  async addNew(found: PlexItem, libKey: string, why?: string): Promise<{ created?: string, existing?: string }> {
    const chosen = this.settings.libraries[libKey] as LibrarySetting | undefined
    if (!chosen || chosen.target === 'skip') throw new Error('Choose a library to add it to')
    const lib = chosen as ActiveLibrary
    // A Plex item (made from the recommendations page) needs the server, for its link and poster,
    // and its full details, which listings leave some of out.
    if (fromPlex(found) && !this.plex && plexReady(this.settings)) {
      this.plex = new PlexClient(this.settings.serverUrl, this.settings.token)
      this.machineId = await this.plex.machineIdentifier()
    }
    const item = found.type === 'game' ? await this.gameDetails(found, lib)
      : fromPlex(found) && this.plex ? { ...found, ...await this.plex.item(found.ratingKey) ?? {} } : found
    const family = familyOf(lib)
    const libs = Object.values(this.settings.libraries)
      .filter((l): l is ActiveLibrary => l.target !== 'skip')
      .filter(l => familyOf(l) === family)
    const index = this.indexExistingNotes(libs)
    this.addMerged(index, family)
    const match = findNote(index, item, this.naming(lib), lib.matchBy)
    if (match) return { existing: match.paths[0] }

    const result: SyncResult = { created: [], renamed: [], filled: [], playCounts: [], skipped: 0, failed: [], declined: 0, stopped: this.stopping, ignored: 0, newlyIgnored: [], merged: [], links: [], corrected: [], sentRatings: [], sentToFiles: [], keptLinks: 0, unmatched: [], checked: [], unmatchedWhy: {} }
    this.running = result
    const kind = lib.target
    const preview = this.previewNote(item, lib, kind)
    // The reason typed in "Add something new", shown in the library's own (empty) Why row; it's written after.
    const whyName = (this.settings.whyProperty || 'Why').trim().toLowerCase()
    const lines = why?.trim()
      ? preview.lines.map(l => l.label.trim().toLowerCase() === whyName && !l.value ? { ...l, value: why.trim() } : l)
      : preview.lines
    const approval = await this.ask({ action: 'create', path: preview.path, lines, position: 1, total: 1 }, result, item, lib)
    if (!approval) {
      await this.finish(result)
      return {}
    }
    if (approval.mergeWith) {
      await this.mergeInto(item, lib, kind, approval.mergeWith, index, result, 1, 1)
      await this.finish(result)
      return { existing: approval.mergeWith }
    }
    const { excluded, edits } = approval
    const left = new Set([...excluded].filter(k => k.startsWith('prop:')).map(k => k.slice(5)))
    const overrides: Record<string, unknown> = {}
    for (const [key, edited] of Object.entries(edits)) {
      if (key.startsWith('prop:')) overrides[key.slice(5)] = parseEdit(edited, editKind(preview.values[key.slice(5)]))
    }
    const fileName = typeof edits.file === 'string' ? sanitizeFileName(edits.file, this.settings.fileNameReplacements) || undefined : undefined
    const created = await this.createNote(item, lib, kind, left, overrides, fileName)
    await this.finish(result)
    return { created }
  }

  private isIgnored(item: PlexItem): boolean {
    return item.ratingKey in this.settings.ignored
  }

  /** Whether a Plex rating was seen (or sent), or a note's rating reviewed, since the last save. */
  private ratingsChanged = false

  /**
   * How a note's emoji rating is read: in the star scale once reviewed (or made by the plugin since
   * the star scale came in), else in the scale it was written in before (music in plain stars).
   */
  private noteScale(noteKey: string, lib: LibrarySetting): RatingScale {
    return this.settings.allRatingsInStars || this.settings.ratingsReviewed[noteKey] ? 'stars' : lib.target === 'music' ? 'plain' : 'emoji'
  }

  private reviewRating(noteKey: string): void {
    if (this.settings.ratingsReviewed[noteKey]) return
    this.settings.ratingsReviewed[noteKey] = true
    this.ratingsChanged = true
  }

  /**
   * A note's emoji ratings, not yet reviewed in the star scale, written in it: the same rating
   * (read in its old scale) as 💣, ⭐⭐ to ⭐⭐⭐⭐ or 🩷, to offer. A note already written that way is
   * marked reviewed without asking.
   */
  private planRescale(file: TFile, item: PlexItem, lib: LibrarySetting): Rescale | null {
    const names = lib.properties.filter(m => m.source === 'userRatingEmoji' && m.name.trim()).map(m => m.name.trim())
    return this.planRescaleOf(file, item.ratingKey, names, this.noteScale(item.ratingKey, lib))
  }

  /** As `planRescale`, for these properties of a note (by its key), written in `old` until reviewed. */
  private planRescaleOf(file: TFile, noteKey: string, names: string[], old: RatingScale): Rescale | null {
    if (this.settings.allRatingsInStars || this.settings.ratingsReviewed[noteKey] || !names.length) return null
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const to: Record<string, string> = {}
    for (const name of names) {
      const current: unknown = from[name]
      const level = noteStars(current, old)
      const written = level ? starEmoji(level, 'stars') : undefined
      if (written && written !== String(current).trim()) to[name] = written
    }
    const changed = Object.keys(to)
    if (!changed.length) {
      this.reviewRating(noteKey)
      return null
    }
    return { names: changed, from, to }
  }

  /**
   * The rating to send to Plex: as typed on its own line (💣 to 🩷, or 1–5 stars), else as the
   * note's rating line was left (a converted rating you edited), else the one offered.
   */
  private plexRatingToSend(offered: number, rescale: Rescale | null, excluded: Set<string>, edits: Record<string, string | string[]>): number {
    const typed = edits.plexRating
    if (typeof typed === 'string') {
      const stars = noteStars(typed, 'stars') ?? Number(/\d+/.exec(typed)?.[0])
      return stars >= 1 ? Math.min(5, stars) : offered
    }
    for (const name of rescale?.names ?? []) {
      if (excluded.has(`rescale:${name}`)) continue
      const edited = edits[`rescale:${name}`]
      const level = noteStars(typeof edited === 'string' ? edited : rescale!.to[name], 'stars')
      if (level) return level
    }
    return offered
  }

  /** The approval pop-up's lines for a rescale. */
  private rescaleLines(rescale: Rescale | null): ApprovalLine[] {
    return (rescale?.names ?? []).map(name => ({ key: `rescale:${name}`, label: name, current: describeValue(rescale!.from[name]), value: rescale!.to[name], edit: 'text' as const, unticked: !this.settings.tickDifferences }))
  }

  /** Writes the rescaled ratings that were left ticked (as edited), and marks the note reviewed either way. */
  private async applyRescale(file: TFile, noteKey: string, rescale: Rescale | null, excluded: Set<string>, edits: Record<string, string | string[]>): Promise<boolean> {
    if (!rescale) return false
    this.reviewRating(noteKey)
    const names = rescale.names.filter(name => !excluded.has(`rescale:${name}`))
    if (!names.length) return false
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      for (const name of names) {
        const edited = edits[`rescale:${name}`]
        fm[name] = typeof edited === 'string' ? edited.trim() : rescale.to[name]
      }
    })
    return true
  }

  private seeRating(ratingKey: string, stars: number): void {
    if (this.settings.ratingsSeen[ratingKey] === stars) return
    this.settings.ratingsSeen[ratingKey] = stars
    this.ratingsChanged = true
  }

  /**
   * An item's rating properties, the note's rating (stars, from the first that has one), Plex's and
   * which way a difference goes (`ratingDirection`). Null for items not from Plex, or libraries
   * without a rating property.
   */
  private ratingPlan(file: TFile, item: PlexItem, lib: LibrarySetting): { names: string[], note: number | null, plex: number, direction: 'toNote' | 'toPlex' | null } | null {
    if (!fromPlex(item)) return null
    const names = lib.properties.filter(m => RATING_SOURCES.includes(m.source) && m.name.trim()).map(m => m.name.trim())
    if (!names.length) return null
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const scale = this.noteScale(item.ratingKey, lib)
    const note = names.map(name => noteStars(from[name], scale)).find(value => value !== null) ?? null
    const plex = userStars(item) ?? 0
    return { names, note, plex, direction: ratingDirection(note, plex, this.settings.ratingsSeen[item.ratingKey]) }
  }

  private isMerged(item: PlexItem): boolean {
    return item.ratingKey in this.settings.merged
  }

  /** Ties items chosen with "Use an existing note" to their notes, wherever those notes are. */
  private addMerged(index: ExistingNotes, family: Family): void {
    for (const [key, merged] of Object.entries(this.settings.merged)) {
      const lib = this.settings.libraries[merged.libraryKey]
      if (lib && lib.target !== 'skip' && familyOf(lib as ActiveLibrary) !== family) continue
      if (!(this.app.vault.getAbstractFileByPath(merged.path) instanceof TFile)) continue
      addToIndex(index, merged.path, '', [key])
    }
  }

  /**
   * "Use an existing note": ties the item to that note from now on (it's matched to it and never
   * renamed), then offers to fill in the properties the note is missing or has empty, never
   * replacing anything already there.
   */
  private async mergeInto(item: PlexItem, lib: ActiveLibrary, kind: MediaKind, path: string, index: ExistingNotes,
    result: SyncResult, position: number, total: number): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path)
    if (!(file instanceof TFile)) {
      result.failed.push({ title: item.title, error: `couldn't find ${path}` })
      return
    }
    const libraryKey = Object.entries(this.settings.libraries).find(([, l]) => l === lib)?.[0] ?? ''
    this.settings.merged[item.ratingKey] = { name: displayName(item), library: lib.title, libraryKey, path, since: Date.now() }
    addToIndex(index, path, '', [item.ratingKey])
    result.merged.push(path)

    const everything: ActiveLibrary = { ...lib, properties: lib.properties.map(m => ({ ...m, fill: true })) }
    let fill = await this.planFill(file, item, everything, kind)
    // Its rating, if written in an older scale, is offered in the star scale too.
    const rescale = this.planRescale(file, item, lib)
    if (!fill && !rescale) return
    const now = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const lines: ApprovalLine[] = (fill?.additions ?? []).map(([name, value]) => {
      const choices = name === fill!.coverProperty ? fill!.item.coverChoices : undefined
      return { key: `add:${name}`, label: name, current: describeValue(now[name]), ...editable(value), choices }
    })
    if (fill?.imageProperty) {
      lines.push({ key: `add:${fill.imageProperty}`, label: fill.imageProperty, current: describeValue(now[fill.imageProperty]), value: POSTER_PREVIEW })
    }
    lines.push(...this.rescaleLines(rescale))
    const approval = await this.ask({ action: 'change', path, lines, position, total }, result, item, lib)
    if (!approval) return
    const { excluded, edits } = approval
    await this.applyRescale(file, item.ratingKey, rescale, excluded, edits)
    if (!fill) return
    fill = {
      ...fill,
      additions: fill.additions
        .filter(([name]) => !excluded.has(`add:${name}`))
        .map(([name, value]): [string, unknown] => {
          const edited = edits[`add:${name}`]
          return [name, edited === undefined ? value : parseEdit(edited, editKind(value))]
        })
        .filter(([, value]) => !isBlank(value)),
      imageProperty: fill.imageProperty && !excluded.has(`add:${fill.imageProperty}`) ? fill.imageProperty : null,
    }
    try {
      if (await this.applyFill(file, fill, everything)) result.filled.push(path)
    } catch (err) {
      result.failed.push({ title: item.title, error: `filling in failed: ${errorText(err)}` })
    }
  }

  /** Saves newly ignored and merged items, links and values kept, and ratings seen, before handing back the result. */
  private async finish(result: SyncResult): Promise<SyncResult> {
    if (result.newlyIgnored.length || result.merged.length || result.keptLinks || this.ratingsChanged) await this.saveSettings()
    this.ratingsChanged = false
    return result
  }

  /**
   * Movies and shows are fetched again for their full metadata (the listing can leave out genres).
   * Tracks keep their listing plus their album, fetched once per album, and the track itself only
   * when its moods are wanted (the listing leaves them out).
   */
  private async fullItem(listed: PlexItem, lib?: LibrarySetting): Promise<PlexItem> {
    if (listed.type === 'game') return this.gameDetails(listed, lib)
    const plex = this.plex
    if (!plex) return listed
    if (listed.type !== 'track') return (await plex.item(listed.ratingKey).catch(() => null)) ?? listed
    const albumKey = listed.parentRatingKey
    if (!albumKey) return listed
    let album = this.albums.get(albumKey)
    if (!album) {
      album = plex.item(albumKey).catch(() => null)
      this.albums.set(albumKey, album)
    }
    // A library listing leaves out a track's own moods, so the track is fetched when they're wanted;
    // one without moods of its own still gets its album's.
    const wantsMoods = lib && usesSource(lib.properties, 'moods')
    const own = wantsMoods ? await plex.item(listed.ratingKey).catch(() => null) : null
    return { ...listed, ...own?.Mood?.length ? { Mood: own.Mood } : {}, album: (await album) ?? undefined }
  }

  /**
   * A game's store details, plus (when its library wants them) HowLongToBeat's times and, when
   * asking first, other covers to pick from. Lookups that fail leave those parts out.
   */
  private async gameDetails(listed: PlexItem, lib?: LibrarySetting): Promise<PlexItem> {
    // Store details need no key, so games found by searching get them without Steam set up.
    const steam = this.steam ?? new SteamClient('', '', false)
    const item = listed.steamAppId ? await steam.details(listed) : { ...listed }
    const properties = lib?.properties ?? []
    const wantsCover = usesSource(properties, 'poster') && this.settings.askBeforeChanges
    // A game's length (Duration) is HowLongToBeat's main story too.
    const wantsHltb = properties.some(m => (HLTB_SOURCES.includes(m.source) || LENGTH_SOURCES.includes(m.source)) && m.name.trim())
    if ((wantsHltb || wantsCover) && !item.hltb) {
      try {
        this.hltb ??= new HltbClient()
        item.hltb = (await this.hltb.times(item.title, item.year)) ?? undefined
      } catch (err) {
        console.warn(`Media Manager: HowLongToBeat lookup for ${item.title} failed`, err)
      }
    }
    if (wantsCover) {
      const choices: CoverChoice[] = []
      if (item.portrait) choices.push({ url: item.portrait, thumb: item.portrait, label: 'Steam' })
      if (item.hltb?.image) choices.push({ url: item.hltb.image, thumb: item.hltb.image, label: 'HowLongToBeat' })
      const gridKey = (this.settings.steam.gridKey ?? '').trim()
      if (gridKey && item.steamAppId) {
        try {
          choices.push(...await steamGridCovers(gridKey, item.steamAppId))
        } catch (err) {
          console.warn(`Media Manager: SteamGridDB covers for ${item.title} failed`, err)
        }
      }
      item.coverChoices = choices
      // With no Steam portrait, HowLongToBeat's cover is the next best thing.
      item.portrait ??= item.hltb?.image
    }
    return item
  }

  /**
   * Where an existing note would be renamed to (its library's file name format, in its current
   * folder), or null when its name is already right. Throws when the new name is taken.
   */
  private renameTarget(file: TFile, item: PlexItem, lib: LibrarySetting): string | null {
    const baseName = renderFileName(this.naming(lib), item)
    if (isNamedAs(file.basename, baseName)) return null
    return this.renameTargetFor(file, baseName)
  }

  /** The path for renaming a note to this name in its folder. Throws when the name is taken. */
  private renameTargetFor(file: TFile, baseName: string): string | null {
    if (!baseName || baseName === file.basename) return null
    const parent = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : ''
    const to = normalizePath(parent ? `${parent}/${baseName}.${file.extension}` : `${baseName}.${file.extension}`)
    const taken = this.app.vault.getAbstractFileByPath(to)
    // A case-only change finds the note itself, which is fine to rename.
    if (taken && taken !== file) throw new Error(`${to} already exists`)
    return to
  }

  /**
   * The properties marked "fill in on existing notes" that are missing or empty in this note, with
   * the values Plex has for them. Null when there's nothing to add.
   */
  private async planFill(file: TFile, listed: PlexItem, lib: ActiveLibrary, kind: MediaKind): Promise<FillPlan | null> {
    const current = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const wanted = lib.properties.filter(m => m.fill && m.name.trim() && isBlank(current[m.name.trim()]))
    if (!wanted.length) return null

    // The link needs nothing more; everything else may need the item's full metadata.
    const needsMore = wanted.some(m => m.source !== 'plexLink' && m.source !== 'text' && m.source !== 'typeTag')
    const item = needsMore ? await this.fullItem(listed, lib) : listed
    // A cover from Steam, IMDb or the like is a link, filled in like any value; a Plex poster is
    // downloaded once approved.
    const game = !fromPlex(item)
    const values = buildFrontmatter(item, wanted.filter(m => game || m.source !== 'poster'), {
      kind,
      link: this.linkFor(item),
      image: game ? item.portrait ?? null : null,
      values: lib.values,
      genres: this.settings.allowedGenres,
      leaveOut: lib.leaveOutGenres,
    })
    const additions = Object.entries(values).filter(([, value]) => !isBlank(value))
    const poster = game ? undefined : wanted.find(m => m.source === 'poster')
    const imageProperty = poster && hasImage(item) ? poster.name.trim() : null
    if (!additions.length && !imageProperty) return null
    const coverProperty = game ? wanted.find(m => m.source === 'poster')?.name.trim() : undefined
    return { item, additions, imageProperty, coverProperty }
  }

  /** Adds the planned properties, downloading the poster if one is wanted. Never replaces a value. */
  private async applyFill(file: TFile, plan: FillPlan, lib: ActiveLibrary): Promise<boolean> {
    const additions = [...plan.additions]
    if (plan.imageProperty) {
      const image = await this.imageFor(plan.item, normalizePath(lib.folder), renderFileName(this.naming(lib), plan.item))
      if (image) additions.push([plan.imageProperty, image])
    }
    if (!additions.length) return false
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      for (const [name, value] of additions) {
        if (isBlank(fm[name])) fm[name] = value
      }
    })
    return true
  }

  /**
   * The status a game's Steam collections give it (`collectionStatus`), for each status property
   * whose value differs (any case) and wasn't kept: offered even when it's a step back.
   */
  private planCollectionStatus(file: TFile, item: PlexItem, lib: ActiveLibrary, skip: Set<string>): { names: string[], from: Record<string, unknown>, to: Record<string, unknown> } | null {
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const to: Record<string, unknown> = {}
    for (const m of lib.properties) {
      const name = m.name.trim()
      if (!STATUS_SOURCES.includes(m.source) || !name || skip.has(name)) continue
      const current: unknown = from[name]
      // A game you've started is never set back to an "until started" status (say, planned).
      const status = collectionStatus(item.steamCollections, lib.values.collectionStatus, gameStarted(item, lib.values, current))
      if (!status) continue
      if (typeof current === 'string' && current.trim().toLowerCase() === status.toLowerCase()) continue
      if (this.isKept(`${item.ratingKey}|${name}`, current, status)) continue
      to[name] = status
    }
    const names = Object.keys(to)
    return names.length ? { names, from, to } : null
  }

  /**
   * The note's properties with these sources (play counts, playtime, ratings) that differ from the
   * current values: the one case where a value already in a note is replaced. Nothing is cleared
   * when Plex has no value.
   */
  private planUpdates(file: TFile, item: PlexItem, lib: ActiveLibrary, sources: FieldSource[], skip: Set<string> = new Set()): { names: string[], from: Record<string, unknown>, to: Record<string, unknown> } | null {
    // A song's tags from its music file count too, whenever the file was read (never in the background).
    const songTags = (m: PropertyMapping) => (isSongTagsRow(m) || isSongNotesRow(m)) && Boolean(item.fileTags)
    const mappings = lib.properties.filter(m => (sources.includes(m.source) || songTags(m)) && m.name.trim() && !skip.has(m.name.trim()))
    if (!mappings.length) return null
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const to: Record<string, unknown> = {}
    const ctx = { kind: lib.target, link: '', image: null, values: lib.values }
    for (const m of mappings) {
      const name = m.name.trim()
      if (songTags(m) && isSongNotesRow(m)) {
        // The music file's notes are added to the end of the note's Notes, unless it already holds them.
        const next = withFileNotes(to[name] ?? from[name], this.fileNotes(item, m))
        if (next !== null) to[name] = next
        continue
      }
      if (songTags(m)) {
        // Tags in the music file that the note lacks are added; none are ever taken away.
        const { toNote } = songTagDiff(from[name], this.fileSongTags(item, m), this.typeTags())
        if (toNote.length) to[name] = unionTags(to[name] ?? from[name], toNote)
        continue
      }
      const value = sourceValue(m.source, item, ctx, m.text)
      if (value === undefined || from[name] === value || (Array.isArray(value) && sameValue(from[name], value))) continue
      // Lyrics only count as changed when a word, a capital or a line break is different.
      if (m.source === 'lyricsFile' && sameLyrics(from[name], value)) continue
      // A status only ever moves forward, and one of your own is left alone.
      if (STATUS_SOURCES.includes(m.source) && !statusMovesForward(from[name], value, lib.values)) continue
      // A playtime never goes down: one longer in the note than Steam's stays.
      if (m.source === 'playtime' && playtimeShrinks(from[name], value)) continue
      // Nor does a song's play count (it may be Last.fm's, which counts plays elsewhere too).
      if (m.source === 'viewCount' && lib.target === 'music' && playtimeShrinks(from[name], value)) continue
      to[name] = value
    }
    const names = Object.keys(to)
    return names.length ? { names, from, to } : null
  }

  /**
   * Properties checked against the source (`CHECKED_SOURCES`: durations in minutes) whose value
   * in the note is a different number, to offer the source's. Values you chose to keep before are
   * left alone. `sameLength` names those that are the same length in another form (hours, text).
   */
  private planChecks(file: TFile, item: PlexItem, lib: ActiveLibrary): Checks | null {
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const ctx = { kind: lib.target, link: '', image: null, values: lib.values }
    const to: Record<string, number> = {}
    const sameLength = new Set<string>()
    for (const m of lib.properties) {
      const name = m.name.trim()
      const current: unknown = from[name]
      if (!CHECKED_SOURCES.includes(m.source) || !name || isBlank(current)) continue
      const value = sourceValue(m.source, item, ctx, m.text)
      if (typeof value !== 'number') continue
      if (current === value || (typeof current === 'string' && current.trim() === String(value))) continue
      if (this.isKept(`${item.ratingKey}|${name}`, current, value)) continue
      to[name] = value
      if (sameLengthOtherForm(current, value)) sameLength.add(name)
    }
    const names = Object.keys(to)
    return names.length ? { names, from, to, sameLength } : null
  }

  /**
   * The notes whose release date is only a year (or the 1st of January that a year alone becomes),
   * in every library's folder, the Books library's included, with the date properties to check.
   */
  vagueDateNotes(): { paths: Set<string>, properties: string[] } {
    const paths = new Set<string>()
    const properties = new Set<string>()
    const files = this.app.vault.getMarkdownFiles()
    for (const lib of Object.values(this.settings.libraries)) {
      if (lib.target === 'skip') continue
      const names = lib.properties.filter(m => m.source === 'releaseDate' && m.name.trim()).map(m => m.name.trim())
      if (!names.length) continue
      const folder = normalizePath(lib.folder)
      for (const file of files) {
        if (!file.path.startsWith(`${folder}/`)) continue
        const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
        const vague = names.filter(name => vagueDate(from[name]))
        if (!vague.length) continue
        paths.add(file.path)
        vague.forEach(name => properties.add(name))
      }
    }
    return { paths, properties: [...properties] }
  }

  /**
   * The notes in this family's folders that no item matched (nor "Use an existing note" tied),
   * apart from those you chose to always ignore.
   */
  private listUnmatched(family: Family, active: [string, ActiveLibrary][], matched: string[], result: SyncResult): void {
    // A folder a library left out of this run also uses isn't looked through: its notes may be that library's.
    const elsewhere = new Set(Object.entries(this.settings.libraries)
      .filter(([key, lib]) => lib.target !== 'skip' && this.onlyLibraries && !this.onlyLibraries.has(key))
      .map(([, lib]) => normalizePath(lib.folder)))
    const folders = [...new Set(active.filter(([, lib]) => familyOf(lib) === family).map(([, lib]) => normalizePath(lib.folder)))]
      .filter(folder => !elsewhere.has(folder))
    const taken = new Set([...matched, ...Object.values(this.settings.merged).map(m => m.path)])
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!folders.some(folder => file.path.startsWith(`${folder}/`)) || taken.has(file.path)) continue
      if (this.settings.unmatchedIgnored.includes(file.path)) continue
      result.unmatched.push(file.path)
    }
  }

  /**
   * "Check existing notes against sources" for one note: the chosen properties whose value differs
   * from the source's (`checkValue` says what's offered and whether it starts ticked), with the
   * item's full details fetched. Values you chose to keep before are left alone, and so is a link
   * that points to this item in any form.
   */
  private async planFullCheck(file: TFile, item: PlexItem, lib: ActiveLibrary, kind: MediaKind, chosen: Set<string>): Promise<Checks | null> {
    const mappings = lib.properties.filter(m => chosen.has(m.name.trim()) && !UNCHECKED_SOURCES.includes(m.source))
    if (!mappings.length) return null
    // A game's HowLongToBeat lookup (and cover choices) only when a property needs them.
    const needsLib = mappings.some(m => HLTB_SOURCES.includes(m.source) || LENGTH_SOURCES.includes(m.source) || m.source === 'poster')
    const full = await this.fullItem(item, needsLib ? lib : undefined)
    return this.compareNote(file, full, lib, kind, mappings, item.ratingKey)
  }

  /** The differences between a note and an item's details, for the chosen properties. */
  private compareNote(file: TFile, item: PlexItem, lib: LibrarySetting, kind: MediaKind, mappings: LibrarySetting['properties'], noteKey: string): Checks | null {
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const ctx = { kind, link: this.linkFor(item), image: fromPlex(item) ? null : item.portrait ?? null, values: lib.values, genres: this.settings.allowedGenres, leaveOut: lib.leaveOutGenres }
    const keys = itemKeys(item)
    const to: Record<string, unknown> = {}
    const ticked = new Set<string>()
    const yours = new Set<string>()
    for (const m of mappings) {
      const name = m.name.trim()
      const current: unknown = from[name]
      // A song's older link (to the track, which Plex has no page for) is replaced, ticked.
      const oldSongLink = m.source === 'plexLink' && item.type === 'track' && typeof current === 'string' && !/[?&]track=/.test(current) && keys.includes(ratingKeyFromLink(current) ?? '') && current !== this.linkFor(item)
      if (m.source === 'plexLink' && !oldSongLink) {
        const pointsAt = ratingKeyFromLink(current)
        if (pointsAt && keys.includes(pointsAt)) continue
      }
      // An image you linked yourself ("[[…]]" or "![[…]]", a file in the vault) is never offered for replacing.
      if (IMAGE_SOURCES.includes(m.source) && isOwnImage(current)) continue
      const kept = (offer: unknown) => this.isKept(`${noteKey}|${name}`, current, offer)
      if (m.source === 'poster' && fromPlex(item)) {
        // A Plex poster is downloaded, so it's only offered where the note has none.
        if (isBlank(current) && hasImage(item) && !kept(POSTER_PREVIEW)) {
          to[name] = POSTER_PREVIEW
          ticked.add(name)
        }
        continue
      }
      if (STATUS_SOURCES.includes(m.source)) {
        // Open Library knows nothing of your reading; elsewhere, only a step forward starts ticked.
        if (item.type === 'book') continue
        const byCollection = collectionStatus(item.steamCollections, lib.values.collectionStatus, gameStarted(item, lib.values, current))
        // A collection's "until started" status (say, planned) isn't offered for a game you've started.
        const value = byCollection ?? (collectionStatus(item.steamCollections, lib.values.collectionStatus) ? undefined : sourceValue(m.source, item, ctx, m.text))
        if (isBlank(value) || sameValue(current, value) || kept(value)) continue
        to[name] = value
        if (statusMovesForward(current, value, lib.values) || byCollection) ticked.add(name)
        else yours.add(name)
        continue
      }
      if (isSongNotesRow(m)) {
        // The music file's notes, added to the end of the note's (never replacing them), ticked.
        if (!item.fileTags) continue
        const next = withFileNotes(to[name] ?? current, this.fileNotes(item, m))
        if (next === null || kept(next)) continue
        to[name] = next
        ticked.add(name)
        continue
      }
      if (isSongTagsRow(m)) {
        // The music file's tags the note lacks are added, ticked; the note's own are never taken away.
        if (!item.fileTags) continue
        const { toNote } = songTagDiff(current, this.fileSongTags(item, m), this.typeTags())
        if (!toNote.length || kept(toNote.join(', '))) continue
        to[name] = unionTags(to[name] ?? current, toNote)
        ticked.add(name)
        continue
      }
      // A source with no value (HowLongToBeat not answering, a book record without a page count)
      // says nothing about the note's, so it's never offered as empty: that went back and forth.
      const sourced = sourceValue(m.source, item, ctx, m.text)
      const offer = checkValue(m.source, current, sourced, this.settings.allowedGenres, kind, lib.leaveOutGenres)
      if (!offer || kept(offer.to)) continue
      // Two rows for one list property (the type tag and the music file's tags) add up.
      to[name] = Array.isArray(to[name]) && Array.isArray(offer.to) ? unionTags(to[name], offer.to) : offer.to
      // A rating of yours is replaced with Plex's only if you tick it (or send yours to Plex instead).
      if (RATING_SOURCES.includes(m.source) && !isBlank(current)) yours.add(name)
      if (offer.ticked || (m.source === 'plexLink' && (isSearchLink(current) || oldSongLink))) ticked.add(name)
    }
    const names = Object.keys(to)
    return names.length ? { names, from, to, sameLength: ticked, yours } : null
  }

  /**
   * "Check existing notes against sources" for the Books library, which no sync lists: each note
   * is compared with its Open Library work. A note without an Open Library link is looked up by
   * title and author; the pop-up says which book was found. Leaving its link unticked means it's
   * the wrong book: that note isn't looked up again. Books that can't be found count as unmatched.
   */
  /**
   * A book as its note's new name should show it: the title as the note's name has it (so its
   * capitals are kept), the note's author (else the book's) and the book's year (else the name's).
   */
  private bookForName(file: TFile, book: PlexItem, authorProp?: string): PlexItem {
    const yearInName = /[([](\d{4})[)\]]\s*$/.exec(file.basename)?.[1]
    const name = file.basename.replace(/\s*[([]\d{4}[)\]]\s*$/, '').trim() || file.basename
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const own = listOf(authorProp ? from[authorProp] : undefined).map(a => a.replace(/^\[\[(?:[^\]|]*\|)?([^\]]*)\]\]$/, '$1')).filter(Boolean)
    const authors = own.length ? own : book.authors
    // "Dune by Frank Herbert" is Dune; "Stand by Me", by someone else, is the whole name.
    const byName = /^(.+?)\s+by\s+(.+)$/i.exec(name)
    const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    const title = byName && (!authors?.length || authors.some(a => plain(a).includes(plain(byName[2])) || plain(byName[2]).includes(plain(a)))) ? byName[1] : name
    return { ...book, title, authors, year: book.year ?? (yearInName ? Number(yearInName) : undefined) }
  }

  /**
   * A book as its note says it is, for naming it without looking it up: the name's title (and
   * author, in "Title by Author"), the note's author, and the year in its name or its date.
   */
  private ownBook(file: TFile, lib: LibrarySetting): PlexItem {
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const name = file.basename.replace(/\s*[([]\d{4}[)\]]\s*$/, '').trim() || file.basename
    const byName = /^(.+?)\s+by\s+(.+)$/i.exec(name)
    const dateProp = lib.properties.find(m => (m.source === 'releaseDate' || m.source === 'year') && m.name.trim() && from[m.name.trim()] !== undefined)?.name.trim()
    const dateYear = dateProp ? /\b(\d{4})\b/.exec(String(from[dateProp] as string | number))?.[1] : undefined
    return { ratingKey: `book:${file.path}`, type: 'book', title: byName ? byName[1] : name, authors: byName ? [byName[2].trim()] : undefined, year: dateYear ? Number(dateYear) : undefined }
  }

  /** `lookUp` false: only renames, from what each note says (`ownBook`), in every sync. */
  private async checkBooks(chosen: Set<string>, result: SyncResult, progress: ProgressFn, only?: Set<string>, lookUp = true): Promise<void> {
    const lib = this.settings.libraries[BOOKS_LIBRARY] as LibrarySetting | undefined
    if (!lib || lib.target !== 'book') return
    if (lookUp && this.onlyLibraries && !this.onlyLibraries.has(BOOKS_LIBRARY)) return
    const mappings = lib.properties.filter(m => chosen.has(m.name.trim()) && !UNCHECKED_SOURCES.includes(m.source))
    // Book ratings are converted to the star scale too: the Books library's rating property, or the
    // name the other libraries give theirs (book notes may have one the plugin doesn't fill in).
    const ratingNames = [...new Set(Object.values(this.settings.libraries).flatMap(l => l.properties)
      .filter(m => m.source === 'userRatingEmoji' && m.name.trim()).map(m => m.name.trim()))]
      .filter(name => chosen.has(name))
    // "File name": renamed to the library's format ("Title by Author (Year)"), the title as the note has it.
    const renaming = chosen.has(FILE_NAME)
    if (!mappings.length && !ratingNames.length && !renaming) return
    // Google Books (which has a daily allowance) is only asked for summaries and exact dates when they're checked.
    const googleInfo = mappings.some(m => m.source === 'summary' || m.source === 'releaseDate')
    const linkProp = lib.properties.find(m => m.source === 'plexLink' && m.name.trim())?.name.trim()
    const authorProp = lib.properties.find(m => m.source === 'authors' && m.name.trim())?.name.trim()
    const folder = normalizePath(lib.folder)
    const files = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(`${folder}/`) && (!only || only.has(f.path)))
    // Every book is looked up first, then asked about grouped by which properties change (as in
    // a sync), so a run of the same kind of change can be approved together.
    type Decide = (position: number, total: number, group: string, groupKey: string, groupLeft: number) => Promise<void>
    const pending: { labels: string[], name: string, decide: Decide }[] = []
    const queue = (path: string, lines: ApprovalLine[], decide: Decide): void => {
      const locked = this.settings.lockedProperties[path] ?? []
      const labels = [...new Set(lines.map(line => line.label).filter(label => !locked.includes(label)))].sort()
      if (labels.length) pending.push({ labels, name: path.split('/').pop()!.replace(/\.md$/, ''), decide })
    }
    // A note's book, from its Open Library or Google Books link, else by its title and author.
    const linkOf = (file: TFile) => {
      const link: unknown = linkProp ? this.app.metadataCache.getFileCache(file)?.frontmatter?.[linkProp] : undefined
      const linked = ratingKeyFromLink(link)
      // Books Open Library doesn't have are linked to Google Books instead.
      return { link, work: linked?.startsWith('ol-') ? linked.slice(3) : null, volume: linked?.startsWith('gb-') ? linked.slice(3) : null }
    }
    const googleKey = this.settings.googleBooksKey ?? ''
    const lookFor = async (file: TFile): Promise<PlexItem | null> => {
      const { work, volume } = linkOf(file)
      const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      const authors = listOf(authorProp ? from[authorProp] : undefined).map(a => a.replace(/^\[\[(?:[^\]|]*\|)?([^\]]*)\]\]$/, '$1'))
      // A name like "Dune by Frank Herbert" is searched for as "Dune", by Frank Herbert, whether or
      // not the note has an author; failing that (say, "Stand by Me"), as the whole name.
      // A year in brackets at the end ("In the Valley of the Sun (2017)") isn't part of the title.
      const name = file.basename.replace(/\s*[([]\d{4}[)\]]\s*$/, '').trim() || file.basename
      const byName = /^(.+?)\s+by\s+(.+)$/i.exec(name)
      const title = byName ? byName[1] : name
      // A note linked to Google Books is looked for on Open Library first, unless its Open Library match was turned down.
      const lookByName = !volume || !(`book:${file.path}` in this.settings.keptLinks)
      const book = await lookUpBook({ work, volume, title: lookByName ? title : undefined, author: authors[0] ?? byName?.[2], googleInfo }, googleKey)
      if (!book && byName && !work && !volume) return lookUpBook({ title: name, author: authors[0], googleInfo }, googleKey)
      return book
    }
    // The books are looked up a few at a time, ahead of the loop below (the questions only come once
    // every book has been looked up), rather than one after another.
    const ahead = new Map<string, Promise<{ book: PlexItem | null } | { error: unknown }>>()
    if (mappings.length) {
      const slot = limited(3)
      for (const file of files) {
        const { work, volume } = linkOf(file)
        const noteKey = `book:${file.path}`
        if (noteKey in this.settings.ignored || (!work && !volume && noteKey in this.settings.keptLinks)) continue
        ahead.set(file.path, slot(() => result.stopped ? Promise.resolve({ book: null }) : lookFor(file).then(book => ({ book }), (error: unknown) => ({ error }))))
      }
    }
    let looked = 0
    for (const file of files) {
      looked++
      if (result.stopped) break
      const noteKey = `book:${file.path}`
      if (noteKey in this.settings.ignored) continue
      const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      const rescale = this.planRescaleOf(file, noteKey, ratingNames, 'emoji')
      const asItem: PlexItem = { ratingKey: noteKey, type: 'book', title: file.basename }
      // A book nothing can be found for still gets its rating converted.
      const rescaleOnly = (): void => {
        if (!rescale) return
        const lines = this.rescaleLines(rescale)
        queue(file.path, lines, async (position, total, group, groupKey, groupLeft) => {
          const approval = await this.ask({ action: 'change', path: file.path, lines, position, total, group, groupKey, groupLeft }, result, asItem, lib)
          if (!approval) return
          if (await this.applyRescale(file, noteKey, rescale, approval.excluded, approval.edits)) result.corrected.push(file.path)
          else result.declined++
        })
      }
      const { link, work, volume } = linkOf(file)
      if (lookUp && !work && !volume && noteKey in this.settings.keptLinks) {
        if (!this.settings.unmatchedIgnored.includes(file.path)) result.unmatched.push(file.path)
        rescaleOnly()
        continue
      }
      if (!mappings.length && !renaming) {
        rescaleOnly()
        continue
      }
      let book: PlexItem | null = null
      // Nothing found (or nothing looked up): the note can still be renamed from what it says.
      let own = !lookUp
      if (lookUp) {
        try {
          progress(`Checking books: ${looked} of ${files.length} (${file.basename})…`)
          const got = await (ahead.get(file.path) ?? lookFor(file).then(found => ({ book: found })))
          if ('error' in got) throw got.error
          book = got.book
        } catch (err) {
          result.failed.push({ title: file.basename, error: `checking failed: ${errorText(err)}` })
          rescaleOnly()
          continue
        }
        if (!book) {
          if (!this.settings.unmatchedIgnored.includes(file.path)) result.unmatched.push(file.path)
          if (!renaming) {
            rescaleOnly()
            continue
          }
          own = true
        }
      }
      if (own) book = this.ownBook(file, lib)
      if (!book) continue
      if (!own) result.checked.push(file.path)
      // Found by searching: no link, or a Google Books link whose book Open Library has.
      const searched = !own && ((!work && !volume) || Boolean(volume && book.ratingKey.startsWith('ol-')))
      const checks = own ? null : this.compareNote(file, book, lib, 'book', mappings.filter(m => !rescale?.names.includes(m.name.trim())), noteKey)
      const lines: ApprovalLine[] = this.rescaleLines(rescale)
      for (const name of checks?.names ?? []) {
        const offer = checks!.to[name]
        const shown = typeof offer === 'number' ? { value: String(offer), edit: 'number' as const } : editable(offer)
        lines.push({ key: `fix:${name}`, label: name, current: describeValue(checks!.from[name]), ...shown, unticked: Boolean(checks!.yours?.has(name)) || (!this.settings.tickDifferences && !checks!.sameLength.has(name)) })
      }
      // A book found by searching also offers its link, whether or not the Link property is checked.
      const newLink = searched && linkProp && book.webLink && !checks?.names.includes(linkProp) ? book.webLink : null
      if (newLink && linkProp) {
        lines.push({ key: `fix:${linkProp}`, label: linkProp, current: describeValue(link), value: newLink, edit: 'text', unticked: !this.settings.tickDifferences && !isBlank(link) })
      }
      let renameTo: string | null = null
      // Named from what the note says only when it says who wrote it or when (else it would lose them).
      const named = this.bookForName(file, book, authorProp)
      if (renaming && (!own || named.authors?.length || named.year)) {
        try {
          renameTo = this.renameTarget(file, named, lib)
        } catch (err) {
          result.failed.push({ title: file.basename, error: `rename failed: ${errorText(err)}` })
        }
        if (renameTo) lines.unshift({ key: 'rename', label: FILE_NAME, current: file.basename, value: renameTo.split('/').pop()!.replace(/\.md$/, ''), edit: 'text' })
      }
      if (!lines.length) continue

      const found = book
      const note = searched && (checks || newLink)
        ? `Found on Open Library: ${found.title}${found.authors?.length ? ` by ${found.authors.join(', ')}` : ''}${found.year ? `, ${found.year}` : ''}. Make sure it's the same book; if it isn't, press Skip.`
        : undefined
      queue(file.path, lines, async (position, total, group, groupKey, groupLeft) => {
        const approval = await this.ask({ action: 'change', path: file.path, lines, note, position, total, group, groupKey, groupLeft }, result, asItem, lib)
        if (!approval) return
        const { excluded, edits } = approval
        const rescaled = await this.applyRescale(file, noteKey, rescale, excluded, edits)
        const offered = new Map<string, unknown>([...(checks?.names ?? []).map((n): [string, unknown] => [n, checks!.to[n]]), ...(newLink && linkProp ? [[linkProp, newLink] as [string, unknown]] : [])])
        const apply = [...offered.keys()].filter(name => !excluded.has(`fix:${name}`))
        for (const name of [...offered.keys()].filter(n => excluded.has(`fix:${n}`))) {
          if (searched && name === linkProp) {
            // Not this book's link: don't look this note up again.
            this.settings.keptLinks[noteKey] = typeof link === 'string' ? link : ''
          } else {
            this.keep(`${noteKey}|${name}`, from[name], offered.get(name))
          }
          result.keptLinks++
        }
        let moveTo = excluded.has('rename') ? null : renameTo
        if (moveTo && typeof edits.rename === 'string') {
          try {
            moveTo = this.renameTargetFor(file, sanitizeFileName(edits.rename, this.settings.fileNameReplacements))
          } catch (err) {
            result.failed.push({ title: file.basename, error: `rename failed: ${errorText(err)}` })
            moveTo = null
          }
        }
        if (!apply.length && !moveTo) {
          if (rescaled) result.corrected.push(file.path)
          else result.declined++
          return
        }
        const before = file.path
        try {
          if (apply.length) {
            await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
              for (const name of apply) {
                const edited = edits[`fix:${name}`]
                const value = offered.get(name)
                fm[name] = edited === undefined ? value : parseEdit(edited, editKind(value))
              }
            })
            result.corrected.push(before)
            if (linkProp && apply.includes(linkProp) && searched) result.links.push(before)
          }
          if (moveTo) {
            await this.app.fileManager.renameFile(file, moveTo)
            result.renamed.push({ from: before, to: moveTo })
          }
        } catch (err) {
          result.failed.push({ title: file.basename, error: errorText(err) })
        }
      })
    }

    const groupOf = (p: typeof pending[number]) => p.labels.join(', ')
    pending.sort((a, b) => a.labels.length - b.labels.length || groupOf(a).localeCompare(groupOf(b)) || compareTitles(a.name, b.name))
    let position = 0
    for (const p of pending) {
      position++
      if (result.stopped) break
      const same = pending.filter(q => groupOf(q) === groupOf(p))
      const place = same.indexOf(p) + 1
      progress(`Your choices: ${position} of ${pending.length} (${lib.title})…`)
      await p.decide(position, pending.length, `${lib.title} · ${groupOf(p)} (${place} of ${same.length})`, `${BOOKS_LIBRARY}|${groupOf(p)}`, same.length - place)
    }
  }


  /**
   * Link properties that hold a link to somewhere other than this item (say, a game's HowLongToBeat
   * page instead of its Steam Store page), to offer the item's own link instead. A link to this item
   * in any form (its Plex page or IMDb page for a movie) counts as right, and so does one you chose
   * to keep before.
   */
  private planLinks(file: TFile, item: PlexItem, lib: ActiveLibrary): { names: string[], from: Record<string, unknown>, to: Record<string, string>, placeholders: Set<string> } | null {
    const from = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const keys = itemKeys(item)
    const link = this.linkFor(item)
    const to: Record<string, string> = {}
    const placeholders = new Set<string>()
    for (const m of lib.properties) {
      const name = m.name.trim()
      const current: unknown = from[name]
      if (m.source !== 'plexLink' || !name || isBlank(current) || current === link) continue
      const pointsAt = ratingKeyFromLink(current)
      if (pointsAt && keys.includes(pointsAt)) continue
      if (this.settings.keptLinks[item.ratingKey] === String(current)) continue
      to[name] = link
      if (isSearchLink(current)) placeholders.add(name)
    }
    const names = Object.keys(to)
    return names.length ? { names, from, to, placeholders } : null
  }

  /** Where the item's Link points: its Plex page, a game's Steam Store page, or its IMDb (or the like) page. */
  private linkFor(item: PlexItem): string {
    if (item.type === 'game' && item.steamAppId) return steamStoreUrl(item.steamAppId)
    if (!fromPlex(item) && item.webLink) return item.webLink
    return plexWebLink(this.machineId, item.ratingKey, item.type === 'track' ? item.parentRatingKey : undefined)
  }

  /** The path and properties a new note would get, for the approval pop-up. */
  private previewNote(item: PlexItem, lib: ActiveLibrary, kind: MediaKind): { path: string, lines: ApprovalLine[], values: Record<string, unknown> } {
    const folder = normalizePath(lib.folder)
    const path = this.freePath(folder, renderFileName(this.naming(lib), item), 'md')
    const fileName = path.split('/').pop()!.replace(/\.md$/, '')
    const frontmatter = buildFrontmatter(item, lib.properties, {
      kind,
      link: this.linkFor(item),
      image: !fromPlex(item) ? item.portrait ?? null : hasImage(item) ? POSTER_PREVIEW : null,
      values: lib.values,
      genres: this.settings.allowedGenres,
      leaveOut: lib.leaveOutGenres,
    })
    const lines: ApprovalLine[] = [{ key: 'file', label: 'File name', value: fileName, edit: 'text', required: true }]
    for (const [name, value] of Object.entries(frontmatter)) {
      const poster = value === POSTER_PREVIEW
      const cover = !fromPlex(item) && lib.properties.some(m => m.source === 'poster' && m.name.trim() === name)
      lines.push(poster
        ? { key: `prop:${name}`, label: name, value: describeValue(value) }
        : { key: `prop:${name}`, label: name, ...editable(value), choices: cover ? item.coverChoices : undefined })
    }
    return { path, lines, values: frontmatter }
  }

  /** Rating keys (from the Plex link property) and file names of every note in these libraries' folders. */
  private indexExistingNotes(libs: LibrarySetting[]): ExistingNotes {
    const index: ExistingNotes = emptyIndex()
    if (!libs.length) return index
    const folders = [...new Set(libs.map(lib => normalizePath(lib.folder)))]
    const linkProps = [...new Set(Object.values(this.settings.libraries).flatMap(lib => linkPropertyNames(lib.properties)))]
    const musicFolders = libs.filter(lib => lib.target === 'music').map(lib => ({ folder: normalizePath(lib.folder), format: lib.fileNameFormat }))
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!folders.some(folder => file.path.startsWith(`${folder}/`))) continue
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter
      const ratingKeys = linkProps
        .map(prop => ratingKeyFromLink(frontmatter?.[prop]))
        .filter((key): key is string => key !== null)
      addToIndex(index, file.path, file.basename, ratingKeys)
      // A song note named with several artists is also found under the first one alone.
      for (const { folder, format } of musicFolders) {
        if (!file.path.startsWith(`${folder}/`)) continue
        for (const name of songNameVariants(file.basename, format)) addToIndex(index, file.path, name)
      }
    }
    return index
  }

  /**
   * Creates the note. Properties named in `leaveEmpty` (unticked when approving) are added empty,
   * `overrides` replace values (edited when approving), and `fileName` replaces the file name.
   */
  private async createNote(
    item: PlexItem, lib: ActiveLibrary, kind: MediaKind,
    leaveEmpty = new Set<string>(), overrides: Record<string, unknown> = {}, fileName?: string,
  ): Promise<string> {
    const folder = normalizePath(lib.folder)
    await this.ensureFolder(folder)
    const baseName = fileName ?? renderFileName(this.naming(lib), item)
    const path = this.freePath(folder, baseName, 'md')

    const { properties, values } = lib
    const posterWanted = properties.some(m => m.source === 'poster' && m.name.trim() && !leaveEmpty.has(m.name.trim()))
    const image = posterWanted ? await this.imageFor(item, folder, baseName) : null
    const frontmatter = buildFrontmatter(item, properties, {
      kind,
      link: this.linkFor(item),
      image,
      values,
      genres: this.settings.allowedGenres,
      leaveOut: lib.leaveOutGenres,
    })
    for (const [name, value] of Object.entries(overrides)) {
      if (name in frontmatter) frontmatter[name] = value
    }
    for (const name of leaveEmpty) {
      if (name in frontmatter) frontmatter[name] = Array.isArray(frontmatter[name]) ? [] : null
    }

    const file = await this.app.vault.create(path, '')
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      Object.assign(fm, frontmatter)
    })
    // Its rating, if any, is written in the star scale.
    if (properties.some(m => m.source === 'userRatingEmoji')) this.reviewRating(item.ratingKey)
    return path
  }

  /**
   * The item's poster (for a track, its album's cover, shared by the album's tracks), saved and
   * linked. A game's portrait cover is linked where Steam keeps it.
   */
  private async imageFor(item: PlexItem, folder: string, baseName: string): Promise<string | null> {
    if (!fromPlex(item)) return item.portrait ?? null
    const plex = this.plex
    if (!plex) return null
    const track = item.type === 'track'
    const thumb = track ? item.parentThumb ?? item.thumb : item.thumb
    if (!thumb) return null
    const imageName = track && item.grandparentTitle && item.parentTitle
      ? sanitizeFileName(`${item.grandparentTitle} - ${item.parentTitle}`, this.settings.fileNameReplacements)
      : baseName
    return this.savePoster(plex, thumb, folder, imageName || baseName)
  }

  /** Saves the poster in the library folder's images subfolder and returns a link to it. */
  private async savePoster(plex: PlexClient, thumb: string, libraryFolder: string, baseName: string): Promise<string | null> {
    const folder = normalizePath(`${libraryFolder}/${this.settings.imagesSubfolder}`)
    for (const ext of ['jpg', 'png', 'webp']) {
      const existing = this.app.vault.getAbstractFileByPath(`${folder}/${baseName}.${ext}`)
      if (existing instanceof TFile) return `[[${existing.path}]]`
    }
    const image = await plex.poster(thumb)
    if (!image) return null
    await this.ensureFolder(folder)
    const path = this.freePath(folder, baseName, image.extension)
    await this.app.vault.createBinary(path, image.data)
    return `[[${path}]]`
  }

  private freePath(folder: string, baseName: string, ext: string): string {
    let path = normalizePath(`${folder}/${baseName}.${ext}`)
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) {
      path = normalizePath(`${folder}/${baseName} ${n}.${ext}`)
    }
    return path
  }

  private async ensureFolder(folder: string): Promise<void> {
    const parts = folder.split('/').filter(Boolean)
    let current = ''
    for (const part of parts) {
      current = current ? `${current}/${part}` : part
      const existing = this.app.vault.getAbstractFileByPath(current)
      if (existing instanceof TFolder) continue
      if (existing) throw new Error(`${current} is a file, not a folder`)
      await this.app.vault.createFolder(current)
    }
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
}

/** An offer as remembered with a kept value: text as it is, anything else as JSON. */
function offerText(offer: unknown): string {
  return typeof offer === 'string' ? offer : JSON.stringify(offer) ?? ''
}

/** A kept value remembered with the offer turned down (null: an older entry, the kept value alone). */
function keptEntry(entry: string): { kept: string, offered: string } | null {
  if (!entry.startsWith('{"kept":')) return null
  try {
    const parsed = JSON.parse(entry) as { kept?: unknown, offered?: unknown }
    return typeof parsed.kept === 'string' && typeof parsed.offered === 'string' ? { kept: parsed.kept, offered: parsed.offered } : null
  } catch {
    return null
  }
}

/** When a note was last changed (ms; 0 when unknown, as for the tests' notes). */
function mtimeOf(file: TFile): number {
  return (file.stat as TFile['stat'] | undefined)?.mtime ?? 0
}

/** How long answered Related offers are remembered (they're only ever offered for the last week). */
const RELATED_ANSWERED_KEPT = 60 * 86400 * 1000

/** How long to wait for Plex to answer the first request before saying it can't be reached (ms). */
export const PLEX_CONNECT_WAIT = 20000

export { withTimeout }
