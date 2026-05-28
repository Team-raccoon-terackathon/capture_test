import { NextRequest, NextResponse } from 'next/server'
import { exec } from 'child_process'
import { mkdirSync, existsSync, writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { promisify } from 'util'

const execAsync = promisify(exec)

// Module-level state persists across requests in the same Node.js process.
// This is intentional — it acts as a lightweight in-process singleton.
let intervalId: ReturnType<typeof setInterval> | null = null
let captureCount = 0

const CAPTURES_DIR = join(process.cwd(), 'captures')
const INTERVAL_MS = 10_000

function ensureCapturesDir(): void {
  if (!existsSync(CAPTURES_DIR)) {
    mkdirSync(CAPTURES_DIR, { recursive: true })
  }
}

function timestampedPath(): string {
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  return join(CAPTURES_DIR, `capture-${ts}.png`)
}

async function captureScreen(): Promise<void> {
  const filePath = timestampedPath()

  if (process.platform === 'darwin') {
    // -x suppresses sound
    await execAsync(`screencapture -x "${filePath}"`)
  } else if (process.platform === 'win32') {
    // Write a temp .ps1 to avoid inline escaping issues with -Command.
    // Prepend ﻿ (UTF-8 BOM) so PowerShell 5.1 reads the file as UTF-8
    // instead of Shift-JIS — required when the path contains non-ASCII chars.
    const ps1Path = join(tmpdir(), `sc-${Date.now()}.ps1`)
    const normalized = filePath.replace(/\\/g, '/')
    const script =
      '﻿' +
      [
        'Add-Type -AssemblyName System.Windows.Forms',
        'Add-Type -AssemblyName System.Drawing',
        '$screen = [System.Windows.Forms.Screen]::PrimaryScreen',
        '$bmp = New-Object System.Drawing.Bitmap($screen.Bounds.Width, $screen.Bounds.Height)',
        '$g   = [System.Drawing.Graphics]::FromImage($bmp)',
        '$g.CopyFromScreen($screen.Bounds.Location, [System.Drawing.Point]::Empty, $screen.Bounds.Size)',
        `$bmp.Save("${normalized}")`,
        '$g.Dispose()',
        '$bmp.Dispose()',
      ].join('\r\n')

    writeFileSync(ps1Path, script, 'utf8')
    try {
      await execAsync(`powershell -ExecutionPolicy Bypass -File "${ps1Path}"`)
    } finally {
      try { unlinkSync(ps1Path) } catch { /* ignore cleanup errors */ }
    }
  } else {
    // Linux fallback — requires: apt install scrot
    await execAsync(`scrot "${filePath}"`)
  }

  captureCount++
}

// ── GET /api/capture — return current status ──────────────────────────────────
export async function GET() {
  return NextResponse.json({
    isRunning: intervalId !== null,
    captureCount,
    capturesDir: CAPTURES_DIR,
    platform: process.platform,
  })
}

// ── POST /api/capture — { action: 'start' | 'stop' } ─────────────────────────
export async function POST(request: NextRequest) {
  const body = await request.json() as { action?: string }
  const { action } = body

  if (action === 'start') {
    if (intervalId !== null) {
      // Already running — idempotent response
      return NextResponse.json({ message: 'Already running', isRunning: true, captureCount })
    }

    ensureCapturesDir()

    // First capture fires immediately so the user sees instant feedback
    try {
      await captureScreen()
    } catch (err) {
      return NextResponse.json(
        { error: `Initial capture failed: ${String(err)}` },
        { status: 500 },
      )
    }

    intervalId = setInterval(() => {
      captureScreen().catch((err) => {
        console.error('[screen-recorder] capture error:', err)
      })
    }, INTERVAL_MS)

    return NextResponse.json({ message: 'Started', isRunning: true, captureCount })
  }

  if (action === 'stop') {
    if (intervalId !== null) {
      clearInterval(intervalId)
      intervalId = null
    }
    return NextResponse.json({ message: 'Stopped', isRunning: false, captureCount })
  }

  return NextResponse.json({ error: `Unknown action: "${action}"` }, { status: 400 })
}
