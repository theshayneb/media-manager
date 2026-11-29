import { describe, expect, it } from 'vitest'
import { awayCandidates, type PlexResource } from '../src/plex-resources'

const server = (name: string, home: string, extra: PlexResource['connections'] = []): PlexResource => ({
  name,
  provides: 'server',
  accessToken: `${name}-token`,
  connections: [
    { uri: `http://${home}:32400`, address: home, local: true },
    ...extra,
  ],
})

describe('awayCandidates', () => {
  it('tries your server from outside first, then through the relay, never its home address', () => {
    const resources = [
      { name: 'phone', provides: 'client,player' },
      server('GERALT', '192.168.1.182', [
        { uri: 'https://relay.example.plex.direct:8443', address: '1.2.3.4', relay: true },
        { uri: 'https://outside.example.plex.direct:22500', address: '108.0.0.1' },
      ]),
      server('Other', '10.0.0.5', [{ uri: 'https://other.example:32400', address: '9.9.9.9' }]),
    ]
    expect(awayCandidates(resources, 'http://192.168.1.182:32400', 'mine')).toEqual([
      { uri: 'https://outside.example.plex.direct:22500', token: 'GERALT-token', relay: false },
      { uri: 'https://relay.example.plex.direct:8443', token: 'GERALT-token', relay: true },
    ])
  })

  it('takes the only server when the home address matches none, and nothing when it can\'t tell', () => {
    const only = [server('GERALT', '10.0.0.2', [{ uri: 'https://r:8443', relay: true }])]
    expect(awayCandidates(only, '192.168.1.182:32400', 'mine').map(c => c.uri)).toEqual(['https://r:8443'])
    const two = [server('A', '10.0.0.2', [{ uri: 'https://a', relay: true }]), server('B', '10.0.0.3', [{ uri: 'https://b', relay: true }])]
    expect(awayCandidates(two, '192.168.1.182', 'mine')).toEqual([])
    expect(awayCandidates([], '192.168.1.182', 'mine')).toEqual([])
  })

  it('uses the account token when plex.tv gives none for the server', () => {
    const resources = [{ ...server('GERALT', '192.168.1.182', [{ uri: 'https://r', relay: true }]), accessToken: undefined }]
    expect(awayCandidates(resources, 'http://192.168.1.182:32400', 'mine')[0].token).toBe('mine')
  })
})
