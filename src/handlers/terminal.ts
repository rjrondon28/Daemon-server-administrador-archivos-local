import { WebSocket } from 'ws'

// node-pty requiere módulos nativos compilados. Si no está disponible,
// degradamos de forma controlada y notificamos al cliente.
let pty: typeof import('node-pty') | null = null

try {
  pty = require('node-pty') as typeof import('node-pty')
} catch (err) {
  console.warn(
    '[daemon] node-pty no está disponible. Las sesiones de terminal estarán deshabilitadas.\n' +
    '         Windows: npm install --global --production windows-build-tools\n' +
    '         macOS/Linux: instala build-essential / Xcode Command Line Tools'
  )
}

interface TermSession {
  pty: import('node-pty').IPty
  ws: WebSocket
  id: string
}

const sessions = new Map<string, TermSession>()

/**
 * Crea una nueva sesión de terminal (PTY).
 * Si node-pty no está disponible, envía un mensaje de error al cliente.
 */
export function createTerminal(
  termId: string,
  cwd: string,
  ws: WebSocket,
  shell?: string
): void {
  if (!pty) {
    ws.send(
      JSON.stringify({
        id: termId,
        type: 'error',
        message:
          'node-pty no está instalado o no pudo compilarse. ' +
          'En Windows ejecuta: npm install --global --production windows-build-tools. ' +
          'En macOS/Linux instala los build tools del sistema y reinstala el daemon.',
        code: 'PTY_UNAVAILABLE',
      })
    )
    return
  }

  if (sessions.has(termId)) {
    ws.send(
      JSON.stringify({
        id: termId,
        type: 'error',
        message: `Ya existe una sesión de terminal con id "${termId}"`,
        code: 'TERM_ALREADY_EXISTS',
      })
    )
    return
  }

  const defaultShell =
    process.platform === 'win32'
      ? 'powershell.exe'
      : process.env.SHELL || 'bash'

  let term: import('node-pty').IPty
  try {
    term = pty.spawn(shell || defaultShell, [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd,
      env: { ...process.env as Record<string, string>, TERM: 'xterm-256color' },
    })
  } catch (err) {
    ws.send(
      JSON.stringify({
        id: termId,
        type: 'error',
        message: `No se pudo crear la terminal: ${err instanceof Error ? err.message : String(err)}`,
        code: 'TERM_SPAWN_ERROR',
      })
    )
    return
  }

  term.onData((data) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ id: termId, type: 'term:output', termId, data }))
    }
  })

  term.onExit(({ exitCode }) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ id: termId, type: 'term:exit', termId, code: exitCode ?? 0 }))
    }
    sessions.delete(termId)
  })

  sessions.set(termId, { pty: term, ws, id: termId })
}

/** Envía texto a una sesión de terminal activa. */
export function writeToTerminal(termId: string, data: string): void {
  sessions.get(termId)?.pty.write(data)
}

/** Redimensiona la ventana de una sesión de terminal. */
export function resizeTerminal(termId: string, cols: number, rows: number): void {
  sessions.get(termId)?.pty.resize(cols, rows)
}

/** Termina una sesión de terminal por su id. */
export function killTerminal(termId: string): void {
  const session = sessions.get(termId)
  if (session) {
    session.pty.kill()
    sessions.delete(termId)
  }
}

/** Cierra todas las sesiones activas (llamado al apagar el daemon). */
export function cleanupAllTerminals(): void {
  sessions.forEach(s => s.pty.kill())
  sessions.clear()
}
