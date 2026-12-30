/**
 * Cross-process attribution (ocl_online#105 Phase 5).
 *
 * Builds the two propagation headers the deployed middleware reads:
 *   - X-OCL-Request-Source : the typed slicer (its own discrete header so it
 *                            never depends on JSON parsing)
 *   - X-OCL-Event-Metadata : one bundled, single-line, string-valued JSON bag
 *
 * Vocabulary source of truth (lower-kebab-case values, lower-snake-case keys):
 *   ocl-online-docs/conventions/request-source-vocabulary.md
 *   ocl-online-docs/conventions/event-metadata-vocabulary.md
 *
 * The server-side parser (core/common/attribution.py, mirrored in
 * ocl-ai-assistant + ocl-analytics-api) does `json.loads` then compares
 * `event_metadata->>'<key>'` to the raw filter param — a TEXT comparison — so
 * every SCALAR value MUST be a JSON string ("row_index":"141", not 141).
 * `row_indices` is the single exception: a JSON array of ints (a non-indexed
 * consumer hint that maps a batched backend call to the rows it covered).
 */

import isFunction from 'lodash/isFunction.js'
import { withoutTokens } from './tokenScope.js'
import { untilCancelled } from './capacity.js'

export const REQUEST_SOURCE = {
  AUTOMATCH: 'automatch',
  MANUAL: 'mapper-ui-manual',
}

export const REQUEST_SOURCE_HEADER = 'X-OCL-Request-Source'
export const EVENT_METADATA_HEADER = 'X-OCL-Event-Metadata'

const isPresent = value =>
  value !== null && value !== undefined && !(typeof value === 'number' && Number.isNaN(value))

/**
 * Whether an algorithm's $match goes to OCL's API: every algorithm but a custom one with its own URL (which falls
 * back to OCL's $match without one, like getMatchAPIService). OCL's calls carry capacity_aware (ocl_online#275);
 * a custom algorithm's own server gets no new header, since it might not allow it in CORS.
 */
export const matchesOnOCL = algo => !(algo?.type === 'custom' && algo?.url)

/**
 * Build the attribution request headers for a single backend call.
 *
 * Manual (non-run) callers pass no `runId`, which yields
 * `request_source=mapper-ui-manual` and omits `automatch_run_id` — the same
 * call sites are reused outside an auto-match run (panel open, single rerun).
 *
 * @param {object}              [opts]
 * @param {number|string|null}  [opts.runId]         automatch_run_id (omitted when absent)
 * @param {number|string|null}  [opts.projectId]     map_project_id
 * @param {number|null}         [opts.rowIndex]      scalar row index (batch=1)
 * @param {number[]|null}       [opts.rowIndices]    rows covered by a batched call (batch>1)
 * @param {number|null}         [opts.batchSize]     backend-call batch size (batch>1)
 * @param {string|null}         [opts.algorithmId]   algorithm_id (semantic / bridge / reranker / …)
 * @param {number|null}         [opts.clientAttemptN] retry attempt number, 1-based
 * @param {string|null}         [opts.source]        explicit request_source override
 * @param {boolean}             [opts.capacityAware] the call waits out a capacity 429: tells oclapi2's capacity limit
 *                                                   it may refuse it (OpenConceptLab/ocl_online#275). Only for OCL's
 *                                                   gated calls: semantic or reranked $match, and $rerank
 * @returns {Object<string,string>} the two headers
 */
export const buildAttributionHeaders = ({
  runId = null,
  projectId = null,
  rowIndex = null,
  rowIndices = null,
  batchSize = null,
  algorithmId = null,
  clientAttemptN = null,
  source = null,
  capacityAware = false,
} = {}) => {
  const requestSource = source || (isPresent(runId) ? REQUEST_SOURCE.AUTOMATCH : REQUEST_SOURCE.MANUAL)

  const meta = {}
  if(isPresent(runId)) meta.automatch_run_id = String(runId)
  if(isPresent(projectId)) meta.map_project_id = String(projectId)

  // batch>1 carries the int array + size and NULLs the scalar row_index; batch=1
  // carries the scalar. Never both (event-metadata-vocabulary.md, OQ4).
  if(Array.isArray(rowIndices) && rowIndices.length > 1) {
    meta.row_indices = rowIndices.map(Number)
    meta.batch_size = String(batchSize || rowIndices.length)
  } else if(isPresent(rowIndex)) {
    meta.row_index = String(rowIndex)
  } else if(Array.isArray(rowIndices) && rowIndices.length === 1) {
    meta.row_index = String(rowIndices[0])
  }

  if(isPresent(algorithmId)) meta.algorithm_id = String(algorithmId)
  if(isPresent(clientAttemptN)) meta.client_attempt_n = String(clientAttemptN)
  if(capacityAware) meta.capacity_aware = 'true'

  return {
    [REQUEST_SOURCE_HEADER]: requestSource,
    [EVENT_METADATA_HEADER]: JSON.stringify(meta),
  }
}

