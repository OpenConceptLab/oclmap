/**
 * Unit tests for the attribution header/config builders (ocl_online#105 Phase 5).
 *
 * Run with: npm test
 *
 * The contract under test is the server-side parser
 * (core/common/attribution.py, mirrored in ocl-ai-assistant + ocl-analytics-api)
 * and the vocabulary docs
 * (ocl-online-docs/conventions/{request-source,event-metadata}-vocabulary.md):
 * one discrete request_source header + one single-line, string-valued JSON bag,
 * with row_indices the sole array value.
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildAttributionHeaders,
  matchesOnOCL,
  buildConfigSnapshot,
  summarizeRunCompletion,
  toRowRanges,
  getRerunParent,
  findRerunParent,
  MAX_ROW_RANGES,
  REQUEST_SOURCE,
  REQUEST_SOURCE_HEADER,
  EVENT_METADATA_HEADER,
} from '../attribution.js'

const meta = headers => JSON.parse(headers[EVENT_METADATA_HEADER])

test('scalar run: automatch source + string-valued bag', () => {
  const h = buildAttributionHeaders({ runId: 4827, projectId: 139, rowIndex: 141, algorithmId: 'ocl-semantic' })
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.AUTOMATCH)
  assert.deepEqual(meta(h), {
    automatch_run_id: '4827',
    map_project_id: '139',
    row_index: '141',
    algorithm_id: 'ocl-semantic',
  })
})

test('every scalar value is a JSON string, not a number', () => {
  const m = meta(buildAttributionHeaders({ runId: 1, projectId: 2, rowIndex: 3, algorithmId: 'x', clientAttemptN: 2 }))
  Object.entries(m).forEach(([key, value]) => {
    assert.equal(typeof value, 'string', `${key} should be a string`)
  })
})

test('batch>1: row_indices int array + string batch_size, no scalar row_index', () => {
  const m = meta(buildAttributionHeaders({ runId: 9, projectId: 5, rowIndices: [1, 2, 3], batchSize: 3, algorithmId: 'ocl-search' }))
  assert.deepEqual(m.row_indices, [1, 2, 3])
  assert.equal(m.batch_size, '3')
  assert.ok(!('row_index' in m), 'batched call must NOT carry a scalar row_index')
})

test('batch_size defaults to rowIndices length when omitted', () => {
  const m = meta(buildAttributionHeaders({ runId: 9, projectId: 5, rowIndices: [4, 5] }))
  assert.equal(m.batch_size, '2')
})

test('single-element rowIndices collapses to a scalar row_index (batch=1 rule)', () => {
  const m = meta(buildAttributionHeaders({ runId: 9, projectId: 5, rowIndices: [7], algorithmId: 'ocl-ciel-bridge' }))
  assert.equal(m.row_index, '7')
  assert.ok(!('row_indices' in m))
  assert.ok(!('batch_size' in m))
})

test('manual call (no runId): mapper-ui-manual + no automatch_run_id', () => {
  const h = buildAttributionHeaders({ projectId: 139, rowIndex: 12 })
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.MANUAL)
  const m = meta(h)
  assert.ok(!('automatch_run_id' in m))
  assert.equal(m.map_project_id, '139')
  assert.equal(m.row_index, '12')
})

// Regression guard for the ocl_online#115 reranker gap: the debounced
// scheduleRerank path must attribute $rerank to the run. The 9-row prod
// verification (automatch_run_id=1) found reranker landing as mapper-ui-manual
// because the debounced rerank() call dropped the run flag — only the explicit
// processRerankWithConcurrency call (isBulk=true) was attributed. These pin the
// two-way contract the MapProject wiring now relies on.
test('reranker during a run: automatch + algorithm_id=reranker + automatch_run_id', () => {
  const h = buildAttributionHeaders({ runId: 1, projectId: 138, rowIndex: 2, algorithmId: 'reranker' })
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.AUTOMATCH)
  const m = meta(h)
  assert.equal(m.automatch_run_id, '1')
  assert.equal(m.algorithm_id, 'reranker')
})

test('reranker outside a run (manual): mapper-ui-manual + no automatch_run_id', () => {
  const h = buildAttributionHeaders({ projectId: 138, rowIndex: 2, algorithmId: 'reranker' })
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.MANUAL)
  assert.ok(!('automatch_run_id' in meta(h)))
})

test('null/undefined fields are omitted from the bag', () => {
  const m = meta(buildAttributionHeaders({ runId: 1, projectId: 2, rowIndex: null, algorithmId: undefined }))
  assert.deepEqual(Object.keys(m).sort(), ['automatch_run_id', 'map_project_id'])
})

test('event metadata is single-line and round-trips through JSON.parse', () => {
  const raw = buildAttributionHeaders({ runId: 1, projectId: 2, rowIndices: [1, 2], batchSize: 2 })[EVENT_METADATA_HEADER]
  assert.ok(!raw.includes('\n'), 'bag must be single-line')
  assert.doesNotThrow(() => JSON.parse(raw))
})

test('explicit source overrides the runId-derived value', () => {
  const h = buildAttributionHeaders({ runId: 5, projectId: 2, rowIndex: 1, source: REQUEST_SOURCE.MANUAL })
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.MANUAL)
  // the run id is still recorded in the bag even when the source is overridden
  assert.equal(meta(h).automatch_run_id, '5')
})

test('client_attempt_n is recorded as a string when provided', () => {
  const m = meta(buildAttributionHeaders({ runId: 1, projectId: 2, rowIndex: 0, clientAttemptN: 3 }))
  assert.equal(m.client_attempt_n, '3')
})

test('empty input is valid: manual source + empty bag', () => {
  const h = buildAttributionHeaders()
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.MANUAL)
  assert.deepEqual(meta(h), {})
})

test('buildConfigSnapshot strips function-valued algo fields and is JSON-serializable', () => {
  const snapshot = buildConfigSnapshot({
    selectedAlgos: [{ id: 'ocl-semantic', name: 'Semantic', batch_size: 10, getIcon: () => 'icon' }],
    encoderModel: 'enc-1',
    scoreConfig: { recommended: 99, available: 70 },
    filters: { source: 'CIEL' },
    template: { key: 't', version: '1' },
    aiModel: 'claude-haiku',
  })
  assert.deepEqual(snapshot.algorithms, [{ id: 'ocl-semantic', name: 'Semantic', batch_size: 10 }])
  assert.equal(snapshot.encoder, 'enc-1')
  assert.deepEqual(snapshot.score_config, { recommended: 99, available: 70 })
  assert.equal(snapshot.ai_model, 'claude-haiku')
  assert.doesNotThrow(() => JSON.stringify(snapshot))
})

test('buildConfigSnapshot tolerates empty input', () => {
  const snapshot = buildConfigSnapshot()
  assert.deepEqual(snapshot.algorithms, [])
  assert.equal(snapshot.encoder, null)
})

// ── summarizeRunCompletion ────────────────────────────────────────────────
const ALGOS = ['ocl-search', 'ocl-semantic']

test('all rows done → completed, full count', () => {
  const rowStages = { 0: {'ocl-search': 1, 'ocl-semantic': 1}, 1: {'ocl-search': 1, 'ocl-semantic': 1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: ALGOS })
  assert.deepEqual(r, { completed_rows: 2, failed_rows: 0, completion_status: 'completed' })
})

test('a row counts completed if ANY attempted algo finished (mixed done+failed)', () => {
  const rowStages = { 0: {'ocl-search': 1, 'ocl-semantic': -2} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0], algoIds: ALGOS })
  assert.equal(r.completed_rows, 1)
  assert.equal(r.failed_rows, 0)
})

test('a row counts failed only when EVERY attempted algo failed', () => {
  const rowStages = { 0: {'ocl-search': -2, 'ocl-semantic': -2}, 1: {'ocl-search': 1, 'ocl-semantic': 1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: ALGOS })
  assert.deepEqual(r, { completed_rows: 1, failed_rows: 1, completion_status: 'partial' })
})

test('all rows failed → failed', () => {
  const rowStages = { 0: {'ocl-search': -2}, 1: {'ocl-search': -2} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: ['ocl-search'] })
  assert.deepEqual(r, { completed_rows: 0, failed_rows: 2, completion_status: 'failed' })
})

test('cancelled run does NOT over-report: unattempted rows count as neither (review #2)', () => {
  // rows 0,1 finished; rows 2,3 never reached (stage -1) before the user cancelled.
  const rowStages = {
    0: {'ocl-search': 1, 'ocl-semantic': 1},
    1: {'ocl-search': 1, 'ocl-semantic': 1},
    2: {'ocl-search': -1, 'ocl-semantic': -1},
    3: {'ocl-search': -1, 'ocl-semantic': -1},
  }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1, 2, 3], algoIds: ALGOS, aborted: true })
  assert.equal(r.completed_rows, 2, 'only the 2 finished rows count as completed')
  assert.equal(r.failed_rows, 0)
  assert.equal(r.completion_status, 'cancelled')
})

test('in-flight rows (stage 0) at cancel count as neither completed nor failed', () => {
  const rowStages = { 0: {'ocl-search': 1}, 1: {'ocl-search': 0} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: ['ocl-search'], aborted: true })
  assert.equal(r.completed_rows, 1)
  assert.equal(r.failed_rows, 0)
  assert.equal(r.completion_status, 'cancelled')
})

test('rows missing from rowStages are treated as unattempted', () => {
  const r = summarizeRunCompletion({ rowStages: { 0: {'ocl-search': 1} }, rowIndices: [0, 9], algoIds: ['ocl-search'] })
  assert.equal(r.completed_rows, 1)
  assert.equal(r.completion_status, 'partial') // row 9 never ran → completed < total
})

test('run stopped for match quota → partial (not cancelled), finished rows kept', () => {
  const rowStages = {
    0: {'ocl-search': 1},
    1: {'ocl-search': -2},
    2: {'ocl-search': -1},
  }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1, 2], algoIds: ['ocl-search'], stoppedForQuota: true })
  assert.deepEqual(r, { completed_rows: 1, failed_rows: 1, completion_status: 'partial' })
})

test('user cancel wins over a quota stop', () => {
  const r = summarizeRunCompletion({ rowStages: {0: {'ocl-search': 1}}, rowIndices: [0], algoIds: ['ocl-search'], aborted: true, stoppedForQuota: true })
  assert.equal(r.completion_status, 'cancelled')
})

// ocl_issues#2849: a row the server was too busy to match (-4) wasn't run, it
// didn't fail. It counts as neither, and a run with such rows is partial.
test('throttled rows (-4) count as neither completed nor failed', () => {
  const rowStages = { 0: {'ocl-search': 1}, 1: {'ocl-search': -4}, 2: {'ocl-search': -2} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1, 2], algoIds: ['ocl-search'] })
  assert.deepEqual(r, { completed_rows: 1, failed_rows: 1, completion_status: 'partial' })
})

test('a run whose rows were all throttled is partial, not failed', () => {
  const rowStages = { 0: {'ocl-search': -4}, 1: {'ocl-search': -4, 'ocl-semantic': -2} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: ALGOS })
  assert.deepEqual(r, { completed_rows: 0, failed_rows: 0, completion_status: 'partial' })
})

test('a user cancel wins over throttled rows', () => {
  const r = summarizeRunCompletion({ rowStages: {0: {'ocl-search': -4}}, rowIndices: [0], algoIds: ['ocl-search'], aborted: true })
  assert.equal(r.completion_status, 'cancelled')
})

// Codex pass 4: a run whose matching finished but whose reranks stayed
// throttled isn't complete either.
test('a throttled rerank (-4) makes the run partial; the row still counts as completed', () => {
  const rowStages = { 0: {'ocl-search': 1, rerank: -4}, 1: {'ocl-search': 1, rerank: 1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: ['ocl-search'] })
  assert.deepEqual(r, { completed_rows: 2, failed_rows: 0, completion_status: 'partial' })
})

// ocl_issues#2872
test('an AI-only run that analysed every row is completed', () => {
  const rowStages = { 0: {recommend: 1}, 1: {recommend: 1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: [], aiOnly: true })
  assert.deepEqual(r, { completed_rows: 2, failed_rows: 0, completion_status: 'completed' })
})

test('an AI-only run counts failed analyses, and rows it never reached as neither', () => {
  const rowStages = { 0: {recommend: 1}, 1: {recommend: -2}, 2: {recommend: -1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1, 2], algoIds: [], aiOnly: true })
  assert.deepEqual(r, { completed_rows: 1, failed_rows: 1, completion_status: 'partial' })
})

test('an AI-only run stopped by the AI quota is partial', () => {
  const rowStages = { 0: {recommend: 1}, 1: {recommend: -3} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: [], aiOnly: true, stoppedForQuota: true })
  assert.deepEqual(r, { completed_rows: 1, failed_rows: 0, completion_status: 'partial' })
})

test('a failed rerank (-2) makes the run partial; the row still counts as completed', () => {
  const rowStages = { 0: {'ocl-search': 1, rerank: -2}, 1: {'ocl-search': 1, rerank: 1} }
  assert.deepEqual(
    summarizeRunCompletion({rowStages, rowIndices: [0, 1], algoIds: ['ocl-search']}),
    { completed_rows: 2, failed_rows: 0, completion_status: 'partial' }
  )
})

test('a throttled rerank doesn\'t make an AI-only run partial', () => {
  const rowStages = { 0: {recommend: 1, rerank: -4}, 1: {recommend: 1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0, 1], algoIds: [], aiOnly: true })
  assert.deepEqual(r, { completed_rows: 2, failed_rows: 0, completion_status: 'completed' })
})

test('a run with match algorithms is still recorded by them, not by its AI step', () => {
  const rowStages = { 0: {'ocl-search': -2, recommend: 1} }
  const r = summarizeRunCompletion({ rowStages, rowIndices: [0], algoIds: ['ocl-search'] })
  assert.deepEqual(r, { completed_rows: 0, failed_rows: 1, completion_status: 'failed' })
})

test('capacityAware: the capacity_aware flag, as the string "true" (oclapi2 enforce_for=aware)', () => {
  const m = meta(buildAttributionHeaders({ runId: 7, projectId: 2, rowIndices: [1, 2], algorithmId: 'ocl-semantic', capacityAware: true }))
  assert.equal(m.capacity_aware, 'true')
  assert.equal(typeof m.capacity_aware, 'string')
  assert.equal(m.automatch_run_id, '7')
})

test('capacityAware: left out unless asked for', () => {
  assert.equal('capacity_aware' in meta(buildAttributionHeaders({ runId: 7, algorithmId: 'ocl-semantic' })), false)
  assert.equal('capacity_aware' in meta(buildAttributionHeaders({ capacityAware: false })), false)
})

test('capacityAware on a manual call: mapper-ui-manual source, flag still sent', () => {
  const h = buildAttributionHeaders({ projectId: 2, rowIndex: 5, algorithmId: 'ocl-semantic', capacityAware: true })
  assert.equal(h[REQUEST_SOURCE_HEADER], REQUEST_SOURCE.MANUAL)
  assert.deepEqual(meta(h), { map_project_id: '2', row_index: '5', algorithm_id: 'ocl-semantic', capacity_aware: 'true' })
})

test('matchesOnOCL: built-in algorithms and a custom one without a URL go to OCL; a custom URL does not', () => {
  assert.equal(matchesOnOCL({ id: 'ocl-semantic', type: 'ocl-semantic' }), true)
  assert.equal(matchesOnOCL({ id: 'ocl-search', type: 'ocl-search' }), true)
  assert.equal(matchesOnOCL({ id: 'ocl-bridge', type: 'ocl-bridge' }), true)
  assert.equal(matchesOnOCL({ id: 'c', type: 'custom' }), true)
  assert.equal(matchesOnOCL({ id: 'c', type: 'custom', url: 'https://example.org/$match/' }), false)
  assert.equal(matchesOnOCL(undefined), true)
})

test('buildConfigSnapshot leaves out every token', () => {
  const snapshot = buildConfigSnapshot({
    selectedAlgos: [{id: 'custom-1', type: 'custom', url: 'https://match.example.com/', token: 'T', has_token: true}],
  })
  assert.deepEqual(snapshot.algorithms, [{id: 'custom-1', type: 'custom', url: 'https://match.example.com/'}])
  assert.equal(JSON.stringify(snapshot).includes('"token"'), false)
})

test('toRowRanges: compacts sorted, de-duplicated indexes into inclusive ranges', () => {
  assert.deepEqual(toRowRanges([8, 0, 2, 1, 5, 7, 2]), [[0, 2], [5, 5], [7, 8]])
  assert.deepEqual(toRowRanges([]), [])
  assert.deepEqual(toRowRanges(undefined), [])
  assert.deepEqual(toRowRanges([3, null, 'x', 4]), [[3, 4]])
})

test('buildConfigSnapshot: keeps the run rows as row_ranges', () => {
  assert.deepEqual(buildConfigSnapshot({ rowIndexes: [4, 2, 3] }).row_ranges, [[2, 4]])
  assert.deepEqual(buildConfigSnapshot().row_ranges, [])
})

test('getRerunParent: the newest run that already had every row', () => {
  const runs = [
    { id: 30, intended_rows: 5, config_snapshot: { row_ranges: [[0, 4]] } },
    { id: 20, intended_rows: 20, config_snapshot: { row_ranges: [[0, 9], [20, 29]] } },
    { id: 10, intended_rows: 100, config_snapshot: { row_ranges: [[0, 99]] } },
  ]
  assert.equal(getRerunParent(runs, [1, 3]).id, 30)
  assert.equal(getRerunParent(runs, [3, 25]).id, 20)
  assert.equal(getRerunParent(runs, [3, 15]).id, 10)
  assert.equal(getRerunParent(runs, [3, 100]), null)
})

test('getRerunParent: a run saved without row_ranges is never a parent', () => {
  const runs = [{ id: 2, config_snapshot: {} }, { id: 1 }, { id: 3, config_snapshot: { row_ranges: [] } }]
  assert.equal(getRerunParent(runs, [0]), null)
  assert.equal(getRerunParent(null, [0]), null)
  assert.equal(getRerunParent([{ id: 1, intended_rows: 6, config_snapshot: { row_ranges: [[0, 5]] } }], []), null)
})

test('toRowRanges: null past MAX_ROW_RANGES, so a scattered run keeps no rows', () => {
  const everyOther = count => Array.from({ length: count }, (_, i) => i * 2)
  assert.equal(toRowRanges(everyOther(MAX_ROW_RANGES)).length, MAX_ROW_RANGES)
  assert.equal(toRowRanges(everyOther(MAX_ROW_RANGES + 1)), null)
  assert.equal(buildConfigSnapshot({ rowIndexes: everyOther(MAX_ROW_RANGES + 1) }).row_ranges, null)
  assert.equal(getRerunParent([{ id: 1, config_snapshot: { row_ranges: null } }], [0]), null)
})

const runsResponse = { data: [{ id: 7, intended_rows: 10, config_snapshot: { row_ranges: [[0, 9]] } }] }

test('findRerunParent: picks the parent from the fetched runs', async () => {
  assert.equal((await findRerunParent({ fetchRuns: () => Promise.resolve(runsResponse), rowIndexes: [2, 3] })).id, 7)
  assert.equal(await findRerunParent({ fetchRuns: () => Promise.resolve(runsResponse), rowIndexes: [12] }), null)
})

test('findRerunParent: a failed, throwing or unexpected lookup gives no parent', async () => {
  assert.equal(await findRerunParent({ fetchRuns: () => Promise.reject(new Error('502')), rowIndexes: [2] }), null)
  assert.equal(await findRerunParent({ fetchRuns: () => { throw new Error('no url') }, rowIndexes: [2] }), null)
  assert.equal(await findRerunParent({ fetchRuns: () => Promise.resolve({ data: { detail: 'x' } }), rowIndexes: [2] }), null)
  assert.equal(await findRerunParent({ fetchRuns: () => Promise.resolve(undefined), rowIndexes: [2] }), null)
})

test('findRerunParent: a stopped run stops waiting for the lookup', async () => {
  const parent = await findRerunParent({ fetchRuns: () => new Promise(() => {}), rowIndexes: [2], isStopped: () => true })
  assert.equal(parent, null)
})

test('getRerunParent: malformed row_ranges never make a parent', () => {
  const runWith = row_ranges => [{ id: 1, intended_rows: 100, config_snapshot: { row_ranges } }]
  for(const ranges of [[null], [[0]], [[0, 9, 12]], [['0', '9']], [[9, 0]], [[5, 9], [0, 4]], [[0, 9], [9, 12]], [{ start: 0, end: 9 }], '0-9'])
    assert.equal(getRerunParent(runWith(ranges), [2]), null, JSON.stringify(ranges))
  assert.equal(getRerunParent(runWith([[0, 9], [10, 12]]), [2, 11]).id, 1)
})

test('getRerunParent: a run with fewer rows than the new run is never its parent', () => {
  const runs = [
    { id: 2, intended_rows: 5, config_snapshot: { row_ranges: [[0, 99]] } },
    { id: 1, intended_rows: 100, config_snapshot: { row_ranges: [[0, 99]] } },
  ]
  const twenty = Array.from({ length: 20 }, (_, i) => i)
  assert.equal(getRerunParent(runs, twenty).id, 1)
  assert.equal(getRerunParent(runs, [0, 1]).id, 2)
  assert.equal(getRerunParent([{ id: 3, config_snapshot: { row_ranges: [[0, 99]] } }], [0]), null)
})
