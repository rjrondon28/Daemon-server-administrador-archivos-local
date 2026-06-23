import fs from 'fs-extra'
import path from 'path'
import os from 'os'
import vm from 'vm'
import type { InstalledSkill, InstalledAgent } from '../protocol'

const BASE_DIR = path.join(os.homedir(), '.mservices')
const SKILLS_DIR = path.join(BASE_DIR, 'skills')
const AGENTS_DIR = path.join(BASE_DIR, 'agents')

const MAX_CHAIN_DEPTH = 5

interface SkillMeta {
  nextSkill?: string
}

async function readSkillMeta(skillId: string): Promise<SkillMeta> {
  const metaPath = path.join(SKILLS_DIR, `${skillId}.meta.json`)
  try {
    const raw = await fs.readFile(metaPath, 'utf8')
    return JSON.parse(raw) as SkillMeta
  } catch {
    return {}
  }
}

export async function installSkill(
  skillId: string,
  code: string,
  nextSkill?: string
): Promise<string> {
  await fs.ensureDir(SKILLS_DIR)
  const filePath = path.join(SKILLS_DIR, `${skillId}.js`)
  await fs.writeFile(filePath, code, 'utf8')
  const meta: SkillMeta = nextSkill ? { nextSkill } : {}
  await fs.writeFile(
    path.join(SKILLS_DIR, `${skillId}.meta.json`),
    JSON.stringify(meta),
    'utf8'
  )
  return filePath
}

export async function listSkills(): Promise<InstalledSkill[]> {
  await fs.ensureDir(SKILLS_DIR)
  const entries = await fs.readdir(SKILLS_DIR, { withFileTypes: true })
  const result: InstalledSkill[] = []
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.js')) continue
    const p = path.join(SKILLS_DIR, e.name)
    const stat = await fs.stat(p)
    result.push({ id: e.name.replace('.js', ''), path: p, modified: stat.mtime.toISOString() })
  }
  return result
}

export async function runSkill(
  skillId: string,
  input: Record<string, unknown>
): Promise<{ output: unknown; stdout: string }> {
  const filePath = path.join(SKILLS_DIR, `${skillId}.js`)
  if (!(await fs.pathExists(filePath))) {
    throw new Error(`Skill "${skillId}" no encontrada en ${SKILLS_DIR}`)
  }
  const code = await fs.readFile(filePath, 'utf8')
  const logs: string[] = []
  const sandbox = {
    input,
    console: {
      log: (...a: unknown[]) => logs.push(a.join(' ')),
      error: (...a: unknown[]) => logs.push(a.join(' ')),
    },
    require: undefined as unknown,
    process: undefined as unknown,
    __output: undefined as unknown,
  }
  const wrapped = `(function(input, console) { ${code}\n })(input, console)`
  const script = new vm.Script(wrapped)
  const ctx = vm.createContext(sandbox)
  let output: unknown
  try {
    output = script.runInContext(ctx, { timeout: 5000 })
  } catch (e) {
    throw new Error(`Error al ejecutar skill "${skillId}": ${e instanceof Error ? e.message : String(e)}`)
  }
  return { output: output ?? null, stdout: logs.join('\n') }
}

export interface SkillChainResult {
  skillId: string
  output: unknown
  stdout: string
  error: string | null
}

export async function runSkillChain(
  skillId: string,
  input: Record<string, unknown>,
  depth = 0
): Promise<SkillChainResult[]> {
  if (depth >= MAX_CHAIN_DEPTH) {
    return [{ skillId, output: null, stdout: '', error: `Chain depth limit reached (max ${MAX_CHAIN_DEPTH})` }]
  }

  let stepResult: SkillChainResult
  try {
    const { output, stdout } = await runSkill(skillId, input)
    stepResult = { skillId, output, stdout, error: null }
  } catch (e) {
    stepResult = {
      skillId,
      output: null,
      stdout: '',
      error: e instanceof Error ? e.message : String(e),
    }
  }

  const results: SkillChainResult[] = [stepResult]

  // Only continue the chain if the current step did not error
  if (stepResult.error === null) {
    const meta = await readSkillMeta(skillId)
    if (meta.nextSkill) {
      const nextResults = await runSkillChain(meta.nextSkill, input, depth + 1)
      results.push(...nextResults)
    }
  }

  return results
}

export async function installAgent(agentId: string, config: string): Promise<string> {
  await fs.ensureDir(AGENTS_DIR)
  JSON.parse(config)
  const filePath = path.join(AGENTS_DIR, `${agentId}.json`)
  await fs.writeFile(filePath, config, 'utf8')
  return filePath
}

export async function listAgents(): Promise<InstalledAgent[]> {
  await fs.ensureDir(AGENTS_DIR)
  const entries = await fs.readdir(AGENTS_DIR, { withFileTypes: true })
  const result: InstalledAgent[] = []
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.json')) continue
    const p = path.join(AGENTS_DIR, e.name)
    const stat = await fs.stat(p)
    let config: unknown = {}
    try { config = JSON.parse(await fs.readFile(p, 'utf8')) } catch {}
    result.push({ id: e.name.replace('.json', ''), path: p, config, modified: stat.mtime.toISOString() })
  }
  return result
}
