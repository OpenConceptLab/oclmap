import React from 'react'
import axios from 'axios'
import { useTranslation } from 'react-i18next'

import { currentUserToken, getAPIURL } from '../../common/utils'
import { getOwnerAccessRequest, getProjectOwnersRequest, isAskedAbout, toOwnerAccess, toProjectOwners } from './ownerAccess'

// The API's answer for `key`: undefined while it's being asked, null when there
// is nothing to ask or the API gives none. A new `version` asks again and keeps
// the last answer until the next, also when asking fails. axios directly, not
// APIService, so a missing route or a refusal skips its sign-out and throttling
// handling.
const useAnswer = (key, request, toAnswer, version) => {
  const [state, setState] = React.useState({key: null, answer: null})
  React.useEffect(() => {
    if(!key)
      return undefined
    // only the latest request's reply
    let current = true
    const keepOr = answer => current && setState(prev => answer || prev.key !== key ? {key, answer} : prev)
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
  return state.key === key ? state.answer : undefined
}

// What the person can use on `owner`'s content, or null when it's their own
// that applies (ownerAccess.js).
export const useOwnerAccess = (owner, version) => useAnswer(
  isAskedAbout(owner) ? owner : null,
  getOwnerAccessRequest({baseURL: getAPIURL(), token: currentUserToken(), owner}),
  toOwnerAccess,
  version
)

// Which of the person's organizations can own a new map project of theirs.
export const useProjectOwners = version => {
  const { i18n } = useTranslation()
  return useAnswer(
    i18n.language,
    getProjectOwnersRequest({baseURL: getAPIURL(), token: currentUserToken(), lang: i18n.language}),
    toProjectOwners,
    version
  )
}
