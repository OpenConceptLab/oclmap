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

/**
 * Signing out, when the person asks or when a sign-in can't be renewed.
 * Several requests can be turned down at once: the first one decides, so later
 * ones can't undo its sign-out. An automatic sign-out passes staysInstead:
 * called last, after the ID-token lookup, it returns true when the page must
 * stay after all. One the person asked for has none, and goes ahead even if an
 * automatic one is under way.
 *
 * @param {function} lookUpIdToken  () => Promise; makes sure the ID token is there to sign out with
 * @param {function} signOut        (redirectToLogin, forced) => the sign-out itself
 */
export const createSignOut = ({lookUpIdToken, signOut}) => {
  let signingOut = null
  let askedSignOut = null
  return (redirectToLogin, forced, staysInstead) => {
    if(!staysInstead)
      askedSignOut = () => signOut(redirectToLogin, forced)
    signingOut = signingOut || lookUpIdToken().then(() => {
      if(askedSignOut)
        return askedSignOut()
      if(!staysInstead())
        return signOut(redirectToLogin, forced)
      signingOut = null
      return undefined
    }).catch(error => {
      signingOut = null
      askedSignOut = null
      throw error
    })
    return signingOut
  }
}

/**
 * When the API turns the token down: renew it silently while the Keycloak
 * session lives on, and sign out only if that fails. The requests turned down
 * together share one renewal. If the page has work to lose by then, it stays
 * and waits for the sign-in instead.
 *
 * @param {function} renew        () => Promise<the new tokens, or none when the session has ended>
 * @param {function} keepsPage    () => whether the page has work to lose
 * @param {function} checkSignIn  () => starts the page's wait for the sign-in
 * @param {function} signOut      (redirectToLogin, forced, staysInstead) => an automatic sign-out, as createSignOut's
 * @param {function} useTokens    (tokens, staysInstead) => keeps the new tokens and reloads, unless staysInstead() is true by then
 */
export const createRenewal = ({renew, keepsPage, checkSignIn, signOut, useTokens}) => {
  let renewing = null
  // Something was started since: the page stays, and waits for the sign-in.
  const stayForNewWork = () => {
    if(!keepsPage())
      return false
    renewing = null
    checkSignIn()
    return true
  }
  return () => {
    renewing = renewing || renew().then(tokens => {
      if(stayForNewWork())
        return undefined
      if(!tokens?.id_token)
        return signOut(true, true, stayForNewWork)
      return useTokens(tokens, stayForNewWork)
    })
    return renewing
  }
}
