import React from 'react'
import axios from 'axios'
import { useTranslation } from 'react-i18next'

import { currentUserToken, getAPIURL, getCurrentUser } from '../../common/utils'
import {
  fetchCapabilityNotice, getCapabilityNoteRequest, getOwnerAccessRequest, getProjectOwnersRequest, isAskedAbout,
  getKeptAnswer, keepAnswer, toCapabilityNote, toCapabilityNoteKey, toOwnerAccess, toProjectOwners, useKeptCapabilityNote,
} from './capabilityNote'

// The API's line about `capability` for `owner`, asked for again when the
// owner changes; null while `enabled` is false, until the reply arrives, and
// when the API sends none, fails or has no such route. axios directly, not
// APIService, so a missing route or a refusal skips its sign-out and
// throttling handling.
const useCapabilityNote = (capability, owner, enabled = true) => {
  const { i18n } = useTranslation()
  const key = toCapabilityNoteKey({capability, owner, lang: i18n.language, enabled})
  const [note, keep] = useKeptCapabilityNote(key)

  React.useEffect(() => {
    const request = key ?
      getCapabilityNoteRequest({baseURL: getAPIURL(), token: currentUserToken(), capability, owner, lang: i18n.language}) :
      null
    if(!request)
      return undefined
    // only this request's reply, while it's the latest
    let current = true
    axios.get(request.url, {params: request.params, headers: request.headers, timeout: 10000})
      .then(response => current && keep(key, toCapabilityNote(response.data)))
      .catch(() => {})
    return () => {
      current = false
    }
  }, [key])

  return note
}

// The API's answer for `key`: undefined while it's being asked, null when there
// is nothing to ask or the API gives none. A new `version` asks again and keeps
// the last answer until the next, also when asking fails (getKeptAnswer says
// when a kept null counts as being asked). axios directly, not APIService, so a
// missing route or a refusal skips its sign-out and throttling handling.
const useAnswer = (key, request, toAnswer, version, nullIsPending = false) => {
  const [state, setState] = React.useState({key: null, version: undefined, answer: null})
  React.useEffect(() => {
    if(!key)
      return undefined
    // only the latest request's reply
    let current = true
    const keepOr = answer => current && setState(prev => keepAnswer(prev, key, version, answer))
    if(request)
      axios.get(request.url, {params: request.params, headers: request.headers, timeout: 10000})
        .then(response => keepOr(toAnswer(response.data)))
        .catch(() => keepOr(null))
    else
      keepOr(null)
    return () => {
      current = false
    }
  }, [key, version])

  if(!key)
    return null
  return getKeptAnswer(state, key, version, nullIsPending)
}

// What the person can use on `owner`'s content, or null when it's their own
// that applies (capabilityNote.js).
export const useOwnerAccess = (owner, version) => useAnswer(
  isAskedAbout(owner) ? owner : null,
  getOwnerAccessRequest({baseURL: getAPIURL(), token: currentUserToken(), owner}),
  toOwnerAccess,
  version
)

// Which of the person's organizations can own a new map project of theirs. A
// new `version` asks again, and until it replies a failed answer counts as not
// in yet.
export const useProjectOwners = version => {
  const { i18n } = useTranslation()
  return useAnswer(
    i18n.language,
    getProjectOwnersRequest({baseURL: getAPIURL(), token: currentUserToken(), lang: i18n.language}),
    toProjectOwners,
    version,
    true
  )
}

// The API's notice for a new project stopped here, before the API is asked to
// create it (getNewProjectBlockReason): only the limit on projects has one.
export const fetchNewProjectNotice = (reason, lang) => reason === 'projects' ?
  fetchCapabilityNotice(axios.get, {baseURL: getAPIURL(), token: currentUserToken(), capability: 'mapper.projects', owner: getCurrentUser()?.url, lang}) :
  Promise.resolve(null)

export default useCapabilityNote
