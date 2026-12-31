// Waiting out a busy server (OpenConceptLab/ocl_issues#2849). Dependency-free
// so node's test runner can load it.
//
// A 429 means "slow down", not "failed": the request waits for the server's
// Retry-After, plus 0-50% at random so held-back requests don't all resend at
// once, and tries again until it has waited CAPACITY_WAIT_CAP_MS in all. Then
// it ends "throttled", which callers show as "not run, retry", never as a
// failure. A 502/503/504 or a network error is retried a bounded number of
// times, then ends "error". Stop ends any wait.

import { isTransientNetworkError } from './retry.js'

export const CAPACITY_WAIT_CAP_MS = 30 * 60 * 1000

const THROTTLE_JITTER = 0.5
// A 429 with Retry-After: 0 must not turn into a tight resend loop.
const MIN_THROTTLE_WAIT_MS = 1000
// A 429 without Retry-After waits 5 s, doubling up to a minute.
const DEFAULT_THROTTLE_WAIT_MS = 5000
const MAX_DEFAULT_THROTTLE_WAIT_MS = 60000
// A 503's Retry-After is honoured, but it's an error retry: keep it short.
const MAX_ERROR_RETRY_AFTER_MS = 60000
// How often a wait checks for Stop. Stop sets a flag (abortRef), with no event
// to listen to.
const POLL_MS = 250

// Transport timeouts: a send that never answers can't hold a run, a rerank
// slot or the logs forever. A heavy call ($match, $rerank) gets longer than
// the API itself runs a request before giving up on it, so a timeout never
// cuts short (and re-sends, and re-meters) work the server is still doing.
// Light calls (logs, run records, lookups, search) answer within seconds.
export const HEAVY_REQUEST_TIMEOUT_MS = 11 * 60 * 1000
export const LIGHT_REQUEST_TIMEOUT_MS = 60 * 1000

// The gateway answers these while the API rolls out or a task restarts. A 500
// comes from the API itself, and retrying it only adds load.
const RETRYABLE_STATUSES = new Set([502, 503, 504])

export const isRetryableError = err =>
  isTransientNetworkError(err) || RETRYABLE_STATUSES.has(err?.response?.status)

const defaultSleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const getHeader = (headers, name) => {
  if(!headers)
    return undefined
  if(typeof headers.get === 'function') {
    const value = headers.get(name)
    if(value !== undefined && value !== null)
      return value
  }
  const key = Object.keys(headers).find(k => k.toLowerCase() === name)
  return key === undefined ? undefined : headers[key]
}

/**
 * How long a response asks the client to wait, in ms: the Retry-After header
 * (seconds, or an HTTP date), else the body's retry_after (seconds). null when
 * it gives none.
 */
export const getRetryAfterMs = (response, { now = Date.now } = {}) => {
  const header = getHeader(response?.headers, 'retry-after')
  if(header !== undefined && header !== null && `${header}`.trim() !== '') {
    const text = `${header}`.trim()
    if(/^-?\d+(\.\d+)?$/.test(text)) {
      const seconds = Number(text)
      return seconds >= 0 ? seconds * 1000 : null
    }
    if(/[a-z]/i.test(text)) {
      const at = Date.parse(text)
      if(Number.isFinite(at))
        return Math.max(at - now(), 0)
    }
    return null
  }
  const seconds = response?.data?.retry_after
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null
}

export const CAPACITY_LIMIT = 'capacity'
export const RATE_LIMIT = 'rate_limit'

// Which limit refused a 429 (ocl_issues#2865).
export const getThrottleLimit = response =>
  response?.data?.error_code === 'capacity_exceeded' ? CAPACITY_LIMIT : RATE_LIMIT

