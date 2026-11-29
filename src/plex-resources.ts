// Finding the Plex server away from home: plex.tv lists, for the signed-in account, each server and
// the addresses it can be reached at (home, outside, and Plex's relay). Pure, so it can be tested;
// the requests are in plex-connect.ts.

/** One address of a server, as plex.tv's resources list gives it. */
export interface PlexResourceConnection {
  uri: string
  address?: string
  local?: boolean
  relay?: boolean
}

/** One device on the account, as plex.tv's resources list gives it. */
export interface PlexResource {
  name?: string
  provides?: string
  clientIdentifier?: string
  accessToken?: string
  connections?: PlexResourceConnection[]
}

/** An address to try, with the token to use there. */
export interface PlexCandidate {
  uri: string
  token: string
  relay: boolean
}

/**
 * The addresses to try for the server set up in the plugin, outside ones first and the relay last
 * (home ones are left out: the home address was tried already). The server is the one with an
 * address on the home address's host, else the only server on the account.
 */
export function awayCandidates(resources: PlexResource[], homeUrl: string, fallbackToken: string): PlexCandidate[] {
  const servers = resources.filter(r => (r.provides ?? '').split(',').includes('server'))
  let host = ''
  try {
    host = new URL(/^https?:\/\//i.test(homeUrl) ? homeUrl : `http://${homeUrl}`).hostname
  } catch {
    host = ''
  }
  const server = servers.find(s => (s.connections ?? []).some(c => c.address === host)) ?? (servers.length === 1 ? servers[0] : undefined)
  if (!server) return []
  const token = server.accessToken || fallbackToken
  const away = (server.connections ?? []).filter(c => !c.local && c.uri)
  const ordered = [...away.filter(c => !c.relay), ...away.filter(c => c.relay)]
  return ordered.map(c => ({ uri: c.uri, token, relay: Boolean(c.relay) }))
}
