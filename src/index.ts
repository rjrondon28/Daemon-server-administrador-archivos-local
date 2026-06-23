#!/usr/bin/env node
import 'dotenv/config'
import chalk from 'chalk'
import { config } from './config'
import { generateToken, saveToken } from './token'
import { createServer } from './server'
import { cleanupAllTerminals } from './handlers/terminal'
import { cleanupAllWatchers } from './handlers/watch'

async function main(): Promise<void> {
  console.log(chalk.cyan('µServices.dev Daemon v1.0.0'))
  console.log(chalk.gray('─────────────────────────────'))

  // Generar y persistir el token de seguridad para esta sesión
  const token = generateToken()
  await saveToken(token, config.tokenFilePath)
  console.log(chalk.green('✓ Token de seguridad generado'))
  console.log(chalk.gray(`  Guardado en: ${config.tokenFilePath}`))

  // Crear y arrancar el servidor HTTP + WebSocket
  const server = createServer(token)

  server.listen(config.port, config.host, () => {
    console.log(chalk.green(`✓ Daemon activo en ws://${config.host}:${config.port}`))
    console.log(chalk.gray(`  Health check: http://${config.host}:${config.port}/health`))
    console.log(chalk.gray(`  Token HTTP:   http://${config.host}:${config.port}/daemon-token`))
  })

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        chalk.red(`\n✗ El puerto ${config.port} ya está en uso.`) +
        chalk.gray(`\n  Cambia DAEMON_PORT en .env o detén el proceso que lo ocupa.`)
      )
    } else {
      console.error(chalk.red('✗ Error en el servidor:'), err.message)
    }
    process.exit(1)
  })

  // Limpieza ordenada al recibir señal de terminación
  const shutdown = (): void => {
    console.log(chalk.yellow('\nDeteniendo daemon...'))
    cleanupAllTerminals()
    cleanupAllWatchers()
    server.close(() => {
      console.log(chalk.gray('Daemon detenido correctamente.'))
      process.exit(0)
    })
  }

  process.on('SIGINT',  shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch(err => {
  console.error(chalk.red('Error fatal:'), err)
  process.exit(1)
})
