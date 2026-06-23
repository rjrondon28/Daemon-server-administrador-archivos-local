import http from 'http'
import { WebSocketServer, WebSocket } from 'ws'
import { config } from './config'
import { DaemonRequest } from './protocol'
import * as fsHandler      from './handlers/fs'
import * as termHandler    from './handlers/terminal'
import * as watchHandler   from './handlers/watch'
import * as skillsHandler  from './handlers/skills'
import * as agentsHandler  from './handlers/agents'

const DAEMON_VERSION = '1.0.0'

/** Orígenes permitidos para CORS — localhost y cualquier origen HTTPS */
function isAllowedOrigin(origin: string): boolean {
  return (
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.startsWith('https://')
  )
}

/** IPs de loopback aceptadas para conexiones WebSocket */
const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

/**
 * Crea y retorna el servidor HTTP+WS del daemon.
 * token: secreto que el cliente debe presentar en el query-string `?token=`.
 */
export function createServer(token: string): http.Server {
  // ── HTTP ──────────────────────────────────────────────────────────────────
  const httpServer = http.createServer((req, res) => {
    const origin = req.headers.origin || ''

    // Bloquear peticiones de orígenes no locales
    if (origin && !isAllowedOrigin(origin)) {
      res.writeHead(403)
      res.end()
      return
    }

    // Cabeceras CORS comunes
    const corsHeaders: Record<string, string> = {
      'Access-Control-Allow-Origin':  origin || '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }

    if (req.method === 'OPTIONS') {
      // Private Network Access: Chrome requiere este header para permitir
      // que un sitio HTTPS acceda a recursos en red local (127.0.0.1)
      res.writeHead(204, {
        ...corsHeaders,
        'Access-Control-Allow-Private-Network': 'true',
      })
      res.end()
      return
    }

    // GET /daemon-token — entrega el token al frontend local
    if (req.url === '/daemon-token' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...corsHeaders })
      res.end(JSON.stringify({ token, port: config.port }))
      return
    }

    // GET /health — comprobación rápida de estado
    if (req.url === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...corsHeaders })
      res.end(JSON.stringify({ status: 'ok', version: DAEMON_VERSION }))
      return
    }

    res.writeHead(404)
    res.end()
  })

  // ── WebSocket ──────────────────────────────────────────────────────────────
  const wss = new WebSocketServer({ server: httpServer })

  wss.on('connection', (ws: WebSocket, req) => {
    // Solo aceptar conexiones desde loopback
    const clientIp = req.socket.remoteAddress || ''
    if (!LOOPBACK_IPS.has(clientIp)) {
      ws.close(1008, 'Solo se permiten conexiones locales')
      return
    }

    // Validar token en el query-string
    const url = new URL(req.url || '/', `http://${req.headers.host}`)
    const clientToken = url.searchParams.get('token')
    if (clientToken !== token) {
      ws.close(1008, 'Token inválido')
      return
    }

    console.log(`[daemon] Cliente conectado desde ${clientIp}`)

    ws.on('message', (raw) => {
      void handleMessage(ws, raw.toString())
    })

    ws.on('close', () => {
      console.log('[daemon] Cliente desconectado')
      void watchHandler.closeWatchersForClient(ws)
    })

    ws.on('error', (err) => {
      console.error('[daemon] Error en WebSocket:', err.message)
    })
  })

  return httpServer
}

// ── Dispatch de mensajes ────────────────────────────────────────────────────

