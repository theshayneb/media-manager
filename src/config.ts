// Settings shape, defaults and migration. No Obsidian imports, so it can be unit tested.
import { DEFAULT_COLLECTION_RULES } from './collections'
import { DEFAULT_FEELINGS, DEFAULT_REACTION_TAGS, DEFAULT_REACTION_THEMES, type FinishSeen } from './reactions'
import { relatedKey } from './daily-episodes'
import { isSongNotesRow } from './song-tags'
import { EXERCISE_KINDS, START_FILTER, type ExerciseFilter, type ExerciseLogged } from './exercise'
import type { PickFilter } from './randomizer'
import type { SyncStamps } from './settings-merge'
import { defaultLibraryTarget, type LibraryTarget, type MatchBy, type MediaKind } from './notes'
import {
  DEFAULT_TAGS,
  defaultProperties,
  defaultValues,
  FIELD_SOURCES,
  oldGameProperties,
  type PropertyMapping,
  type PropertyValues,
} from './properties'

/** One Plex library and how its notes are made. */
/** A show or movie watched, offered for its day's daily note's Related property. */
export interface RelatedOffer {
  /** The daily note. */
  path: string
  /** The link to add, "[[Lost (2004)]]". */
  link: string
  title: string
  kind: 'show' | 'movie' | 'game' | 'book'
  /** When it was (first) watched that day (for a book, when the sitting started), seconds since 1970. */
  viewedAt: number
}

export interface LibrarySetting {
  title: string
  /** Plex's library type: movie, show or artist (music). */
  type: string
  target: LibraryTarget
  folder: string
  fileNameFormat: string
  /** How existing notes are recognised besides their Plex link. */
  matchBy: MatchBy
  /** Frontmatter properties written to new notes, in order. */
  properties: PropertyMapping[]
  values: PropertyValues
  /** Genres never written for this library, even when they're in "Genres to keep"; [] when cleared, absent when never set. */
  leaveOutGenres?: string[]
}

/** An item tied by hand ("Use an existing note") to a note that was already there. */
export interface MergedItem {
  /** How it's listed in settings, e.g. "Heat (1995)". */
  name: string
  library: string
  /** The settings key of its library, for matching it within the right kind of notes. */
  libraryKey: string
  /** The note's path; kept up to date when the note is renamed or moved. */
  path: string
  since: number
}

/** A Plex item "Skip every time" was chosen for. */
export interface IgnoredItem {
  /** How it's listed in settings, e.g. "Heat (1995)" or "Radiohead - Airbag". */
  name: string
  library: string
  /** When it was ignored (ms since 1970). */
  since: number
}

/** The Steam account games are read from. */
export interface SteamSettings {
  /** A Steam Web API key, from steamcommunity.com/dev/apikey. */
  apiKey: string
  /** A 17-digit Steam ID, a profile address, or a custom URL name. */
  account: string
  /** Also list free-to-play games that have been played. */
  includeFreeGames: boolean
  /** Optional SteamGridDB API key, for more covers to choose from in the approval pop-up. */
  gridKey: string
  /** Where Steam is installed on this computer, for reading your collections; empty tries the usual places. */
  folder?: string
}

/** The library key Steam games are listed under, next to the Plex libraries. */
export const STEAM_LIBRARY = 'steam'

/** Books, added with "Add something new" (there's no book source to sync from). */
export const BOOKS_LIBRARY = 'books'

