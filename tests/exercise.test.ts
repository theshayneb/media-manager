import { describe, expect, it } from 'vitest'
import { loadSettings } from '../src/config'
import { datesIn, exerciseChoices, exerciseDetail, exerciseEntry, fitsExercise, nextPick, playText, plusMinutes, rowOrder, START_FILTER, weekOf, withDate, withoutDate, yogaDays, yogaPicks, type ExerciseEntry } from '../src/exercise'

const entry = (title: string, fm: Record<string, unknown> = {}): ExerciseEntry => exerciseEntry(`Exercise Videos/${title}.md`, title, { tags: ['yoga'], Duration: 20, ...fm })!

describe('exercise notes', () => {
  it('reads a note, with missing properties too', () => {
    const e = entry('Pause', { Brand: 'Yoga with Adriene', Duration: 15, Focus: ['relaxation'], Rating: '⭐⭐⭐', Dates: ['[[2024-01-17]]', '[[2023-11-02|2023-11-02]]'], Image: ['[[Pause.jpeg]]'], Link: 'https://app.plex.tv/desktop/#!/x' })
    expect(e).toMatchObject({ kind: 'yoga', minutes: 15, dates: ['2023-11-02', '2024-01-17'], image: 'Pause.jpeg', equipment: [] })
    expect(exerciseDetail(e)).toBe('relaxation · 15m · ⭐⭐⭐ · last done Jan 2024')
    expect(exerciseEntry('x.md', 'Bare', { tags: 'exercise' })).toMatchObject({ kind: 'exercise', minutes: undefined, dates: [], link: '' })
    expect(exerciseDetail(exerciseEntry('x.md', 'Bare', { tags: 'exercise' })!)).toBe('')
  })

  it('leaves out what isn\'t a video to do', () => {
    for (const [title, fm] of [['Treadmill', { tags: ['exercise'] }], ['Self-Guided Yoga', { tags: ['yoga'] }], ['Fitness VR Game', { tags: ['exercise'] }], ['Old', { tags: ['yoga', 'archive'] }], ['Other', { tags: ['movie'] }], ['None', {}]] as [string, Record<string, unknown>][]) {
      expect(exerciseEntry(`${title}.md`, title, fm), title).toBeNull()
    }
  })

  it('filters for the randomizer', () => {
    const all = [entry('A', { Focus: ['core', 'full body'], Equipment: ['strap'] }), entry('B', { Duration: 45 }), entry('C', { tags: ['exercise'], Highlights: 'standing' }), entry('D', { Duration: null })]
    const titles = (f: Partial<typeof START_FILTER>) => all.filter(e => fitsExercise(e, { ...START_FILTER, ...f })).map(e => e.title).join('')
    expect(titles({})).toBe('ABD')
    expect(titles({ type: '' })).toBe('ABCD')
    expect(titles({ focus: 'Core' })).toBe('A')
    expect(titles({ length: '20' })).toBe('A')
    expect(titles({ equipment: 'none' })).toBe('BD')
    expect(titles({ type: '', highlight: 'standing' })).toBe('C')
    expect(exerciseChoices(all)).toMatchObject({ types: ['yoga', 'exercise'], equipment: ['strap'] })
  })

  it('says where a link plays', () => {
    expect([playText('https://app.plex.tv/desktop/#!/server/x'), playText('https://www.youtube.com/watch?v=1'), playText('https://youtu.be/1'), playText('https://www.pinterest.com/pin/1'), playText('')])
      .toEqual(['Play in Plex', 'Play on YouTube', 'Play on YouTube', 'Open video', ''])
  })
})

