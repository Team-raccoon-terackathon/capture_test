import { NextRequest, NextResponse } from 'next/server'
import path from 'path'

// playwright は Node.js ランタイムが必要（Edge では動かない）
export const runtime = 'nodejs'

// ── GET /api/automate — ステータス確認 ────────────────────────────────────────
export async function GET() {
  const { getAutomationStatus } = await import('../../../scripts/automator')
  return NextResponse.json(getAutomationStatus())
}

// ── POST /api/automate — 手動トリガー ────────────────────────────────────────
export async function POST(_req: NextRequest) {
  const { runAutomation, getAutomationStatus } = await import('../../../scripts/automator')

  const { isRunning } = getAutomationStatus()
  if (isRunning) {
    return NextResponse.json({ error: 'Already running' }, { status: 409 })
  }

  // レスポンスをすぐ返してからバックグラウンドで実行
  const trigger = path.join(process.cwd(), 'captures', `manual-${Date.now()}.png`)
  runAutomation(trigger).catch((err) => {
    if (err instanceof Error && err.message === 'already-running') return
    console.error('[api/automate] error:', err)
  })

  return NextResponse.json({ message: 'Started', isRunning: true })
}