export interface PlexNotesSettings {
  serverUrl: string
  token: string
  steam: SteamSettings
  /** OMDb API key, for finding movies and shows with "Add something new". */
  omdbKey: string
  /** Optional Google Books API key, for book summaries (it works without one, within a daily limit). */
  googleBooksKey: string
  /** Episodes watched in Plex are written into that day's daily note. */
  dailyEpisodes: boolean
  /** The daily note line they go under (its text, without quote markers). */
  dailyAnchor: string
  /** The quote markers each episode line starts with, before "- ▶️". */
  dailyQuote: string
  /** The daily note property every movie and show watched that day is linked in (empty: none). */
  dailyRelated: string
  /** Books read on this device (their note's Progress going up while open in the book reader) offered for Related too. */
  relatedBooks: boolean
  /** Added to the end of a daily note's activities property when you add a book you read to its Related ('' for none). */
  readingActivity: string
  /** The daily note's list property that takes `readingActivity`. */
  activitiesProperty: string
  /** Shows whose episodes watched between these times aren't counted anywhere (someone else's bedtime viewing). */
  bedtimeShows: string[]
  bedtimeFrom: string
  bedtimeTo: string
  /** Reactions: the feelings and your own tags offered, and the properties they go in. */
  feelings: string[]
  reactionThemes: string[]
  reactionTags: string[]
  reactionsProperty: string
  feelingsProperty: string
  themesProperty: string
  /** Point out (in a notice) movies and shows you finished, to react to. */
  reactionInbox: boolean
  /** "Just finished" also lists each day you watched a show's episodes, not only shows you've finished (since 0.0.199). */
  reactToEpisodes: boolean
  /** Finishings answered or set aside (`finishedKey` → when), not asked about again. */
  reactionsDone: Record<string, number>
  /** Notes "Worth a review" was told not to show again ("Not this one"). */
  reviewSkipped: string[]
  /** "Back again" entries marked "Not a rewatch" (the summary's `id`: item and day), not shown again. */
  notRewatches: string[]
  /** The dashboard's Randomizer: the kind last shown, and each kind's choices. */
  randomizer: { kind: string, filters: Record<string, PickFilter> }
  /** Where the exercise videos' notes are (yoga, workouts, meditation). */
  exerciseFolder: string
  /** An exercise video finished in Plex is logged on its day by itself: its Dates, and the daily note's activities and minutes. */
  logExercise: boolean
  /** The daily check-in shows what was logged, to undo or rate. */
  checkInExercise: boolean
  /** The daily note's property the minutes are added to. */
  minutesProperty: string
  /** Plex's history is looked through for exercise from here (seconds since 1970); 0 means from today. */
  exerciseSince: number
  /** What was logged, by day and note (`loggedKey`), and what each added, so nothing is added twice. */
  exerciseLogged: Record<string, ExerciseLogged>
  /** Yoga picks swapped in a daily note, by day and row → the video's note (kept a few days). */
  yogaSwaps: Record<string, string>
  /** The Randomizer's choices for exercise videos. */
  exerciseFilter: ExerciseFilter
  /** The property "Add something new" puts your reason for wanting it in. */
  whyProperty: string
  /** Daily notes' folder and file name format (moment.js); empty uses Obsidian's Daily notes settings. */
  dailyFolder: string
  dailyFormat: string
  /** Watch history is read from here (seconds since 1970); 0 means from today. */
  dailyEpisodesSince: number
  /** Shows and movies watched, waiting for your yes before going in their daily note's Related property. */
  relatedPending: RelatedOffer[]
  /** Each Steam game's total playtime (minutes) when last looked at, by `steam-<appid>`, to tell which were played since; null before the first look. */
  gamePlaytimes: Record<string, number> | null
  /** Games in a Steam collection that finishes them (completed, abandoned), by `steam-<appid>`, and since when (`finishSeen`); null before the first look. */
  gameFinishSeen: Record<string, FinishSeen> | null
  /** Days you played a Steam game, `steam-<appid>|YYYY-MM-DD` → minutes played that day, for "Just finished" (kept 30 days). */
  gameDays: Record<string, number>
  /** Related links you said no to (`relatedKey`: daily note path and link target), not offered again. */
  relatedDeclined: string[]
  /** Related offers you answered, yes or no (`relatedKey` → when), never offered again (kept 60 days). */
  relatedAnswered: Record<string, number>
  /** When each setting and remembered entry was last changed or removed, for merging copies from other devices (`settings-merge.ts`). */
  syncStamps: SyncStamps
  /** Suggested songs you opened on Spotify (their ids), not suggested again. */
  listenedTo: string[]
  /** Your ListenBrainz username: the songs it recommends for you, on the dashboard. */
  listenbrainzUser: string
  /** Make the "Revisit" playlist in Plex again every week. */
  revisitWeekly: boolean
  /** When the "Revisit" playlist was last made (ms since 1970). */
  lastRevisit: number
  /** The property movie and show notes name their Plex collections in. */
  collectionsProperty: string
  /** Automatic Plex collections, "Name: tag" a line: every movie or show note with the tag. */
  collectionRules: string
  /** Collection changes you turned down after a sync (`planSignature`), not offered again while the same. */
  collectionsDeclined: string[]
  /** When the automatic collections were last sent to Plex (ms since 1970). */
  lastAutoCollections: number
  /** Subfolder of each library's folder that downloaded posters go in. */
  imagesSubfolder: string
  /** What each character that can't be in a file name becomes; missing or '' drops it. */
  fileNameReplacements: Record<string, string>
  /** Rename matching existing notes to their library's file name format. */
  renameExistingNotes: boolean
  /** Show what will happen and ask before creating or changing each note. */
  askBeforeChanges: boolean
  /** Plex items every sync passes over, keyed by rating key. */
  ignored: Record<string, IgnoredItem>
  /** Items tied to existing notes, by rating key: matched to that note, and never renamed. */
  merged: Record<string, MergedItem>
  /** The properties "Check existing notes against sources" compares, as last chosen (null: not chosen yet). */
  checkProperties: string[] | null
  /** The properties "Check notes against sources" compares in each library (settings key), as last chosen; a library not in it starts from `checkProperties`. */
  checkByLibrary: Record<string, string[]>
  /** The libraries (settings keys) "Check notes against sources" checks, as last chosen (null: not chosen yet, all). */
  checkLibraries: string[] | null
  /** The libraries (settings keys) "Sync with Plex and Steam" syncs, as last chosen (null: not chosen yet, all). */
  syncLibraries: string[] | null
  /**
   * The properties a sync also compares with their sources, by library (settings key); none is a
   * quick sync. Since 0.0.194, when "Check notes against sources" became part of the sync.
   */
  syncCompare: Record<string, string[]>
  /** The only genres written to notes, in every library; empty keeps them all. */
  allowedGenres: string[]
  /** Links you chose to keep when a sync offered a different one, by rating key: not offered again while unchanged. */
  keptLinks: Record<string, string>
  /** Properties never to change in a note, by note path (kept current on renames): "Never for this note" in a pop-up. */
  lockedProperties: Record<string, string[]>
  /** Songs' Plex playlist names last seen in their notes' Playlist property, by note path (see song-playlists.ts). */
  playlistsSeen: Record<string, string[]>
  /** Playlists you took a song out of by taking the name out of its Playlist property, by note path: out for good. */
  playlistsLeftOut: Record<string, string[]>
  /** Durations you chose to keep when a sync offered the source's, by "rating key|property": not offered again while unchanged. */
  keptValues: Record<string, string>
  /** Notes that match nothing but are fine as they are ("Always ignore"): not pointed out again. */
  unmatchedIgnored: string[]
  /** Recommendations you said "Not interested" to (`note:<path>` or `item:<rating key>`): not suggested again. */
  notInterested: string[]
  /** Start every offered change to a value already in a note ticked (off: only clear-cut fixes are). */
  tickDifferences: boolean
  /** One-time changes to saved settings already made, so they aren't made again (and can be undone by hand). */
  migrations: string[]
  /** Refresh "Play count" properties in existing notes on every sync (they're overwritten). */
  updatePlayCounts: boolean
  /** Also replace "Your rating" properties in existing notes on every sync (and in background updates). */
  updateRatings: boolean
  /** Also move "Watched or played status" properties forward (never back, never from your own statuses) on every sync. */
  updateStatus: boolean
  /** Offer to send a rating changed in a note to Plex (in the approval pop-up, so only with asking on). */
  sendRatings: boolean
  /** The rating (stars, 0 for none) a note and Plex last agreed on, by rating key: which side changed since. */
  ratingsSeen: Record<string, number>
  /** Notes (by rating key) whose rating has been reviewed in the star scale (💣 ⭐⭐ ⭐⭐⭐ ⭐⭐⭐⭐ 🩷), so it's read that way. */
  ratingsReviewed: Record<string, true>
  /**
   * Every note's rating is already in the star scale (the owner's, since 0.0.189): nothing is read in
   * an old scale or offered for converting. Off, notes not in `ratingsReviewed` are as before.
   */
  allRatingsInStars: boolean
  /** Also refresh play counts in the background every this many hours; 0 is off. */
  playCountHours: number
  /** When play counts were last refreshed in the background (ms since 1970). */
  lastPlayCountUpdate: number
  /**
   * The daily check-in (24-hour, "19:00"): background updates ask nothing, and every question
   * (changes to approve, Related links, what you finished) waits for it. Empty: each update asks.
   */
  checkInAt: string
  /** The daily check-in ends with Better Calendars' Swarm review, where that plugin is enabled. */
  checkInSwarm: boolean
  /** The daily check-in ends with Better Calendars' evening journal check-in, where that plugin has it. */
  checkInJournal: boolean
  /** The day (YYYY-MM-DD) the check-in was last held. */
  lastCheckIn: string
  /** Keyed by Plex library section key, plus "steam" for Steam games. */
  libraries: Record<string, LibrarySetting>
}