async function handleMessage(ws: WebSocket, raw: string): Promise<void> {
  let req: DaemonRequest

  try {
    req = JSON.parse(raw) as DaemonRequest
  } catch {
    ws.send(JSON.stringify({ id: 'unknown', type: 'error', message: 'JSON inválido' }))
    return
  }

  const send = (data: object) =>
    ws.send(JSON.stringify({ id: req.id, ...data }))

  const sendError = (message: string, code?: string) =>
    send({ type: 'error', message, code })

  try {
    switch (req.type) {
      // ── Ping ─────────────────────────────────────────────────────────────
      case 'ping':
        send({ type: 'pong' })
        break

      // ── Sistema de archivos ───────────────────────────────────────────────
      case 'fs:list': {
        const nodes = await fsHandler.listDirectory(req.path)
        send({ type: 'fs:list:ok', nodes })
        break
      }

      case 'fs:read': {
        const content = await fsHandler.readFile(req.path)
        send({ type: 'fs:read:ok', content })
        break
      }

      case 'fs:write':
        await fsHandler.writeFile(req.path, req.content)
        send({ type: 'fs:write:ok' })
        break

      case 'fs:mkdir':
        await fsHandler.makeDir(req.path)
        send({ type: 'fs:mkdir:ok' })
        break

      case 'fs:delete':
        await fsHandler.deleteItem(req.path)
        send({ type: 'fs:delete:ok' })
        break

      case 'fs:rename':
        await fsHandler.renameItem(req.from, req.to)
        send({ type: 'fs:rename:ok' })
        break

      case 'fs:watch':
        await watchHandler.watchDirectory(req.path, ws)
        send({ type: 'fs:watch:ok' })
        break

      case 'fs:unwatch':
        await watchHandler.unwatchDirectory(req.path)
        send({ type: 'fs:watch:ok' })
        break

      // ── Terminal ──────────────────────────────────────────────────────────
      case 'term:create':
        termHandler.createTerminal(req.termId, req.cwd, ws, req.shell)
        send({ type: 'term:created', termId: req.termId })
        break

      case 'term:input':
        termHandler.writeToTerminal(req.termId, req.data)
        break

      case 'term:resize':
        termHandler.resizeTerminal(req.termId, req.cols, req.rows)
        break

      case 'term:kill':
        termHandler.killTerminal(req.termId)
        break

      // ── Editor externo ────────────────────────────────────────────────────
      case 'editor:open': {
        const { spawn } = await import('child_process')
        await new Promise<void>((resolve, reject) => {
          const child = spawn(req.editor, [req.path], {
            detached: true,
            stdio: 'ignore',
            shell: true,  // needed on Windows where editors are .cmd scripts
          })
          child.on('error', reject)
          // Give it 300 ms — if it hasn't errored by then, assume success
          setTimeout(resolve, 300)
          child.unref()
        })
        send({ type: 'editor:ok' })
        break
      }

      // ── Skills ───────────────────────────────────────────────────────────
      case 'skill:run': {
        const result = await skillsHandler.runSkill(req.skillId, req.input)
        send({ type: 'skill:run:ok', output: result.output, stdout: result.stdout })
        break
      }

      case 'skill:chain': {
        const chainResults = await skillsHandler.runSkillChain(req.skillId, req.input)
        send({ type: 'skill:chain:ok', results: chainResults })
        break
      }

      case 'skill:install': {
        const p = await skillsHandler.installSkill(req.skillId, req.code, req.nextSkill)
        send({ type: 'skill:install:ok', path: p })
        break
      }

      case 'skill:list': {
        const skills = await skillsHandler.listSkills()
        send({ type: 'skill:list:ok', skills })
        break
      }

      // ── Agentes locales ──────────────────────────────────────────────────
      case 'agent:install': {
        const p = await agentsHandler.installAgent(req.agent)
        send({ type: 'agent:install:ok', path: p })
        break
      }

      case 'agent:uninstall': {
        await agentsHandler.uninstallAgent(req.slug)
        send({ type: 'agent:uninstall:ok' })
        break
      }

      case 'agent:list': {
        const agents = await agentsHandler.listAgents()
        send({ type: 'agent:list:ok', agents })
        break
      }

      // ── Repomix ──────────────────────────────────────────────────────────
      case 'repomix:run': {
        const { exec } = await import('child_process')
        const { stat } = await import('fs/promises')
        const outputFile = 'repomix-output.xml'
        const compress = req.compress !== false
        const cmd = `npx --yes repomix ${compress ? '--compress' : ''} --output ${outputFile} --ignore "node_modules,dist,build,.git,*.lock,*.log,package-lock.json,yarn.lock"`
        await new Promise<void>((resolve, reject) => {
          exec(cmd, { cwd: req.cwd, timeout: 120_000 }, (err, _stdout, stderr) => {
            if (err) reject(new Error(stderr?.slice(0, 300) || err.message))
            else resolve()
          })
        })
        const outputPath = `${req.cwd}/${outputFile}`.replace(/\\/g, '/')
        const stats = await stat(outputPath).catch(() => null)
        const sizeKb = stats ? Math.round(stats.size / 1024) : 0
        send({ type: 'repomix:run:ok', outputPath, sizeKb })
        break
      }

      // ── Exportar ZIP ─────────────────────────────────────────────────────
      case 'zip:export': {
        const archiver = (await import('archiver')).default
        const { createWriteStream } = await import('fs')
        const { stat } = await import('fs/promises')
        const path = await import('path')

        const outputFile = path.join(req.path, 'project-export.zip')
        await new Promise<void>((resolve, reject) => {
          const output = createWriteStream(outputFile)
          const archive = archiver('zip', { zlib: { level: 6 } })
          output.on('close', resolve)
          archive.on('error', reject)
          archive.pipe(output)
          archive.glob('**/*', {
            cwd: req.path,
            ignore: ['node_modules/**', '.git/**', 'dist/**', 'build/**', '*.zip', '*.log'],
          })
          archive.finalize()
        })
        const stats = await stat(outputFile)
        const sizeKb = Math.round(stats.size / 1024)
        send({ type: 'zip:export:ok', outputPath: outputFile.replace(/\\/g, '/'), sizeKb })
        break
      }

      // ── Búsqueda de contenido en archivos ───────────────────────────────────
      case 'fs:search': {
        const { readdir, readFile, stat } = await import('fs/promises')
        const path = await import('path')
        const results: Array<{ file: string; line: number; text: string }> = []
        const IGNORE = ['node_modules', '.git', 'dist', 'build', '.next']
        const searchQuery = req.query
        const searchPath  = req.path

        async function searchDir(dir: string): Promise<void> {
          const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
          for (const e of entries) {
            if (IGNORE.includes(e.name)) continue
            const full = path.join(dir, e.name)
            if (e.isDirectory()) { await searchDir(full); continue }
            const s = await stat(full).catch(() => null)
            if (!s || s.size > 500_000) continue
            const content = await readFile(full, 'utf-8').catch(() => '')
            const lines = content.split('\n')
            lines.forEach((text, i) => {
              if (text.toLowerCase().includes(searchQuery.toLowerCase())) {
                results.push({ file: full.replace(/\\/g, '/'), line: i + 1, text: text.trim().slice(0, 120) })
              }
            })
          }
        }

        await searchDir(searchPath)
        send({ type: 'fs:search:ok', results: results.slice(0, 200) })
        break
      }

      // ── Raíces del sistema de archivos ─────────────────────────────────────
      case 'fs:roots': {
        const os   = await import('os')
        const plat = process.platform
        const home = os.homedir()

        let roots: string[]
        if (plat === 'win32') {
          // Detectar unidades disponibles via WMIC
          const { execSync } = await import('child_process')
          try {
            const out = execSync('wmic logicaldisk get caption', { encoding: 'utf8', timeout: 3000 })
            roots = out.split('\n')
              .map((l: string) => l.trim())
              .filter((l: string) => /^[A-Z]:$/.test(l))
              .map((d: string) => d + '\\')
          } catch {
            roots = ['C:\\']
          }
        } else {
          roots = ['/']
        }

        const sep = plat === 'win32' ? '\\' : '/'
        const suggestions = [
          home,
          `${home}${sep}Projects`,
          `${home}${sep}projects`,
          `${home}${sep}Desktop`,
          `${home}${sep}Documents`,
          plat === 'darwin' ? `${home}${sep}Developer` : null,
        ].filter((s): s is string => {
          if (!s) return false
          try {
            const { statSync } = require('fs')
            return statSync(s).isDirectory()
          } catch { return false }
        })

        send({ type: 'fs:roots:ok', homeDir: home, platform: plat, roots, suggestions })
        break
      }

      default:
        sendError('Tipo de mensaje desconocido')
    }
  } catch (err) {
    sendError(err instanceof Error ? err.message : 'Error interno del daemon')
  }
}
