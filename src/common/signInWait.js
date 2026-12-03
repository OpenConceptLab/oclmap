// Keeps the page when the API turns the sign-in down while the page has work to
// lose (OpenConceptLab/ocl_issues#3086). The request waits, and so does every
// later one, until the same person is signed in again. Then they go, and the
// page carries on where it was. Dependency-free so node's test runner can load
// it.
//
// Sending a request again is safe because only a 401 is: the API and the OCL AI
// Assistant check the sign-in before they do anything.

const IDLE = {asking: false, person: null, otherPerson: null}

const withToken = (request, token) => token ?
  {...request, headers: {...request.headers, Authorization: `Token ${token}`}} :
  request

/**
 * @param {function} getToken    () => the token this browser is signed in with
 * @param {function} getUser     () => the person it's signed in as
 * @param {function} readUser    token => Promise<the person the API says it belongs to>; rejects for a dead token
 * @param {function} renew       () => Promise<new tokens, or null when the person has to sign in>
 * @param {function} keepOtherSession  tokens => void; someone else's, found by the renewal: kept only to sign them out
 * @param {function} keepSignIn  (tokens, user) => void; stores the person as just read, and the tokens if they were renewed here
 */
export const createSignInWait = ({getToken, getUser, readUser, renew, keepOtherSession, keepSignIn}) => {
  const checks = new Set()
  const listeners = new Set()
  // Whose work the page holds, and the tokens known to be theirs.
  let person = null
  const ownTokens = new Set()
  // {promise, end} while the page waits.
  let wait = null
  let waits = 0
  // Every sign-in, sign-out and recovery: only the latest one decides.
  let turn = 0
  let state = IDLE

  const addOwnToken = token => token && ownTokens.add(token)

  const setState = next => {
    state = next
    listeners.forEach(listener => listener())
  }

  const isPerson = user => Boolean(person?.uuid) && user?.uuid === person.uuid

  const whoIs = token => token ? readUser(token).catch(() => null) : Promise.resolve(null)

  const begin = () => {
    if(wait)
      return
    let end
    const promise = new Promise(resolve => { end = resolve })
    wait = {promise, end}
    waits += 1
  }

  const ask = otherUser => setState({asking: true, person: person?.username || null, otherPerson: otherUser?.username || null})

  const goOn = token => {
    const { end } = wait
    wait = null
    addOwnToken(token)
    if(state.asking)
      setState(IDLE)
    end()
  }

  // Checks the sign-in this browser has, and renews one that no longer works. A
  // browser without one was signed out on purpose, so nothing is renewed.
  const recover = async () => {
    begin()
    const mine = ++turn
    const token = getToken()
    let user = await whoIs(token)
    let tokens = null
    if(token && !user && mine === turn && token === getToken()) {
      tokens = await renew().catch(() => null)
      user = await whoIs(tokens?.access_token)
    }
    if(mine !== turn)
      return undefined
    // Another tab signed in or out meanwhile: the answer is about the last token.
    if(token !== getToken())
      return recover()
    if(!isPerson(user)) {
      if(user && tokens)
        keepOtherSession(tokens)
      return ask(user)
    }
    try {
      keepSignIn(tokens, user)
    } catch {
      // The browser couldn't store it.
      return ask()
    }
    return goOn(tokens?.access_token || token)
  }

  const keepsPage = () => Boolean(wait) || [...checks].some(check => check())

  return {
    // The page stays while hasWork() is true. Returns the function that ends it.
    keepPageWhile: hasWork => {
      person = getUser() || person
      addOwnToken(getToken())
      checks.add(hasWork)
      return () => checks.delete(hasWork)
    },
    keepsPage,
    isWaiting: () => Boolean(wait),
    // Whose page this is while it waits, when the browser may hold nobody or someone else.
    getWaitingPerson: () => wait ? person : null,
    // For the dialog: {asking, person, otherPerson}, the last two usernames.
    getState: () => state,
    subscribe: listener => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    // For a time limit that mustn't run while the page waits: resolves once it
    // doesn't, and how often it has.
    ready: async () => {
      while(wait)
        await wait.promise
    },
    countWaits: () => waits,
    /**
     * Sends a request with post(request), which must reject on a non-2xx. token
     * is what the caller passed for it: false for none, or another service's
     * own. Such a request waits like the others, and is otherwise left alone.
     * isCancelled: a row of a run that was stopped meanwhile isn't sent after a
     * wait, and rejects with {cancelled: true}.
     */
    send: async (post, request, token, isCancelled = () => false) => {
      const isSession = token !== false && (!token || token === getToken() || ownTokens.has(token))
      // Another tab may have signed out, or in as someone else: nothing goes as
      // nobody or as them.
      const isOthers = () => isSession && !ownTokens.has(getToken()) && keepsPage()
      let waited = false
      let refused = null
      for(;;) {
        while(wait || isOthers()) {
          waited = true
          if(!wait)
            recover()
          await wait.promise
        }
        if((waited || refused) && isCancelled())
          throw Object.assign(new Error('Stopped'), {cancelled: true})
        // The same sign-in still works: the refusal is about something else.
        if(refused && refused.token === getToken())
          throw refused.error
        if(!isSession)
          return post(request)
        const sent = getToken()
        try {
          return await post(withToken(request, sent))
        } catch(error) {
          if(error?.response?.status !== 401 || !keepsPage())
            throw error
          refused = {error, token: sent}
          if(!wait && sent === getToken())
            recover()
        }
      }
    },
    // Another tab signed out: ask, and renew nothing.
    signedOutElsewhere: () => {
      turn += 1
      begin()
      ask()
    },
    // Another tab signed in: it matters to a page that waits, or has work that
    // someone else mustn't go on with.
    signedInElsewhere: () => wait || (keepsPage() && !ownTokens.has(getToken())) ? recover() : Promise.resolve(),
    // For work that began while something else was checking the sign-in.
    checkSignIn: recover,
  }
}