const CAPACITY_HEADERS = {
  decision: ['x-ocl-capacity-decision', String],
  limit: ['x-ocl-capacity-limit', Number],
  inFlight: ['x-ocl-capacity-in-flight', Number],
  tier: ['x-ocl-capacity-tier', String],
  tierLimit: ['x-ocl-capacity-tier-limit', Number],
  tierInFlight: ['x-ocl-capacity-tier-in-flight', Number],
  suggestedConcurrency: ['x-ocl-capacity-suggested-concurrency', Number],
  suggestedSpacingMs: ['x-ocl-capacity-suggested-spacing-ms', Number],
}

/**
 * The server's X-OCL-Capacity-* headers (OpenConceptLab/ocl_online#275), or
 * null when the response carries none. Read and logged only for now; adapting
 * to the suggested concurrency is OpenConceptLab/ocl_online#340.
 */
export const getCapacityHeaders = response => {
  const capacity = {}
  Object.entries(CAPACITY_HEADERS).forEach(([field, [name, parse]]) => {
    const value = getHeader(response?.headers, name)
    if(value === undefined || value === null || value === '')
      return
    const parsed = parse(value)
    if(parse === Number && !Number.isFinite(parsed))
      return
    capacity[field] = parsed
  })
  return Object.keys(capacity).length ? capacity : null
}

/**
 * Sleeps ms, checking isCancelled every pollMs. Resolves true after the full
 * sleep, false as soon as it is cancelled.
 */
export const sleepUnlessCancelled = async (ms, isCancelled = () => false, { sleep = defaultSleep, pollMs = POLL_MS } = {}) => {
  let remaining = ms
  while(remaining > 0) {
    if(isCancelled())
      return false
    const step = Math.min(remaining, pollMs)
    await sleep(step)
    remaining -= step
  }
  return !isCancelled()
}

/**
 * One per server, shared by the requests a tab sends it. A 429 on any of them
 * pauses the gate for its Retry-After, and the others (and the Auto Match
 * scheduler) hold back until it reopens.
 */
export const createCapacityGate = ({ now = Date.now } = {}) => {
  let resumeAt = 0
  let pausedBy = CAPACITY_LIMIT
  const pausedForMs = () => Math.max(resumeAt - now(), 0)
  return {
    pause: (ms, limit = CAPACITY_LIMIT) => {
      const at = now() + ms
      if(at >= resumeAt) {
        resumeAt = at
        pausedBy = limit
      }
    },
    pausedForMs,
    limit: () => pausedBy,
    isPaused: () => pausedForMs() > 0,
    // Resolves true once the gate is open, false if cancelled first, or
    // 'timeout' once maxMs has passed with the gate still paused (other
    // requests' 429s can keep extending the pause).
    wait: async (isCancelled = () => false, { sleep, pollMs, maxMs = Infinity } = {}) => {
      const startedAt = now()
      while(pausedForMs() > 0) {
        const leftMs = maxMs - (now() - startedAt)
        if(leftMs <= 0)
          return 'timeout'
        if(!(await sleepUnlessCancelled(Math.min(pausedForMs(), leftMs), isCancelled, { sleep, pollMs })))
          return false
      }
      return true
    },
  }
}

/**
 * Sends a request, waiting out 429s and retrying transient failures. Never
 * rejects.
 *
 * @param {function} send  attempt => Promise<axios response>; must reject on a non-2xx (service.request does)
 * @param {object}   [opts]
 * @param {object}   [opts.gate]        a createCapacityGate() shared with other requests to the same server
 * @param {function} [opts.isCancelled] () => boolean; Stop. Checked before each send and during every wait
 * @param {number}   [opts.maxWaitMs]   how long to wait in all before ending "throttled"
 * @param {number}   [opts.maxRetries]  retries for a network error or 502/503/504 (429s don't count)
 * @param {function} [opts.isRetryable] err => boolean; replaces the network-or-gateway check
 * @param {function} [opts.onWait]      ({reason: 'throttled'|'paused'|'error', delayMs, status, retryAfterMs, capacity, limit}) => void
 * @param {function} [opts.onWaitEnd]   () => void, after each wait, however it ended
 * @param {function} [opts.onCapacity]  capacityHeaders => void, for each response that carries them
 * @returns {Promise<{ok: true, response, attempts, waitedMs}|{ok: false, reason: 'throttled', limit: 'capacity'|'rate_limit', retryAt: number, error, attempts, waitedMs}|{ok: false, reason: 'cancelled'|'error', error, attempts, waitedMs}>} retryAt is epoch ms
 */
