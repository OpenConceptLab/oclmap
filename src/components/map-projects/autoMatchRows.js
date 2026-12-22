import React from 'react'
import { needsSessionToken } from '../../services/tokenScope.js'

export const getPreviewEligibleRowIndexes = (rows, preview) => {
  if(!Array.isArray(rows))
    return []
  const rowsPerProject = preview?.rowsPerProject || {}
  if(rowsPerProject.unlimited)
    return null
  if(rowsPerProject.limit === null || rowsPerProject.limit === undefined)
    return []
  return rows.slice(0, Math.max(rowsPerProject.limit, 0)).map(row => row.__index)
}

export const getRowsToProcess = (rows, rowStatuses, autoMatchScope, selectedRowIndexes = [], eligibleRowIndexes = null) => {
  if(!Array.isArray(rows))
    return []

  const unmappedIndexes = new Set(rowStatuses?.unmapped || [])
  const reviewedIndexes = new Set(rowStatuses?.reviewed || [])
  const selectedIndexSet = new Set(selectedRowIndexes || [])
  const eligibleIndexSet = Array.isArray(eligibleRowIndexes) ? new Set(eligibleRowIndexes) : null
  const eligibleRows = eligibleIndexSet ? rows.filter(row => eligibleIndexSet.has(row.__index)) : rows

  if(autoMatchScope === 'unmapped')
    return eligibleRows.filter(row => unmappedIndexes.has(row.__index))

  if(autoMatchScope === 'selected')
    return eligibleRows.filter(row => selectedIndexSet.has(row.__index))

  if(autoMatchScope === 'allIncludingApproved')
    return eligibleRows

  return eligibleRows.filter(row => !reviewedIndexes.has(row.__index))
}

// Whether a run of this algorithm calls OCL's $match and so spends
// mapper.match_operations. scispacy and custom algorithms with their own url
// hit other services; a bridge the user can't run is skipped entirely.
export const spendsMatchQuota = (algo, { canBridge = false } = {}) => {
  if(!algo?.type)
    return false
  if(algo.type === 'ocl-scispacy')
    return false
  if(algo.type === 'custom')
    return !algo.url
  if(['ocl-bridge', 'ocl-ciel-bridge'].includes(algo.type))
    return Boolean(canBridge)
  return true
}

// Whether getRowsResults runs this algorithm for this user (ocl_issues#2872).
export const canRunAlgorithm = (algo, { canBridge = false, canScispacy = false } = {}) => {
  if(['ocl-bridge', 'ocl-ciel-bridge'].includes(algo?.type))
    return Boolean(canBridge)
  if(algo?.type === 'ocl-scispacy')
    return Boolean(canScispacy)
  return ['custom', 'ocl-search', 'ocl-semantic'].includes(algo?.type)
}

// The bridge to load: the project's own, if this user is still offered it, or,
// in a project without one, the first they could add.
export const getBridgeToLoad = (projectBridge, offeredAlgos) => {
  if(projectBridge)
    return offeredAlgos?.some(algo => algo?.id === projectBridge.id) ? projectBridge : undefined
  return offeredAlgos?.find(algo => ['ocl-bridge', 'ocl-ciel-bridge'].includes(algo?.type))
}

// The rows a run includes: the first maxRows of them, or all of them when
// maxRows is null.
export const takeRunRows = (rows, maxRows) => {
  if(!Array.isArray(rows))
    return []
  if(!Number.isInteger(maxRows) || rows.length <= maxRows)
    return rows
  return rows.slice(0, Math.max(maxRows, 0))
}

// Row statuses once a run starts matching runRowIndexes: those rows lose their
// proposed and approved statuses, and every other row keeps its own.
export const clearRunRowStatuses = (rowStatuses, runRowIndexes) => {
  const runRows = new Set((runRowIndexes || []).map(index => index?.toString()))
  const keep = indexes => (indexes || []).filter(index => !runRows.has(index?.toString()))
  return {...rowStatuses, readyForReview: keep(rowStatuses?.readyForReview), reviewed: keep(rowStatuses?.reviewed)}
}

export const countAIOnlyRows = (rowIndexes, analysableRowIndexes) => {
  const analysable = new Set((analysableRowIndexes || []).map(index => index?.toString()))
  const all = rowIndexes || []
  const analyse = all.filter(index => analysable.has(index?.toString())).length
  return { analyse, skip: all.length - analyse }
}

// The algorithms a run would send without their API token: a saved one isn't
// shown, so it's entered again each session. Only a run that retrieves
// candidates calls them.
export const getAPITokenNeededAlgos = (algos, retrieveCandidates) =>
  retrieveCandidates ? (algos || []).filter(needsSessionToken) : []

