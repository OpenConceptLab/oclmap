import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import babel from '@babel/core'

import {
  getPreviewEligibleRowIndexes, getRowsToProcess, spendsMatchQuota, takeRunRows, clearRunRowStatuses, shouldStopAIStep, createAILimit, getCancelledAIStage,
  getAIRequestIdempotencyKey, getCandidatePoolFingerprint, hasCurrentAnalysis, getScispacyRowResults, getPendingRowLookups, waitForLookups, RERANK_LOOKUP_WAIT_MS, AI_LOOKUP_WAIT_MS, isScispacyWarmingUp, RERANK_MAX_IN_FLIGHT,
  countAIOnlyRows, getAutoMatchBlocker, getAutoMatchAIDefault, getAutoMatchAIOnOpen, canRunAlgorithm, getAPITokenNeededAlgos, getBridgeToLoad, hasUnsentRerankRows
} from '../autoMatchRows.js'
import { createLimiter } from '../../../services/capacity.js'

const rows = [
  { __index: 0, label: 'zero' },
  { __index: 1, label: 'one' },
  { __index: 2, label: 'two' },
  { __index: 3, label: 'three' }
]

test('getPreviewEligibleRowIndexes: returns fixed first rows in upload order', () => {
  const result = getPreviewEligibleRowIndexes(rows, { rowsPerProject: { limit: 2 } })

  assert.deepEqual(result, [0, 1])
})

test('getPreviewEligibleRowIndexes: unlimited preview returns null eligibility filter', () => {
  const result = getPreviewEligibleRowIndexes(rows, { rowsPerProject: { unlimited: true } })

  assert.equal(result, null)
})

test('getPreviewEligibleRowIndexes: missing capability (limit null) blocks every row', () => {
  const result = getPreviewEligibleRowIndexes(rows, { rowsPerProject: { limit: null } })

  assert.deepEqual(result, [])
})

test('getRowsToProcess: unmapped scope includes only unmapped rows', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0, 2], readyForReview: [1], reviewed: [3] },
    'unmapped',
    [1, 3]
  )

  assert.deepEqual(result.map(row => row.__index), [0, 2])
})

test('getRowsToProcess: selected scope includes only selected rows, even when reviewed', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0], readyForReview: [1], reviewed: [2, 3] },
    'selected',
    [1, 3]
  )

  assert.deepEqual(result.map(row => row.__index), [1, 3])
})

test('getRowsToProcess: all scope excludes reviewed rows and keeps unmapped plus proposed', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0, 2], readyForReview: [1], reviewed: [3] },
    'all',
    [3]
  )

  assert.deepEqual(result.map(row => row.__index), [0, 1, 2])
})

test('getRowsToProcess: allIncludingApproved scope includes every row', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0, 2], readyForReview: [1], reviewed: [3] },
    'allIncludingApproved',
    [3]
  )

  assert.deepEqual(result.map(row => row.__index), [0, 1, 2, 3])
})

test('getRowsToProcess: selected scope preserves table row order, not selection order', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0, 2], readyForReview: [1], reviewed: [3] },
    'selected',
    [3, 1]
  )

  assert.deepEqual(result.map(row => row.__index), [1, 3])
})

test('getRowsToProcess: preview eligibility excludes rows outside the fixed upload-order allowance', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0, 1, 2, 3], readyForReview: [], reviewed: [] },
    'allIncludingApproved',
    [],
    [0, 1]
  )

  assert.deepEqual(result.map(row => row.__index), [0, 1])
})

test('getRowsToProcess: selected scope ignores selected rows outside preview eligibility', () => {
  const result = getRowsToProcess(
    rows,
    { unmapped: [0, 1, 2, 3], readyForReview: [], reviewed: [] },
    'selected',
    [1, 3],
    [0, 1, 2]
  )

  assert.deepEqual(result.map(row => row.__index), [1])
})

test('getRowsToProcess: invalid rows input returns empty array', () => {
  assert.deepEqual(
    getRowsToProcess(false, { unmapped: [0], readyForReview: [], reviewed: [] }, 'unmapped', [0]),
    []
  )
})

