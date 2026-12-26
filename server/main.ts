import { fileURLToPath } from 'node:url'

import { createApp } from './app.ts'
import { gemini, modelCoach } from './coach.ts'
import { firestorePlans } from './plans.ts'
import { bucketVideos, cachedVideos } from './videos.ts'

const port = Number(process.env.PORT ?? 8080)
const { COACH_MODEL, COACH_PROJECT, SHARE_PLANS, VIDEO_BUCKET } = process.env
const server = createApp(fileURLToPath(new URL('../dist', import.meta.url)), {
  // deploy/go-live.sh turns these on. Without them the app runs with no Google account.
  plans: SHARE_PLANS === 'on' ? firestorePlans() : undefined,
  videos: VIDEO_BUCKET ? cachedVideos(bucketVideos(VIDEO_BUCKET)) : undefined,
  // deploy/ai-coach.sh turns this on. Each new plan costs money.
  coach: COACH_PROJECT ? modelCoach(gemini(COACH_PROJECT, COACH_MODEL)) : undefined,
})

server.listen(port, () => {
  console.log(JSON.stringify({ severity: 'INFO', message: `Listening on port ${port}` }))
})

// Google's database code can fail a second time in the background, after the request
// got its answer. Node would stop the whole app for that.
process.on('unhandledRejection', (error) => {
  console.error(JSON.stringify({ severity: 'ERROR', message: `Background error: ${String(error)}` }))
})

// Cloud Run sends SIGTERM before it stops an instance.
process.on('SIGTERM', () => {
  server.close(() => process.exit(0))
  server.closeIdleConnections()
})
