import omit from 'lodash/omit.js'
import { getRequestSettings } from './requestLimits.js'
import { isLLMBridgeRepoVersion } from './projectTargetRepo.js'

// Edits to the selected algorithm list (ocl_online#786).
//
// A reply that arrives after a request (a custom algorithm check, a bridge
// repo's canonical URL) is applied to the list as it is now, not to the list
// from the render that sent the request.

export const patchSelected = (list, key, patch) =>
  (list || []).map(v => (v.__key === key ? { ...v, ...patch } : v))

// The reply was for an algorithm that has since been removed, or one whose
// sent fields (such as its URL or token) the user has since changed.
export const isStaleReply = (list, key, sent) => {
  const current = (list || []).find(v => v.__key === key)
  return !current || Object.keys(sent || {}).some(field => current[field] !== sent[field])
}

// What to do with a custom algorithm check's reply:
// - 'ignore': a newer check owns this algorithm's state, or it was removed
// - 'clear': its URL or token changed while pending; only stop loading
// - 'apply': the reply is for the algorithm as it is now
export const customCheckReply = ({ list, key, sent, checkId, latestCheckId }) => {
  if(latestCheckId !== checkId)
    return 'ignore'
  if(!(list || []).some(v => v.__key === key))
    return 'ignore'
  return isStaleReply(list, key, sent) ? 'clear' : 'apply'
}

// An algorithm as a project keeps it once selected, with the request settings
// it starts with.
export const toSelectedAlgo = (algo, requestLimits) => {
  const { batchSize, concurrentRequests } = getRequestSettings(algo, requestLimits)
  return {
    ...omit(algo, ['getIcon', 'disabled', 'description', 'url']),
    batch_size: batchSize,
    concurrent_requests: concurrentRequests,
    __key: Math.random().toString()
  }
}

// The selected algorithms once the target release is `version`. `defaultAlgo`
// (OCL Semantic) is passed only while a new project's algorithms are still
// nobody's choice. A release chosen without semantic search takes OCL Semantic
// out; a project loading its own release (isRestored) keeps what it saved, and
// the form warns (OpenConceptLab/ocl_online#841).
export const getAlgosForRelease = (list, version, { defaultAlgo, isRestored } = {}) => {
  if(isLLMBridgeRepoVersion(version))
    return defaultAlgo && !list.length ? [defaultAlgo] : list
  if(isRestored || !list.some(algo => algo.type === 'ocl-semantic'))
    return list
  return list.filter(algo => algo.type !== 'ocl-semantic')
}