test('spendsMatchQuota: only algorithms that call $match spend match quota', () => {
  assert.equal(spendsMatchQuota({ type: 'ocl-search' }), true)
  assert.equal(spendsMatchQuota({ type: 'ocl-semantic' }), true)
  assert.equal(spendsMatchQuota({ type: 'ocl-scispacy' }), false)
  assert.equal(spendsMatchQuota({ type: 'custom', url: 'https://example.org/match' }), false)
  assert.equal(spendsMatchQuota({ type: 'custom' }), true)
  assert.equal(spendsMatchQuota({ type: 'ocl-ciel-bridge' }, { canBridge: false }), false)
  assert.equal(spendsMatchQuota({ type: 'ocl-ciel-bridge' }, { canBridge: true }), true)
  assert.equal(spendsMatchQuota(null), false)
})

test('takeRunRows: takes the first maxRows rows, or all of them when maxRows is null', () => {
  const scope = [{ __index: 3 }, { __index: 5 }, { __index: 8 }]
  assert.deepEqual(takeRunRows(scope, null), scope)
  assert.deepEqual(takeRunRows(scope, 5), scope)
  assert.deepEqual(takeRunRows(scope, 2).map(row => row.__index), [3, 5])
  assert.deepEqual(takeRunRows(scope, 0), [])
  assert.deepEqual(takeRunRows(null, 2), [])
})

test('clearRunRowStatuses: only the rows the run includes lose their statuses', () => {
  const statuses = { unmapped: [0], readyForReview: [1, 2, 3], reviewed: [4, 5] }
  assert.deepEqual(clearRunRowStatuses(statuses, [1, 4]), { unmapped: [0], readyForReview: [2, 3], reviewed: [5] })
  assert.deepEqual(clearRunRowStatuses(statuses, []), statuses)
})

test('clearRunRowStatuses: a run cut to its first rows keeps the proposals on the rest', () => {
  const scope = [{ __index: 1 }, { __index: 2 }, { __index: 3 }]
  const statuses = { unmapped: [], readyForReview: [1, 2, 3], reviewed: [] }
  assert.deepEqual(clearRunRowStatuses(statuses, takeRunRows(scope, 1).map(row => row.__index)).readyForReview, [2, 3])
})

test('shouldStopAIStep: keeps going with no failures', () => {
  assert.equal(shouldStopAIStep({ failuresInARow: 0 }), false)
})

test('shouldStopAIStep: one failed row does not stop the AI step', () => {
  assert.equal(shouldStopAIStep({ failuresInARow: 1 }), false)
})

test('shouldStopAIStep: two failed rows in a row stop the AI step', () => {
  assert.equal(shouldStopAIStep({ failuresInARow: 2 }), true)
})

test('getAIRequestIdempotencyKey: one key per project, row and request, whatever the retry attempt', () => {
  assert.equal(getAIRequestIdempotencyKey('p1', 3, 1700000000000), 'p1-3-1700000000000')
  assert.notEqual(getAIRequestIdempotencyKey('p1', 3, 1700000000000), getAIRequestIdempotencyKey('p1', 4, 1700000000000))
  assert.notEqual(getAIRequestIdempotencyKey('p1', 3, 1700000000000), getAIRequestIdempotencyKey('p1', 3, 1700000009999))
})

// ocl_online#258: a bulk re-run skipped the AI for any row analysed before,
// so a row kept the verdict from its old candidate pool.
const pool = (...entries) => entries.map(([concept_key, ...algos]) => ({
  concept_key, rerank_score: Math.random() * 100, evidence: algos.map(algorithm_id => ({ algorithm_id, score: Math.random() })),
}))

test('getCandidatePoolFingerprint: the same concepts from the same algorithms give the same fingerprint, in any order and at any score', () => {
  const a = pool(['loinc|2336-6', 'ocl-semantic'], ['loinc|10834-0', 'ocl-search', 'ocl-semantic'])
  const b = pool(['loinc|10834-0', 'ocl-semantic', 'ocl-search'], ['loinc|2336-6', 'ocl-semantic'])
  assert.equal(getCandidatePoolFingerprint(a), getCandidatePoolFingerprint(b))
})

