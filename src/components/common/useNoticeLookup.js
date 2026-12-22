import React from 'react'

import { getNotices, nextNoticeSequence, watchReturns } from './limitNotice.js'

const PENDING = {loaded: false, notice: null, settled: false}

// [answer, renew]: the latest answer about one resource from the notices route
// (OpenConceptLab/ocl_online#702), asked once per `key` with ask(): a promise
// of the route's response, or null when nothing can be asked. {loaded,
// notice, requestedAt, settled}: loaded once the latest request is answered,
// with its first notice or none, and when it was asked for
// (nextNoticeSequence()); not while it waits, and never when the request fails.
// settled once the first request for `key` is answered or fails, or when
// nothing can be asked: until then nobody knows what the route will say
// (OpenConceptLab/ocl_online#992). A failed request keeps an earlier answer for
// the same key. While `recheck` is true it
// is asked again each time the person comes back to the page: a notice's link
// can send them to another tab, where they may change what it says.
// renew() replaces a request still in flight with a new one, and does nothing
// when none is: a refusal that arrived meanwhile may be newer than its answer.
const useNoticeLookup = (key, ask, recheck) => {
  const [reply, setReply] = React.useState({key: null, ...PENDING})
  const [round, setRound] = React.useState(0)
  const inFlightRef = React.useRef(false)

  React.useEffect(() => {
    const request = ask()
    inFlightRef.current = Boolean(request)
    // with nothing to ask, or once a request fails, the route has had its say:
    // an earlier answer for this key stands, else there's none
    const giveUp = () => setReply(prev => prev.key === key ? prev : {key, ...PENDING, settled: true})
    if(!request) {
      giveUp()
      return undefined
    }
    // only this request's reply, while it's the latest
    let current = true
    const requestedAt = nextNoticeSequence()
    const settle = () => {
      if(current)
        inFlightRef.current = false
      return current
    }
    request
      .then(response => settle() && setReply({key, loaded: true, notice: getNotices(response?.data)[0] || null, requestedAt, settled: true}))
      .catch(() => settle() && giveUp())
    return () => {
      current = false
    }
  }, [key, round])

  const askAgain = React.useCallback(() => setRound(value => value + 1), [])
  const renew = React.useCallback(() => inFlightRef.current && askAgain(), [askAgain])
  React.useEffect(() => recheck ? watchReturns(window, document, askAgain) : undefined, [recheck, askAgain])

  return [reply.key === key ? reply : PENDING, renew]
}

export default useNoticeLookup
