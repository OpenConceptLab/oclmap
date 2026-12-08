// A line the API may send to show beside a form, about a capability and the
// owner the form is for (OpenConceptLab/ocl_online#700). Open code shows only
// the text it's sent: an API without the route sends nothing, and nothing shows.
import React from 'react'

import { getNotice } from './limitNotice.js'

export const getCapabilityNoteRequest = ({baseURL, token, capability, owner, lang}) => {
  if(!baseURL || !token || !capability || !owner)
    return null
  return {
    url: `${baseURL.replace(/\/+$/, '')}/capabilities/${capability}/note/`,
    params: {owner, lang},
    headers: {Authorization: `Token ${token}`},
  }
}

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
