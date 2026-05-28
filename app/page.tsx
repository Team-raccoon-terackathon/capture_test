'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

type CaptureStatus = {
  isRunning: boolean
  captureCount: number
  capturesDir: string
  platform: string
}

type AutomationResult = {
  trigger: string
  startedAt: string
  finishedAt?: string
  nodesVisited: number
  editsApplied: number
  errors: string[]
}

type AutomationStatus = {
  isRunning: boolean
  lastResult: AutomationResult | null
}

const POLL_MS = 5_000

export default function Home() {
  const [capture, setCapture] = useState<CaptureStatus | null>(null)
  const [captureBusy, setCaptureBusy] = useState(false)
  const [captureError, setCaptureError] = useState<string | null>(null)

  const [automation, setAutomation] = useState<AutomationStatus | null>(null)
  const [automateBusy, setAutomateBusy] = useState(false)
  const [automateError, setAutomateError] = useState<string | null>(null)

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchAll = useCallback(async () => {
    const [capRes, autoRes] = await Promise.allSettled([
      fetch('/api/capture'),
      fetch('/api/automate'),
    ])
    if (capRes.status === 'fulfilled' && capRes.value.ok)
      setCapture(await capRes.value.json())
    if (autoRes.status === 'fulfilled' && autoRes.value.ok)
      setAutomation(await autoRes.value.json())
  }, [])

  useEffect(() => {
    fetchAll()
    pollRef.current = setInterval(fetchAll, POLL_MS)
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [fetchAll])

  const toggleCapture = async () => {
    if (!capture || captureBusy) return
    setCaptureBusy(true)
    setCaptureError(null)
    try {
      const action = capture.isRunning ? 'stop' : 'start'
      const res = await fetch('/api/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
      setCapture((p) => (p ? { ...p, ...data } : data))
    } catch (e) {
      setCaptureError(String(e))
    } finally {
      setCaptureBusy(false)
    }
  }

  const triggerAutomation = async () => {
    if (automateBusy) return
    setAutomateBusy(true)
    setAutomateError(null)
    try {
      const res = await fetch('/api/automate', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
      setAutomation((p) => (p ? { ...p, isRunning: true } : { isRunning: true, lastResult: null }))
    } catch (e) {
      setAutomateError(String(e))
    } finally {
      setAutomateBusy(false)
    }
  }

  const capRunning = capture?.isRunning ?? false
  const autoRunning = automation?.isRunning ?? false

  return (
    <main style={s.main}>
      {/* ── 画面キャプチャ ───────────────────────────────────── */}
      <h1 style={s.h1}>Screen Recorder</h1>
      <p style={s.sub}>OSのキャプチャコマンドで画面全体を 10 秒ごとに保存します。</p>

      <StatusBadge active={capRunning} label={capRunning ? '録画中 — 10 秒ごとにキャプチャ中' : '停止中'} />

      <button
        onClick={toggleCapture}
        disabled={!capture || captureBusy}
        style={{ ...s.btn, background: capRunning ? '#ef4444' : '#3b82f6', opacity: !capture || captureBusy ? 0.55 : 1 }}
      >
        {captureBusy ? '処理中…' : capRunning ? '■  停止する' : '●  開始する'}
      </button>

      {captureError && <ErrorBox msg={captureError} />}

      {capture && (
        <StatBlock rows={[
          ['OS', capture.platform],
          ['キャプチャ数', `${capture.captureCount} 枚`],
          ['保存先', capture.capturesDir],
        ]} />
      )}

      <hr style={s.divider} />

      {/* ── Playwright 自動化 ────────────────────────────────── */}
      <h2 style={s.h2}>Playwright 自動化</h2>
      <p style={s.sub}>
        captures/ に新しい PNG が追加されると自動実行（<code>npm run watch</code>）、
        またはボタンで手動実行します。
      </p>

      <StatusBadge active={autoRunning} label={autoRunning ? '実行中 — ブラウザを操作中…' : '待機中'} />

      <button
        onClick={triggerAutomation}
        disabled={autoRunning || automateBusy}
        style={{ ...s.btn, background: '#8b5cf6', opacity: autoRunning || automateBusy ? 0.55 : 1 }}
      >
        {automateBusy ? '起動中…' : autoRunning ? '⏳  実行中' : '▶  今すぐ実行'}
      </button>

      {automateError && <ErrorBox msg={automateError} />}

      {automation?.lastResult && <ResultBlock r={automation.lastResult} />}
    </main>
  )
}

// ── 小コンポーネント ──────────────────────────────────────────────────────────

function StatusBadge({ active, label }: { active: boolean; label: string }) {
  return (
    <div style={{ ...s.badge, background: active ? '#ede9fe' : '#f1f5f9' }}>
      <span style={{ ...s.dot, background: active ? '#7c3aed' : '#94a3b8' }} />
      <span style={{ ...s.badgeText, color: active ? '#5b21b6' : '#64748b' }}>{label}</span>
    </div>
  )
}

function ErrorBox({ msg }: { msg: string }) {
  return <p style={s.error}>エラー: {msg}</p>
}

function StatBlock({ rows }: { rows: [string, string][] }) {
  return (
    <dl style={s.stats}>
      {rows.map(([dt, dd]) => (
        <div key={dt} style={s.statRow}>
          <dt style={s.dt}>{dt}</dt>
          <dd style={{ ...s.dd, fontFamily: dt === '保存先' ? 'monospace' : undefined, fontSize: dt === '保存先' ? 12 : undefined, wordBreak: 'break-all' }}>
            {dd}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function ResultBlock({ r }: { r: NonNullable<AutomationStatus['lastResult']> }) {
  const elapsed = r.finishedAt
    ? `${((new Date(r.finishedAt).getTime() - new Date(r.startedAt).getTime()) / 1000).toFixed(1)}s`
    : '—'

  return (
    <div style={{ ...s.stats, marginTop: 12 }}>
      <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 13, color: '#374151' }}>前回の実行結果</p>
      <StatBlock rows={[
        ['トリガー', r.trigger],
        ['ノード数', `${r.nodesVisited} 件`],
        ['編集数', `${r.editsApplied} 件`],
        ['所要時間', elapsed],
      ]} />
      {r.errors.length > 0 && (
        <ul style={{ margin: '8px 0 0', padding: '0 0 0 16px', fontSize: 12, color: '#dc2626' }}>
          {r.errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
    </div>
  )
}

// ── スタイル ──────────────────────────────────────────────────────────────────
const s = {
  main:      { fontFamily: 'system-ui, sans-serif', maxWidth: 540, margin: '64px auto', padding: '0 24px' } satisfies React.CSSProperties,
  h1:        { fontSize: 22, fontWeight: 700, margin: '0 0 6px', color: '#0f172a' } satisfies React.CSSProperties,
  h2:        { fontSize: 17, fontWeight: 700, margin: '0 0 6px', color: '#0f172a' } satisfies React.CSSProperties,
  sub:       { fontSize: 13, color: '#64748b', margin: '0 0 20px', lineHeight: 1.6 } satisfies React.CSSProperties,
  divider:   { border: 'none', borderTop: '1px solid #e2e8f0', margin: '32px 0' } satisfies React.CSSProperties,
  badge:     { display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 10, marginBottom: 14 } satisfies React.CSSProperties,
  dot:       { width: 9, height: 9, borderRadius: '50%', flexShrink: 0 } satisfies React.CSSProperties,
  badgeText: { fontWeight: 600, fontSize: 13 } satisfies React.CSSProperties,
  btn:       { display: 'block', width: '100%', padding: '13px 0', fontSize: 15, fontWeight: 700, border: 'none', borderRadius: 9, color: '#fff', cursor: 'pointer', marginBottom: 14, transition: 'opacity 0.2s' } satisfies React.CSSProperties,
  error:     { color: '#dc2626', fontSize: 13, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 14 } satisfies React.CSSProperties,
  stats:     { margin: '0', padding: '16px 18px', background: '#fff', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13 } satisfies React.CSSProperties,
  statRow:   { display: 'flex', gap: 12, padding: '4px 0' } satisfies React.CSSProperties,
  dt:        { color: '#94a3b8', minWidth: 88, flexShrink: 0 } satisfies React.CSSProperties,
  dd:        { margin: 0, color: '#1e293b', fontWeight: 500 } satisfies React.CSSProperties,
} as const