export const requestWithCapacityRetry = async (send, {
  gate = null,
  isCancelled = () => false,
  maxWaitMs = CAPACITY_WAIT_CAP_MS,
  maxRetries = 2,
  baseDelayMs = 3000,
  backoffFactor = 4,
  jitterFactor = 0.25,
  isRetryable = isRetryableError,
  onWait,
  onWaitEnd,
  onCapacity,
  now = Date.now,
  random = Math.random,
  sleep = defaultSleep,
  pollMs = POLL_MS,
} = {}) => {
  let attempts = 0
  let errorRetries = 0
  let throttles = 0
  let waitedMs = 0
  let lastError
  const end = fields => ({ ...fields, attempts, waitedMs })
  const cancelled = () => end({ ok: false, reason: 'cancelled', error: lastError })
  const reportCapacity = response => {
    const capacity = onCapacity ? getCapacityHeaders(response) : null
    if(capacity)
      onCapacity(capacity)
  }
  const waitFor = async (delayMs, info) => {
    onWait?.({ ...info, delayMs })
    const startedAt = now()
    const slept = await sleepUnlessCancelled(delayMs, isCancelled, { sleep, pollMs })
    waitedMs += now() - startedAt
    onWaitEnd?.()
    return slept
  }

  for(;;) {
    if(isCancelled())
      return cancelled()

    if(gate?.isPaused()) {
      const pauseMs = gate.pausedForMs()
      const budgetMs = maxWaitMs - waitedMs
      const limit = gate.limit?.() ?? CAPACITY_LIMIT
      if(pauseMs > budgetMs)
        return end({ ok: false, reason: 'throttled', error: lastError, limit, retryAt: now() + pauseMs })
      // Announce the jitter too, and refresh an extended pause (ocl_issues#2865).
      const jitterMs = Math.min(pauseMs * THROTTLE_JITTER * random(), budgetMs - pauseMs)
      onWait?.({ reason: 'paused', delayMs: pauseMs + jitterMs, status: null, retryAfterMs: pauseMs, limit })
      const startedAt = now()
      let outcome = await gate.wait(isCancelled, { sleep, pollMs, maxMs: pauseMs })
      // Spread out the requests the pause held back, within the budget.
      if(outcome === true) {
        outcome = await sleepUnlessCancelled(Math.min(jitterMs, Math.max(budgetMs - (now() - startedAt), 0)), isCancelled, { sleep, pollMs })
      }
      waitedMs += now() - startedAt
      onWaitEnd?.()
      if(outcome === false)
        return cancelled()
      if(outcome === 'timeout')
        continue
      if(waitedMs > maxWaitMs)
        return end({ ok: false, reason: 'throttled', error: lastError, limit: gate.limit?.() ?? limit, retryAt: now() + gate.pausedForMs() })
      continue
    }

    attempts += 1
    let response
    try {
      response = await send(attempts - 1)
    } catch (err) {
      // It waited for a sign-in, and wasn't sent as the run was stopped meanwhile.
      if(err?.cancelled)
        return cancelled()
      lastError = err
      reportCapacity(err?.response)
      if(err?.response?.status === 429) {
        const retryAfterMs = getRetryAfterMs(err.response, { now })
        const limit = getThrottleLimit(err.response)
        const baseMs = retryAfterMs === null ?
          Math.min(DEFAULT_THROTTLE_WAIT_MS * 2 ** throttles, MAX_DEFAULT_THROTTLE_WAIT_MS) :
          Math.max(retryAfterMs, MIN_THROTTLE_WAIT_MS)
        throttles += 1
        const delayMs = baseMs * (1 + random() * THROTTLE_JITTER)
        // Past the cap, this request gives up alone. Pausing the gate for so
        // long would hold back every other request to the server (another
        // algorithm, rerank, the row panel) for as long; the caller stops
        // asking for what was refused instead.
        if(waitedMs + delayMs > maxWaitMs)
          return end({ ok: false, reason: 'throttled', error: err, limit, retryAt: now() + (retryAfterMs ?? delayMs) })
        gate?.pause(baseMs, limit)
        if(!(await waitFor(delayMs, { reason: 'throttled', status: 429, retryAfterMs, capacity: getCapacityHeaders(err.response), limit })))
          return cancelled()
        continue
      }
      if(errorRetries < maxRetries && isRetryable(err)) {
        const retryAfterMs = getRetryAfterMs(err?.response, { now })
        const delayMs = retryAfterMs === null ?
          baseDelayMs * backoffFactor ** errorRetries * (1 - jitterFactor + random() * jitterFactor * 2) :
          Math.min(retryAfterMs, MAX_ERROR_RETRY_AFTER_MS) * (1 + random() * THROTTLE_JITTER)
        errorRetries += 1
        if(!(await waitFor(delayMs, { reason: 'error', status: err?.response?.status ?? null, retryAfterMs, limit: null })))
          return cancelled()
        continue
      }
      return end({ ok: false, reason: 'error', error: err })
    }
    reportCapacity(response)
    return end({ ok: true, response })
  }
}

