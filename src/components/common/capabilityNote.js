// A line the API may send to show beside a form, about a capability and the
// owner the form is for (OpenConceptLab/ocl_online#700). Open code shows only
// the text it's sent: an API without the route sends nothing, and nothing shows.
import React from 'react'
import { getNotice, text, toLink } from './limitNotice.js'

// A request to one of the API's /capabilities/ routes, with the person's
// token; none without both.
const toCapabilitiesRequest = (baseURL, token, path, params) => baseURL && token ? {
  url: `${baseURL.replace(/\/+$/, '')}/capabilities${path}`,
  params,
  headers: {Authorization: `Token ${token}`},
} : null

export const getCapabilityNoteRequest = ({baseURL, token, capability, owner, lang}) =>
  baseURL && token && capability && owner ?
    toCapabilitiesRequest(baseURL, token, `/${capability}/note/`, {owner, lang}) :
    null

// Only a non-empty string becomes a line.
export const toCapabilityNote = data =>
  typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : null

// The limit notice the API may send with the line, once the owner has no room
// for one more: what it would refuse a create with, for a page that stops
// before it asks (OpenConceptLab/ocl_online#785). Null when there's none, and
// when the request fails.
export const fetchCapabilityNotice = (get, options) => {
  const request = getCapabilityNoteRequest(options)
  if(!request)
    return Promise.resolve(null)
  return get(request.url, {params: request.params, headers: request.headers, timeout: 5000}).then(getNotice).catch(() => null)
}

// What a line is for: the capability, the owner and the language. None while
// there's nothing to ask about.
export const toCapabilityNoteKey = ({capability, owner, lang, enabled = true}) =>
  enabled && capability && owner ? JSON.stringify([capability, owner, lang]) : null

// What the form has asked for (`asked`) and the line kept for it. Asking for
// anything drops the line, so a line shows only after a reply to the latest
// ask: never the last owner's, or an earlier one's when its new request
// fails. A reply to anything but the latest ask is dropped.
export const capabilityNoteReducer = (state, action) => {
  if(action.type === 'ask')
    return {asked: action.key, note: null}
  if(action.type === 'reply' && action.key && action.key === state.asked)
    return {...state, note: action.note}
  return state
}

// The line kept for `key`, and `keep(key, note)` for a reply. A new key asks
// again in an effect, not during render: React can drop a render-phase update
// when it replays queued ones, and then a reply to the new key would be lost.
// A layout effect, so the ask is done as the new key commits: a passive
// effect's ask can wait behind a quick switch back to the earlier key, which
// would then show the line kept for it before its fresh reply.
export const useKeptCapabilityNote = key => {
  const [state, dispatch] = React.useReducer(capabilityNoteReducer, {asked: null, note: null})
  React.useLayoutEffect(() => {
    dispatch({type: 'ask', key})
  }, [key])
  const keep = React.useCallback((replyKey, note) => dispatch({type: 'reply', key: replyKey, note}), [])
  return [state.asked === key ? state.note : null, keep]
}

// What the API may say about who owns a map project (OpenConceptLab/ocl_online#654,
// #716): what the signed-in person can use on an organization's content, and
// which of their organizations can own a new map project. Open code uses only
// what it's sent. An API without these routes sends nothing, and the person's
// own capabilities and permissions then apply everywhere.
const ORG_URL = /^\/orgs\/[^/]+\/$/

// A person's own content goes by their own user detail, so only an
// organization's is asked about.
export const isAskedAbout = owner => ORG_URL.test(owner || '')

export const getOwnerAccessRequest = ({baseURL, token, owner}) =>
  isAskedAbout(owner) ? toCapabilitiesRequest(baseURL, token, owner) : null

// `capabilities` and `permissions` as the user detail gives a person's own.
// Only a whole answer counts.
export const toOwnerAccess = data =>
  Array.isArray(data?.capabilities) && Array.isArray(data?.permissions) ? data : null

export const getProjectOwnersRequest = ({baseURL, token, lang}) =>
  toCapabilitiesRequest(baseURL, token, '/mapper.projects/owners/', {lang})

// {organization url: {available, reason, link}}. `reason` and `link` say why one
// that isn't available can't be chosen, and where to read more.
export const toProjectOwners = data => {
  const owners = data?.owners
  if(!owners || typeof owners !== 'object' || Array.isArray(owners))
    return null
  return Object.fromEntries(Object.entries(owners).filter(([url]) => isAskedAbout(url)).map(([url, owner]) => {
    const available = owner?.available === true
    return [url, {available, reason: available ? null : text(owner?.reason), link: available ? null : toLink(owner?.link)}]
  }))
}

// The answer kept for `key` once the ask made at `version` replies (useAnswer):
// a reply replaces it, and a failed one (null) keeps the last answer, now as
// the one for `version`.
export const keepAnswer = (kept, key, version, answer) =>
  answer || kept.key !== key ? {key, version, answer} : {...kept, version}

// What useAnswer gives for `key` at `version`: undefined while it's being asked.
// Where null isn't an answer (`nullIsPending`: the owners, whose failed ask
// leaves null), a null kept from an earlier version is being asked again too,
// so nothing goes by it until the new reply.
export const getKeptAnswer = (kept, key, version, nullIsPending = false) => {
  if(kept.key !== key)
    return undefined
  return nullIsPending && kept.answer === null && kept.version !== version ? undefined : kept.answer
}

// The signed-in person's organizations, as they were when they signed in, and
// any the answer has that they joined since.
export const withProjectOwners = (orgs, owners) => {
  const known = new Set(orgs.map(({ url }) => url))
  return [
    ...orgs,
    ...Object.keys(owners || {}).filter(url => !known.has(url)).map(url => {
      const id = url.split('/')[2]
      return {url, id, name: id, type: 'Organization'}
    })
  ]
}
