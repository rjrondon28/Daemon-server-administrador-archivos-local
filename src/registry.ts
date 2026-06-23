import fs from 'fs-extra'
import path from 'path'
import os from 'os'

const BASE_DIR = path.join(os.homedir(), '.mservices')

function dirFor(type: 'skills' | 'agents'): string {
  return path.join(BASE_DIR, type)
}

export function getInstalledSlugs(type: 'skills' | 'agents'): string[] {
  const dir = dirFor(type)
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    return entries
      .filter((e) => e.isFile() && e.name.endsWith('.json'))
      .map((e) => e.name.replace(/\.json$/, ''))
  } catch {
    return []
  }
}

export function isInstalled(type: 'skills' | 'agents', slug: string): boolean {
  return getInstalledSlugs(type).includes(slug)
}