/**
 * Assemble the JSON-safe project config captured at run start
 * (AutomatchRun.config_snapshot). Strips function-valued algorithm fields
 * (e.g. getIcon) so the POST body serializes cleanly, and every token.
 *
 * @param {object}        [opts]
 * @param {object[]}      [opts.selectedAlgos] algorithms selected for the run
 * @param {string|null}   [opts.encoderModel]  reranker encoder model
 * @param {object|null}   [opts.scoreConfig]   {recommended, available} thresholds
 * @param {object|null}   [opts.filters]       active match filters
 * @param {object|null}   [opts.template]      prompt-template ref (AI runs only)
 * @param {object|string|null} [opts.aiModel]  AI model a staff user picked (AI runs only);
 *                                            null means the template's default model
 * @param {number[]}      [opts.rowIndexes]    the run's row indexes, kept as row_ranges
 *                                            so a later re-run can find this run
 */
export const buildConfigSnapshot = ({
  selectedAlgos = [],
  encoderModel = null,
  scoreConfig = null,
  filters = null,
  template = null,
  aiModel = null,
  rowIndexes = [],
} = {}) => ({
  algorithms: (selectedAlgos || []).map(algo => {
    const clean = {}
    Object.keys(algo || {}).forEach(key => {
      if(!isFunction(algo[key])) clean[key] = algo[key]
    })
    return withoutTokens(clean)
  }),
  encoder: encoderModel || null,
  score_config: scoreConfig || null,
  filters: filters || null,
  template: template || null,
  ai_model: aiModel || null,
  row_ranges: toRowRanges(rowIndexes),
})

// Past this many ranges a run's rows aren't kept: it can't be a re-run's parent, and
// every run start, which reads the newest runs, stays light.
export const MAX_ROW_RANGES = 500

/**
 * Compact row indexes into sorted, inclusive [start, end] ranges:
 * [0, 1, 2, 5, 7, 8] -> [[0, 2], [5, 5], [7, 8]].
 * Null when that needs more than MAX_ROW_RANGES ranges.
 */
export const toRowRanges = (rowIndexes = []) => {
  const sorted = [...new Set((rowIndexes || []).filter(Number.isInteger))].sort((a, b) => a - b)
  const ranges = []
  sorted.forEach(index => {
    const last = ranges[ranges.length - 1]
    if(last && index === last[1] + 1)
      last[1] = index
    else
      ranges.push([index, index])
  })
  return ranges.length > MAX_ROW_RANGES ? null : ranges
}

// Ranges as toRowRanges saves them: [start, end] integer pairs, sorted and not overlapping
const isValidRowRanges = ranges => Array.isArray(ranges) && ranges.length > 0 && ranges.every((range, i) =>
  Array.isArray(range) && range.length === 2 && Number.isInteger(range[0]) && Number.isInteger(range[1]) &&
  range[0] <= range[1] && (i === 0 || range[0] > ranges[i - 1][1]))

// ranges are sorted and don't overlap, so a binary search finds the one that could hold index
const rangesInclude = (ranges, index) => {
  let low = 0
  let high = ranges.length - 1
  while(low <= high) {
    const mid = (low + high) >> 1
    const [start, end] = ranges[mid]
    if(index < start)
      high = mid - 1
    else if(index > end)
      low = mid + 1
    else
      return true
  }
  return false
}

