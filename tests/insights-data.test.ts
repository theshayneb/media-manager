import { describe, expect, it } from 'vitest'
import { compared, daysSpent, daysWith, monthPeriod, parseReaction, summarize, watchEvents, weekNumbers, weeks, type ReactionEvent } from '../src/insights-data'

const at = (y: number, m: number, d: number, h = 20) => Math.floor(new Date(y, m - 1, d, h).getTime() / 1000)

describe('insights', () => {
  it('reads a reaction line back, telling feelings from words of your own', () => {
    expect(parseReaction('2026-10-16 · 🩷 · moved, happy · cried at the end', ['moved', 'happy'])).toEqual({ day: '2026-10-16', rating: '🩷', feelings: ['moved', 'happy'], text: 'cried at the end' })
    expect(parseReaction('2026-10-16 · not great, honestly', ['moved'])).toEqual({ day: '2026-10-16', feelings: [], text: 'not great, honestly' })
    expect(parseReaction('loved it', [])).toBeNull()
    expect(parseReaction('2026-11-04 · S02E01 – The Return, S02E02 – Next · happy · LOL', ['happy']))
      .toEqual({ day: '2026-11-04', episodes: 'S02E01 – The Return, S02E02 – Next', feelings: ['happy'], text: 'LOL' })
  })

  it('sums up a month: movies, shows, songs, favourites, feelings and rewatches', () => {
    const events = watchEvents([
      { type: 'movie', title: 'Arrival', ratingKey: '1', viewedAt: at(2026, 9, 2), accountID: 1 },
      { type: 'movie', title: 'Arrival', ratingKey: '1', viewedAt: at(2026, 10, 3), accountID: 1 },
      { type: 'episode', title: 'Pilot', grandparentTitle: 'Lost', grandparentKey: '/library/metadata/88', ratingKey: '881', viewedAt: at(2026, 10, 4), accountID: 1 },
      { type: 'episode', title: 'Two', grandparentTitle: 'Lost', grandparentKey: '/library/metadata/88', ratingKey: '882', viewedAt: at(2026, 10, 5), accountID: 1 },
      { type: 'track', title: 'Airbag', grandparentTitle: 'Radiohead', ratingKey: '7', viewedAt: at(2026, 10, 6), accountID: 1 },
      { type: 'track', title: 'Airbag', grandparentTitle: 'Radiohead', ratingKey: '7', viewedAt: at(2026, 10, 7), accountID: 1 },
      { type: 'movie', title: 'Heat', ratingKey: '2', viewedAt: at(2026, 10, 8), accountID: 7 },
    ])
    const reactions: ReactionEvent[] = [
      { path: 'Books/Dune.md', title: 'Dune', group: 'book', day: '2026-10-10', rating: '🩷', feelings: ['moved'] },
      { path: 'Movies/Arrival.md', title: 'Arrival', group: 'video', day: '2026-10-03', feelings: ['moved', 'sad'] },
      { path: 'Games/Hades.md', title: 'Hades', group: 'game', day: '2026-09-30', feelings: ['happy'] },
    ]
    const s = summarize(events, reactions, monthPeriod(2026, 9))
    expect(s.movies).toEqual([{ key: '1', title: 'Arrival', times: 1, days: ['2026-10-03'] }])
    expect(s.shows).toEqual([{ key: '88', title: 'Lost', episodes: 2 }])
    expect(s.episodes).toBe(2)
    expect(s.songPlays).toBe(2)
    expect(s.topArtists).toEqual([['Radiohead', 2]])
    expect(s.topSongs).toEqual([['Radiohead – Airbag', 2]])
    expect(s.books.map(b => b.title)).toEqual(['Dune'])
    expect(s.games).toEqual([])
    expect(s.favourites.map(f => f.title)).toEqual(['Dune'])
    expect(s.feelings).toEqual([['moved', 2], ['sad', 1]])
    expect(s.rewatches).toEqual([{ title: 'Arrival', path: undefined, kind: 'movie', why: 'Plex has it on 2026-09-02', id: 'movie:1@2026-10-03' }])
  })

  it('counts one late-night viewing that Plex logged twice, across midnight or the month\'s start, once', () => {
    const events = watchEvents([
      { type: 'movie', title: 'Master of Dark Shadows', ratingKey: '9', viewedAt: at(2026, 10, 12, 23), accountID: 1 },
      { type: 'movie', title: 'Master of Dark Shadows', ratingKey: '9', viewedAt: at(2026, 10, 13, 1), accountID: 1 },
      { type: 'movie', title: 'Coco', ratingKey: '3', viewedAt: at(2026, 9, 30, 23), accountID: 1 },
      { type: 'movie', title: 'Coco', ratingKey: '3', viewedAt: at(2026, 10, 1, 0), accountID: 1 },
    ])
    const s = summarize(events, [], monthPeriod(2026, 9))
    expect(s.movies).toEqual([
      { key: '3', title: 'Coco', times: 1, days: ['2026-09-30'] },
      { key: '9', title: 'Master of Dark Shadows', times: 1, days: ['2026-10-12'] },
    ])
    expect(s.rewatches).toEqual([])
  })

  it('starts weeks on Sunday', () => {
    const { thisWeek, lastWeek } = weeks(new Date(2026, 11, 20, 9)) // a Sunday
    expect(new Date(thisWeek.from * 1000)).toEqual(new Date(2026, 11, 20))
    expect(new Date(lastWeek.from * 1000)).toEqual(new Date(2026, 11, 13))
  })

  it('compares this week with last, plainly', () => {
    const { thisWeek, lastWeek } = weeks(new Date(2026, 9, 16, 12)) // a Friday
    expect(new Date(thisWeek.from * 1000).getDay()).toBe(0)
    const events = watchEvents([
      { type: 'movie', title: 'Arrival', ratingKey: '1', viewedAt: at(2026, 10, 14), accountID: 1 },
      { type: 'episode', title: 'Pilot', grandparentTitle: 'Lost', ratingKey: '881', viewedAt: at(2026, 10, 8), accountID: 1 },
    ])
    const minutes = new Map([['1', 120], ['881', 45]])
    expect(weekNumbers(events, thisWeek, minutes)).toEqual({ hours: 2, movies: 1, episodes: 0, songs: 0 })
    expect(weekNumbers(events, lastWeek, minutes)).toEqual({ hours: 0.8, movies: 0, episodes: 1, songs: 0 })
    expect(compared(2, 0.8, ' h')).toBe('1.2 h more than last week')
    expect(compared(1, 1)).toBe('the same as last week')
  })
})