// Why an Auto Match run would do nothing, or can't start yet, or null
// (ocl_issues#2872, ocl_issues#3090).
export const getAutoMatchBlocker = ({
  rowsInScope = 0,
  hasAlgorithms = false,
  retrieveCandidates = false,
  runAI = false,
  aiRowsToAnalyse = 0,
  apiTokensNeeded = 0,
  lookupTokenNeeded = false,
} = {}) => {
  if(!rowsInScope)
    return 'no_rows'
  if(!retrieveCandidates && !runAI)
    return hasAlgorithms ? 'no_step' : 'no_algorithms'
  if(!retrieveCandidates && !aiRowsToAnalyse)
    return 'no_ai_rows'
  if(retrieveCandidates && apiTokensNeeded > 0)
    return 'api_token_needed'
  // Every run looks concepts up, an AI-only one too.
  if(lookupTokenNeeded)
    return 'lookup_token_needed'
  return null
}

// Whether the OCL AI Assistant starts ticked on the project's AutoMatch
// (OpenConceptLab/ocl_online#465): as on the project's last run that could use
// it, or firstRunDefault when there's none. projectLogs is newest first.
export const getAutoMatchAIDefault = (projectLogs, firstRunDefault) => {
  const lastRun = (projectLogs || []).find(log => log?.action === 'auto_match_started' && !log.extras?.ai_unavailable)
  if(!lastRun)
    return Boolean(firstRunDefault)
  return (lastRun.extras?.sub_actions || []).includes('with_ai_analysis')
}

// The OCL AI Assistant box when the AutoMatch dialog opens. Once the project's
// logs have loaded, the first open takes the project's default; later opens
// keep what the user left. aiOnByDefault false always opens it unticked.
// Returns {runAI, applied}; applied says the project's default has been used.
export const getAutoMatchAIOnOpen = ({ current = false, applied = false, logsLoaded = false, projectLogs = [], aiOnByDefault = true } = {}) => {
  const useDefault = logsLoaded && !applied
  const runAI = useDefault ? getAutoMatchAIDefault(projectLogs, true) : Boolean(current)
  return {runAI: Boolean(aiOnByDefault) && runAI, applied: applied || useDefault}
}

// Keeps a box off while what it turns on is unavailable, and puts it back as
// the user left it once that's available again. Before paint, so it never
// shows ticked while it's unavailable. Returns a function that says whether
// it's off for that reason now, and not by the user's choice.
export const useOffWhileUnavailable = ({open, unavailable, checked, setChecked}) => {
  const wasCheckedRef = React.useRef(false)
  React.useLayoutEffect(() => {
    if(!open)
      return
    if(unavailable && checked) {
      wasCheckedRef.current = true
      setChecked(false)
    } else if(!unavailable && wasCheckedRef.current) {
      wasCheckedRef.current = false
      setChecked(true)
    }
  }, [open, unavailable, checked])
  return () => wasCheckedRef.current
}

// How many consecutive rows may fail, for a reason other than AI quota, before
// a run's AI step gives up. The AI Assistant charges each call before the model
// runs, so while the AI service is down every further call would spend the
// user's quota for nothing. A single bad row doesn't stop the step.
const AI_FAILURES_BEFORE_STOP = 2

export const shouldStopAIStep = ({ failuresInARow = 0 } = {}) => failuresInARow >= AI_FAILURES_BEFORE_STOP

// What a limit does to one Auto Match run's AI step: the rows it makes the AI
// skip, and the refusal to tell the user about, once, when the step ends. A
// refusal scoped to its request skips its row, and another may still go
// through. Any other stops the step, and the rest aren't asked.
export const createAILimit = () => {
  const rows = new Set()
  let refusal = null
  let refusedRow = null
  let stopped = false
  let answeredSince = false
  return {
    refuse: (body, rowIndex) => {
      refusal = body
      refusedRow = rowIndex
      rows.add(rowIndex)
      stopped = stopped || body?.scope !== 'request'
      answeredSince = false
    },
    skip: rowIndex => rows.add(rowIndex),
    answer: rowIndex => {
      rows.delete(rowIndex)
      answeredSince = true
    },
    // The refused row to ask for again before telling the user, or null: a row
    // that went through since used some of what the refusal says is left.
    // Another refusal costs nothing and has the current count.
    getRowToAskAgain: () => answeredSince ? refusedRow : null,
    isSkipped: rowIndex => rows.has(rowIndex),
    isStopped: () => stopped,
    getRefusal: () => rows.size ? refusal : null,
    getCount: () => rows.size,
  }
}

// The stage a row goes back to when its AI request was cancelled before it was
// sent: null if another request now owns the row, -5 if the run still counts it
// skipped for a limit, else what it had.
export const getCancelledAIStage = ({ skipped = false, owned = true, analysed = false } = {}) => {
  if(!owned)
    return null
  if(skipped)
    return -5
  return analysed ? 1 : -1
}

// The same key for every retry of one AI request: the AI Assistant charges a
// key once, and serves a call that already succeeded again for free.
export const getAIRequestIdempotencyKey = (projectId, rowIndex, requestedAt) => `${projectId}-${rowIndex}-${requestedAt}`