test('getCandidatePoolFingerprint: a new concept, a dropped one, or another algorithm backing one changes it', () => {
  const before = getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-search']))
  assert.notEqual(getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-search'], ['loinc|10834-0', 'ocl-semantic'])), before)
  assert.notEqual(getCandidatePoolFingerprint(pool()), before)
  assert.notEqual(getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-search', 'ocl-scispacy-loinc'])), before)
})

test('getCandidatePoolFingerprint: another bridge, or another map type through it, changes it', () => {
  const viaBridge = (bridgeKey, mapType) => [{
    concept_key: 'loinc|2336-6', display_name: 'Globulin',
    evidence: [{ algorithm_id: 'ocl-bridge', candidate_type: 'bridge_child', score: 1, via: { bridge_concept_key: bridgeKey, bridge_map_type: mapType } }],
  }]
  const before = getCandidatePoolFingerprint(viaBridge('ciel|1', 'SAME-AS'))
  assert.notEqual(getCandidatePoolFingerprint(viaBridge('ciel|2', 'SAME-AS')), before)
  assert.notEqual(getCandidatePoolFingerprint(viaBridge('ciel|1', 'NARROWER-THAN')), before)
  assert.equal(getCandidatePoolFingerprint(viaBridge('ciel|1', 'SAME-AS')), before)
})

test('getCandidatePoolFingerprint: a concept a later lookup filled in changes it', () => {
  // a failed lookup leaves the concept with its name only; a later run's
  // lookup adds its names and properties, which the AI then sees
  const sparse = [{ concept_key: 'loinc|2336-6', display_name: 'Globulin', evidence: [{ algorithm_id: 'ocl-scispacy-loinc' }] }]
  const full = [{ ...sparse[0], names: [{ name: 'Globulin [Mass/volume] in Serum', locale: 'en' }], property: { SYSTEM: 'Ser', COMPONENT: 'Globulin' } }]
  assert.notEqual(getCandidatePoolFingerprint(full), getCandidatePoolFingerprint(sparse))
})

test('getCandidatePoolFingerprint: scores, highlights and key order are left out', () => {
  const a = [{ concept_key: 'k', display_name: 'X', rerank_score: 91, property: { A: 1, B: 2 }, evidence: [{ algorithm_id: 'ocl-search', score: 7, highlights: { name: ['<em>X</em>'] } }] }]
  const b = [{ property: { B: 2, A: 1 }, evidence: [{ highlights: { name: ['X'] }, score: 3, algorithm_id: 'ocl-search' }], rerank_score: 40, display_name: 'X', concept_key: 'k' }]
  assert.equal(getCandidatePoolFingerprint(a), getCandidatePoolFingerprint(b))
})

test('getCandidatePoolFingerprint: no pool has no fingerprint', () => {
  assert.equal(getCandidatePoolFingerprint(undefined), null)
  assert.equal(getCandidatePoolFingerprint(null), null)
})

test('hasCurrentAnalysis: only the latest analysis of the same pool counts', () => {
  const fp = getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-search']))
  const other = getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-semantic']))
  assert.equal(hasCurrentAnalysis([{ candidate_pool_fingerprint: fp }], fp), true)
  assert.equal(hasCurrentAnalysis([{ candidate_pool_fingerprint: other }], fp), false)
  assert.equal(hasCurrentAnalysis([{ candidate_pool_fingerprint: fp }, { candidate_pool_fingerprint: other }], fp), false)
})

test('hasCurrentAnalysis: an analysis saved before fingerprints existed is redone', () => {
  const fp = getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-search']))
  assert.equal(hasCurrentAnalysis([{ output: { recommendation: 'RECOMMEND' } }], fp), false)
})

test('hasCurrentAnalysis: no analysis yet, or no pool to compare, is not current', () => {
  const fp = getCandidatePoolFingerprint(pool(['loinc|2336-6', 'ocl-search']))
  assert.equal(hasCurrentAnalysis([], fp), false)
  assert.equal(hasCurrentAnalysis(undefined, fp), false)
  assert.equal(hasCurrentAnalysis([{ candidate_pool_fingerprint: null }], null), false)
})

// ocl_online#258: the bulk ScispaCy path read each row's results by its
// position in the run instead of its row index, so a Selected Rows re-run
// (rows 61–70 at positions 0–9) got no ScispaCy candidates.
test('getScispacyRowResults: reads the row\'s own results, keyed by its row index', () => {
  const data = { 60: [{ code: 'A' }], 61: [{ code: 'B' }] }
  assert.deepEqual(getScispacyRowResults(data, 60), [{ code: 'A' }])
  assert.deepEqual(getScispacyRowResults(data, 61), [{ code: 'B' }])
  assert.deepEqual(getScispacyRowResults(data, 0), [])
  assert.deepEqual(getScispacyRowResults({ '7': [{ code: 'C' }] }, 7), [{ code: 'C' }])
  assert.deepEqual(getScispacyRowResults(undefined, 7), [])
})

// ocl_online#258 review: after a rerank quota stop a row's AI step can come
// before its lookups settle, so it waits for them the way rerank does.
test('getPendingRowLookups: the in-flight lookups for the row\'s own concepts only', () => {
  const a = Promise.resolve('a')
  const c = Promise.resolve('c')
  const inFlight = new Map([['k:a', a], ['k:c', c]])
  const rowState = { concept_rows: { 'k:a': {}, 'k:b': {} } }
  assert.deepEqual(getPendingRowLookups(rowState, inFlight), [a])
  assert.deepEqual(getPendingRowLookups({ concept_rows: {} }, inFlight), [])
  assert.deepEqual(getPendingRowLookups(undefined, inFlight), [])
})

// Codex pass 2: a lookup can stay pending for good (APIService.post answers a
// 429 with a promise that never settles), so the AI step's wait is bounded.
test('waitForLookups: resolves true once every lookup settles', async () => {
  assert.equal(await waitForLookups([Promise.resolve(1), Promise.resolve(2)], 1000), true)
  assert.equal(await waitForLookups([], 1000), true)
})

test('waitForLookups: gives up after the timeout when a lookup never settles', async () => {
  const started = Date.now()
  assert.equal(await waitForLookups([new Promise(() => {})], 30), false)
  assert.ok(Date.now() - started < 1000)
})

test('waitForLookups: time spent waiting for a sign-in doesn\'t count, and the lookup gets its whole time after it', async () => {
  let waits = 1
  let signIn
  const signedIn = new Promise(resolve => { signIn = resolve })
  const pause = {ready: () => signedIn, countWaits: () => waits, isWaiting: () => false}
  let settleLookup
  const lookup = new Promise(resolve => { settleLookup = resolve })
  const outcome = waitForLookups([lookup], 30, new Set(), pause)
  setTimeout(signIn, 80)
  setTimeout(settleLookup, 95)
  assert.equal(await outcome, true)

  // A wait that starts and ends while the time runs: it starts again.
  const started = Date.now()
  const stuck = new Set()
  const never = new Promise(() => {})
  setTimeout(() => { waits = 2 }, 10)
  assert.equal(await waitForLookups([never], 40, stuck, {ready: () => Promise.resolve(), countWaits: () => waits, isWaiting: () => false}), false)
  assert.ok(Date.now() - started >= 75)
  assert.equal(stuck.has(never), true)
})

test('waitForLookups: a wait for a sign-in that begins just before the time does doesn\'t count either', async () => {
  // ready() resolves, and the page waits before the time has started.
  let waiting = false
  let signIn
  const signedIn = new Promise(resolve => { signIn = resolve })
  let asked = 0
  const pause = {
    ready: () => {
      asked += 1
      if(asked > 1)
        return signedIn
      const open = Promise.resolve()
      open.then(() => { waiting = true })
      return open
    },
    countWaits: () => 1,
    isWaiting: () => waiting,
  }
  let settleLookup
  const lookup = new Promise(resolve => { settleLookup = resolve })
  const stuck = new Set()
  const outcome = waitForLookups([lookup], 20, stuck, pause)
  setTimeout(() => { waiting = false; signIn() }, 70)
  setTimeout(settleLookup, 80)
  assert.equal(await outcome, true)
  assert.equal(stuck.size, 0)
})

test('waitForLookups: a rejected lookup counts as settled', async () => {
  assert.equal(await waitForLookups([Promise.reject(new Error('x'))], 1000), true)
})

// Codex pass 3: a lookup that timed out once is not waited on again, so rows
// sharing a stuck lookup don't each wait the full timeout.
test('waitForLookups: a lookup that timed out is not waited on again', async () => {
  const stuck = new WeakSet()
  const never = new Promise(() => {})
  const done = Promise.resolve()
  assert.equal(await waitForLookups([never, done], 30, stuck), false)
  assert.equal(stuck.has(never), true)
  assert.equal(stuck.has(done), false)
  const started = Date.now()
  assert.equal(await waitForLookups([never], 5000, stuck), true)
  assert.ok(Date.now() - started < 1000)
})

// ocl_online#283 (b): rerank's wait on a row's lookups is bounded too, as a
// guard against a lookup that never settles; longer than the AI step's, since
// a rerank that goes ahead early drops the concepts still being looked up.
test('RERANK_LOOKUP_WAIT_MS: a hang guard, longer than the AI step\'s wait', () => {
  assert.ok(RERANK_LOOKUP_WAIT_MS >= 30000)
  assert.ok(RERANK_LOOKUP_WAIT_MS > AI_LOOKUP_WAIT_MS)
})

// ocl_issues#2849: ScispaCy now goes through service.request, which rejects on
// a non-2xx. Its warm-up answers must still read as "wait", not as a failure.
test('isScispacyWarmingUp: a 503 warming_up body means the service is starting', () => {
  const err = {response: {status: 503, data: {status: 'warming_up', message: 'Starting'}}}
  assert.equal(isScispacyWarmingUp(err), true)
})

test('isScispacyWarmingUp: a 502 while the host boots counts only once warm-up was seen', () => {
  const err = {response: {status: 502, data: {error: 'Bad gateway'}}}
  assert.equal(isScispacyWarmingUp(err), false)
  assert.equal(isScispacyWarmingUp(err, true), true)
})

test('isScispacyWarmingUp: other errors are not warm-up', () => {
  assert.equal(isScispacyWarmingUp({response: {status: 500, data: {detail: 'boom'}}}, true), false)
  assert.equal(isScispacyWarmingUp({response: {status: 429, data: {}}}, true), false)
  assert.equal(isScispacyWarmingUp(new Error('Network Error'), true), false)
  assert.equal(isScispacyWarmingUp(undefined), false)
})

// ocl_issues#2849: every $rerank goes through one limiter per tab. A finished
// 10-row batch used to fire 10 at once, on top of the rerank sweep's 2.
test('RERANK_MAX_IN_FLIGHT: a batch\'s reranks and the sweep\'s together keep at most 2 in flight', async () => {
  assert.equal(RERANK_MAX_IN_FLIGHT, 2)
  const limiter = createLimiter(RERANK_MAX_IN_FLIGHT)
  let inFlight = 0
  let maxInFlight = 0
  const rerank = async () => {
    const release = await limiter.acquire()
    inFlight += 1
    maxInFlight = Math.max(maxInFlight, inFlight)
    await new Promise(resolve => setTimeout(resolve, 2))
    inFlight -= 1
    release()
  }
  // ten per-row reranks as one batch finishes, and the sweep's two
  await Promise.all([...Array(10).keys(), 'sweep-a', 'sweep-b'].map(rerank))
  assert.equal(maxInFlight, 2)
})

test('countAIOnlyRows: rows in scope the AI analyses, and the rest it skips', () => {
  assert.deepEqual(countAIOnlyRows([0, 1, 2, 3], [1, 3, 7]), { analyse: 2, skip: 2 })
  assert.deepEqual(countAIOnlyRows([0, 1], []), { analyse: 0, skip: 2 })
  assert.deepEqual(countAIOnlyRows([], [1]), { analyse: 0, skip: 0 })
})

test('countAIOnlyRows: compares row indexes as strings', () => {
  assert.deepEqual(countAIOnlyRows([0, 1], ['1']), { analyse: 1, skip: 1 })
})

test('getAutoMatchBlocker: a run that retrieves candidates for some rows does something', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true }), null)
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, runAI: true }), null)
})

