import test from 'node:test'
import assert from 'node:assert/strict'

import { createSignInWait, createSignOut, createRenewal } from '../signInWait.js'

const SAM = {uuid: '7', username: 'sam', name: 'Sam'}
const refusal = (status, data = {}) => Object.assign(new Error(`${status}`), {response: {status, data}})
const settle = async () => { for(let i = 0; i < 20; i++) await Promise.resolve() }

// A page signed in as Sam with token t1, and an API that knows who each live token belongs to.
const setUp = ({live = {}, renewed = null, hasWork = true, storageFull = false} = {}) => {
  const world = {token: 't1', live, renewed, hasWork, storageFull, sent: [], reads: [], renewals: 0, kept: [], others: []}
  world.wait = createSignInWait({
    getToken: () => world.token,
    getUser: () => SAM,
    readUser: async token => {
      world.reads.push(token)
      const user = world.live[token]
      if(world.slowReads)
        await new Promise(resolve => { world.answerReads = () => { world.slowReads = false; resolve() } })
      if(!user)
        throw refusal(401)
      return user
    },
    renew: async () => { world.renewals += 1; return world.renewed },
    keepOtherSession: tokens => world.others.push(tokens.id_token),
    keepSignIn: (tokens, user) => {
      if(world.storageFull)
        throw new Error('QuotaExceededError')
      world.kept.push(user.uuid)
      if(tokens)
        world.token = tokens.access_token
    },
  })
  world.letPageGo = world.wait.keepPageWhile(() => world.hasWork)
  // What the API and the OCL AI Assistant do: a dead token is refused before any work.
  world.worked = []
  world.post = async request => {
    const token = request.headers.Authorization?.replace('Token ', '')
    world.sent.push(`${request.id} ${token || 'no token'}`)
    if(!world.live[token])
      throw refusal(401)
    world.worked.push(request.id)
    return {status: 200, data: request.id}
  }
  world.send = (id, token, headers = {}, isCancelled = undefined) => {
    const auth = token === false ? undefined : token || world.token
    return world.wait.send(world.post, {id, headers: {...headers, ...(auth ? {Authorization: `Token ${auth}`} : {})}}, token, isCancelled)
  }
  return world
}

test('a request goes through as it is while the sign-in works', async () => {
  const world = setUp({live: {t1: SAM}})
  assert.equal((await world.send('row 1')).data, 'row 1')
  assert.deepEqual([world.sent, world.reads, world.renewals], [['row 1 t1'], [], 0])
})

test('a sign-in that can be renewed is, and what was turned down goes again once, with the new token', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  const results = await Promise.all(['row 1', 'row 2', 'row 3'].map(id => world.send(id)))
  assert.deepEqual(results.map(r => r.data), ['row 1', 'row 2', 'row 3'])
  assert.deepEqual(world.worked, ['row 1', 'row 2', 'row 3'])
  assert.equal(world.renewals, 1)
  assert.deepEqual(world.kept, ['7'])
  assert.equal(world.wait.isWaiting(), false)
})

test('a request keeps its headers when it goes again, the idempotency key with them', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  const keys = []
  const post = world.post
  world.post = request => { keys.push(request.headers['X-OCL-REQUEST-IDEMPOTENCY-KEY']); return post(request) }
  await world.send('AI row 1', undefined, {'X-OCL-REQUEST-IDEMPOTENCY-KEY': '7-1-99'})
  assert.deepEqual(keys, ['7-1-99', '7-1-99'])
  assert.deepEqual(world.worked, ['AI row 1'])
})

test('when it can\'t be renewed, the page asks, and everything waits until the person is signed in again', async () => {
  const world = setUp()
  const first = world.send('row 1')
  await settle()
  assert.equal(world.wait.getState().asking, true)
  const later = world.send('row 2')
  await settle()
  assert.deepEqual(world.sent, ['row 1 t1'])

  world.live.t2 = SAM
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.equal((await first).data, 'row 1')
  assert.equal((await later).data, 'row 2')
  assert.deepEqual(world.sent, ['row 1 t1', 'row 1 t2', 'row 2 t2'])
  assert.deepEqual(world.wait.getState(), {asking: false, person: null, otherPerson: null})
})