// FNV-1a, 32-bit: short and stable, for comparing candidate pools only.
const hashString = text => {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

// JSON with object keys sorted, so the same content always gives the same text.
const stableStringify = value => {
  if(Array.isArray(value))
    return `[${value.map(stableStringify).join(',')}]`
  if(value && typeof value === 'object')
    return `{${Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

// A fingerprint of the candidate pool an AI analysis saw (ocl_online#258):
// each recommendable concept as sent to the AI (names, properties and so on,
// so a concept a later lookup filled in counts as changed), with the evidence
// of which algorithms surfaced it and through which bridge. Scores and search
// highlights are left out; they move between runs while the pool stays the same.
export const getCandidatePoolFingerprint = recommendableConcepts => {
  if(!Array.isArray(recommendableConcepts))
    return null
  const parts = recommendableConcepts.map(concept => {
    const content = {}
    Object.keys(concept || {}).forEach(key => {
      if(key !== 'rerank_score' && key !== 'evidence')
        content[key] = concept[key]
    })
    const evidenceParts = [...new Set((concept?.evidence || []).map(e => stableStringify({
      algorithm_id: e?.algorithm_id,
      candidate_type: e?.candidate_type,
      via: e?.via,
    })))].sort()
    return stableStringify({ ...content, evidence: evidenceParts })
  }).sort()
  return `${parts.length}-${hashString(parts.join('\n'))}`
}

// Whether a row's latest AI analysis saw this same candidate pool, so an Auto
// Match run can skip its AI step. An analysis saved before fingerprints
// existed can't be compared, so it's redone.
export const hasCurrentAnalysis = (analyses, fingerprint) => {
  const latest = Array.isArray(analyses) && analyses.length ? analyses[analyses.length - 1] : null
  return Boolean(fingerprint && latest?.candidate_pool_fingerprint === fingerprint)
}

// The ScispaCy service keys each row's results by the itemid sent, which is
// the row's index, not its position in the run (ocl_online#258).
export const getScispacyRowResults = (responseData, rowIndex) => responseData?.[rowIndex] || []

// Whether a failed ScispaCy call means the service is still starting: it
// answers 503 {status: 'warming_up'} while its host boots, then a 502 until
// the app is up. The row waits for it rather than failing.
export const isScispacyWarmingUp = (err, seenWarmingUp = false) => {
  const data = err?.response?.data
  if(data?.status === 'warming_up')
    return true
  return Boolean(seenWarmingUp && err?.response?.status === 502)
}

// The in-flight $lookups for a row's concepts. Rerank waits for them, and so
// does a bulk run's AI step, which can reach a row whose rerank was skipped
// (after a rerank quota stop), so the AI sees the looked-up concepts.
export const getPendingRowLookups = (rowState, inFlightLookups) =>
  Object.keys(rowState?.concept_rows || {})
    .filter(key => inFlightLookups.has(key))
    .map(key => inFlightLookups.get(key))

// How long a bulk run's AI step waits for a row's lookups before going ahead.
export const AI_LOOKUP_WAIT_MS = 15000

// $rerank calls in flight at once, per tab, whatever fired them: the rerank
// sweep, or the per-row reranks as batches finish (ocl_issues#2849). Each ties
// up an API worker for seconds, and a finished 10-row batch used to fire ten.
export const RERANK_MAX_IN_FLIGHT = 2

// Whether a row has candidates to rerank that its last $rerank didn't send. A
// rerank asked for while that one was in flight is for these; the ones it sent
// aren't sent again when it fails.
export const hasUnsentRerankRows = (rows, sentRows) => {
  const sentKeys = new Set(sentRows.map(row => row.concept_key))
  return rows.some(row => !sentKeys.has(row.concept_key))
}

// How long rerank waits for a row's lookups before going ahead without them
// (ocl_online#283). A guard against a lookup that never settles, longer than
// the AI step's wait: a rerank that goes ahead early drops the concepts still
// being looked up, which a later rerank then scores.
export const RERANK_LOOKUP_WAIT_MS = 60000

// Resolves true once every lookup settles, or false after ms, whichever comes
// first. A lookup can stay pending for good (APIService.post answers a 429 with
// a promise that never settles), and a run must not wait on it forever. Pass a
// WeakSet as stuck to remember lookups that timed out, so later rows sharing
// them don't each wait the full timeout again. pause (signInWait): while the
// page waits for a sign-in no lookup can settle, so that time doesn't count.
export const waitForLookups = (lookups, ms, stuck, pause = {ready: () => Promise.resolve(), countWaits: () => 0, isWaiting: () => false}) => {
  const waiting = (lookups || []).filter(lookup => !stuck?.has(lookup))
  if(!waiting.length)
    return Promise.resolve(true)
  const pending = new Set(waiting)
  let timer
  let done = false
  const timeout = new Promise(resolve => {
    const start = () => pause.ready().then(() => {
      if(done)
        return undefined
      if(pause.isWaiting())
        return start()
      const waits = pause.countWaits()
      timer = setTimeout(() => {
        if(pause.isWaiting() || pause.countWaits() !== waits)
          return start()
        pending.forEach(lookup => stuck?.add(lookup))
        return resolve(false)
      }, ms)
      return undefined
    })
    start()
  })
  const settled = Promise.all(waiting.map(lookup =>
    Promise.resolve(lookup).catch(() => null).finally(() => pending.delete(lookup))
  )).then(() => true)
  return Promise.race([settled, timeout]).finally(() => {
    done = true
    clearTimeout(timer)
  })
}
