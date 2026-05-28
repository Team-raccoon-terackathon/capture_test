'use client'

import { useReducer, useRef } from 'react'

// ── ツリーデータ ───────────────────────────────────────────────────────────────
type Node = { id: string; title: string; children: Node[] }

const INITIAL: Node[] = [
  {
    id: 'cat-a', title: 'カテゴリ A', children: [
      { id: 'a-1', title: 'アイテム A-1', children: [] },
      {
        id: 'a-2', title: 'アイテム A-2', children: [
          { id: 'a-2-1', title: 'アイテム A-2-1', children: [] },
          { id: 'a-2-2', title: 'アイテム A-2-2', children: [] },
        ],
      },
    ],
  },
  {
    id: 'cat-b', title: 'カテゴリ B', children: [
      { id: 'b-1', title: 'アイテム B-1', children: [] },
      { id: 'b-2', title: 'アイテム B-2', children: [] },
    ],
  },
  { id: 'cat-c', title: 'カテゴリ C（子なし）', children: [] },
]

// ── 状態管理 ──────────────────────────────────────────────────────────────────
type State = {
  titles: Record<string, string>
  expanded: Set<string>
  editing: string | null
  draft: string
}

type Action =
  | { type: 'toggle'; id: string }
  | { type: 'startEdit'; id: string; current: string }
  | { type: 'setDraft'; value: string }
  | { type: 'save'; id: string }
  | { type: 'cancel' }

function init(nodes: Node[]): State {
  const titles: Record<string, string> = {}
  function collect(ns: Node[]) {
    ns.forEach((n) => { titles[n.id] = n.title; collect(n.children) })
  }
  collect(nodes)
  return { titles, expanded: new Set(), editing: null, draft: '' }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'toggle': {
      const next = new Set(state.expanded)
      next.has(action.id) ? next.delete(action.id) : next.add(action.id)
      return { ...state, expanded: next }
    }
    case 'startEdit':
      return { ...state, editing: action.id, draft: action.current }
    case 'setDraft':
      return { ...state, draft: action.value }
    case 'save':
      return {
        ...state,
        titles: { ...state.titles, [action.id]: state.draft },
        editing: null,
        draft: '',
      }
    case 'cancel':
      return { ...state, editing: null, draft: '' }
  }
}

// ── メインページ ──────────────────────────────────────────────────────────────
export default function TestPage() {
  const [state, dispatch] = useReducer(reducer, INITIAL, init)

  return (
    <main style={s.main}>
      <h1 style={s.h1}>テスト用ツリーフォーム</h1>
      <p style={s.sub}>
        Playwright の動作確認用ページです。<br />
        「今すぐ実行」または <code>npm run automate</code> で自動編集されます。
      </p>

      <div data-tree-root style={s.root}>
        {INITIAL.map((node) => (
          <TreeNode key={node.id} node={node} state={state} dispatch={dispatch} depth={0} />
        ))}
      </div>
    </main>
  )
}

// ── ツリーノード（再帰） ───────────────────────────────────────────────────────
function TreeNode({
  node,
  state,
  dispatch,
  depth,
}: {
  node: Node
  state: State
  dispatch: React.Dispatch<Action>
  depth: number
}) {
  const isExpanded = state.expanded.has(node.id)
  const isEditing  = state.editing === node.id
  const title      = state.titles[node.id] ?? node.title
  const hasChildren = node.children.length > 0
  const inputRef   = useRef<HTMLInputElement>(null)

  return (
    <div
      data-tree-node
      aria-expanded={hasChildren ? String(isExpanded) : undefined}
      style={{ ...s.node, marginLeft: depth * 20 }}
    >
      {/* ── ノードヘッダー ── */}
      <div style={s.nodeHeader}>
        {/* 展開トグル（子がある場合のみ） */}
        {hasChildren && (
          <button
            data-tree-toggle
            onClick={() => dispatch({ type: 'toggle', id: node.id })}
            style={s.toggleBtn}
            aria-label="展開/折りたたみ"
          >
            {isExpanded ? '▼' : '▶'}
          </button>
        )}
        {!hasChildren && <span style={s.leafIcon}>•</span>}

        {/* タイトル */}
        <span style={s.label}>{title}</span>

        {/* 編集ボタン */}
        <button
          data-tree-edit
          onClick={() => {
            dispatch({ type: 'startEdit', id: node.id, current: title })
            setTimeout(() => inputRef.current?.focus(), 50)
          }}
          style={s.editBtn}
        >
          編集
        </button>
      </div>

      {/* ── インライン編集フォーム ── */}
      {isEditing && (
        <form
          onSubmit={(e) => { e.preventDefault(); dispatch({ type: 'save', id: node.id }) }}
          style={s.editForm}
        >
          <input
            ref={inputRef}
            name="title"
            value={state.draft}
            onChange={(e) => dispatch({ type: 'setDraft', value: e.target.value })}
            style={s.input}
          />
          <button type="submit" style={s.saveBtn}>保存</button>
          <button type="button" onClick={() => dispatch({ type: 'cancel' })} style={s.cancelBtn}>
            キャンセル
          </button>
        </form>
      )}

      {/* ── 子ノード ── */}
      {hasChildren && isExpanded && (
        <div data-tree-children style={s.children}>
          {node.children.map((child) => (
            <TreeNode key={child.id} node={child} state={state} dispatch={dispatch} depth={0} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── スタイル ──────────────────────────────────────────────────────────────────
const s = {
  main:       { fontFamily: 'system-ui, sans-serif', maxWidth: 600, margin: '60px auto', padding: '0 24px' } satisfies React.CSSProperties,
  h1:         { fontSize: 20, fontWeight: 700, margin: '0 0 6px', color: '#0f172a' } satisfies React.CSSProperties,
  sub:        { fontSize: 13, color: '#64748b', margin: '0 0 28px', lineHeight: 1.7 } satisfies React.CSSProperties,
  root:       { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 0' } satisfies React.CSSProperties,
  node:       { borderBottom: '1px solid #f1f5f9' } satisfies React.CSSProperties,
  nodeHeader: { display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px' } satisfies React.CSSProperties,
  toggleBtn:  { width: 24, height: 24, border: 'none', background: '#f1f5f9', borderRadius: 4, cursor: 'pointer', fontSize: 11, flexShrink: 0 } satisfies React.CSSProperties,
  leafIcon:   { width: 24, textAlign: 'center', color: '#94a3b8', flexShrink: 0 } satisfies React.CSSProperties,
  label:      { flex: 1, fontSize: 14, color: '#1e293b' } satisfies React.CSSProperties,
  editBtn:    { fontSize: 12, padding: '3px 10px', border: '1px solid #cbd5e1', borderRadius: 5, background: '#f8fafc', cursor: 'pointer', color: '#475569' } satisfies React.CSSProperties,
  editForm:   { display: 'flex', gap: 6, padding: '0 14px 10px 46px', alignItems: 'center' } satisfies React.CSSProperties,
  input:      { flex: 1, padding: '6px 10px', fontSize: 13, border: '1px solid #93c5fd', borderRadius: 6, outline: 'none' } satisfies React.CSSProperties,
  saveBtn:    { padding: '6px 14px', fontSize: 13, background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' } satisfies React.CSSProperties,
  cancelBtn:  { padding: '6px 10px', fontSize: 13, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 6, cursor: 'pointer' } satisfies React.CSSProperties,
  children:   { borderTop: '1px solid #f8fafc' } satisfies React.CSSProperties,
} as const