test('it never goes on as someone else, whatever their name, and says who is signed in', async () => {
  const other = {uuid: '8', username: 'other-sam', name: 'Sam'}
  const world = setUp({live: {t2: other}, renewed: {access_token: 't2', id_token: 'i2'}})
  const first = world.send('row 1')
  await settle()
  assert.deepEqual(world.kept, [])
  assert.deepEqual(world.wait.getState(), {asking: true, person: 'sam', otherPerson: 'other-sam'})

  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.equal(world.wait.isWaiting(), true)
  assert.deepEqual(world.worked, [])

  world.live.t3 = {...SAM, name: 'Samantha'}
  world.token = 't3'
  await world.wait.signedInElsewhere()
  assert.equal((await first).data, 'row 1')
})

test('without an account id it can\'t tell, so it keeps asking', async () => {
  const world = setUp({live: {t2: {username: 'sam'}}, renewed: {access_token: 't2', id_token: 'i2'}})
  world.send('row 1')
  await settle()
  assert.equal(world.wait.getState().asking, true)
})

test('a sign-in that fails elsewhere leaves the page asking', async () => {
  const world = setUp()
  world.send('row 1')
  await settle()
  world.token = 'dead'
  await world.wait.signedInElsewhere()
  assert.equal(world.wait.getState().asking, true)
})

test('a 401 about something else is the caller\'s: the sign-in works, so nothing is sent again', async () => {
  const world = setUp({live: {t1: SAM}})
  const error = refusal(401, {detail: 'Unauthorized.'})
  let sends = 0
  await assert.rejects(world.wait.send(() => { sends += 1; return Promise.reject(error) }, {headers: {Authorization: 'Token t1'}}), thrown => thrown === error)
  assert.equal(sends, 1)
  assert.equal(world.renewals, 0)
  assert.equal(world.wait.isWaiting(), false)
})

test('any other refusal is untouched: no wait, no renewal, no second send', async () => {
  for(const status of [400, 403, 404, 429, 500, 502, 503]) {
    const world = setUp({live: {t1: SAM}})
    const error = refusal(status)
    let sends = 0
    await assert.rejects(world.wait.send(() => { sends += 1; return Promise.reject(error) }, {headers: {Authorization: 'Token t1'}}), thrown => thrown === error)
    assert.deepEqual([sends, world.reads.length, world.renewals, world.wait.isWaiting()], [1, 0, 0, false], `${status}`)
  }
})

test('a request with no answer is the caller\'s too: it may have been worked on', async () => {
  const world = setUp({live: {t1: SAM}})
  let sends = 0
  await assert.rejects(world.wait.send(() => { sends += 1; return Promise.reject(new Error('Network Error')) }, {headers: {Authorization: 'Token t1'}}))
  assert.equal(sends, 1)
})

test('with nothing to lose, a 401 goes straight back, as before', async () => {
  const world = setUp({hasWork: false})
  await assert.rejects(world.send('row 1'), error => error.response.status === 401)
  assert.deepEqual([world.reads, world.renewals, world.wait.keepsPage()], [[], 0, false])
  world.hasWork = true
  assert.equal(world.wait.keepsPage(), true)
  world.letPageGo()
  assert.equal(world.wait.keepsPage(), false)
})

test('a 401 that comes back after the renewal goes again without another one', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  let refuseLate
  const late = world.wait.send(request => request.headers.Authorization === 'Token t1' ? new Promise((_, reject) => { refuseLate = () => reject(refusal(401)) }) : world.post(request), {id: 'slow row', headers: {Authorization: 'Token t1'}})
  await world.send('row 1')
  refuseLate()
  assert.equal((await late).data, 'slow row')
  assert.equal(world.renewals, 1)
})

