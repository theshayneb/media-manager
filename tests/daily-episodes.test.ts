import { describe, expect, it } from 'vitest'
import { gamesPlayed, inWindow, isListedShow, episodeEntry, episodeLabel, episodesByDay, episodesOn, insertEntries, watchedEpisodes, type WatchedEpisode, withActivity } from '../src/daily-episodes'

const ep = (show: string, season: number, episode: number, title: string, viewedAt: number): WatchedEpisode =>
  ({ show, showKey: show, season, episode, title, viewedAt })

describe('watchedEpisodes', () => {
  it('reads the owner\'s episodes from Plex\'s history', () => {
    expect(watchedEpisodes([
      { type: 'episode', title: 'Shoes', grandparentTitle: 'Gilmore Girls', grandparentKey: '/library/metadata/77', parentIndex: 2, index: 6, viewedAt: 100, accountID: 1 },
      { type: 'episode', title: 'Other', grandparentTitle: 'Gilmore Girls', grandparentKey: '/library/metadata/77', parentIndex: 2, index: 7, viewedAt: 200, accountID: 5 },
      { type: 'movie', title: 'Heat', viewedAt: 300, accountID: 1 },
    ])).toEqual([{ show: 'Gilmore Girls', showKey: '77', season: 2, episode: 6, title: 'Shoes', viewedAt: 100 }])
  })
})

describe('episodeLabel and episodeEntry', () => {
  it('writes the season, episode and title', () => {
    const e = ep('Gilmore Girls', 2, 5, 'The Dinner Party', 0)
    expect(episodeLabel(e)).toBe('S02E05 – The Dinner Party')
    expect(episodeEntry('[[Gilmore Girls]]', [e])).toEqual({ lead: '▶️ [[Gilmore Girls]]:', parts: ['S02E05 – The Dinner Party'] })
  })
})

describe('episodesByDay', () => {
  it('lists each show\'s episodes of the day in order, once each', () => {
    const day = (s: number) => (s < 1000 ? 'mon' : 'tue')
    const days = episodesByDay([ep('A', 1, 2, 'two', 20), ep('A', 1, 1, 'one', 10), ep('B', 1, 1, 'b', 15), ep('A', 1, 1, 'one', 30), ep('A', 1, 3, 'three', 1500)], day)
    expect([...days.entries()].map(([d, shows]) => [d, shows.map(list => list.map(e => `${e.show} ${e.title}`))])).toEqual([
      ['mon', [['A one', 'A two'], ['B b']]],
      ['tue', [['A three']]],
    ])
  })
})

describe('insertEntries', () => {
  const note = ['# Monday', '> [!note] Day', '> >[!writing] Journaling', '> >', '> > Had a nice day.', '', 'End'].join('\n')
  const a = (...parts: string[]) => ({ lead: '▶️ [[A]]:', parts })

  it('adds lines under the anchor and the empty line below it, with its quote markers', () => {
    const once = insertEntries(note, '[!writing] Journaling', [a('S01E01 – one', 'S01E02 – two')])
    expect(once).toMatchObject({ added: 2, found: true })
    expect(once.text.split('\n')).toEqual(['# Monday', '> [!note] Day', '> >[!writing] Journaling', '> >', '> >- ▶️ [[A]]: S01E01 – one, S01E02 – two', '> > Had a nice day.', '', 'End'])
    // A later episode of the same show joins its line; another show gets a line after it.
    const twice = insertEntries(once.text, '[!writing] Journaling', [a('S01E02 – two', 'S01E03 – three'), { lead: '▶️ [[B]]:', parts: ['S01E01 – b'] }])
    expect(twice.added).toBe(2)
    expect(twice.text.split('\n').slice(3, 7)).toEqual(['> >', '> >- ▶️ [[A]]: S01E01 – one, S01E02 – two, S01E03 – three', '> >- ▶️ [[B]]: S01E01 – b', '> > Had a nice day.'])
    // Nothing new: left exactly as it was.
    expect(insertEntries(twice.text, '[!writing] Journaling', [a('S01E03 – three')])).toEqual({ text: twice.text, added: 0, found: true })
  })

  it('leaves a note without the anchor alone', () => {
    // The empty line's markers, not the anchor's, and earlier entries brought in line.
    const nested = ['> > >[!writing] Journaling', '> >', '> > >- ▶️ [[A]]: S01E01 – one'].join('\n')
    expect(insertEntries(nested, '[!writing] Journaling', [{ lead: '▶️ [[B]]:', parts: ['S01E01 – b'] }]).text.split('\n'))
      .toEqual(['> > >[!writing] Journaling', '> >', '> >- ▶️ [[A]]: S01E01 – one', '> >- ▶️ [[B]]: S01E01 – b'])
    // The quote markers set in Settings win, earlier entries brought in line with them.
    const outer = ['> > >[!writing] Journaling', '>', '>- ▶️ [[A]]: S01E01 – one'].join('\n')
    expect(insertEntries(outer, '[!writing] Journaling', [{ lead: '▶️ [[B]]:', parts: ['S01E01 – b'] }], '> >').text.split('\n'))
      .toEqual(['> > >[!writing] Journaling', '>', '> >- ▶️ [[A]]: S01E01 – one', '> >- ▶️ [[B]]: S01E01 – b'])
    expect(insertEntries('# Nothing here', '[!writing] Journaling', [a('x')])).toEqual({ text: '# Nothing here', added: 0, found: false })
  })
})

