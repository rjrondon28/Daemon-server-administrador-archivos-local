import fs from 'fs-extra'
import path from 'path'
import os from 'os'
import type { AgentDefinition } from '../protocol'

const AGENTS_DIR = path.join(os.homedir(), '.mservices', 'agents')

async function ensureDir(): Promise<void> {
  await fs.ensureDir(AGENTS_DIR)
}

export async function installAgent(agent: AgentDefinition): Promise<string> {
  await ensureDir()
  const filePath = path.join(AGENTS_DIR, `${agent.slug}.json`)
  await fs.writeFile(filePath, JSON.stringify(agent, null, 2), 'utf8')
  return filePath
}

export async function uninstallAgent(slug: string): Promise<void> {
  await ensureDir()
  const filePath = path.join(AGENTS_DIR, `${slug}.json`)
  await fs.remove(filePath)
}

export async function listAgents(): Promise<AgentDefinition[]> {
  await ensureDir()
  const entries = await fs.readdir(AGENTS_DIR, { withFileTypes: true })
  const result: AgentDefinition[] = []
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.json')) continue
    const p = path.join(AGENTS_DIR, e.name)
    try {
      const raw = await fs.readFile(p, 'utf8')
      result.push(JSON.parse(raw) as AgentDefinition)
    } catch {
      // skip malformed files
    }
  }
  return result
}