test('a token read before the renewal is replaced; another service\'s own token and no token are left alone', async () => {
  const world = setUp({live: {t2: SAM, custom: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  await world.send('row 1')
  await world.send('lookup', 't1')
  await world.send('custom match', 'custom')
  await assert.rejects(world.send('code exchange', false))
  assert.deepEqual(world.sent.slice(2), ['lookup t2', 'custom match custom', 'code exchange no token'])
})

test('listeners hear of every change, until they stop listening', async () => {
  const world = setUp()
  const heard = []
  const stop = world.wait.subscribe(() => heard.push(world.wait.getState().asking))
  const row = world.send('row 1')
  await settle()
  world.live.t2 = SAM
  world.token = 't2'
  await world.wait.signedInElsewhere()
  await row
  stop()
  world.live = {}
  world.send('row 2')
  await settle()
  assert.deepEqual([heard, world.wait.getState().asking], [[true, false], true])
})

test('another tab signed in as someone else: the page sends nothing as them', async () => {
  const world = setUp({live: {t1: SAM, t2: {uuid: '8', username: 'alex'}}})
  await world.send('row 1')
  world.token = 't2'
  world.send('row 2')
  await settle()
  assert.deepEqual(world.worked, ['row 1'])
  assert.deepEqual(world.wait.getState(), {asking: true, person: 'sam', otherPerson: 'alex'})
})

test('another tab renewed the same person\'s sign-in: the page checks once and goes on', async () => {
  const world = setUp({live: {t2: SAM}})
  world.token = 't2'
  await Promise.all([world.send('row 1'), world.send('row 2')])
  await world.send('row 3')
  assert.deepEqual([world.sent, world.reads, world.renewals], [['row 1 t2', 'row 2 t2', 'row 3 t2'], ['t2'], 0])
})

test('without a token the page asks, and neither sends as nobody nor renews what was ended', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  world.token = undefined
  const row = world.send('row 1')
  await settle()
  assert.deepEqual([world.sent, world.renewals, world.wait.getState().asking], [[], 0, true])
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.equal((await row).data, 'row 1')
})

test('the page keeps its own person while it waits, and their profile is as new as the sign-in after', async () => {
  const world = setUp()
  assert.equal(world.wait.getWaitingPerson(), null)
  const row = world.send('row 1')
  await settle()
  assert.equal(world.wait.getWaitingPerson(), SAM)
  world.live.t2 = SAM
  world.token = 't2'
  await world.wait.signedInElsewhere()
  await row
  assert.deepEqual([world.wait.getWaitingPerson(), world.kept], [null, ['7']])
})

test('a second sign-in as someone else leaves the first person\'s requests waiting', async () => {
  const world = setUp()
  world.send('row 1')
  await settle()
  world.live.t2 = {uuid: '8', username: 'alex'}
  world.token = 't2'
  await world.wait.signedInElsewhere()
  await settle()
  assert.deepEqual([world.sent, world.kept, world.wait.getWaitingPerson()], [['row 1 t1'], [], SAM])
})

test('signed out in another tab: the page asks at once, without renewing what was ended on purpose', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  world.token = undefined
  world.wait.signedOutElsewhere()
  assert.deepEqual([world.wait.getState().asking, world.renewals], [true, 0])
  const row = world.send('row 1')
  await settle()
  assert.deepEqual(world.sent, [])
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.equal((await row).data, 'row 1')
})

test('signed out in another tab during the renewal: what was ended on purpose isn\'t brought back', async () => {
  const world = setUp({live: {t2: SAM}})
  let answer
  world.renewed = new Promise(resolve => { answer = resolve })
  world.send('row 1')
  await settle()
  world.token = undefined
  world.wait.signedOutElsewhere()
  answer({access_token: 't2', id_token: 'i2'})
  await settle()
  assert.deepEqual([world.kept, world.token, world.wait.getState().asking], [[], undefined, true])
})

test('a stopped run\'s row doesn\'t go when the sign-in is back, whether it was turned down or never sent', async () => {
  const world = setUp()
  let stopped = false
  const first = world.send('row 1', undefined, {}, () => stopped)
  await settle()
  const later = world.send('row 2', undefined, {}, () => stopped)
  const save = world.send('save')
  stopped = true
  world.live.t2 = SAM
  world.token = 't2'
  const rejected = [assert.rejects(first, error => error.cancelled === true), assert.rejects(later, error => error.cancelled === true)]
  await world.wait.signedInElsewhere()
  await Promise.all(rejected)
  assert.equal((await save).data, 'save')
  assert.deepEqual(world.worked, ['save'])
})

test('a stopped run\'s row that needn\'t wait goes as before', async () => {
  const world = setUp({live: {t1: SAM}})
  assert.equal((await world.send('row 1', undefined, {}, () => true)).data, 'row 1')
})

test('requests to other services wait too, and go with their own key', async () => {
  const world = setUp({live: {custom: SAM}})
  world.send('row 1')
  await settle()
  const custom = world.send('custom match', 'custom')
  const open = world.wait.send(async request => { world.sent.push(`${request.id} no token`); return {data: request.id} }, {id: 'open match', headers: {}}, false)
  await settle()
  assert.deepEqual(world.sent, ['row 1 t1'])
  world.live.t2 = SAM
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.deepEqual([(await custom).data, (await open).data], ['custom match', 'open match'])
  assert.deepEqual(world.sent.slice(1).sort(), ['custom match custom', 'open match no token', 'row 1 t2'])
})

test('a token that changes while the last one is checked is checked itself', async () => {
  const world = setUp({live: {t1: SAM, t2: {uuid: '8', username: 'alex'}}})
  let refused = false
  world.wait.send(async request => {
    if(!refused) {
      refused = true
      throw refusal(401)
    }
    return world.post(request)
  }, {id: 'row 1', headers: {Authorization: 'Token t1'}})
  world.slowReads = true
  await settle()
  world.token = 't2'
  world.answerReads()
  await settle()
  assert.deepEqual([world.worked, world.wait.getState().otherPerson], [[], 'alex'])
})

test('a request turned down again after one sign-in waits for the next', async () => {
  const world = setUp()
  const post = world.post
  world.post = request => {
    // The new sign-in ends as the request that waited for it arrives.
    if(request.headers.Authorization === 'Token t2')
      world.live = {}
    return post(request)
  }
  const row = world.send('row 1')
  await settle()
  world.live = {t2: SAM}
  world.token = 't2'
  await world.wait.signedInElsewhere()
  await settle()
  assert.deepEqual([world.worked, world.wait.getState().asking], [[], true])
  world.live = {t3: SAM}
  world.token = 't3'
  await world.wait.signedInElsewhere()
  assert.equal((await row).data, 'row 1')
  assert.deepEqual([world.sent, world.worked], [['row 1 t1', 'row 1 t2', 'row 1 t3'], ['row 1']])
})

test('someone else\'s session found by the renewal is kept only to sign them out', async () => {
  const world = setUp({live: {t2: {uuid: '8', username: 'alex'}}, renewed: {access_token: 't2', id_token: 'i-alex'}})
  world.send('row 1')
  await settle()
  assert.deepEqual([world.others, world.kept, world.token], [['i-alex'], [], 't1'])
})

test('time spent waiting for a sign-in can be told apart: ready, and how many waits there were', async () => {
  const world = setUp()
  await world.wait.ready()
  assert.equal(world.wait.countWaits(), 0)
  world.send('row 1')
  await settle()
  let ready = false
  world.wait.ready().then(() => { ready = true })
  await settle()
  assert.deepEqual([ready, world.wait.countWaits()], [false, 1])
  world.live.t2 = SAM
  world.token = 't2'
  await world.wait.signedInElsewhere()
  await settle()
  assert.equal(ready, true)
})

test('another tab signed in as someone else while there is work: the page asks at once, without a request of its own', async () => {
  const world = setUp({live: {t1: SAM, t2: {uuid: '8', username: 'alex'}}})
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.deepEqual([world.wait.getState().otherPerson, world.sent], ['alex', []])
})

test('another tab\'s sign-in is no matter without work, or when it\'s already known', async () => {
  const idle = setUp({live: {t2: {uuid: '8', username: 'alex'}}, hasWork: false})
  idle.token = 't2'
  await idle.wait.signedInElsewhere()
  const working = setUp({live: {t1: SAM}})
  await working.wait.signedInElsewhere()
  assert.deepEqual([idle.reads, idle.wait.isWaiting(), working.reads, working.wait.isWaiting()], [[], false, [], false])
})

test('checkSignIn: work that began during another check of the sign-in waits for it here', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}})
  await world.wait.checkSignIn()
  assert.deepEqual([world.token, world.wait.isWaiting()], ['t2', false])
  const ended = setUp()
  await ended.wait.checkSignIn()
  assert.equal(ended.wait.getState().asking, true)
})