test('getAutoMatchBlocker: no rows in scope', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 0, hasAlgorithms: true, retrieveCandidates: true }), 'no_rows')
})

test('getAutoMatchBlocker: no algorithm and no AI step', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3 }), 'no_algorithms')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true }), 'no_step')
})

test('getAutoMatchBlocker: an AI-only run needs a row to analyse', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, runAI: true, aiRowsToAnalyse: 2 }), null)
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, runAI: true, aiRowsToAnalyse: 0 }), 'no_ai_rows')
})

test('getAutoMatchBlocker: AI rows don\'t matter to a run that retrieves candidates', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, runAI: true, aiRowsToAnalyse: 0 }), null)
})

test('getAutoMatchBlocker: a run that retrieves candidates waits for the API tokens its algorithms need', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, apiTokensNeeded: 1 }), 'api_token_needed')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, runAI: true, apiTokensNeeded: 2 }), 'api_token_needed')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, apiTokensNeeded: 0 }), null)
})

test('getAutoMatchBlocker: any run waits for the lookup token, an AI-only run too', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, lookupTokenNeeded: true }), 'lookup_token_needed')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, runAI: true, aiRowsToAnalyse: 2, lookupTokenNeeded: true }), 'lookup_token_needed')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, lookupTokenNeeded: false }), null)
})

