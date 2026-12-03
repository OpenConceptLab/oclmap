import test from 'node:test'
import assert from 'node:assert/strict'

import { createSignInWait } from '../signInWait.js'

const SAM = {uuid: '7', username: 'sam', name: 'Sam'}
const refusal = (status, data = {}) => Object.assign(new Error(`${status}`), {response: {status, data}})
const settle = async () => { for(let i = 0; i < 20; i++) await Promise.resolve() }

// A page signed in as Sam with token t1, and an API that knows who each live token belongs to.
const setUp = ({live = {}, renewed = null, hasWork = true} = {}) => {
  const world = {token: 't1', live, renewed, hasWork, sent: [], reads: [], renewals: 0, kept: []}
  world.wait = createSignInWait({
    getToken: () => world.token,
    getUser: () => SAM,
    readUser: async token => {
      world.reads.push(token)
      if(!world.live[token])
        throw refusal(401)
      return world.live[token]
    },
    renew: async () => { world.renewals += 1; return world.renewed },
    keepSignIn: (tokens, user) => { world.kept.push(user.uuid); if(tokens) world.token = tokens.access_token },
  })
  world.letPageGo = world.wait.keepPageWhile(() => world.hasWork)
  // What the API and the OCL AI Assistant do: a dead token is refused before any work or charge.
  world.worked = []
  world.post = async request => {
    const token = request.headers.Authorization?.replace('Token ', '')
    world.sent.push(`${request.id} ${token || 'no token'}`)
    if(!world.live[token])
      throw refusal(401)
    world.worked.push(request.id)
    return {status: 200, data: request.id}
  }
  world.send = (id, token, headers = {}) => {
    const auth = token === false ? undefined : token || world.token
    return world.wait.send(world.post, {id, headers: {...headers, ...(auth ? {Authorization: `Token ${auth}`} : {})}}, token)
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
