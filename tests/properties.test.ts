import { describe, expect, it } from 'vitest'
import type { PlexItem } from '../src/notes'
import {
  sameValue,
  writtenValue,
  type PropertyMapping,
  vagueDate,
  playtimeShrinks,
  checkValue,
  buildFrontmatter,
  DEFAULT_PROPERTIES,
  defaultValues,
  FIELD_SOURCES,
  linkPropertyNames,
  sourceValue,
  type FieldSource,
  type NoteContext, collectionStatus, collectionStatusText, gameStarted, parseCollectionStatus, DEFAULT_COLLECTION_STATUS, keepGenres, noteMinutes, sameLengthOtherForm, statusMovesForward, noteStars, ratingDirection, fictionOnlyAlone, ratingLabel, fullDate } from '../src/properties'

const movie: PlexItem = {
  ratingKey: '1234',
  type: 'movie',
  title: 'Arrival',
  year: 2016,
  summary: 'A linguist meets aliens.',
  tagline: 'Why are they here?',
  originallyAvailableAt: '2016-11-11',
  duration: 6960000,
  viewCount: 1,
  contentRating: 'PG-13',
  studio: 'Paramount',
  rating: 9.4,
  audienceRating: 8.2,
  Genre: [{ tag: 'Science Fiction' }, { tag: 'Drama' }],
  Director: [{ tag: 'Denis Villeneuve' }],
  Role: ['A', 'B', 'C', 'D', 'E', 'F'].map(tag => ({ tag })),
  Guid: [{ id: 'imdb://tt2543164' }, { id: 'tmdb://329865' }],
}

const ctx: NoteContext = { kind: 'movie', link: 'LINK', image: '[[Media/Movies/Images/Arrival (2016).jpg]]', values: defaultValues('movie') }

describe('buildFrontmatter', () => {
  it('produces the default properties in order', () => {
    const fm = buildFrontmatter(movie, DEFAULT_PROPERTIES, ctx)
    expect(fm).toEqual({
      Genre: ['Science Fiction', 'Drama'],
      Summary: 'A linguist meets aliens.',
      Date: '2016-11-11',
      Duration: 116,
      Status: 'completed',
      Link: 'LINK',
      Image: '[[Media/Movies/Images/Arrival (2016).jpg]]',
      tags: ['movie'],
    })
    expect(Object.keys(fm)).toEqual(['Genre', 'Summary', 'Date', 'Duration', 'Status', 'Link', 'Image', 'tags'])
  })

  it('follows custom names, sources, order and values', () => {
    const fm = buildFrontmatter(movie, [
      { name: 'Runtime', source: 'durationText' },
      { name: 'Genre', source: 'directors' },
      { name: 'Watched', source: 'status' },
      { name: 'Kind', source: 'typeTag' },
      { name: 'Source', source: 'text', text: 'Plex' },
      { name: '  ', source: 'summary' },
    ], { ...ctx, values: { watched: 'seen', started: 'watching', unwatched: 'to watch', tag: 'film' } })
    expect(fm).toEqual({ Runtime: '1h 56m', Genre: ['Denis Villeneuve'], Watched: 'seen', Kind: ['film'], Source: 'Plex' })
  })

  it('writes properties Plex has no value for as empty', () => {
    const fm = buildFrontmatter({ ratingKey: '1', type: 'movie', title: 'X' }, [
      ...DEFAULT_PROPERTIES,
      { name: 'Tagline', source: 'tagline' },
      { name: 'Cast', source: 'castAll' },
      { name: 'Note', source: 'text' },
    ], { ...ctx, image: null })
    expect(fm).toEqual({
      Genre: [], Summary: null, Date: null, Duration: null, Status: 'pending', Link: 'LINK', Image: null, tags: ['movie'],
      Tagline: null, Cast: [], Note: null,
    })
  })
})