test('getAutoMatchBlocker: a missing API token is said before the lookup token; a run that does nothing before either', () => {
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, retrieveCandidates: true, apiTokensNeeded: 1, lookupTokenNeeded: true }), 'api_token_needed')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 0, hasAlgorithms: true, retrieveCandidates: true, apiTokensNeeded: 1, lookupTokenNeeded: true }), 'no_rows')
  assert.equal(getAutoMatchBlocker({ rowsInScope: 3, hasAlgorithms: true, lookupTokenNeeded: true }), 'no_step')
})

test('getAPITokenNeededAlgos: the selected algorithms whose saved API token isn\'t entered this session', () => {
  const url = 'https://match.example.com/'
  const needsToken = { id: 'custom-a', type: 'custom', url, has_token: true }
  const entered = { id: 'custom-b', type: 'custom', url, has_token: true, token: 'T' }
  const noToken = { id: 'custom-c', type: 'custom', url }
  const ocl = { id: 'ocl-semantic', type: 'ocl-semantic' }
  assert.deepEqual(getAPITokenNeededAlgos([ocl, needsToken, entered, noToken], true), [needsToken])
  assert.deepEqual(getAPITokenNeededAlgos([ocl, entered, noToken], true), [])
})

test('getAPITokenNeededAlgos: none when the run doesn\'t retrieve candidates', () => {
  const needsToken = { id: 'custom-a', type: 'custom', url: 'https://match.example.com/', has_token: true }
  assert.deepEqual(getAPITokenNeededAlgos([needsToken], false), [])
  assert.deepEqual(getAPITokenNeededAlgos(undefined, true), [])
})

