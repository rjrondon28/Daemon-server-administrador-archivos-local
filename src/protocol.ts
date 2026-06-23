// Requests del cliente al daemon
export type DaemonRequest =
  | { id: string; type: 'ping' }
  | { id: string; type: 'fs:list';    path: string }
  | { id: string; type: 'fs:read';    path: string }
  | { id: string; type: 'fs:write';   path: string; content: string }
  | { id: string; type: 'fs:mkdir';   path: string }
  | { id: string; type: 'fs:delete';  path: string }
  | { id: string; type: 'fs:rename';  from: string; to: string }
  | { id: string; type: 'fs:watch';   path: string }
  | { id: string; type: 'fs:unwatch'; path: string }
  | { id: string; type: 'term:create'; termId: string; cwd: string; shell?: string }
  | { id: string; type: 'term:input';  termId: string; data: string }
  | { id: string; type: 'term:resize'; termId: string; cols: number; rows: number }
  | { id: string; type: 'term:kill';   termId: string }
  | { id: string; type: 'editor:open'; path: string; editor: string }
  | { id: string; type: 'skill:run';     skillId: string; input: Record<string, unknown> }
  | { id: string; type: 'skill:chain';  skillId: string; input: Record<string, unknown> }
  | { id: string; type: 'skill:install'; skillId: string; code: string; nextSkill?: string }
  | { id: string; type: 'skill:list' }
  | { id: string; type: 'agent:install'; agent: AgentDefinition }
  | { id: string; type: 'agent:uninstall'; slug: string }
  | { id: string; type: 'agent:list' }
  | { id: string; type: 'repomix:run'; cwd: string; compress?: boolean }
  | { id: string; type: 'fs:search';  path: string; query: string }
  | { id: string; type: 'zip:export'; path: string }
  | { id: string; type: 'fs:roots' }

// Responses y eventos del daemon al cliente
export type DaemonResponse =
  | { id: string; type: 'pong' }
  | { id: string; type: 'fs:list:ok';   nodes: FileNode[] }
  | { id: string; type: 'fs:read:ok';   content: string }
  | { id: string; type: 'fs:write:ok' }
  | { id: string; type: 'fs:mkdir:ok' }
  | { id: string; type: 'fs:delete:ok' }
  | { id: string; type: 'fs:rename:ok' }
  | { id: string; type: 'fs:watch:ok' }
  | { id: string; type: 'fs:event';     event: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'; path: string }
  | { id: string; type: 'term:created'; termId: string }
  | { id: string; type: 'term:output';  termId: string; data: string }
  | { id: string; type: 'term:exit';    termId: string; code: number }
  | { id: string; type: 'editor:ok' }
  | { id: string; type: 'error';        message: string; code?: string }
  | { id: string; type: 'skill:run:ok';     output: unknown; stdout: string }
  | { id: string; type: 'skill:chain:ok';  results: Array<{ skillId: string; output: unknown; stdout: string; error: string | null }> }
  | { id: string; type: 'skill:install:ok'; path: string }
  | { id: string; type: 'skill:list:ok';    skills: InstalledSkill[] }
  | { id: string; type: 'agent:install:ok'; path: string }
  | { id: string; type: 'agent:uninstall:ok' }
  | { id: string; type: 'agent:list:ok';    agents: AgentDefinition[] }
  | { id: string; type: 'repomix:run:ok';   outputPath: string; sizeKb: number }
  | { id: string; type: 'fs:search:ok';    results: Array<{ file: string; line: number; text: string }> }
  | { id: string; type: 'zip:export:ok';   outputPath: string; sizeKb: number }
  | { id: string; type: 'fs:roots:ok'; homeDir: string; platform: string; roots: string[]; suggestions: string[] }

export interface FileNode {
  name: string
  type: 'file' | 'folder'
  path: string       // ruta absoluta
  size?: number
  modified?: string  // ISO date
  children?: FileNode[]
}

export interface InstalledSkill {
  id: string
  path: string
  modified: string
}

export interface InstalledAgent {
  id: string
  path: string
  config: unknown
  modified: string
}

export interface AgentDefinition {
  slug: string
  name: string
  description?: string
  system_prompt?: string
  category?: string
  icon?: string
  [key: string]: unknown
}
