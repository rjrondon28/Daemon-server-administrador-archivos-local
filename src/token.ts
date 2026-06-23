import crypto from 'crypto'
import fs from 'fs-extra'
import path from 'path'

/**
 * Genera un token aleatorio de 32 bytes en hex (64 caracteres).
 * Se crea en cada arranque del daemon para rotar credenciales automáticamente.
 */
export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

/**
 * Guarda el token en la ruta indicada.
 * El archivo se crea con permisos 0o600 (solo el owner puede leerlo/escribirlo).
 */
export async function saveToken(token: string, filePath: string): Promise<void> {
  await fs.ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, token, { mode: 0o600 })
}

/**
 * Lee el token almacenado en disco.
 * Retorna null si el archivo no existe o hay un error de lectura.
 */
export async function readToken(filePath: string): Promise<string | null> {
  try {
    return (await fs.readFile(filePath, 'utf8')).trim()
  } catch {
    return null
  }
}