describe('sourceValue', () => {
  const value = (source: FieldSource, item: PlexItem = movie, c: NoteContext = ctx) => sourceValue(source, item, c)

  it('sets completed, started or pending', () => {
    expect(value('status')).toBe('completed')
    expect(value('status', { ...movie, viewCount: 0, viewOffset: 600000 })).toBe('started')
    expect(value('status', { ...movie, viewCount: 0 })).toBe('pending')
    const show: PlexItem = { ratingKey: '9', type: 'show', title: 'S', leafCount: 10 }
    expect(value('status', { ...show, viewedLeafCount: 10 })).toBe('completed')
    expect(value('status', { ...show, viewedLeafCount: 3 })).toBe('started')
    expect(value('status', { ...show, viewedLeafCount: 0 })).toBe('pending')
  })

  it('leaves out a library\'s left-out genres, even when kept', () => {
    const track: PlexItem = { ratingKey: '5', type: 'track', title: 'Song', Genre: [{ tag: 'Romance' }, { tag: 'Rock' }] }
    expect(value('genres', track, { ...ctx, kind: 'music', genres: ['Romance', 'Rock'], leaveOut: ['romance'] })).toEqual(['Rock'])
    expect(value('genres', track, { ...ctx, kind: 'music', leaveOut: ['Romance'] })).toEqual(['Rock'])
  })

  it('adds a game\'s store tags to its genres, only when they\'re kept', () => {
    const game: PlexItem = { ratingKey: 'steam-1', type: 'game', title: 'Dinocop', Genre: [{ tag: 'Adventure' }, { tag: 'Indie' }], steamTags: ['Funny', 'Mystery', 'Comedy', 'Adventure'] }
    expect(value('genres', game, { ...ctx, kind: 'game', genres: ['Adventure', 'Mystery', 'Comedy'] })).toEqual(['Adventure', 'Mystery', 'Comedy'])
    expect(value('genres', game, { ...ctx, kind: 'game' })).toEqual(['Adventure', 'Indie'])
  })

  it('removes the Documentary genre from documentaries only', () => {
    const doc = { ...movie, Genre: [{ tag: 'Documentary' }, { tag: 'History' }] }
    expect(value('genres', doc, { ...ctx, kind: 'documentary' })).toEqual(['History'])
    expect(value('genres', doc)).toEqual(['Documentary', 'History'])
  })

  it('reads the other Plex fields', () => {
    expect(value('castTop5')).toEqual(['A', 'B', 'C', 'D', 'E'])
    expect(value('castAll')).toHaveLength(6)
    expect(value('imdbId')).toBe('tt2543164')
    expect(value('tmdbId')).toBe('329865')
    expect(value('tvdbId')).toBeUndefined()
    expect(value('contentRating')).toBe('PG-13')
    expect(value('criticRating')).toBe(9.4)
    expect(value('durationText', { ...movie, duration: 3600000 })).toBe('1h')
    // A game's length is HowLongToBeat's main story.
    const game = { ratingKey: 'steam-1', type: 'game', title: 'Frog Island', hltb: { main: 312 } }
    expect(value('durationMinutes', game as never)).toBe(312)
    expect(value('durationText', game as never)).toBe('5h 12m')
    expect(value('durationMinutes', { ...game, hltb: undefined } as never)).toBeUndefined()
    expect(value('seasons')).toBeUndefined()
    expect(value('seasons', { ...movie, type: 'show', childCount: 3 })).toBe(3)
    const added = new Date(2024, 0, 5, 12).getTime() / 1000
    expect(value('addedAt', { ...movie, addedAt: added })).toBe('2024-01-05')
  })

  it('turns your rating into whole stars and emoji, rounding half stars up', () => {
    const rated = (userRating?: number) => ({ ...movie, userRating })
    expect(value('userRating', rated(6))).toBe(3)
    expect(value('userRating', rated(5))).toBe(3)
    expect(value('userRating', rated(10))).toBe(5)
    expect(value('userRating', rated(undefined))).toBeUndefined()
    // The star scale: 💣 ⭐⭐ ⭐⭐⭐ ⭐⭐⭐⭐ 🩷, one per Plex star.
    expect(value('userRatingEmoji', rated(2))).toBe('💣')
    expect(value('userRatingEmoji', rated(3))).toBe('⭐⭐')
    expect(value('userRatingEmoji', rated(6))).toBe('⭐⭐⭐')
    expect(value('userRatingEmoji', rated(8))).toBe('⭐⭐⭐⭐')
    expect(value('userRatingEmoji', rated(10))).toBe('🩷')
    expect(value('userRatingEmoji', rated(0))).toBeUndefined()
    // The earlier scales, still known for reading notes written in them.
    expect(value('userRatingEmoji', rated(8), { ...ctx, ratingScale: 'emoji' })).toBe('⭐⭐⭐')
    expect(value('userRatingEmoji', rated(10), { ...ctx, ratingScale: 'plain' })).toBe('⭐⭐⭐⭐⭐')
    expect(value('userRatingEmoji', rated(undefined))).toBeUndefined()
  })

  it('reads track fields, falling back to the album', () => {
    const track: PlexItem = {
      ratingKey: '7', type: 'track', title: 'Karma Police', grandparentTitle: 'Radiohead', parentTitle: 'OK Computer',
      index: 6, parentIndex: 1, duration: 264000,
      album: { ratingKey: '90', type: 'album', title: 'OK Computer', year: 1997, studio: 'Parlophone',
        Genre: [{ tag: 'Alternative' }], Style: [{ tag: 'Art Rock' }], Mood: [{ tag: 'Brooding' }] },
    }
    const c = { ...ctx, kind: 'music' as const, values: defaultValues('music') }
    expect(value('artist', track, c)).toBe('Radiohead')
    expect(value('album', track, c)).toBe('OK Computer')
    expect(value('trackNumber', track, c)).toBe(6)
    expect(value('discNumber', track, c)).toBe(1)
    expect(value('durationClock', track, c)).toBe('4:24')
    expect(value('durationClock', { ...track, duration: 3725000 }, c)).toBe('1:02:05')
    expect(value('genres', track, c)).toEqual(['Alternative'])
    expect(value('styles', track, c)).toEqual(['Art Rock'])
    expect(value('moods', track, c)).toEqual(['Brooding'])
    expect(value('studio', track, c)).toBe('Parlophone')
    expect(value('year', track, c)).toBe(1997)
    expect(value('typeTag', track, c)).toEqual(['music'])
    expect(value('artist')).toBeUndefined()
  })

  it('has a label for every source', () => {
    for (const source of Object.keys(FIELD_SOURCES) as FieldSource[]) {
      expect(() => value(source)).not.toThrow()
    }
  })
})