/**
 * Waits for promise, unless isCancelled turns true first: resolves
 * {settled: true, value}, or {settled: false} on Stop, leaving the promise to
 * finish on its own. A rejection passes through. For a run that must not wait
 * on a request that never answers once the user stops it.
 */
export const untilCancelled = (promise, isCancelled = () => false, { pollMs = POLL_MS, sleep = defaultSleep } = {}) => {
  let done = false
  const outcome = Promise.resolve(promise).then(value => ({ settled: true, value })).finally(() => { done = true })
  const stopped = (async () => {
    while(!done) {
      if(isCancelled())
        return { settled: false }
      await sleep(pollMs)
    }
    return null
  })()
  return Promise.race([outcome, stopped.then(result => result || outcome)])
}

/**
 * At most max callers hold a slot at once; the rest queue in order. acquire
 * resolves a release function, or null when isCancelled turned true before
 * the caller's turn.
 */
export const createLimiter = max => {
  let active = 0
  const waiting = []
  const makeRelease = () => {
    let released = false
    return () => {
      if(released)
        return
      released = true
      active -= 1
      grantNext()
    }
  }
  const grantNext = () => {
    while(active < max && waiting.length) {
      const next = waiting.shift()
      if(next.isCancelled()) {
        next.resolve(null)
        continue
      }
      active += 1
      next.resolve(makeRelease())
    }
  }
  const acquire = ({ isCancelled, pollMs = POLL_MS } = {}) => {
    const cancelledNow = isCancelled || (() => false)
    if(cancelledNow())
      return Promise.resolve(null)
    if(active < max && !waiting.length) {
      active += 1
      return Promise.resolve(makeRelease())
    }
    return new Promise(resolve => {
      let timer = null
      const entry = {
        isCancelled: cancelledNow,
        resolve: value => {
          if(timer)
            clearInterval(timer)
          resolve(value)
        },
      }
      if(isCancelled)
        timer = setInterval(() => {
          if(!cancelledNow())
            return
          const at = waiting.indexOf(entry)
          if(at !== -1)
            waiting.splice(at, 1)
          entry.resolve(null)
        }, pollMs)
      waiting.push(entry)
    })
  }
  return { acquire, active: () => active, waiting: () => waiting.length }
}