/**
 * The run a new run re-runs: the newest of `runs` (newest first, with config_snapshot)
 * that had at least as many rows and whose row_ranges hold every one of `rowIndexes`.
 * Null when none does, so the new run starts a chain of its own. A run saved without
 * valid row_ranges is never a parent.
 */
export const getRerunParent = (runs, rowIndexes = []) => {
  if(!Array.isArray(runs) || !rowIndexes?.length)
    return null
  return runs.find(run => {
    const ranges = run?.config_snapshot?.row_ranges
    return Boolean(run?.id) && Number.isInteger(run.intended_rows) && run.intended_rows >= rowIndexes.length &&
      isValidRowRanges(ranges) && rowIndexes.every(index => rangesInclude(ranges, index))
  }) || null
}

/**
 * Fetch a project's newest runs with `fetchRuns` (a promise of the API response) and
 * pick the parent of a run of `rowIndexes`. Null when the fetch fails or is stopped.
 */
export const findRerunParent = async ({ fetchRuns, rowIndexes = [], isStopped = () => false } = {}) => {
  try {
    const outcome = await untilCancelled(fetchRuns(), isStopped)
    return outcome.settled ? getRerunParent(outcome.value?.data, rowIndexes) : null
  } catch {
    return null
  }
}

/**
 * Derive AutomatchRun completion counts + status from the per-row algo stages
 * captured during a run (oclapi2 PATCH /auto-match-runs/<id>/).
 *
 * Stage vocabulary (oclmap rowStageRef): -4 throttled, -2 failed, -1 not run
 * yet, 0 running, 1 done. A row is **completed** when ANY attempted algo
 * finished (1) and **failed** when EVERY attempted algo failed (-2). Rows that
 * never ran (-1/undefined — e.g. a run cancelled before reaching them), were
 * still in flight (0) or were throttled (-4: the server stayed too busy, so
 * the row wasn't run) count as NEITHER, so a cancelled run never over-reports
 * completed_rows (ocl_online#115 review).
 *
 * An AI-only run is recorded by its 'recommend' stage instead (ocl_issues#2872).
 *
 * @param {object}   [opts]
 * @param {object[]} [opts.rowStages]  array indexed by row __index → {algoId: stage}
 * @param {number[]} [opts.rowIndices] the run's intended row indices
 * @param {string[]} [opts.algoIds]    the selected match-algorithm ids
 * @param {boolean}  [opts.aiOnly]     an AI-only run, recorded by its 'recommend' stage
 * @param {boolean}  [opts.aborted]    whether the run was cancelled
 * @returns {{completed_rows:number, failed_rows:number, completion_status:string}}
 */
export const summarizeRunCompletion = ({
  rowStages = [],
  rowIndices = [],
  algoIds = [],
  aiOnly = false,
  aborted = false,
  stoppedForQuota = false,
} = {}) => {
  const stageIds = aiOnly ? ['recommend'] : algoIds
  let completed = 0
  let failed = 0
  let throttled = 0
  let unranked = 0
  rowIndices.forEach(idx => {
    const stage = rowStages[idx] || {}
    const attempted = stageIds.map(id => stage[id]).filter(s => s !== undefined && s !== -1)
    if(!attempted.length) return
    // A row whose rerank stayed throttled is matched but not ranked. An AI-only
    // run doesn't rerank, so a rerank stage isn't part of its outcome.
    if(attempted.some(s => s === -4) || (!aiOnly && stage.rerank === -4)) throttled += 1
    // One whose rerank failed is matched but not ranked too.
    if(!aiOnly && stage.rerank === -2) unranked += 1
    if(attempted.some(s => s === 1)) completed += 1
    else if(attempted.every(s => s === -2)) failed += 1
  })
  const total = rowIndices.length
  let completion_status = 'completed'
  if(aborted) completion_status = 'cancelled'
  // Running out of match quota isn't a user cancel: the rows that finished are
  // kept. completion_status has no quota value yet, so it's recorded as partial.
  else if(stoppedForQuota) completion_status = 'partial'
  // Rows the server was too busy to match can be run again: not a failure
  // (ocl_issues#2849).
  else if(throttled) completion_status = 'partial'
  else if(completed === 0) completion_status = 'failed'
  else if(completed < total || unranked) completion_status = 'partial'
  return { completed_rows: completed, failed_rows: failed, completion_status }
}