describe('linkPropertyNames', () => {
  it('includes renamed link properties and the original Link', () => {
    expect(linkPropertyNames([{ name: 'Plex', source: 'plexLink' }])).toEqual(['Plex', 'Link'])
    expect(linkPropertyNames(DEFAULT_PROPERTIES)).toEqual(['Link'])
  })
})

describe('keepGenres', () => {
  const mine = ['Action', 'Adventure', 'Sci-Fi', 'Fantasy', 'Documentary', 'Musical']
  it('keeps only the listed genres, spelled as listed', () => {
    expect(keepGenres(['Drama', 'sci-fi', 'Family'], mine)).toEqual(['Sci-Fi'])
    expect(keepGenres(['Family'], mine)).toEqual([])
  })
  it('understands other names for them', () => {
    expect(keepGenres(['Science Fiction', 'Action & Adventure'], mine)).toEqual(['Sci-Fi', 'Action', 'Adventure'])
    expect(keepGenres(['Sci-Fi & Fantasy', 'Sci-Fi', 'Music'], mine)).toEqual(['Sci-Fi', 'Fantasy', 'Musical'])
  })
  it('keeps everything when the list is empty', () => {
    expect(keepGenres(['Drama', 'Family'], [])).toEqual(['Drama', 'Family'])
    expect(keepGenres(['Drama'], undefined)).toEqual(['Drama'])
  })
})

describe('durations in notes', () => {
  it('reads minutes, hours and text', () => {
    expect(noteMinutes(138)).toBe(138)
    expect(noteMinutes('138')).toBe(138)
    expect(noteMinutes('2h 18m')).toBe(138)
    expect(noteMinutes('2 hours')).toBe(120)
    expect(noteMinutes('2:18')).toBe(138)
    expect(noteMinutes('long')).toBeNull()
  })
  it('knows the same length written as hours or text from a different length', () => {
    expect(sameLengthOtherForm(2.3, 138)).toBe(true)
    expect(sameLengthOtherForm('2.3', 138)).toBe(true)
    expect(sameLengthOtherForm(2, 116)).toBe(true)
    expect(sameLengthOtherForm('2h 18m', 138)).toBe(true)
    expect(sameLengthOtherForm(150, 170)).toBe(false)
    expect(sameLengthOtherForm(3, 116)).toBe(false)
  })
})

