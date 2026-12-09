import { Platform } from 'obsidian'
import { accountId, collectionsByGame, localPlaytimes, parseVdf, steamFolders } from './steam-data'

interface NodeFs { existsSync(path: string): boolean, readFileSync(path: string, encoding: 'utf8'): string }
interface NodeOs { homedir(): string, platform(): string }

/**
 * Your Steam collections by game, read from the Steam client's files on this computer: desktop
 * only (null on phones, or when the file isn't found). `folder` is the Steam folder from the
 * settings; when empty, the usual places are tried.
 */
export function readSteamCollections(steamId: string, folder: string): Map<number, string[]> | null {
  if (!Platform.isDesktopApp) return null
  const load = (window as unknown as { require?: (id: string) => unknown }).require
  const fs = load?.('fs') as NodeFs | undefined
  const os = load?.('os') as NodeOs | undefined
  if (!fs || !os) return null
  const folders = folder.trim() ? [folder.trim()] : steamFolders(os.platform(), os.homedir())
  const separator = os.platform() === 'win32' ? '\\' : '/'
  for (const steam of folders) {
    const path = [steam.replace(/[\\/]+$/, ''), 'userdata', accountId(steamId), 'config', 'cloudstorage', 'cloud-storage-namespace-1.json'].join(separator)
    try {
      if (!fs.existsSync(path)) continue
      return collectionsByGame(JSON.parse(fs.readFileSync(path, 'utf8')))
    } catch (err) {
      console.warn('Media Manager: could not read Steam collections from', path, err)
    }
  }
  return null
}

/**
 * The playtime the Steam app on this computer shows for each game (minutes, by app ID), from its
 * own files: desktop only (null on phones, or when the file isn't found).
 */
export function readLocalPlaytimes(steamId: string, folder: string): Map<number, number> | null {
  return localPlaytimeFile(steamId, folder).times
}

/** Where the Steam app's playtimes were looked for, the file read (if any) and what it says. */
export function localPlaytimeFile(steamId: string, folder: string): { tried: string[], path: string | null, times: Map<number, number> | null, error?: string } {
  const tried: string[] = []
  if (!Platform.isDesktopApp) return { tried, path: null, times: null }
  const load = (window as unknown as { require?: (id: string) => unknown }).require
  const fs = load?.('fs') as NodeFs | undefined
  const os = load?.('os') as NodeOs | undefined
  if (!fs || !os) return { tried, path: null, times: null }
  const folders = folder.trim() ? [folder.trim()] : steamFolders(os.platform(), os.homedir())
  const separator = os.platform() === 'win32' ? '\\' : '/'
  let error: string | undefined
  for (const steam of folders) {
    const path = [steam.replace(/[\\/]+$/, ''), 'userdata', accountId(steamId), 'config', 'localconfig.vdf'].join(separator)
    tried.push(path)
    try {
      if (!fs.existsSync(path)) continue
      return { tried, path, times: localPlaytimes(parseVdf(fs.readFileSync(path, 'utf8'))) }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err)
      console.warn('Media Manager: could not read Steam playtimes from', path, err)
    }
  }
  return { tried, path: null, times: null, error }
}
