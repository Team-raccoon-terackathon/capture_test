import chokidar from 'chokidar'
import path from 'path'
import { config } from './config'
import { runAutomation, getAutomationStatus } from './automator'

console.log('[watcher] Started. Monitoring:', config.capturesDir)
console.log('[watcher] Target URL:', config.targetUrl)
console.log('[watcher] Press Ctrl+C to stop.\n')

const watcher = chokidar.watch(config.capturesDir, {
  persistent: true,
  ignoreInitial: true,   // 起動時の既存ファイルは無視
  // PNG の書き込みが完全に終わってから通知（書きかけファイルで起動しない）
  awaitWriteFinish: { stabilityThreshold: 800, pollInterval: 100 },
})

watcher.on('add', (filePath) => {
  if (!filePath.toLowerCase().endsWith('.png')) return

  const { isRunning } = getAutomationStatus()
  if (isRunning) {
    console.log(`[watcher] Queued (automation running): ${path.basename(filePath)}`)
    return
  }

  console.log(`[watcher] New capture → trigger: ${path.basename(filePath)}`)
  runAutomation(filePath).catch((err) => {
    if (err instanceof Error && err.message === 'already-running') return
    console.error('[watcher] Automation failed:', err)
  })
})

watcher.on('error', (err) => console.error('[watcher] Watch error:', err))

// Ctrl+C でクリーンシャットダウン
process.on('SIGINT', () => {
  console.log('\n[watcher] Shutting down...')
  watcher.close().then(() => process.exit(0))
})