describe('statusMovesForward', () => {
  const values = { watched: 'completed', started: 'started', unwatched: 'pending', tag: 'movie' }
  it('moves forward only', () => {
    expect(statusMovesForward('pending', 'started', values)).toBe(true)
    expect(statusMovesForward('pending', 'completed', values)).toBe(true)
    expect(statusMovesForward('started', 'completed', values)).toBe(true)
    expect(statusMovesForward('completed', 'started', values)).toBe(false)
    expect(statusMovesForward('started', 'pending', values)).toBe(false)
    expect(statusMovesForward('Started', 'started', values)).toBe(false)
  })
  it('fills an empty status, and never touches your own', () => {
    expect(statusMovesForward(undefined, 'pending', values)).toBe(true)
    expect(statusMovesForward('', 'started', values)).toBe(true)
    expect(statusMovesForward('revisit', 'completed', values)).toBe(false)
    expect(statusMovesForward('abandoned', 'started', values)).toBe(false)
  })
})

describe('ratings both ways', () => {
  it('reads a note\'s stars', () => {
    expect(noteStars(4)).toBe(4)
    // The star scale.
    expect(noteStars('💣')).toBe(1)
    expect(noteStars('⭐⭐')).toBe(2)
    expect(noteStars('⭐⭐⭐⭐')).toBe(4)
    expect(noteStars('🩷')).toBe(5)
    // The earlier emoji scale: ⭐ is 2, ⭐⭐⭐ 4, five stars 5.
    expect(noteStars('⭐', 'emoji')).toBe(2)
    expect(noteStars('⭐⭐⭐', 'emoji')).toBe(4)
    expect(noteStars('⭐⭐⭐⭐⭐', 'emoji')).toBe(5)
    // The earlier music scale: plain stars.
    expect(noteStars('⭐', 'plain')).toBe(1)
    expect(noteStars('⭐⭐⭐', 'plain')).toBe(3)
    expect(noteStars('2')).toBe(2)
    expect(noteStars('')).toBeNull()
    expect(noteStars(0)).toBeNull()
  })
  it('sends the side that changed', () => {
    expect(ratingDirection(4, 4, 4)).toBeNull()
    // Never agreed: Plex's wins if it has one, else the note's goes to Plex.
    expect(ratingDirection(3, 5, undefined)).toBe('toNote')
    expect(ratingDirection(3, 0, undefined)).toBe('toPlex')
    // Changed in the note since they last agreed.
    expect(ratingDirection(2, 4, 4)).toBe('toPlex')
    // Changed in Plex since.
    expect(ratingDirection(4, 5, 4)).toBe('toNote')
    // None in Plex (lost, never cleared on purpose): the note's goes back.
    expect(ratingDirection(4, 0, 4)).toBe('toPlex')
    expect(ratingDirection(null, 0, 4)).toBeNull()
    expect(ratingDirection(null, 4, undefined)).toBe('toNote')
  })
})

describe('fictionOnlyAlone', () => {
  it('drops Fiction when a book has another genre', () => {
    expect(fictionOnlyAlone(['Fiction', 'Fantasy'])).toEqual(['Fantasy'])
    expect(fictionOnlyAlone(['fiction'])).toEqual(['fiction'])
    expect(fictionOnlyAlone([])).toEqual([])
  })
})

describe('ratingLabel', () => {
  it('says how many stars Plex shows', () => {
    expect(ratingLabel(1)).toBe('💣 (1 star in Plex)')
    expect(ratingLabel(4)).toBe('⭐⭐⭐⭐ (4 stars in Plex)')
    expect(ratingLabel(4, 'stars', 3.5)).toBe('⭐⭐⭐⭐ (3.5 stars in Plex)')
    expect(ratingLabel(5)).toBe('🩷 (5 stars in Plex)')
  })
})