describe('bedtime shows', () => {
  const at = (h: number, m = 0) => Math.floor(new Date(2026, 9, 16, h, m).getTime() / 1000)
  it('tells a time in an overnight window, or a daytime one', () => {
    expect(inWindow(at(23), '22:00', '07:00')).toBe(true)
    expect(inWindow(at(3, 30), '22:00', '7:00')).toBe(true)
    expect(inWindow(at(7), '22:00', '07:00')).toBe(false)
    expect(inWindow(at(20), '22:00', '07:00')).toBe(false)
    expect(inWindow(at(13), '12:00', '14:00')).toBe(true)
    expect(inWindow(at(13), 'noon', '14:00')).toBe(false)
  })
  it('knows a listed show by name, with or without its year', () => {
    expect(isListedShow('Futurama', ['Dilbert', 'futurama'])).toBe(true)
    expect(isListedShow('Futurama (1999)', ['Futurama'])).toBe(true)
    expect(isListedShow('Futurama Forever', ['Futurama'])).toBe(false)
  })
})

describe('games played, for the Related property', () => {
  const day = 1_800_000_000
  const game = (key: string, playtime: number, lastPlayed?: number) => ({ key, title: key, playtime, lastPlayed })

  it('the first look offers only games played today, and remembers every playtime', () => {
    const { played, seen } = gamesPlayed([game('steam-1', 120, day + 3600), game('steam-2', 600, day - 86400 * 30), game('steam-3', 0)], null, day)
    expect(played.map(g => g.key)).toEqual(['steam-1'])
    expect(seen).toEqual({ 'steam-1': 120, 'steam-2': 600, 'steam-3': 0 })
  })

  it('later looks offer games whose playtime went up, a new one once it has playtime', () => {
    const previous = { 'steam-1': 120, 'steam-2': 600 }
    const { played } = gamesPlayed([game('steam-1', 180, day), game('steam-2', 600, day - 86400), game('steam-4', 30, day), game('steam-5', 0)], previous, day)
    expect(played.map(g => g.key)).toEqual(['steam-1', 'steam-4'])
  })
})

describe('episodesOn', () => {
  const dayOf = (s: number) => new Date(s * 1000).toISOString().slice(0, 10)
  const t = (d: string, h: number) => Math.floor(Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00Z`) / 1000)
  const eps = [
    ep('Show', 2, 2, 'Second', t('2026-11-04', 21)),
    ep('Show', 2, 1, 'First', t('2026-11-04', 20)),
    ep('Show', 2, 1, 'First', t('2026-11-04', 22)),
    ep('Other', 1, 1, 'Pilot', t('2026-11-04', 20)),
    ep('Show', 1, 9, 'Earlier', t('2026-11-03', 20)),
  ]

  it('lists a show\'s episodes of that day, in the order watched, each once', () => {
    expect(episodesOn(eps, new Set(['Show']), 'whatever', '2026-11-04', dayOf)).toBe('S02E01 – First, S02E02 – Second')
    expect(episodesOn(eps, new Set(['Show']), 'whatever', '2026-11-05', dayOf)).toBe('')
  })

  it('finds the show by name when its note has no Plex link', () => {
    expect(episodesOn(eps, new Set(), 'other', '2026-11-04', dayOf)).toBe('S01E01 – Pilot')
  })
})

describe('withActivity', () => {
  it('adds the activity at the end, never twice, keeping what is there', () => {
    expect(withActivity(['🏃 run', '🎮 gaming'], '📖 reading')).toEqual(['🏃 run', '🎮 gaming', '📖 reading'])
    expect(withActivity(['📖 reading', '🏃 run'], '📖 reading')).toBeNull()
    expect(withActivity([' 📖 Reading '], '📖 reading')).toBeNull()
    expect(withActivity(undefined, '📖 reading')).toEqual(['📖 reading'])
    expect(withActivity('🏃 run', '📖 reading')).toEqual(['🏃 run', '📖 reading'])
    expect(withActivity(['🏃 run'], '  ')).toBeNull()
  })
})
