/**
 * Whether the notices route has had its say on a map project yet
 * (OpenConceptLab/ocl_online#992): until it has, nobody knows whether the
 * project is read-only, and MapProject keeps its controls locked. The answer
 * is settled once the first request is answered or fails, or when nothing can
 * be asked, so an API without the route never leaves a project locked.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { render, act, cleanup } from '@testing-library/react'

import useNoticeLookup from '../../common/useNoticeLookup.js'

const PROJECT = '/users/someone/map-projects/1/'
const LOCKED = {notices: [{title: 'Example read-only notice', kind: 'read_only', locks: ['edit']}]}

const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 5)))

// ask() is given each request to answer; `canAsk: false` asks nothing
const mountLookup = ({canAsk = true, recheck = false} = {}) => {
  const requests = []
  const shown = {}
  const Lookup = () => {
    const [answer] = useNoticeLookup(JSON.stringify([PROJECT, 'en']), () => {
      if(!canAsk)
        return null
      return new Promise((resolve, reject) => requests.push({resolve, reject}))
    }, recheck)
    shown.answer = answer
    return null
  }
  render(React.createElement(Lookup))
  return {requests, shown}
}

test.afterEach(cleanup)

test('the answer is not settled while the first lookup waits, and is once it answers', async () => {
  const lookup = mountLookup()
  await settle()
  assert.equal(lookup.requests.length, 1)
  assert.equal(lookup.shown.answer.settled, false)
  assert.equal(lookup.shown.answer.loaded, false)

  await act(async () => lookup.requests[0].resolve({data: LOCKED}))
  await settle()
  assert.equal(lookup.shown.answer.settled, true)
  assert.equal(lookup.shown.answer.loaded, true)
  assert.equal(lookup.shown.answer.notice.title, 'Example read-only notice')
})

test('a failed lookup (an API without the route) settles the answer with no notice', async () => {
  const lookup = mountLookup()
  await settle()
  await act(async () => lookup.requests[0].reject({response: {status: 404}}))
  await settle()
  assert.equal(lookup.shown.answer.settled, true)
  assert.equal(lookup.shown.answer.loaded, false)
  assert.equal(lookup.shown.answer.notice, null)
})

test('with nothing to ask (signed out), the answer is settled at once', async () => {
  const lookup = mountLookup({canAsk: false})
  await settle()
  assert.equal(lookup.requests.length, 0)
  assert.equal(lookup.shown.answer.settled, true)
  assert.equal(lookup.shown.answer.loaded, false)
})

test('a recheck that fails keeps the earlier answer', async () => {
  const lookup = mountLookup({recheck: true})
  await settle()
  await act(async () => lookup.requests[0].resolve({data: LOCKED}))
  await settle()

  await act(async () => {
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
  })
  await settle()
  assert.equal(lookup.requests.length, 2)
  assert.equal(lookup.shown.answer.settled, true, 'still settled while the recheck waits')
  await act(async () => lookup.requests[1].reject(new Error('Network Error')))
  await settle()
  assert.equal(lookup.shown.answer.loaded, true)
  assert.equal(lookup.shown.answer.notice.title, 'Example read-only notice')
})
