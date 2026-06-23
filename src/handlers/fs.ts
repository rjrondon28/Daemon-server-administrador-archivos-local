import fs from 'fs-extra'
import path from 'path'
import { FileNode } from '../protocol'
import { safePath, isBlockedPath } from '../utils/pathSafety'

/** Límite de tamaño para lectura de archivos: 5 MB */
const MAX_FILE_BYTES = 5 * 1024 * 1024

/**
 * Lista el contenido de un directorio recursivamente.
 * depth controla cuántos niveles se descienden (por defecto 3).
 */
export async function listDirectory(dirPath: string, depth = 3): Promise<FileNode[]> {
  const resolved = safePath(dirPath)
  if (isBlockedPath(resolved)) {
    throw new Error(`Acceso denegado: "${resolved}" es un directorio del sistema`)
  }

  const stat = await fs.stat(resolved)
  if (!stat.isDirectory()) {
    throw new Error(`La ruta indicada no es un directorio: "${resolved}"`)
  }

  return readDir(resolved, depth)
}

async function readDir(dirPath: string, depth: number): Promise<FileNode[]> {
  if (depth <= 0) return []

  let entries: fs.Dirent[]
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true })
  } catch {
    return []
  }

  const nodes: FileNode[] = []

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name)
    let size: number | undefined
    let modified: string | undefined

    try {
      const st = await fs.stat(fullPath)
      size = st.size
      modified = st.mtime.toISOString()
    } catch {
      // Ignorar entradas a las que no se puede acceder
      continue
    }

    if (entry.isDirectory()) {
      const children = await readDir(fullPath, depth - 1)
      nodes.push({
        name: entry.name,
        type: 'folder',
        path: fullPath,
        modified,
        children,
      })
    } else {
      nodes.push({
        name: entry.name,
        type: 'file',
        path: fullPath,
        size,
        modified,
      })
    }
  }

  return nodes
}

/**
 * Lee el contenido de un archivo como texto UTF-8.
 * Lanza error si el archivo supera MAX_FILE_BYTES (5 MB).
 */
export async function readFile(filePath: string): Promise<string> {
  const resolved = safePath(filePath)
  if (isBlockedPath(resolved)) {
    throw new Error(`Acceso denegado: "${resolved}" es un archivo del sistema`)
  }

  const stat = await fs.stat(resolved)
  if (stat.isDirectory()) {
    throw new Error(`La ruta indicada es un directorio, no un archivo: "${resolved}"`)
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new Error(
      `Archivo demasiado grande: ${(stat.size / 1024 / 1024).toFixed(2)} MB (máx. 5 MB)`
    )
  }

  return fs.readFile(resolved, 'utf8')
}

/**
 * Escribe contenido en un archivo.
 * Crea los directorios intermedios si no existen.
 */
export async function writeFile(filePath: string, content: string): Promise<void> {
  const resolved = safePath(filePath)
  if (isBlockedPath(resolved)) {
    throw new Error(`Acceso denegado: no se puede escribir en "${resolved}"`)
  }

  await fs.ensureDir(path.dirname(resolved))
  await fs.writeFile(resolved, content, 'utf8')
}

/**
 * Crea un directorio de forma recursiva.
 */
export async function makeDir(dirPath: string): Promise<void> {
  const resolved = safePath(dirPath)
  if (isBlockedPath(resolved)) {
    throw new Error(`Acceso denegado: no se puede crear directorio en "${resolved}"`)
  }

  await fs.ensureDir(resolved)
}

/**
 * Elimina un archivo o directorio (recursivo).
 */
export async function deleteItem(itemPath: string): Promise<void> {
  const resolved = safePath(itemPath)
  if (isBlockedPath(resolved)) {
    throw new Error(`Acceso denegado: no se puede eliminar "${resolved}"`)
  }

  const exists = await fs.pathExists(resolved)
  if (!exists) {
    throw new Error(`No existe el elemento a eliminar: "${resolved}"`)
  }

  await fs.remove(resolved)
}

/**
 * Renombra o mueve un archivo o directorio.
 */
export async function renameItem(from: string, to: string): Promise<void> {
  const resolvedFrom = safePath(from)
  const resolvedTo   = safePath(to)

  if (isBlockedPath(resolvedFrom) || isBlockedPath(resolvedTo)) {
    throw new Error('Acceso denegado: operación de renombrado involucra rutas del sistema')
  }

  const exists = await fs.pathExists(resolvedFrom)
  if (!exists) {
    throw new Error(`Origen no encontrado: "${resolvedFrom}"`)
  }

  await fs.ensureDir(path.dirname(resolvedTo))
  await fs.move(resolvedFrom, resolvedTo, { overwrite: false })
}