export const DEFAULT_FOLDERS: Record<MediaKind, string> = {
  movie: 'Media/Movies',
  tv: 'Media/TV Shows',
  documentary: 'Media/Documentaries',
  music: 'Media/Music',
  game: 'Media/Video Games',
  book: 'Media/Books',
}

export const DEFAULT_FILE_NAMES: Record<MediaKind, string> = {
  movie: '{{title}} ({{year}})',
  tv: '{{title}} ({{year}})',
  documentary: '{{title}} ({{year}})',
  music: '{{artist}} - {{title}}',
  game: '{{title}} ({{year}})',
  book: '{{title}} by {{author}} ({{year}})',
}

/** Track titles like "Intro" are too common to match on their own, so music only matches its full file name. */
export const DEFAULT_MATCH_BY: Record<MediaKind, MatchBy> = {
  movie: 'loose',
  tv: 'loose',
  documentary: 'loose',
  music: 'format',
  game: 'loose',
  book: 'loose',
}

/** The genres kept to start with: the owner's own list. */
export const DEFAULT_GENRES = ['Action', 'Adventure', 'Biography', 'Collecting', 'Comedy', 'Crime', 'Documentary', 'Dystopian', 'Fantasy', 'Fiction', 'Fitness', 'History', 'Horror', 'Memoir', 'Musical', 'Mystery', 'Puzzle', 'Rhythm', 'Romance', 'Sci-Fi', 'Science', 'Self-Help', 'Simulation', 'Strategy', 'Thriller', 'Trivia', 'Western']
export function defaultSettings(): PlexNotesSettings {
  return {
    serverUrl: '',
    token: '',
    steam: { apiKey: '', account: '', includeFreeGames: true, gridKey: '', folder: '' },
    omdbKey: '',
    googleBooksKey: '',
    listenbrainzUser: '',
    listenedTo: [],
    revisitWeekly: true,
    lastRevisit: 0,
    collectionsProperty: 'Playlist',
    collectionRules: DEFAULT_COLLECTION_RULES,
    lastAutoCollections: 0,
    collectionsDeclined: [],
    dailyEpisodes: false,
    dailyAnchor: '[!writing] Journaling',
    dailyQuote: '> >',
    dailyRelated: 'Related',
    relatedBooks: true,
    readingActivity: '📖 reading',
    activitiesProperty: 'Activities',
    bedtimeShows: ['Dilbert', 'Mission Hill', 'Futurama'],
    bedtimeFrom: '22:00',
    bedtimeTo: '07:00',
    feelings: [...DEFAULT_FEELINGS],
    reactionThemes: [...DEFAULT_REACTION_THEMES],
    reactionTags: [...DEFAULT_REACTION_TAGS],
    reactionsProperty: 'Reactions',
    feelingsProperty: 'Feelings',
    themesProperty: 'Themes',
    reactionInbox: true,
    reactToEpisodes: true,
    reactionsDone: {},
    reviewSkipped: [],
    notRewatches: [],
    randomizer: { kind: 'movie', filters: {} },
    exerciseFolder: 'Exercise Videos',
    logExercise: true,
    checkInExercise: true,
    minutesProperty: 'Exercise_Manual',
    exerciseSince: 0,
    exerciseLogged: {},
    yogaSwaps: {},
    exerciseFilter: { ...START_FILTER },
    whyProperty: 'Why',
    dailyFolder: '',
    dailyFormat: '',
    dailyEpisodesSince: 0,
    relatedPending: [],
    relatedDeclined: [],
    relatedAnswered: {},
    gameDays: {},
    syncStamps: { set: {}, removed: {} },
    gamePlaytimes: null,
    gameFinishSeen: null,
    imagesSubfolder: 'Images',
    fileNameReplacements: { '[': '(', ']': ')' },
    renameExistingNotes: true,
    askBeforeChanges: true,
    ignored: {},
    merged: {},
    keptLinks: {},
    lockedProperties: {},
    playlistsSeen: {},
    playlistsLeftOut: {},
    keptValues: {},
    unmatchedIgnored: [],
    notInterested: [],
    tickDifferences: true,
    migrations: [],
    allowedGenres: [...DEFAULT_GENRES],
    checkProperties: null,
    checkByLibrary: {},
    checkLibraries: null,
    syncLibraries: null,
    syncCompare: {},
    updatePlayCounts: false,
    updateRatings: false,
    updateStatus: false,
    sendRatings: false,
    ratingsSeen: {},
    ratingsReviewed: {},
    allRatingsInStars: true,
    playCountHours: 0,
    lastPlayCountUpdate: 0,
    checkInAt: '19:00',
    checkInSwarm: true,
    checkInJournal: true,
    lastCheckIn: '',
    libraries: {},
  }
}

