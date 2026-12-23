import { describe, expect, it } from 'vitest'
import { artistKey, songKey } from '../src/song-key'

describe('songKey', () => {
  it('matches the same song across featured artists, versions and spelling', () => {
    expect(songKey('Mark Ronson', 'Uptown Funk (feat. Bruno Mars)')).toBe(songKey('Mark Ronson', 'Uptown Funk'))
    expect(songKey('The Beatles', 'Let It Be - Remastered 2009')).toBe(songKey('the beatles', 'Let It Be'))
    expect(songKey('Mark Ronson, Bruno Mars', 'Uptown Funk')).toBe(songKey('Mark Ronson', 'Uptown Funk'))
    expect(songKey('Simon & Garfunkel', 'Mrs. Robinson')).toBe(songKey('Simon & Garfunkel', 'Mrs Robinson'))
    expect(songKey('A', 'One')).not.toBe(songKey('A', 'Two'))
  })

  it('compares artists loosely', () => {
    expect(artistKey('Florence + the Machine')).toBe(artistKey('florence the machine'))
  })
})
