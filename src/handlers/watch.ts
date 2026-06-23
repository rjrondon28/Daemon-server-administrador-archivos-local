import * as parcelWatcher from '@parcel/watcher'
import { WebSocket } from 'ws'

interface WatcherEntry {
  subscription: parcelWatcher.AsyncSubscription
  ws: WebSocket  // mutable — updated on client reconnect
}

const watchers = new Map<string, WatcherEntry>()

// Map @parcel/watcher event types to the protocol's fs:event types
const EVENT_MAP: Record<parcelWatcher.EventType, string> = {
  create: 'add',
  update: 'change',
  delete: 'unlink',
}

/**
 * Inicia (o reactiva) la vigilancia de un directorio usando @parcel/watcher.
 * Usa APIs nativas del OS (ReadDirectoryChangesW en Windows) — sin polling,
 * sin intervalos. Solo dispara cuando hay un cambio real en disco.
 * Si el path ya está vigilado, actualiza el ws destino (soporta reconexiones).
 */
export async function watchDirectory(watchPath: string, ws: WebSocket): Promise<void> {
  const existing = watchers.get(watchPath)
  if (existing) {
    existing.ws = ws  // update ws on reconnect
    return
  }

  const entry: WatcherEntry = { subscription: null as unknown as parcelWatcher.AsyncSubscription, ws }

  const subscription = await parcelWatcher.subscribe(
    watchPath,
    (err, events) => {
      if (err) {
        console.error('[watch] Error en watcher:', err)
        return
      }
      const currentWs = entry.ws
      if (currentWs.readyState !== currentWs.OPEN) return

      for (const event of events) {
        // Skip hidden files and node_modules
        if (/[/\\]\./.test(event.path) || event.path.includes('node_modules')) continue
        const fsEventType = EVENT_MAP[event.type] ?? 'change'
        // Distinguish file vs directory for 'add'/'unlink'
        let type = fsEventType
        if (event.type === 'create') type = 'add'
        if (event.type === 'delete') type = 'unlink'
        currentWs.send(
          JSON.stringify({
            id: `watch-${Date.now()}`,
            type: 'fs:event',
            event: type,
            path: event.path,
          })
        )
      }
    },
    {
      ignore: ['node_modules', '.git', '.DS_Store'],
    }
  )

  entry.subscription = subscription
  watchers.set(watchPath, entry)
}

/**
 * Cierra todos los watchers asociados a un WebSocket específico.
 * Llamado cuando el cliente se desconecta.
 */
export async function closeWatchersForClient(ws: WebSocket): Promise<void> {
  for (const [path, entry] of watchers.entries()) {
    if (entry.ws === ws) {
      await entry.subscription.unsubscribe().catch(() => undefined)
      watchers.delete(path)
    }
  }
}

/**
 * Detiene la observación de un path previamente registrado.
 */
export async function unwatchDirectory(watchPath: string): Promise<void> {
  const entry = watchers.get(watchPath)
  if (entry) {
    await entry.subscription.unsubscribe().catch(() => undefined)
    watchers.delete(watchPath)
  }
}

/**
 * Cierra todos los watchers activos (llamado al apagar el daemon).
 */
export async function cleanupAllWatchers(): Promise<void> {
  for (const entry of watchers.values()) {
    await entry.subscription.unsubscribe().catch(() => undefined)
  }
  watchers.clear()
}