function isKind(target: LibraryTarget): target is MediaKind {
  return target !== 'skip'
}

/** A library set up with the defaults for its type; a skipped one is filled in when it gets a type. */
export function newLibrary(title: string, type: string, target: LibraryTarget = defaultLibraryTarget(type, title)): LibrarySetting {
  const lib: LibrarySetting = {
    title,
    type,
    target: 'skip',
    folder: '',
    fileNameFormat: '',
    matchBy: 'loose',
    properties: [],
    values: { watched: '', started: '', unwatched: '', tag: '' },
  }
  return retarget(lib, target)
}

/**
 * Changes what a library is used as. Settings still at the old type's defaults (or empty) switch
 * to the new type's defaults; anything customised is kept.
 */
export function retarget(lib: LibrarySetting, target: LibraryTarget): LibrarySetting {
  const old = lib.target
  lib.target = target
  if (!isKind(target)) return lib
  const was = <T>(value: T, oldDefault: (kind: MediaKind) => T): boolean =>
    !value || (Array.isArray(value) && value.length === 0)
    || (isKind(old) && JSON.stringify(value) === JSON.stringify(oldDefault(old)))

  if (was(lib.folder, k => DEFAULT_FOLDERS[k])) lib.folder = DEFAULT_FOLDERS[target]
  if (was(lib.fileNameFormat, k => DEFAULT_FILE_NAMES[k])) lib.fileNameFormat = DEFAULT_FILE_NAMES[target]
  if (!isKind(old) || lib.matchBy === DEFAULT_MATCH_BY[old]) lib.matchBy = DEFAULT_MATCH_BY[target]
  if (was(lib.properties, defaultProperties)) lib.properties = defaultProperties(target)
  // Romance is a genre for everything but music.
  if (target === 'music' && !lib.leaveOutGenres?.length) lib.leaveOutGenres = ['Romance']
  const values = defaultValues(target)
  lib.values = {
    watched: lib.values.watched || values.watched,
    started: lib.values.started || values.started,
    unwatched: lib.values.unwatched || values.unwatched,
    tag: was(lib.values.tag, k => DEFAULT_TAGS[k]) ? values.tag : lib.values.tag,
    ...values.collectionStatus ? { collectionStatus: lib.values.collectionStatus ?? values.collectionStatus } : {},
  }
  return lib
}

/** Adds libraries Plex reports that the settings don't know yet, keeping existing choices. */
export function mergeLibraries(settings: PlexNotesSettings, libraries: { key: string, title: string, type: string }[]): void {
  for (const lib of libraries) {
    const existing = settings.libraries[lib.key]
    if (existing) {
      existing.title = lib.title
      existing.type = lib.type
    } else {
      settings.libraries[lib.key] = newLibrary(lib.title, lib.type)
    }
  }
}

export function steamReady(settings: PlexNotesSettings): boolean {
  return Boolean(settings.steam.apiKey.trim() && settings.steam.account.trim())
}

export function plexReady(settings: PlexNotesSettings): boolean {
  return Boolean(settings.serverUrl.trim() && settings.token.trim())
}

/** Once a Steam account is set up, its games get a library of their own (on by default). */
export function ensureSteamLibrary(settings: PlexNotesSettings): void {
  if (steamReady(settings) && !settings.libraries[STEAM_LIBRARY]) {
    settings.libraries[STEAM_LIBRARY] = newLibrary('Steam', 'steam', 'game')
  }
}

/** The library new games and books found with "Add something new" go in (created if needed). */
export function addLibrary(settings: PlexNotesSettings, kind: 'game' | 'book'): LibrarySetting {
  const key = kind === 'game' ? STEAM_LIBRARY : BOOKS_LIBRARY
  settings.libraries[key] ??= kind === 'game' ? newLibrary('Steam', 'steam', 'game') : newLibrary('Books', 'books', 'book')
  return settings.libraries[key]
}

/** Libraries that aren't read from Plex or Steam: books only come from "Add something new". */
export function hasSource(key: string): boolean {
  return key !== BOOKS_LIBRARY
}

