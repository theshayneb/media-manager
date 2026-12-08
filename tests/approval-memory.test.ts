import { describe, expect, it } from 'vitest'
import { excludedByChoice, rememberChoice } from '../src/approval-memory'

describe('choices carried to the rest of a group', () => {
  it('keeps a property turned down even when its line has another kind of key', () => {
    const first = [{ key: 'update:Progress', label: 'Progress' }, { key: 'fix:Genre', label: 'Genre' }]
    const remembered = rememberChoice(first, new Set(['update:Progress']))
    const later = [{ key: 'count:plex:Progress', label: 'Progress' }, { key: 'count:lastfm:Progress', label: 'Progress' }, { key: 'add:Genre', label: 'Genre' }]
    expect(excludedByChoice(later, remembered)).toEqual(['count:plex:Progress', 'count:lastfm:Progress'])
  })
  it('a choice between sources is carried by key, not as turning the property down', () => {
    const first = [{ key: 'count:plex:Progress', label: 'Progress' }, { key: 'count:lastfm:Progress', label: 'Progress' }]
    const remembered = rememberChoice(first, new Set(['count:lastfm:Progress']))
    expect(remembered.labels.size).toBe(0)
    expect(excludedByChoice(first, remembered)).toEqual(['count:lastfm:Progress'])
  })
  it('nothing unticked carries nothing', () => {
    const lines = [{ key: 'fix:Genre', label: 'Genre' }]
    expect(excludedByChoice(lines, rememberChoice(lines, new Set()))).toEqual([])
  })
})
