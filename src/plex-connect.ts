// Reaching the Plex server for a check-in started by hand on the road: the home address first,
// then the addresses plex.tv knows for the server (outside, then Plex's relay). Nothing on the
// server, the router or plex.tv is changed; plex.tv is only asked for the list.

import { requestUrl } from 'obsidian'
import type { PlexNotesSettings } from './config'
import { PlexClient } from './plex'
import { awayCandidates, type PlexResource } from './plex-resources'
import { withTimeout } from './timeout'

/** A server that answered: its client, identity, and whether that's through Plex's relay. */
export interface PlexConnection {
  client: PlexClient
  machineId: string
  /** Reached at the address in the settings (at home). */
  home: boolean
  /** Reached through Plex's relay: fine for a few requests, too slow to read whole libraries. */
  relay: boolean
}

const HOME_WAIT = 10000
const ADDRESS_WAIT = 10000

export async function connectPlexAnywhere(settings: PlexNotesSettings, progress: (message: string) => void): Promise<PlexConnection> {
  const home = new PlexClient(settings.serverUrl, settings.token)
  try {
    const machineId = await withTimeout(home.machineIdentifier(), HOME_WAIT, 'no answer')
    return { client: home, machineId, home: true, relay: false }
  } catch {
    // Away from home: plex.tv knows the server's other addresses.
  }
  progress('Plex isn\'t answering at home; asking plex.tv how to reach it…')
  let resources: PlexResource[] = []
  try {
    const res = await withTimeout(requestUrl({
      url: 'https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1',
      headers: { Accept: 'application/json', 'X-Plex-Token': settings.token, 'X-Plex-Client-Identifier': 'media-manager-obsidian', 'X-Plex-Product': 'Media Manager' },
      throw: false,
    }), ADDRESS_WAIT, 'plex.tv didn\'t answer')
    if (res.status < 400 && Array.isArray(res.json)) resources = res.json as PlexResource[]
  } catch {
    // Left empty: said below.
  }
  for (const candidate of awayCandidates(resources, settings.serverUrl, settings.token)) {
    progress(candidate.relay ? 'trying Plex\'s relay…' : 'trying your server from outside…')
    const client = new PlexClient(candidate.uri, candidate.token)
    try {
      const machineId = await withTimeout(client.machineIdentifier(), ADDRESS_WAIT, 'no answer')
      return { client, machineId, home: false, relay: candidate.relay }
    } catch {
      // The next address.
    }
  }
  throw new Error(resources.length
    ? 'Plex didn\'t answer at home, from outside or through its relay'
    : 'Plex didn\'t answer at home, and plex.tv couldn\'t say how else to reach it')
}
