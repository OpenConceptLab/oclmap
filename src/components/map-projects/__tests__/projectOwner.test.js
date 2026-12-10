import test from 'node:test'
import assert from 'node:assert/strict'

import { getOwnerDisplayName, getOwnerFromURL, withSavedOwner } from '../projectOwner.js'

test('getOwnerFromURL reads an organization or a user URL', () => {
  assert.deepEqual(getOwnerFromURL('/orgs/Team/'), {owner: 'Team', owner_type: 'Organization', owner_url: '/orgs/Team/'})
  assert.deepEqual(getOwnerFromURL('/users/member'), {owner: 'member', owner_type: 'User', owner_url: '/users/member/'})
  assert.deepEqual(getOwnerFromURL(''), {})
  assert.deepEqual(getOwnerFromURL(undefined), {})
  assert.deepEqual(getOwnerFromURL('/orgs/Team/sources/X/'), {})
})

test('withSavedOwner gives a saved project the owner it was saved under', () => {
  // The create answer has no owner fields (ocl_online#942).
  const saved = {id: 275, url: '/orgs/Team/map-projects/275/', name: 'P'}
  assert.deepEqual(withSavedOwner(saved, '/orgs/Team/'), {
    ...saved, owner: 'Team', owner_type: 'Organization', owner_url: '/orgs/Team/'
  })
  assert.equal(saved.owner, undefined, 'the answer itself is left as it was')
})

test('withSavedOwner keeps an owner the answer gives', () => {
  const saved = {id: 1, owner: 'Other', owner_type: 'Organization', owner_url: '/orgs/Other/'}
  assert.deepEqual(withSavedOwner(saved, '/users/member/'), saved)
})

test('withSavedOwner leaves a missing answer or owner alone', () => {
  assert.equal(withSavedOwner(undefined, '/orgs/Team/'), undefined)
  assert.deepEqual(withSavedOwner({id: 1}, ''), {id: 1})
})

test('getOwnerDisplayName names an organization by its name, never Type:id', () => {
  const orgs = [{id: 'Team', url: '/orgs/Team/', name: 'The Team'}]
  assert.equal(getOwnerDisplayName({owner: 'Team', owner_type: 'Organization', owner_url: '/orgs/Team/'}, orgs), 'The Team')
  assert.equal(getOwnerDisplayName({owner: 'Elsewhere', owner_type: 'Organization'}, orgs), 'Elsewhere')
  assert.equal(getOwnerDisplayName({owner: 'Team', owner_type: 'Organization'}, undefined), 'Team')
  assert.equal(getOwnerDisplayName({owner: 'member', owner_type: 'User'}, orgs), 'member')
  assert.equal(getOwnerDisplayName({}, orgs), '')
  assert.equal(getOwnerDisplayName(null, orgs), '')
})
