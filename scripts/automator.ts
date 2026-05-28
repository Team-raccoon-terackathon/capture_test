import { chromium, Page, Locator } from 'playwright'
import path from 'path'
import { config } from './config'

// ── 共有状態（Next.js API と watcher の両方から import される） ──────────────
export type AutomationResult = {
  trigger: string
  startedAt: string
  finishedAt?: string
  nodesVisited: number
  editsApplied: number
  errors: string[]
}

let _isRunning = false
let _lastResult: AutomationResult | null = null

export function getAutomationStatus() {
  return { isRunning: _isRunning, lastResult: _lastResult }
}

// ── エントリポイント ───────────────────────────────────────────────────────────
export async function runAutomation(
  triggerImagePath: string,
): Promise<AutomationResult> {
  if (_isRunning) {
    console.log('[automator] Skip — already running:', path.basename(triggerImagePath))
    throw new Error('already-running')
  }

  _isRunning = true

  const result: AutomationResult = {
    trigger: path.basename(triggerImagePath),
    startedAt: new Date().toISOString(),
    nodesVisited: 0,
    editsApplied: 0,
    errors: [],
  }

  const browser = await chromium.launch({
    headless: config.headless,
    slowMo: config.slowMo,
  })

  try {
    const page = await browser.newPage()
    await page.goto(config.targetUrl, { waitUntil: 'domcontentloaded' })
    console.log(`[automator] Loaded: ${config.targetUrl}`)

    const root = page.locator(config.tree.rootSelector)
    if ((await root.count()) === 0) {
      throw new Error(`Tree root not found: "${config.tree.rootSelector}"`)
    }

    await traverseTree(page, root, result, 0)
    result.finishedAt = new Date().toISOString()

    console.log(
      `[automator] Done — visited: ${result.nodesVisited}  edits: ${result.editsApplied}`,
    )
  } catch (err) {
    result.errors.push(String(err))
    result.finishedAt = new Date().toISOString()
    console.error('[automator] Fatal:', err)
  } finally {
    await browser.close()
    _isRunning = false
    _lastResult = result
  }

  return result
}

// ── 再帰ツリー探索 ────────────────────────────────────────────────────────────
async function traverseTree(
  page: Page,
  container: Locator,
  result: AutomationResult,
  depth: number,
): Promise<void> {
  // 直下のノードだけ取得（:scope で孫は含まない）
  const nodes = await container.locator(config.tree.nodeSelector).all()

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    result.nodesVisited++

    const indent = '  '.repeat(depth)
    console.log(`${indent}[node] depth=${depth} index=${i}`)

    // 編集処理（エラーは記録して次のノードへ進む）
    try {
      await editNode(page, node, result, depth, i)
    } catch (err) {
      const msg = `depth=${depth} idx=${i}: ${String(err)}`
      result.errors.push(msg)
      console.warn(`${indent}  [edit-error] ${msg}`)
    }

    // 子コンテナを展開して再帰
    const toggle = node.locator(config.tree.toggleSelector)
    if ((await toggle.count()) > 0) {
      const expanded = await node.getAttribute(config.tree.expandedAttr)
      if (expanded !== config.tree.expandedValue) {
        await toggle.click()
        await page.waitForTimeout(300)
      }

      // 子コンテナが別要素として存在する場合はそこを再帰対象に、
      // なければノード自身を渡す（ノードが子コンテナを兼ねる構造）
      const childContainer = node.locator(config.tree.childContainerSelector)
      const target =
        (await childContainer.count()) > 0 ? childContainer.first() : node

      await traverseTree(page, target, result, depth + 1)
    }
  }
}

// ── 1ノードの編集処理 ─────────────────────────────────────────────────────────
async function editNode(
  page: Page,
  node: Locator,
  result: AutomationResult,
  depth: number,
  index: number,
): Promise<void> {
  const trigger = node.locator(config.tree.editTriggerSelector)
  if ((await trigger.count()) === 0) return   // 編集ボタンなし → スキップ

  await trigger.click()
  await page.waitForTimeout(200)

  const field = page.locator(config.editing.fieldSelector)
  if ((await field.count()) === 0) return

  const current = await field.inputValue()
  const next = config.editing.transform(current, depth, index)

  if (current === next) return   // 変換後と同じなら書き込みスキップ

  await field.fill(next)

  const saveBtn = page.locator(config.editing.saveSelector)
  if ((await saveBtn.count()) > 0) {
    await saveBtn.click()
    await page.waitForTimeout(config.editing.waitAfterSaveMs)
  }

  result.editsApplied++
  const indent = '  '.repeat(depth)
  console.log(`${indent}  [edit] "${current}" → "${next}"`)
}

// ── スタンドアロン実行（npm run automate） ────────────────────────────────────
if (process.argv[1] === import.meta.filename) {
  const trigger = path.join(config.capturesDir, 'manual-trigger.png')
  runAutomation(trigger)
    .then((r) => console.log('[result]', JSON.stringify(r, null, 2)))
    .catch(console.error)
}