// How long requests to a service that's down fail unsent before one of them
// checks it again.
export const OUTAGE_CHECK_MS = 60 * 1000
// Failures in a row that make the next request a check. They can be those rows'
// own ($rerank answers 503 for a row it can't score): a failed check is an outage.
const OUTAGE_FAILURES = 2

/**
 * Shared by a run's requests to one service, so its outage costs a request or
 * two their retries, not every row. While it's down, requests fail at once with
 * its error and skipped: true. Once a check is due, the next request is sent,
 * without retries, and those asked for meanwhile wait for its answer. It's also
 * a gate runWithConcurrency can hold its queue on until the check is due, and
 * which tells it when to send a row from elsewhere in the queue as the check.
 */
export const createOutageGuard = ({ checkMs = OUTAGE_CHECK_MS, now = Date.now, sleep = defaultSleep } = {}) => {
  let error = null
  let failures = 0
  let checkAt = 0
  let check = null
  let inOutage = false
  let outages = 0
  let generation = 0

  const noteSuccess = () => {
    error = null
    failures = 0
    inOutage = false
  }
  const noteFailure = (failure, isCheck) => {
    failures += 1
    // Without an error, another request succeeded while this check was out.
    if(isCheck && error) {
      if(!inOutage)
        outages += 1
      inOutage = true
      error = failure
      checkAt = now() + checkMs
    } else if(!error && failures >= OUTAGE_FAILURES) {
      error = failure
      checkAt = now()
    }
  }
  const send = async (sendRequest, opts, isCheck = false) => {
    const sentIn = generation
    const result = await requestWithCapacityRetry(sendRequest, opts)
    if(sentIn !== generation)
      return result
    if(result.reason === 'error' && isRetryableError(result.error))
      noteFailure(result.error, isCheck)
    else if(result.ok || result.reason === 'error')
      noteSuccess()
    return result
  }
  const pausedForMs = () => error ? Math.max(checkAt - now(), 0) : 0

  return {
    // Takes requestWithCapacityRetry's arguments, plus always: send it even
    // during an outage, with its retries, for a request made by hand.
    request: async (sendRequest, { always = false, ...opts } = {}) => {
      while(error && !always) {
        if(check) {
          const { settled } = await untilCancelled(check, opts.isCancelled, { pollMs: opts.pollMs })
          if(!settled)
            return { ok: false, reason: 'cancelled', error, attempts: 0, waitedMs: 0 }
          continue
        }
        if(pausedForMs() > 0)
          return { ok: false, reason: 'error', error, attempts: 0, waitedMs: 0, skipped: true }
        const ownCheck = send(sendRequest, { ...opts, maxRetries: 0 }, true)
        check = ownCheck
        try {
          return await ownCheck
        } finally {
          if(check === ownCheck)
            check = null
        }
      }
      return send(sendRequest, opts)
    },
    pausedForMs,
    isPaused: () => pausedForMs() > 0,
    // Whether the next request will be sent as a check.
    isCheckDue: () => Boolean(error) && !check && pausedForMs() === 0,
    // Resolves true once a check is due or maxMs has passed, false if cancelled.
    wait: async (isCancelled = () => false, { pollMs, maxMs = Infinity } = {}) => {
      const until = now() + maxMs
      while(pausedForMs() > 0 && now() < until) {
        if(!(await sleepUnlessCancelled(Math.min(pausedForMs(), until - now(), pollMs || POLL_MS), isCancelled, { sleep, pollMs })))
          return false
      }
      return true
    },
    // Whether the service is down, or may be: a check hasn't succeeded yet.
    isDown: () => Boolean(error),
    // How many times the service went down since the last reset.
    outages: () => outages,
    // Forgets the outage. A request sent before this no longer counts.
    reset: () => {
      generation += 1
      noteSuccess()
      check = null
      outages = 0
    },
  }
}