describe('fullDate', () => {
  it('turns a year (or year and month) into a date Obsidian can read', () => {
    expect(fullDate('2024')).toBe('2024-01-01')
    expect(fullDate('2024-05')).toBe('2024-05-01')
    expect(fullDate('2024-05-17')).toBe('2024-05-17')
    expect(fullDate(undefined, 1965)).toBe('1965-01-01')
    expect(fullDate(undefined)).toBeUndefined()
  })
  it('is used for release dates', () => {
    const game: PlexItem = { ratingKey: 'hltb-1', type: 'game', title: 'Old game', year: 1998 }
    expect(sourceValue('releaseDate', game, ctx)).toBe('1998-01-01')
  })
})

describe('vagueDate', () => {
  it('knows a year alone, as text, a number or the 1st of January', () => {
    expect(['2024', 2024, '2024-01-01', ' 2024 '].map(vagueDate)).toEqual([true, true, true, true])
    expect(['2024-03-01', '2024-01-02', '', undefined, 'soon'].map(vagueDate)).toEqual([false, false, false, false, false])
  })

  it('lets a check replace a year-only date with the source\'s, ticked (not one from another year)', () => {
    expect(checkValue('releaseDate', '2016-01-01', '2016-11-11', [], 'movie')).toEqual({ to: '2016-11-11', ticked: true })
    expect(checkValue('releaseDate', 2016, '2016-01-01', [], 'movie')).toEqual({ to: '2016-01-01', ticked: true })
    expect(checkValue('releaseDate', '2015-01-01', '2016-11-11', [], 'movie')).toEqual({ to: '2016-11-11', ticked: false })
  })

  it('never makes a date vaguer: a year-only source leaves a full date from that year alone', () => {
    expect(checkValue('releaseDate', '2019-09-03', '2019-01-01', [], 'book')).toBeNull()
    expect(checkValue('releaseDate', '2019-09-03', '1900-01-01', [], 'book')).toEqual({ to: '1900-01-01', ticked: false })
  })
})

describe('playtime', () => {
  it('never offers a shorter playtime than the note\'s', () => {
    expect([playtimeShrinks(12.5, 10), playtimeShrinks('12.5', 10), playtimeShrinks(8, 10), playtimeShrinks('', 10), playtimeShrinks(undefined, 10)]).toEqual([true, true, false, false, false])
    expect(checkValue('playtime', 12.5, 10, [], 'game')).toBeNull()
    expect(checkValue('playtime', 8, 10, [], 'game')).toEqual({ to: 10, ticked: false })
  })
})

describe('collectionStatus', () => {
  it('gives the first listed collection\'s status, any case', () => {
    expect(collectionStatus(['right now', 'Completed'], DEFAULT_COLLECTION_STATUS)).toBe('completed')
    expect(collectionStatus(['Right Now'], DEFAULT_COLLECTION_STATUS)).toBe('planned')
    expect(collectionStatus(['Cozy'], DEFAULT_COLLECTION_STATUS)).toBeUndefined()
    expect(collectionStatus(undefined, DEFAULT_COLLECTION_STATUS)).toBeUndefined()
  })

  it('sets a game\'s status over its playtime one', () => {
    const game: PlexItem = { ratingKey: 'steam-1', type: 'game', title: 'G', playtimeMinutes: 10, steamCollections: ['abandoned'] }
    const ctx: NoteContext = { kind: 'game', link: '', image: null, values: defaultValues('game') }
    expect(sourceValue('status', game, ctx)).toBe('abandoned')
    expect(sourceValue('status', { ...game, steamCollections: [] }, ctx)).toBe('started')
  })

  it('reads the settings\' lines', () => {
    expect(parseCollectionStatus('revisit: revisit\nRight Now:planned\n\nnonsense\nA: b: c')).toEqual([
      { collection: 'revisit', status: 'revisit' }, { collection: 'Right Now', status: 'planned' }, { collection: 'A: b', status: 'c' },
    ])
  })
})