test('getAutoMatchAIDefault: a run that couldn\'t use the OCL AI Assistant says nothing about the next one', () => {
  const run = (subActions, extras) => ({ action: 'auto_match_started', extras: { sub_actions: subActions, ...extras } })
  const without = run(['ocl-search'], { ai_unavailable: true })
  assert.equal(getAutoMatchAIDefault([without, run(['with_ai_analysis'])], false), true)
  assert.equal(getAutoMatchAIDefault([without, run(['ocl-search'])], true), false)
  assert.equal(getAutoMatchAIDefault([without], true), true)
})

test('getAutoMatchAIDefault: a project that was never auto-matched takes the first-run default', () => {
  assert.equal(getAutoMatchAIDefault([], true), true)
  assert.equal(getAutoMatchAIDefault(undefined, true), true)
  assert.equal(getAutoMatchAIDefault([{ action: 'Opened' }], false), false)
})

test('getAutoMatchAIDefault: later runs keep the choice of the last run', () => {
  const withAI = { action: 'auto_match_started', extras: { sub_actions: ['ocl-semantic', 'with_ai_analysis'] } }
  const withoutAI = { action: 'auto_match_started', extras: { sub_actions: ['ocl-semantic'] } }
  assert.equal(getAutoMatchAIDefault([withAI], false), true)
  assert.equal(getAutoMatchAIDefault([withoutAI], true), false)
  assert.equal(getAutoMatchAIDefault([{ action: 'Opened' }, { action: 'auto_match_finished' }, withoutAI, withAI], true), false)
  assert.equal(getAutoMatchAIDefault([{ action: 'auto_match_started' }], true), false)
})