/** Settings as saved by 0.0.9 and earlier, when folders, file name and properties were plugin-wide. */
interface LegacySettings {
  moviesFolder?: string
  tvFolder?: string
  documentariesFolder?: string
  fileNameFormat?: string
  properties?: PropertyMapping[]
  values?: { watched?: string, started?: string, unwatched?: string, tags?: Partial<Record<MediaKind, string>> }
  postersFolder?: string
}

type SavedLibrary = Partial<LibrarySetting> & { title?: string, type?: string, target?: LibraryTarget }

/** Builds current settings from saved data, moving plugin-wide settings from older versions into each library. */
export function loadSettings(data: unknown): PlexNotesSettings {
  const saved = (data ?? {}) as Partial<PlexNotesSettings> & LegacySettings & { libraries?: Record<string, SavedLibrary> }
  const settings = defaultSettings()
  for (const key of ['serverUrl', 'token', 'imagesSubfolder', 'renameExistingNotes', 'askBeforeChanges', 'omdbKey', 'googleBooksKey', 'listenbrainzUser', 'revisitWeekly', 'lastRevisit', 'collectionsProperty', 'collectionRules', 'lastAutoCollections', 'dailyEpisodes', 'dailyAnchor', 'dailyQuote', 'dailyRelated', 'relatedBooks', 'readingActivity', 'activitiesProperty', 'reactionsProperty', 'feelingsProperty', 'themesProperty', 'reactionInbox', 'reactToEpisodes', 'whyProperty', 'bedtimeFrom', 'bedtimeTo', 'dailyFolder', 'dailyFormat', 'dailyEpisodesSince',
    'updatePlayCounts', 'updateRatings', 'updateStatus', 'sendRatings', 'allRatingsInStars', 'tickDifferences', 'playCountHours', 'lastPlayCountUpdate', 'checkInAt', 'checkInSwarm', 'checkInJournal', 'lastCheckIn', 'exerciseFolder', 'logExercise', 'checkInExercise', 'minutesProperty', 'exerciseSince'] as const) {
    if (saved[key] !== undefined) (settings as unknown as Record<string, unknown>)[key] = saved[key]
  }
  settings.fileNameReplacements = { ...settings.fileNameReplacements, ...saved.fileNameReplacements }
  settings.ignored = { ...saved.ignored }
  settings.merged = { ...saved.merged }
  settings.keptLinks = { ...saved.keptLinks }
  for (const key of ['playlistsSeen', 'playlistsLeftOut'] as const) {
    const map = saved[key]
    if (map && typeof map === 'object') {
      settings[key] = Object.fromEntries(Object.entries(map).filter(([, names]) => Array.isArray(names)).map(([path, names]) => [path, names.filter(n => typeof n === 'string')]))
    }
  }
  if (saved.lockedProperties && typeof saved.lockedProperties === 'object') {
    settings.lockedProperties = Object.fromEntries(Object.entries(saved.lockedProperties)
      .filter((e): e is [string, string[]] => Array.isArray(e[1]))
      .map(([path, names]) => [path, names.map(String)]))
  }
  settings.keptValues = { ...saved.keptValues }
  settings.ratingsSeen = { ...saved.ratingsSeen }
  settings.ratingsReviewed = { ...saved.ratingsReviewed }
  if (Array.isArray(saved.unmatchedIgnored)) settings.unmatchedIgnored = saved.unmatchedIgnored.map(String)
  if (Array.isArray(saved.feelings)) settings.feelings = saved.feelings.map(String)
  if (Array.isArray(saved.reactionTags)) settings.reactionTags = saved.reactionTags.map(String)
  if (Array.isArray(saved.reactionThemes)) settings.reactionThemes = saved.reactionThemes.map(String)
  if (Array.isArray(saved.reviewSkipped)) settings.reviewSkipped = saved.reviewSkipped.map(String)
  if (Array.isArray(saved.notRewatches)) settings.notRewatches = saved.notRewatches.map(String)
  if (Array.isArray(saved.listenedTo)) settings.listenedTo = saved.listenedTo.map(String)
  if (Array.isArray(saved.collectionsDeclined)) settings.collectionsDeclined = saved.collectionsDeclined.map(String)
  if (saved.gameFinishSeen && typeof saved.gameFinishSeen === 'object') {
    settings.gameFinishSeen = Object.fromEntries(Object.entries(saved.gameFinishSeen as Record<string, unknown>)
      .filter((e): e is [string, FinishSeen] => typeof (e[1] as FinishSeen | null)?.status === 'string' && typeof (e[1] as FinishSeen).at === 'number'))
  }
  if (saved.gamePlaytimes && typeof saved.gamePlaytimes === 'object') settings.gamePlaytimes = Object.fromEntries(Object.entries(saved.gamePlaytimes as Record<string, unknown>).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, v as number]))
  if (Array.isArray(saved.relatedDeclined)) settings.relatedDeclined = saved.relatedDeclined.map(String)
  if (saved.gameDays && typeof saved.gameDays === 'object') settings.gameDays = Object.fromEntries(Object.entries(saved.gameDays as Record<string, unknown>).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, v as number]))
  if (saved.relatedAnswered && typeof saved.relatedAnswered === 'object') settings.relatedAnswered = Object.fromEntries(Object.entries(saved.relatedAnswered as Record<string, unknown>).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, v as number]))
  const stamps = saved.syncStamps as Partial<SyncStamps> | undefined
  const times = (from: unknown) => from && typeof from === 'object' ? Object.fromEntries(Object.entries(from as Record<string, unknown>).filter(([, v]) => typeof v === 'number')) as Record<string, number> : {}
  settings.syncStamps = { set: times(stamps?.set), removed: times(stamps?.removed) }
  if (Array.isArray(saved.relatedPending)) {
    settings.relatedPending = (saved.relatedPending as Partial<RelatedOffer>[]).filter(o => o && typeof o.path === 'string' && typeof o.link === 'string')
      .map(o => ({ path: String(o.path), link: String(o.link), title: String(o.title ?? o.link), kind: o.kind === 'movie' || o.kind === 'game' || o.kind === 'book' ? o.kind : 'show', viewedAt: Number(o.viewedAt) || 0 }))
  }
  if (saved.randomizer && typeof saved.randomizer === 'object') {
    const r = saved.randomizer as { kind?: unknown, filters?: unknown }
    const filters: Record<string, PickFilter> = {}
    for (const [kind, f] of Object.entries(r.filters && typeof r.filters === 'object' ? r.filters as Record<string, Partial<PickFilter>> : {})) {
      filters[kind] = { genre: String(f.genre ?? ''), status: String(f.status ?? ''), length: String(f.length ?? ''), tag: String(f.tag ?? '') }
    }
    settings.randomizer = { kind: typeof r.kind === 'string' ? r.kind : 'movie', filters }
  }
  if (saved.exerciseFilter && typeof saved.exerciseFilter === 'object') {
    for (const key of Object.keys(START_FILTER) as (keyof ExerciseFilter)[]) {
      if (typeof saved.exerciseFilter[key] === 'string') settings.exerciseFilter[key] = saved.exerciseFilter[key]
    }
  }
  if (saved.yogaSwaps && typeof saved.yogaSwaps === 'object') settings.yogaSwaps = Object.fromEntries(Object.entries(saved.yogaSwaps).filter(([, v]) => typeof v === 'string'))
  if (saved.exerciseLogged && typeof saved.exerciseLogged === 'object') {
    settings.exerciseLogged = Object.fromEntries(Object.entries(saved.exerciseLogged as Record<string, Partial<ExerciseLogged> | null>)
      .filter((e): e is [string, Partial<ExerciseLogged>] => typeof e[1]?.at === 'number' && typeof e[1].daily === 'string')
      .map(([key, r]) => [key, {
        at: r.at!, daily: r.daily!, finished: Number(r.finished) || 0, kind: EXERCISE_KINDS.find(k => k === r.kind) ?? 'yoga',
        date: Boolean(r.date), activity: String(r.activity ?? ''), minutes: Number(r.minutes) || 0,
        by: r.by === 'hand' ? 'hand' : 'plex', seen: Boolean(r.seen), undone: Boolean(r.undone),
      }]))
  }
  if (Array.isArray(saved.bedtimeShows)) settings.bedtimeShows = saved.bedtimeShows.map(String)
  if (saved.reactionsDone && typeof saved.reactionsDone === 'object') settings.reactionsDone = { ...saved.reactionsDone }
  if (Array.isArray(saved.notInterested)) settings.notInterested = saved.notInterested.map(String)
  if (Array.isArray(saved.allowedGenres)) settings.allowedGenres = saved.allowedGenres.map(String)
  if (Array.isArray(saved.checkProperties)) settings.checkProperties = saved.checkProperties.map(String)
  if (Array.isArray(saved.checkLibraries)) settings.checkLibraries = saved.checkLibraries.map(String)
  if (Array.isArray(saved.syncLibraries)) settings.syncLibraries = saved.syncLibraries.map(String)
  if (saved.syncCompare && typeof saved.syncCompare === 'object') {
    settings.syncCompare = Object.fromEntries(Object.entries(saved.syncCompare as Record<string, unknown>)
      .filter((e): e is [string, unknown[]] => Array.isArray(e[1]))
      .map(([key, names]) => [key, names.map(String)]))
  }
  if (saved.checkByLibrary && typeof saved.checkByLibrary === 'object') {
    settings.checkByLibrary = Object.fromEntries(Object.entries(saved.checkByLibrary as Record<string, unknown>)
      .filter((e): e is [string, unknown[]] => Array.isArray(e[1]))
      .map(([key, names]) => [key, names.map(String)]))
  }
  settings.steam = { ...settings.steam, ...saved.steam }

  const legacyFolders: Partial<Record<MediaKind, string>> = {
    movie: saved.moviesFolder,
    tv: saved.tvFolder,
    documentary: saved.documentariesFolder,
  }

  for (const [key, lib] of Object.entries(saved.libraries ?? {})) {
    const title = lib.title ?? key
    const type = lib.type ?? ''
    if (lib.folder !== undefined && lib.properties && lib.values) {
      settings.libraries[key] = {
        title,
        type,
        target: lib.target ?? 'skip',
        folder: lib.folder,
        fileNameFormat: lib.fileNameFormat ?? '',
        matchBy: lib.matchBy ?? DEFAULT_MATCH_BY[isKind(lib.target ?? 'skip') ? lib.target as MediaKind : 'movie'],
        properties: lib.properties,
        values: { ...defaultValues(isKind(lib.target ?? 'skip') ? lib.target as MediaKind : 'movie'), ...lib.values },
        ...Array.isArray(lib.leaveOutGenres) ? { leaveOutGenres: lib.leaveOutGenres.map(String) } : {},
      }
      continue
    }
    const target: LibraryTarget = lib.target ?? defaultLibraryTarget(type, title)
    const migrated = newLibrary(title, type, target)
    if (isKind(target) && target !== 'music') {
      migrated.folder = legacyFolders[target] || migrated.folder
      migrated.fileNameFormat = saved.fileNameFormat || migrated.fileNameFormat
      if (Array.isArray(saved.properties)) {
        // Before filling in existing notes was a choice, it was always the link and summary.
        migrated.properties = structuredClone(saved.properties).map(m =>
          m.source === 'plexLink' || m.source === 'summary' ? { ...m, fill: true } : m)
      }
      migrated.values = {
        ...migrated.values,
        watched: saved.values?.watched || migrated.values.watched,
        started: saved.values?.started || migrated.values.started,
        unwatched: saved.values?.unwatched || migrated.values.unwatched,
        tag: saved.values?.tags?.[target] || migrated.values.tag,
      }
    }
    settings.libraries[key] = migrated
  }
  // Properties whose Plex/Steam/HowLongToBeat source no longer exists (Main + Extras and
  // Completionist were dropped in 0.0.22) are removed.
  for (const lib of Object.values(settings.libraries)) {
    lib.properties = lib.properties.filter(m => m.source in FIELD_SOURCES)
  }
  // Books have no source to load them from, so their library is always there to set up.
  settings.libraries[BOOKS_LIBRARY] ??= newLibrary('Books', 'books', 'book')
  // A Steam library still on the first game defaults gets the HowLongToBeat times added.
  const steamLib = settings.libraries[STEAM_LIBRARY]
  if (steamLib && JSON.stringify(steamLib.properties) === JSON.stringify(oldGameProperties())) {
    steamLib.properties = defaultProperties('game')
  }
  migrateOnce(settings, saved, 'music-no-duration', () => {
    // Music notes don't record a track's length any more.
    for (const lib of Object.values(settings.libraries)) {
      if (lib.target === 'music') lib.properties = lib.properties.filter(m => !(m.source === 'durationClock' && m.name.trim() === 'Duration'))
    }
  })
  migrateOnce(settings, saved, 'romance-genre', () => {
    // Romance is kept for everything but music.
    if (settings.allowedGenres.length && !settings.allowedGenres.some(g => g.toLowerCase() === 'romance')) {
      settings.allowedGenres = [...settings.allowedGenres, 'Romance']
    }
    for (const lib of Object.values(settings.libraries)) {
      if (lib.target === 'music' && !lib.leaveOutGenres?.some(g => g.toLowerCase() === 'romance')) lib.leaveOutGenres = [...lib.leaveOutGenres ?? [], 'Romance']
    }
  })
  migrateOnce(settings, saved, 'romance-left-out-of-music', () => {
    // Up to 0.0.239 loading dropped every library's leaveOutGenres, so the step above didn't last.
    for (const lib of Object.values(settings.libraries)) {
      if (lib.target === 'music') lib.leaveOutGenres ??= ['Romance']
    }
  })
  migrateOnce(settings, saved, 'emoji-rating-scale', () => {
    // Ratings in emoji changed scale (💣 ⭐ ⭐⭐ ⭐⭐⭐ 🩷): forget what notes and Plex last agreed on,
    // so notes in the old emoji are brought into the new scale from Plex (asked first), never the
    // other way round.
    settings.ratingsSeen = {}
  })
  migrateOnce(settings, saved, 'collection-planned-until-started', () => {
    // A started game isn't set back to "planned" by its Right Now collection.
    for (const lib of Object.values(settings.libraries)) {
      lib.values.collectionStatus = lib.values.collectionStatus?.map(p => p.status.trim().toLowerCase() === 'planned' ? { ...p, untilStarted: true } : p)
    }
  })
  migrateOnce(settings, saved, 'holiday-tag', () => {
    // Asked for: "holiday" among the reaction tags.
    if (!settings.reactionTags.some(t => t.toLowerCase() === 'holiday')) settings.reactionTags.push('holiday')
  })
  migrateOnce(settings, saved, 'music-progress', () => {
    // Songs' play counts go in Progress, as you asked.
    for (const lib of Object.values(settings.libraries)) {
      if (lib.target === 'music' && !lib.properties.some(m => m.source === 'viewCount')) lib.properties.push({ name: 'Progress', source: 'viewCount' })
    }
  })
  migrateOnce(settings, saved, 'check-everything', () => {
    // The check now compares every property: start from all of them ticked again.
    settings.checkProperties = null
  })
  migrateOnce(settings, saved, 'book-pages-duration', () => {
    // A book's page count goes in Duration, like other media's length.
    for (const lib of Object.values(settings.libraries)) {
      if (lib.target !== 'book' || lib.properties.some(m => m.name.trim() === 'Duration')) continue
      lib.properties = lib.properties.map(m => m.source === 'pages' && m.name.trim() === 'Pages' ? { ...m, name: 'Duration' } : m)
    }
  })
  migrateOnce(settings, saved, 'forget-kept-book-dates', () => {
    // Book dates kept while the lookup still gave wrong years: forgotten, so the corrected date is
    // offered again (newer kept values remember the offer turned down, so this needn't happen again).
    const books = settings.libraries[BOOKS_LIBRARY]
    const names = (books?.properties ?? []).filter(m => m.source === 'releaseDate' || m.source === 'year').map(m => m.name.trim())
    for (const key of Object.keys(settings.keptValues)) {
      if (key.startsWith('book:') && names.some(name => key.endsWith(`|${name}`))) delete settings.keptValues[key]
    }
  })
  migrateOnce(settings, saved, 'no-hourly-updates', () => {
    // "Every hour" was taken out at the owner's request: it's every 2 hours now.
    if (settings.playCountHours > 0 && settings.playCountHours < 2) settings.playCountHours = 2
  })
  migrateOnce(settings, saved, 'book-names-by-author', () => {
    // New book notes are named "Title by Author (Year)", as the owner names them, unless the format was changed.
    const books = settings.libraries[BOOKS_LIBRARY]
    if (books && books.fileNameFormat.trim() === '{{title}} ({{year}})') books.fileNameFormat = DEFAULT_FILE_NAMES.book
  })
  migrateOnce(settings, saved, 'book-names-by-author-always', () => {
    // The owner wants every book named "Title by Author (Year)": a Books format without the author
    // (which the first move missed) is moved too, and checks offer renaming books from the start.
    const books = settings.libraries[BOOKS_LIBRARY]
    if (books && !books.fileNameFormat.includes('{{author}}')) books.fileNameFormat = DEFAULT_FILE_NAMES.book
    const checked = settings.checkByLibrary[BOOKS_LIBRARY] ?? settings.checkProperties
    if (checked && !checked.includes('File name')) settings.checkByLibrary[BOOKS_LIBRARY] = ['File name', ...checked]
  })
  migrateOnce(settings, saved, 'bracket-replacements', () => {
    // Square brackets have their own replacements now: round brackets.
    settings.fileNameReplacements['['] ??= '('
    settings.fileNameReplacements[']'] ??= ')'
  })
  migrateOnce(settings, saved, 'no-lastfm', () => {
    // Last.fm stopped giving out API keys, so everything that used it was taken out (0.0.236).
    settings.notInterested = settings.notInterested.filter(id => !id.startsWith('lastfm:'))
    settings.listenedTo = settings.listenedTo.filter(id => !id.startsWith('lastfm:'))
  })
  migrateOnce(settings, saved, 'song-notes-from-files', () => {
    // Asked for: a song's Notes takes in its music file's "Obsidian Notes" (Music Manager's).
    for (const lib of Object.values(settings.libraries)) {
      if (lib.target !== 'music' || lib.properties.some(isSongNotesRow)) continue
      const notes = lib.properties.find(m => m.name.trim().toLowerCase() === 'notes')
      // An empty fixed-text Notes row becomes the file's notes; otherwise a row of its own is added.
      if (notes && notes.source === 'text' && !notes.text?.trim()) Object.assign(notes, { source: 'fileTag', text: 'Obsidian Notes' })
      else lib.properties.push({ name: notes?.name.trim() || 'Notes', source: 'fileTag', text: 'Obsidian Notes' })
    }
  })
  return settings
}

