import path from 'path'

/**
 * Resuelve y valida una ruta de forma segura.
 * Si se proporciona allowedBase, la ruta resultante debe estar
 * dentro de ese directorio (prevención de path traversal).
 */
export function safePath(requestedPath: string, allowedBase?: string): string {
  if (!path.isAbsolute(requestedPath)) {
    throw new Error(
      `Ruta inválida: "${requestedPath}" debe ser una ruta absoluta ` +
      `(ejemplo: C:\\MisProyectos\\mi-app  o  /home/usuario/mi-app)`
    )
  }

  const resolved = path.resolve(requestedPath)

  if (allowedBase) {
    const base = path.resolve(allowedBase)
    const separator = path.sep

    if (!resolved.startsWith(base + separator) && resolved !== base) {
      throw new Error('Acceso denegado: ruta fuera del directorio permitido')
    }
  }

  return resolved
}

/**
 * Lista de directorios del sistema que el daemon no debe tocar.
 * Cubre rutas críticas en Linux, macOS y Windows.
 */
const BLOCKED_PATHS = [
  '/etc',
  '/sys',
  '/proc',
  '/boot',
  '/dev',
  '/run',
  'C:\\Windows',
  'C:\\System32',
  'C:\\SysWOW64',
  'C:\\Program Files',
]

/**
 * Verifica si una ruta apunta a un directorio sensible del sistema.
 * Retorna true si la ruta debe ser bloqueada.
 */
export function isBlockedPath(p: string): boolean {
  const resolved = path.resolve(p).toLowerCase()
  return BLOCKED_PATHS.some(b => resolved.startsWith(b.toLowerCase()))
}