test('canRunAlgorithm: search, semantic and custom algorithms always run', () => {
  ['ocl-search', 'ocl-semantic', 'custom'].forEach(type => assert.equal(canRunAlgorithm({ type }), true))
})

test('canRunAlgorithm: a bridge runs only for a user who can bridge', () => {
  ['ocl-bridge', 'ocl-ciel-bridge'].forEach(type => {
    assert.equal(canRunAlgorithm({ type }), false)
    assert.equal(canRunAlgorithm({ type }, { canBridge: true }), true)
  })
})

test('getBridgeToLoad: a project\'s own bridge loads only for a user still offered it', () => {
  const saved = { id: 'bridge', type: 'ocl-bridge', target_repo_url: '/orgs/A/sources/Saved/' }
  const offered = { id: 'bridge', type: 'ocl-bridge', target_repo_url: '/orgs/A/sources/Offered/' }
  assert.equal(getBridgeToLoad(saved, [{ id: 'search', type: 'ocl-search' }, offered]), saved)
  assert.equal(getBridgeToLoad(saved, [{ id: 'other', type: 'ocl-bridge' }]), undefined)
  assert.equal(getBridgeToLoad(saved, []), undefined)
})

test('getBridgeToLoad: a project without one loads the first bridge the user could add', () => {
  const offered = [{ id: 'search', type: 'ocl-search' }, { id: 'first', type: 'ocl-ciel-bridge' }, { id: 'second', type: 'ocl-bridge' }]
  assert.equal(getBridgeToLoad(undefined, offered).id, 'first')
  assert.equal(getBridgeToLoad(undefined, undefined), undefined)
})

test('canRunAlgorithm: ScispaCy runs only for a user who can run it', () => {
  assert.equal(canRunAlgorithm({ type: 'ocl-scispacy' }, { canBridge: true }), false)
  assert.equal(canRunAlgorithm({ type: 'ocl-scispacy' }, { canScispacy: true }), true)
})

test('canRunAlgorithm: an unknown or missing type doesn\'t run', () => {
  assert.equal(canRunAlgorithm({ type: 'something-else' }), false)
  assert.equal(canRunAlgorithm(null), false)
})

test('getAutoMatchAIOnOpen: the first open after the logs load takes the project\'s default', () => {
  const lastRunWithoutAI = [{ action: 'auto_match_started', extras: { sub_actions: ['reranker'] } }]
  assert.deepEqual(getAutoMatchAIOnOpen({ current: false, logsLoaded: true, projectLogs: [] }), { runAI: true, applied: true })
  assert.deepEqual(getAutoMatchAIOnOpen({ current: true, logsLoaded: true, projectLogs: lastRunWithoutAI }), { runAI: false, applied: true })
})

test('getAutoMatchAIOnOpen: before the logs load, the box is left as it is', () => {
  assert.deepEqual(getAutoMatchAIOnOpen({ current: false, logsLoaded: false, projectLogs: [] }), { runAI: false, applied: false })
  assert.deepEqual(getAutoMatchAIOnOpen({ current: true, logsLoaded: false }), { runAI: true, applied: false })
})

test('getAutoMatchAIOnOpen: later opens keep what the user left', () => {
  assert.deepEqual(getAutoMatchAIOnOpen({ current: false, applied: true, logsLoaded: true, projectLogs: [] }), { runAI: false, applied: true })
  assert.deepEqual(getAutoMatchAIOnOpen({ current: true, applied: true, logsLoaded: true, projectLogs: [] }), { runAI: true, applied: true })
})

test('getAutoMatchAIOnOpen: aiOnByDefault false opens it unticked every time', () => {
  assert.deepEqual(getAutoMatchAIOnOpen({ current: false, logsLoaded: true, projectLogs: [], aiOnByDefault: false }), { runAI: false, applied: true })
  assert.deepEqual(getAutoMatchAIOnOpen({ current: true, applied: true, logsLoaded: true, aiOnByDefault: false }), { runAI: false, applied: true })
})

const refusal = (scope, used) => ({error_code: 'example_limit_reached', capability: 'example', scope, used})

test('createAILimit: a run that meets no limit has nothing to tell', () => {
  const limit = createAILimit()
  assert.equal(limit.isStopped(), false)
  assert.equal(limit.getRefusal(), null)
  assert.equal(limit.getCount(), 0)
})