/**
 * Makes a change to saved settings once: settings saved before it are changed, and it's never
 * made again (so you can undo it by hand). New settings already have it.
 */
function migrateOnce(settings: PlexNotesSettings, saved: { migrations?: unknown }, name: string, change: () => void): void {
  const done = Array.isArray(saved.migrations) ? saved.migrations.map(String) : []
  settings.migrations = [...new Set([...settings.migrations, ...done])]
  if (settings.migrations.includes(name)) return
  if (Object.keys(saved).length) change()
  settings.migrations.push(name)
}

/**
 * What must never be lost to an older copy of the settings: Related "no"s, finishings answered,
 * and Related offers still waiting for an answer (a book read on one device is only seen there).
 */
export interface KeptAnswers {
  relatedDeclined: string[]
  reactionsDone: Record<string, number>
  relatedPending?: RelatedOffer[]
}

/**
 * Adds `other`'s answers to the settings' (each once; neither list can be undone by hand, so a
 * union never brings back anything taken out on purpose), dropping waiting Related offers now
 * refused. `other`'s waiting offers join the settings' (an answered one is either refused, so left
 * out here, or already in its daily note, which `relatedOffers` drops). Whether anything was added.
 */
export function mergeAnswers(settings: PlexNotesSettings, other: Partial<KeptAnswers> | null | undefined): boolean {
  let added = false
  const declined = new Set(settings.relatedDeclined)
  for (const key of Array.isArray(other?.relatedDeclined) ? other.relatedDeclined : []) {
    if (typeof key === 'string' && !declined.has(key)) {
      declined.add(key)
      settings.relatedDeclined.push(key)
      added = true
    }
  }
  settings.relatedDeclined = settings.relatedDeclined.slice(-1000)
  const done = other?.reactionsDone && typeof other.reactionsDone === 'object' ? other.reactionsDone : {}
  for (const [key, at] of Object.entries(done)) {
    if (typeof at === 'number' && !(key in settings.reactionsDone)) {
      settings.reactionsDone[key] = at
      added = true
    }
  }
  const waiting = new Set(settings.relatedPending.map(o => relatedKey(o.path, o.link)))
  for (const offer of Array.isArray(other?.relatedPending) ? other.relatedPending : []) {
    if (!offer || typeof offer.path !== 'string' || typeof offer.link !== 'string') continue
    const key = relatedKey(offer.path, offer.link)
    if (waiting.has(key) || declined.has(key) || key in settings.relatedAnswered) continue
    waiting.add(key)
    settings.relatedPending.push({ ...offer })
    added = true
  }
  const pending = settings.relatedPending.filter(o => !declined.has(relatedKey(o.path, o.link)) && !(relatedKey(o.path, o.link) in settings.relatedAnswered))
  if (pending.length !== settings.relatedPending.length) settings.relatedPending = pending
  return added
}
