import { describe, expect, it } from 'vitest'
import { keptOut, leftOutAfter, namesToAdd, takenOut } from '../src/song-playlists'

describe('songs\' playlists in their notes', () => {
  it('a name seen before and gone now was taken out', () => {
    expect(takenOut(['Morning Mix', 'Road trip'], ['road trip'])).toEqual(['Morning Mix'])
    expect(takenOut(undefined, ['Morning Mix'])).toEqual([])
  })
  it('stays out for good until typed back in', () => {
    expect(leftOutAfter([], ['Morning Mix'], [])).toEqual(['Morning Mix'])
    expect(leftOutAfter(['Morning Mix'], [], ['Sad songs'])).toEqual(['Morning Mix'])
    expect(leftOutAfter(['Morning Mix'], [], ['morning mix'])).toEqual([])
  })
  it('adds Plex\'s playlists the note lacks, never one you took out', () => {
    expect(namesToAdd(['Road trip'], ['Road trip', 'Morning Mix', 'Sad songs'], ['Sad songs'])).toEqual(['Morning Mix'])
  })
  it('a Base leaves out a song you took its playlist out of', () => {
    expect(keptOut('Morning Mix', [], ['Morning Mix'], [])).toBe(true)
    expect(keptOut('Morning Mix', [], [], ['morning mix'])).toBe(true)
    expect(keptOut('Morning Mix', ['Morning Mix'], [], ['Morning Mix'])).toBe(false)
    // A new song, never named: goes in.
    expect(keptOut('Morning Mix', [], undefined, undefined)).toBe(false)
  })
})
