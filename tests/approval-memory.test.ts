import { describe, expect, it } from 'vitest'
import { excludedByChoice, mustAskAgain, rememberChoice } from '../src/approval-memory'

describe('choices carried to the rest of a group', () => {
  it('keeps a property turned down even when its line has another kind of key', () => {
    const first = [{ key: 'update:Progress', label: 'Playtime' }, { key: 'fix:Genre', label: 'Genre' }]
    const remembered = rememberChoice(first, new Set(['update:Progress']))
    const later = [{ key: 'count:steam:Playtime', label: 'Playtime' }, { key: 'count:steamapp:Playtime', label: 'Playtime' }, { key: 'add:Genre', label: 'Genre' }]
    expect(excludedByChoice(later, remembered)).toEqual(['count:steam:Playtime', 'count:steamapp:Playtime'])
  })
  it('a choice between sources is carried by key, not as turning the property down', () => {
    const first = [{ key: 'count:steam:Playtime', label: 'Playtime' }, { key: 'count:steamapp:Playtime', label: 'Playtime' }]
    const remembered = rememberChoice(first, new Set(['count:steamapp:Playtime']))
    expect(remembered.labels.size).toBe(0)
    expect(excludedByChoice(first, remembered)).toEqual(['count:steamapp:Playtime'])
  })
  it('nothing unticked carries nothing', () => {
    const lines = [{ key: 'fix:Genre', label: 'Genre' }]
    expect(excludedByChoice(lines, rememberChoice(lines, new Set()))).toEqual([])
  })
})

describe('partly changed properties', () => {
  it('shows a later note again when it has a property you changed partly', () => {
    const first = [{ key: 'fix:Genre', label: 'Genre' }, { key: 'update:Status', label: 'Status' }]
    const remembered = rememberChoice(first, new Set(), { 'fix:Genre': ['Drama'] })
    expect(mustAskAgain([{ key: 'add:Genre', label: 'Genre' }], new Set(), remembered)).toBe(true)
    expect(mustAskAgain([{ key: 'update:Status', label: 'Status' }], new Set(), remembered)).toBe(false)
  })
  it('an edit to a line left unticked is no change', () => {
    const first = [{ key: 'fix:Genre', label: 'Genre' }]
    const remembered = rememberChoice(first, new Set(['fix:Genre']), { 'fix:Genre': ['Drama'] })
    expect(mustAskAgain(first, new Set(['fix:Genre']), remembered)).toBe(false)
  })
})