test('someone else who signs in just as the page goes on: nothing goes as them', async () => {
  const world = setUp()
  const row = world.send('row 1')
  await settle()
  world.live = {t2: SAM, t3: {uuid: '8', username: 'alex'}}
  world.token = 't2'
  const unsubscribe = world.wait.subscribe(() => { world.token = 't3' })
  await world.wait.signedInElsewhere()
  unsubscribe()
  await settle()
  assert.deepEqual([world.worked, world.wait.getState().otherPerson], [[], 'alex'])
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.equal((await row).data, 'row 1')
})

test('a sign-in the browser can\'t store asks again, rather than leaving the page to wait for good', async () => {
  const world = setUp({live: {t2: SAM}, renewed: {access_token: 't2', id_token: 'i2'}, storageFull: true})
  const row = world.send('row 1')
  await settle()
  assert.deepEqual([world.worked, world.wait.getState().asking], [[], true])
  world.storageFull = false
  world.token = 't2'
  await world.wait.signedInElsewhere()
  assert.equal((await row).data, 'row 1')
})

// ---------- Signing out and renewing (createSignOut, createRenewal) ----------

const deferred = () => {
  const parts = {}
  parts.promise = new Promise((resolve, reject) => Object.assign(parts, {resolve, reject}))
  return parts
}