test('createAILimit: a refusal scoped to its request skips its row only, and the latest one is told', () => {
  const limit = createAILimit()
  limit.refuse(refusal('request', 10), 11)
  limit.refuse(refusal('request', 25), 4)
  assert.equal(limit.isStopped(), false)
  assert.equal(limit.getCount(), 2)
  assert.equal(limit.getRefusal().used, 25)
})

test('createAILimit: any other refusal stops the step, and the rows it leaves unasked count too', () => {
  for(const scope of ['account', undefined]) {
    const limit = createAILimit()
    limit.refuse(refusal('request', 10), 0)
    limit.refuse(refusal(scope, 30), 2)
    assert.equal(limit.isStopped(), true)
    limit.skip(3)
    limit.skip(10)
    assert.equal(limit.getCount(), 4)
    assert.equal(limit.getRefusal().used, 30)
  }
})

test('createAILimit: a row that goes through after the last refusal has that row asked for again, for the current count', () => {
  const limit = createAILimit()
  limit.answer(0)
  assert.equal(limit.getRowToAskAgain(), null)
  limit.refuse(refusal('request', 10), 1)
  assert.equal(limit.getRowToAskAgain(), null)
  limit.answer(2)
  assert.equal(limit.getRowToAskAgain(), 1)

  limit.refuse(refusal('request', 18), 1)
  assert.equal(limit.getRowToAskAgain(), null)
  assert.equal(limit.getRefusal().used, 18)
  assert.equal(limit.getCount(), 1)
})

test('createAILimit: when the row asked for again goes through, and no other was left, there\'s nothing to tell', () => {
  const limit = createAILimit()
  limit.refuse(refusal('request', 10), 1)
  limit.answer(2)
  limit.answer(1)
  assert.equal(limit.getCount(), 0)
  assert.equal(limit.getRefusal(), null)
})

test('createAILimit: a row stays skipped until it goes through', () => {
  const limit = createAILimit()
  limit.refuse(refusal('request', 10), 4)
  limit.skip(5)
  assert.equal(limit.isSkipped(4), true)
  assert.equal(limit.isSkipped(5), true)
  assert.equal(limit.isSkipped(6), false)
  limit.answer(4)
  assert.equal(limit.isSkipped(4), false)
})

test('getCancelledAIStage: a cancelled request leaves a skipped row skipped, else as it was', () => {
  assert.equal(getCancelledAIStage({ skipped: true, analysed: true }), -5)
  assert.equal(getCancelledAIStage({ skipped: true }), -5)
  // another request for the row is in flight or set it since: the row is that one's
  assert.equal(getCancelledAIStage({ skipped: true, owned: false, analysed: true }), null)
  assert.equal(getCancelledAIStage({ owned: false }), null)
  assert.equal(getCancelledAIStage({ analysed: true }), 1)
  assert.equal(getCancelledAIStage(), -1)
})

test('hasUnsentRerankRows: only candidates that arrived since the last $rerank ask for another', () => {
  const [a, b] = [{ concept_key: 'a' }, { concept_key: 'b' }]
  // it failed, and nothing arrived meanwhile
  assert.equal(hasUnsentRerankRows([a, b], [a, b]), false)
  // it scored what it sent
  assert.equal(hasUnsentRerankRows([], [a, b]), false)
  assert.equal(hasUnsentRerankRows([a, b], [a]), true)
  // it never went out
  assert.equal(hasUnsentRerankRows([a], []), true)
})

// MapProject can't be mounted here (these tests run without a JSX transform),
// so this reads its source.
test('a row matched by hand always asks for a rerank, which scores what $match left unscored', () => {
  const source = readFileSync(new URL('../MapProject.jsx', import.meta.url), 'utf8')
  const ast = babel.parseSync(source, {babelrc: false, configFile: false, parserOpts: {plugins: ['jsx']}})
  const code = node => source.slice(node.start, node.end)
  const next = []
  babel.traverse(ast, {
    IfStatement(path) {
      if(code(path.node.consequent) === "markAlgo(__row.__index, 'rerank', 1)")
        next.push([path.node.alternate, code(path.getNextSibling().node)])
    }
  })
  assert.deepEqual(next, [[null, 'scheduleRerank(__row.__index)']])
})
