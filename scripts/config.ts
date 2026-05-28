import path from 'path'

// ============================================================
// ここを編集して対象サイトとツリー構造に合わせてください
// ============================================================

export const config = {
  // ── キャプチャ設定 ──────────────────────────────────────────
  capturesDir: path.join(process.cwd(), 'captures'),

  // ── Playwright設定 ─────────────────────────────────────────
  /** 操作対象のURL */
  targetUrl: 'http://localhost:3000/test',

  /** false にするとブラウザが画面に表示される（デバッグに便利） */
  headless: false,

  /** 操作間隔(ms)。0で最速。視認しながらデバッグするときは 150 程度に */
  slowMo: 80,

  // ── ツリー構造のセレクタ ────────────────────────────────────
  tree: {
    /** ツリー全体のルートコンテナ */
    rootSelector: '[data-tree-root]',

    /**
     * 各ノード要素のセレクタ（:scope で直下のみ）。
     * ネストしたツリーでは子コンテナを再帰的に渡すので :scope が重要。
     */
    nodeSelector: ':scope > [data-tree-node]',

    /** 展開/折りたたみボタン（ノード内に存在する場合のみクリック） */
    toggleSelector: '[data-tree-toggle]',

    /** 展開状態を示す属性名 */
    expandedAttr: 'aria-expanded',

    /** 展開済みのときの属性値 */
    expandedValue: 'true',

    /**
     * 編集モードを開くボタン。
     * このボタンがないノードは編集スキップ（読み取り専用ノードの扱い）。
     */
    editTriggerSelector: '[data-tree-edit]',

    /**
     * 子ノードを含むコンテナ（展開後に現れるサブリスト）。
     * ツリーのHTMLが <ul data-tree-node> ... <ul data-tree-children> のような
     * 構造なら ':scope > [data-tree-children]' に変更する。
     * ノード自身が子セレクタの親でもある場合は nodeSelector と同じで OK。
     */
    childContainerSelector: ':scope > [data-tree-children]',
  },

  // ── 編集ルール ──────────────────────────────────────────────
  editing: {
    /** 編集対象フィールドのセレクタ（ページ全体から取得） */
    fieldSelector: 'input[name="title"]',

    /**
     * 変換関数。
     * @param current 現在の入力値
     * @param depth   ツリーの深さ（ルートから0始まり）
     * @param index   同階層内のインデックス（0始まり）
     */
    transform: (current: string, _depth: number, _index: number): string =>
      `${current}`,           // ← ここを実際の変換ロジックに変更

    /** 保存ボタンのセレクタ（存在する場合のみクリック） */
    saveSelector: 'button[type="submit"]',

    /** 保存後の待機時間(ms) */
    waitAfterSaveMs: 500,
  },
} as const

export type Config = typeof config