// A page whose sign-in the API has turned down. Each ID-token lookup, each
// renewal and each refresh of the user after one waits until the test answers
// it. After the refresh, the page reloads unless it stays, as utils.js does.
const signingOut = ({hasWork = false} = {}) => {
  const page = {hasWork, lookups: [], renewals: [], signedOut: [], checks: 0, used: [], reloads: 0}
  page.logout = createSignOut({
    lookUpIdToken: () => { const lookup = deferred(); page.lookups.push(lookup); return lookup.promise },
    signOut: (redirectToLogin, forced) => page.signedOut.push({redirectToLogin, forced}),
  })
  page.renewOrSignOut = createRenewal({
    renew: () => { const renewal = deferred(); page.renewals.push(renewal); return renewal.promise },
    keepsPage: () => page.hasWork,
    checkSignIn: () => { page.checks += 1 },
    signOut: page.logout,
    useTokens: (tokens, staysInstead) => {
      const refresh = deferred()
      page.used.push({tokens, refresh})
      return refresh.promise.then(() => staysInstead() || page.reloads++)
    },
  })
  return page
}

test('createSignOut: the first turned-down request decides, and the others share its sign-out', async () => {
  const page = signingOut()
  const first = page.logout(true, true, () => false)
  const second = page.logout(true, true, () => true)
  assert.equal(first, second)
  page.lookups[0].resolve()
  await first
  assert.equal(page.lookups.length, 1)
  assert.deepEqual(page.signedOut, [{redirectToLogin: true, forced: true}])
})