describe('days from daily notes', () => {
  it('counts the days your daily notes link a book or game', () => {
    const links = [
      { day: '2026-10-01', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
      { day: '2026-10-02', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
      { day: '2026-10-02', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
      { day: '2026-10-02', path: 'Books/Emma.md', title: 'Emma', group: 'book' as const },
      { day: '2026-09-30', path: 'Games/Hades.md', title: 'Hades', group: 'game' as const },
    ]
    const october = monthPeriod(2026, 9)
    expect(daysSpent(links, october, 'book')).toEqual([
      { path: 'Books/Dune.md', title: 'Dune', days: 2, last: '2026-10-02' },
      { path: 'Books/Emma.md', title: 'Emma', days: 1, last: '2026-10-02' },
    ])
    expect(daysWith(links, october, 'book')).toBe(2)
    expect(daysWith(links, october, 'game')).toBe(0)
  })
})

describe('coming back to something', () => {
  it('counts a show your daily notes linked long before as rewatched, but not one carried on from last month', () => {
    const events = watchEvents([
      { type: 'episode', title: 'Chapter 1', grandparentTitle: 'Over the Garden Wall', grandparentKey: '/library/metadata/50', ratingKey: '51', viewedAt: at(2026, 10, 10), accountID: 1 },
      { type: 'episode', title: 'Pilot', grandparentTitle: 'Lost', grandparentKey: '/library/metadata/88', ratingKey: '881', viewedAt: at(2026, 10, 11), accountID: 1 },
      { type: 'movie', title: 'Master of Dark Shadows', ratingKey: '9', viewedAt: at(2026, 10, 12, 20), accountID: 1 },
      { type: 'movie', title: 'Master of Dark Shadows', ratingKey: '9', viewedAt: at(2026, 10, 12, 21), accountID: 1 },
    ])
    const days = [
      { day: '2020-10-31', path: 'TV/Over the Garden Wall.md', title: 'Over the Garden Wall', group: 'video' as const },
      { day: '2024-10-30', path: 'TV/Over the Garden Wall.md', title: 'Over the Garden Wall', group: 'video' as const },
      { day: '2026-09-28', path: 'TV/Lost.md', title: 'Lost', group: 'video' as const },
      { day: '2026-10-02', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
      { day: '2021-01-02', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
    ]
    const paths: Record<string, string> = { 50: 'TV/Over the Garden Wall.md', 88: 'TV/Lost.md' }
    const s = summarize(events, [], monthPeriod(2026, 9), undefined, days, key => paths[key])
    expect(s.rewatches).toEqual([
      { title: 'Dune', path: 'Books/Dune.md', kind: 'book', id: 'book:Books/Dune.md@2026-10-02' },
      { title: 'Over the Garden Wall', path: 'TV/Over the Garden Wall.md', kind: 'show', id: 'show:50@2026-10-10' },
    ])
    // Logged twice the same evening: one viewing.
    expect(s.movies).toEqual([{ key: '9', title: 'Master of Dark Shadows', times: 1, days: ['2026-10-12'] }])
  })

  it('doesn\'t count something you never stopped as back again', () => {
    // A game played every weekend for two years, and a show watched in Plex all summer without daily-note links.
    const days: { day: string, path: string, title: string, group: 'game' | 'video' }[] = []
    for (let d = new Date(2024, 9, 5); d < new Date(2026, 9, 31); d.setDate(d.getDate() + 7)) {
      days.push({ day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, path: 'Games/Stardew Valley.md', title: 'Stardew Valley', group: 'game' })
    }
    days.push({ day: '2025-01-10', path: 'TV/Lost.md', title: 'Lost', group: 'video' })
    const events = watchEvents([
      { type: 'episode', title: 'Pilot', grandparentTitle: 'Lost', grandparentKey: '/library/metadata/88', ratingKey: '881', viewedAt: at(2026, 8, 20), accountID: 1 },
      { type: 'episode', title: 'Tabula Rasa', grandparentTitle: 'Lost', grandparentKey: '/library/metadata/88', ratingKey: '882', viewedAt: at(2026, 10, 11), accountID: 1 },
    ])
    const s = summarize(events, [], monthPeriod(2026, 9), undefined, days, key => key === '88' ? 'TV/Lost.md' : undefined)
    expect(s.gameDays.map(g => g.title)).toEqual(['Stardew Valley'])
    expect(s.rewatches).toEqual([])
  })
})

describe('habits', () => {
  it('counts each kind in a stretch of time, in the Insights order', async () => {
    const { habitCounts, monthsSoFar, weeks } = await import('../src/insights-data')
    const events = watchEvents([
      { type: 'movie', title: 'Elf', ratingKey: '1', viewedAt: at(2026, 10, 12, 20), accountID: 1 },
      { type: 'movie', title: 'Elf', ratingKey: '1', viewedAt: at(2026, 10, 12, 22), accountID: 1 },
      { type: 'episode', title: 'Pilot', grandparentTitle: 'Lost', grandparentKey: '/library/metadata/88', ratingKey: '881', viewedAt: at(2026, 10, 13), accountID: 1 },
      { type: 'track', title: 'Airbag', grandparentTitle: 'Radiohead', ratingKey: '7', viewedAt: at(2026, 10, 14), accountID: 1 },
    ])
    const days = [
      { day: '2026-10-13', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
      { day: '2026-10-14', path: 'Books/Dune.md', title: 'Dune', group: 'book' as const },
      { day: '2026-10-14', path: 'Games/Hades.md', title: 'Hades', group: 'game' as const },
    ]
    const { thisWeek, lastWeek, weekBefore } = weeks(new Date(2026, 9, 16, 12))
    expect(habitCounts(events, days, thisWeek)).toEqual({ movies: 1, episodes: 1, bookDays: 2, gameDays: 1, songs: 1 })
    expect(habitCounts(events, days, lastWeek)).toEqual({ movies: 0, episodes: 0, bookDays: 0, gameDays: 0, songs: 0 })
    expect(weekBefore.to).toBe(lastWeek.from)
    const months = monthsSoFar(new Date(2026, 9, 16, 12))
    expect(months).toHaveLength(10)
    expect(habitCounts(events, days, months[9]).movies).toBe(1)
  })
})

describe('viewedOutsideHistory', () => {
  it('adds what was marked as watched by hand, not what the history already has', async () => {
    const { viewedOutsideHistory } = await import('../src/insights-data')
    const history = [{ kind: 'movie' as const, key: '1', title: 'Arrival', viewedAt: 1000 }]
    expect(viewedOutsideHistory(history, [
      { kind: 'movie', key: '1', title: 'Arrival', lastViewedAt: 1000 + 3600 },
      { kind: 'movie', key: '9', title: 'Wicker', lastViewedAt: 5000 },
      { kind: 'episode', key: '30', title: 'Fake or Fortune', parent: '7', lastViewedAt: 6000 },
      { kind: 'movie', key: '3', title: 'Never', lastViewedAt: undefined },
    ])).toEqual([
      { kind: 'movie', key: '9', title: 'Wicker', parent: undefined, viewedAt: 5000 },
      { kind: 'episode', key: '30', title: 'Fake or Fortune', parent: '7', viewedAt: 6000 },
    ])
  })
})