describe('yoga picks', () => {
  const all = [
    ...Array.from({ length: 30 }, (_, i) => entry(`Long ${i}`, { Duration: 40, Dates: [`[[20${10 + i % 15}-0${1 + i % 9}-10]]`] })),
    ...Array.from({ length: 8 }, (_, i) => entry(`Short ${i}`, { Duration: 10 + i })),
    ...Array.from({ length: 4 }, (_, i) => entry(`Gentle ${i}`, { Duration: 50, Difficulty: '💤' })),
    entry('Bedtime', { Duration: 60, Highlights: ['bedtime'] }),
    entry('Bad', { Duration: 5, Rating: '💣', Difficulty: '💤', Dates: ['[[2001-01-01]]'] }),
    entry('Workout', { tags: ['exercise'], Duration: 5 }),
  ]
  const day = '2027-01-04'

  it('gives one per row, by its rule, never twice, never a 💣', () => {
    for (let n = 1; n < 29; n++) {
      const picks = yogaPicks(all, `2027-02-${String(n).padStart(2, '0')}`)
      expect(picks.map(p => p.row)).toEqual(['short', 'gentle', 'ages'])
      expect(new Set(picks.map(p => p.entry.path)).size).toBe(3)
      expect(picks.every(p => p.entry.kind === 'yoga' && p.entry.title !== 'Bad')).toBe(true)
      expect(picks[0].entry.minutes).toBeLessThanOrEqual(20)
      expect(picks[1].entry.title).toMatch(/Gentle|Bedtime/)
    }
    const oldest = all.filter(e => e.dates.length && e.title !== 'Bad').sort((a, b) => a.dates[0].localeCompare(b.dates[0])).slice(0, 15)
    expect(new Set(rowOrder(all, 'ages', day).map(e => e.dates[0]))).toEqual(new Set(oldest.map(e => e.dates[0])))
  })

  it('stays the same all day, also once one is done, and differs between days', () => {
    const picks = yogaPicks(all, day)
    const after = all.map(e => e.path === picks[2].entry.path ? { ...e, dates: [...e.dates, day] } : e)
    expect(yogaPicks(after, day).map(p => p.entry.path)).toEqual(picks.map(p => p.entry.path))
    const week = new Set(Array.from({ length: 7 }, (_, i) => yogaPicks(all, `2027-03-0${i + 1}`).map(p => p.entry.path).join()))
    expect(week.size).toBeGreaterThan(4)
  })

  it('swaps one row only, never for one shown already', () => {
    let swapped = {}
    const first = yogaPicks(all, day)
    for (let i = 0; i < 12; i++) {
      const shown = yogaPicks(all, day, swapped)
      swapped = { short: nextPick(all, day, 'short', shown) }
      const next = yogaPicks(all, day, swapped)
      expect(next[0].entry.path).not.toBe(shown[0].entry.path)
      expect(next.slice(1)).toEqual(first.slice(1))
    }
    expect(yogaPicks(all, day, { short: 'gone.md' })).toEqual(first)
    expect(nextPick([all[30]], day, 'short', yogaPicks([all[30]], day))).toBeUndefined()
    expect(yogaPicks([], day)).toEqual([])
  })

  it('counts days with yoga, Sunday to Saturday', () => {
    expect(weekOf('2027-01-04')).toEqual(['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'])
    expect(weekOf('2027-01-02')[0]).toBe('2026-12-27')
    const done = [entry('A', { Dates: ['[[2027-01-03]]', '[[2027-01-10]]'] }), entry('B', { Dates: ['[[2027-01-03]]'] }), entry('W', { tags: ['exercise'], Dates: ['[[2027-01-05]]'] })]
    expect(yogaDays(done, day)).toBe(1)
    expect(yogaDays(done, day, d => d === '2027-01-06' || d === '2027-01-03')).toBe(2)
  })
})

describe('logging values', () => {
  it('adds and takes back a day', () => {
    expect(withDate(undefined, '2027-01-04')).toEqual(['[[2027-01-04]]'])
    expect(withDate(['[[2024-01-17]]'], '2027-01-04')).toEqual(['[[2024-01-17]]', '[[2027-01-04]]'])
    expect(withDate('[[2024-01-17]]', '2027-01-04')).toEqual(['[[2024-01-17]]', '[[2027-01-04]]'])
    expect(withDate(['[[2027-01-04|today]]'], '2027-01-04')).toBeNull()
    expect(withoutDate(['[[2024-01-17]]', '[[2027-01-04]]'], '2027-01-04')).toEqual(['[[2024-01-17]]'])
    expect(datesIn(null)).toEqual([])
  })

  it('adds and takes back minutes', () => {
    expect([plusMinutes(null, 20), plusMinutes(15, 20), plusMinutes('15', 20), plusMinutes(20, -20), plusMinutes('walk', 20)]).toEqual([20, 35, 35, null, undefined])
  })

  it('keeps the settings over a restart', () => {
    const r = { at: 5, finished: 4, kind: 'exercise', daily: 'd.md', date: true, activity: '👟 exercise', minutes: 20, by: 'plex', seen: false, undone: false }
    const s = loadSettings(JSON.parse(JSON.stringify({ exerciseLogged: { 'x|a.md': r, bad: null }, yogaSwaps: { 'd|short': 'a.md', no: 3 }, exerciseFilter: { type: '', focus: 'core' }, logExercise: false })))
    expect(s.exerciseLogged).toEqual({ 'x|a.md': r })
    expect(s.yogaSwaps).toEqual({ 'd|short': 'a.md' })
    expect(s.exerciseFilter).toEqual({ ...START_FILTER, type: '', focus: 'core' })
    expect([s.logExercise, s.checkInExercise, s.minutesProperty]).toEqual([false, true, 'Exercise_Manual'])
    expect(loadSettings({}).exerciseFilter.type).toBe('yoga')
  })
})