test('createSignOut: work that starts during the ID-token lookup keeps the page, and a later sign-out looks up again', async () => {
  const page = signingOut()
  const automatic = page.logout(true, true, () => page.hasWork)
  page.hasWork = true
  page.lookups[0].resolve()
  assert.equal(await automatic, undefined)
  assert.deepEqual(page.signedOut, [])
  page.hasWork = false
  const again = page.logout(true, true, () => page.hasWork)
  assert.equal(page.lookups.length, 2)
  page.lookups[1].resolve()
  await again
  assert.deepEqual(page.signedOut, [{redirectToLogin: true, forced: true}])
})

test('createSignOut: a pressed sign-out joins an automatic one under way, and goes ahead even if the page would stay', async () => {
  const page = signingOut()
  const automatic = page.logout(true, true, () => page.hasWork)
  page.hasWork = true
  const pressed = page.logout(false, false)
  assert.equal(pressed, automatic)
  page.lookups[0].resolve()
  await pressed
  assert.equal(page.lookups.length, 1)
  assert.deepEqual(page.signedOut, [{redirectToLogin: false, forced: false}])
})

test('createSignOut: a failed lookup ends the sign-out, so the next one tries again without the earlier press', async () => {
  const page = signingOut()
  const pressed = page.logout(false, false)
  page.lookups[0].reject(new Error('lookup failed'))
  await assert.rejects(pressed, /lookup failed/)
  const automatic = page.logout(true, true, () => page.hasWork)
  page.lookups[1].resolve()
  await automatic
  assert.deepEqual(page.signedOut, [{redirectToLogin: true, forced: true}])
})

test('createRenewal: the requests turned down together share one renewal, and the new tokens are used once', async () => {
  const page = signingOut()
  const first = page.renewOrSignOut()
  assert.equal(page.renewOrSignOut(), first)
  page.renewals[0].resolve({access_token: 't2', id_token: 'i2'})
  await settle()
  page.used[0].refresh.resolve()
  await first
  assert.equal(page.renewals.length, 1)
  assert.deepEqual(page.used.map(({tokens}) => tokens), [{access_token: 't2', id_token: 'i2'}])
  assert.deepEqual([page.reloads, page.checks], [1, 0])
})

test('createRenewal: work that starts while the new tokens are kept keeps the page instead of reloading it', async () => {
  const page = signingOut()
  const renewal = page.renewOrSignOut()
  page.renewals[0].resolve({access_token: 't2', id_token: 'i2'})
  await settle()
  page.hasWork = true
  page.used[0].refresh.resolve()
  await renewal
  assert.deepEqual([page.reloads, page.checks], [0, 1])
  page.renewOrSignOut()
  assert.equal(page.renewals.length, 2)
})

test('createRenewal: work started during the renewal keeps the page and checks the sign-in, and the next refusal renews again', async () => {
  const page = signingOut()
  const renewal = page.renewOrSignOut()
  page.hasWork = true
  page.renewals[0].resolve({access_token: 't2', id_token: 'i2'})
  await settle()
  assert.deepEqual([page.used, page.signedOut, page.lookups.length, page.checks], [[], [], 0, 1])
  assert.equal(await renewal, undefined)
  page.renewOrSignOut()
  assert.equal(page.renewals.length, 2)
})

test('createRenewal: an ended session signs out, unless work starts during the ID-token lookup', async () => {
  const ended = signingOut()
  const signedOut = ended.renewOrSignOut()
  ended.renewals[0].resolve(null)
  await settle()
  ended.lookups[0].resolve()
  await signedOut
  assert.deepEqual(ended.signedOut, [{redirectToLogin: true, forced: true}])

  const kept = signingOut()
  const stays = kept.renewOrSignOut()
  kept.renewals[0].resolve({access_token: 't2'})
  await settle()
  kept.hasWork = true
  kept.lookups[0].resolve()
  assert.equal(await stays, undefined)
  assert.deepEqual([kept.signedOut, kept.checks], [[], 1])
  kept.renewOrSignOut()
  assert.equal(kept.renewals.length, 2)
})