describe('until started collections', () => {
  const values = defaultValues('game')
  const fresh: PlexItem = { ratingKey: 'steam-2', type: 'game', title: 'New', playtimeMinutes: 0, steamCollections: ['Right Now'] }

  it('plans a game not started yet, and not one with playtime or a status past not played', () => {
    const ctx: NoteContext = { kind: 'game', link: '', image: null, values }
    expect(sourceValue('status', fresh, ctx)).toBe('planned')
    expect(sourceValue('status', { ...fresh, playtimeMinutes: 5 }, ctx)).toBe('started')
    expect(gameStarted(fresh, values, 'pending')).toBe(false)
    expect(gameStarted(fresh, values, 'planned')).toBe(false)
    expect(gameStarted(fresh, values, 'started')).toBe(true)
    expect(collectionStatus(['Right Now'], values.collectionStatus, true)).toBeUndefined()
    expect(collectionStatus(['Right Now', 'revisit'], values.collectionStatus, true)).toBe('revisit')
  })

  it('reads and shows "(until started)"', () => {
    const pairs = parseCollectionStatus('Right Now: planned (until started)\nrevisit: revisit')
    expect(pairs).toEqual([{ collection: 'Right Now', status: 'planned', untilStarted: true }, { collection: 'revisit', status: 'revisit' }])
    expect(collectionStatusText(pairs)).toBe('Right Now: planned (until started)\nrevisit: revisit')
  })
})

describe('saved collection pairs', () => {
  it('marks a saved "planned" pair as until started, once', async () => {
    const { loadSettings } = await import('../src/config')
    const saved = { libraries: { steam: { title: 'Steam', type: 'game', target: 'game', folder: 'Games', fileNameFormat: '{{title}}', matchBy: 'loose', properties: [], values: { watched: 'completed', started: 'started', unwatched: 'pending', tag: 'video_game', collectionStatus: [{ collection: 'Right Now', status: 'planned' }, { collection: 'revisit', status: 'revisit' }] } } } }
    const settings = loadSettings(saved)
    expect(settings.libraries.steam.values.collectionStatus).toEqual([{ collection: 'Right Now', status: 'planned', untilStarted: true }, { collection: 'revisit', status: 'revisit' }])
    // Undone by hand afterwards: left alone.
    settings.libraries.steam.values.collectionStatus = [{ collection: 'Right Now', status: 'planned' }]
    expect(loadSettings(JSON.parse(JSON.stringify(settings))).libraries.steam.values.collectionStatus).toEqual([{ collection: 'Right Now', status: 'planned' }])
  })
})

describe('values kept as lists', () => {
  const rows: PropertyMapping[] = [
    { name: 'Artist', source: 'artist' }, { name: 'Image', source: 'poster' },
    { name: 'WideImage', source: 'wideImage' }, { name: 'Link', source: 'plexLink' }, { name: 'Album', source: 'album' },
  ]

  it('writes Image and Artist as lists, commas and all, and the rest as they are', () => {
    expect(writtenValue(rows, 'Artist', 'Tyler, The Creator')).toEqual(['Tyler, The Creator'])
    expect(writtenValue(rows, 'Image', '[[Poster.jpg]]')).toEqual(['[[Poster.jpg]]'])
    expect(writtenValue(rows, 'Image', ['a', 'b'])).toEqual(['a', 'b'])
    expect(writtenValue(rows, 'Image', null)).toEqual([])
    expect(writtenValue(rows, 'WideImage', 'https://x/y.jpg')).toBe('https://x/y.jpg')
    expect(writtenValue(rows, 'Album', 'IGOR')).toBe('IGOR')
    expect(writtenValue(rows, 'Notes', 'mine')).toBe('mine')
  })

  it('keeps a Link the kind it is in the note', () => {
    expect(writtenValue(rows, 'Link', 'new', 'old')).toBe('new')
    expect(writtenValue(rows, 'Link', 'new')).toBe('new')
    expect(writtenValue(rows, 'Link', 'new', ['old'])).toEqual(['new'])
  })

  it('takes a text and a list of it as the same', () => {
    expect(sameValue(['Tyler, The Creator'], 'Tyler, The Creator')).toBe(true)
    expect(sameValue('Tyler, The Creator', ['Tyler, The Creator'])).toBe(true)
    expect(sameValue(['[[Radiohead]]'], 'Radiohead')).toBe(true)
    expect(sameValue(['Radiohead'], 'Blur')).toBe(false)
  })
})
