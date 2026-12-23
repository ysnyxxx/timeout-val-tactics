import { fileURLToPath } from 'node:url'

import { createApp } from './app.ts'

const port = Number(process.env.PORT ?? 8080)
const server = createApp(fileURLToPath(new URL('../dist', import.meta.url)))

server.listen(port, () => {
  console.log(JSON.stringify({ severity: 'INFO', message: `Listening on port ${port}` }))
})

// Cloud Run sends SIGTERM before it stops an instance.
process.on('SIGTERM', () => {
  server.close(() => process.exit(0))
  server.closeIdleConnections()
})
