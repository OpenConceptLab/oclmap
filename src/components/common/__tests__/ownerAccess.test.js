import test from 'node:test'
import assert from 'node:assert/strict'

const {
  getAvailableOwner, getOwnerAccessRequest, getProjectOwnersRequest, isAskedAbout, toOwnerAccess, toProjectOwners,
  withOwnerAccess, withProjectOwners,
} = await import('../ownerAccess.js')

const API = {baseURL: 'https://api.example.org/', token: 'personal-token'}
const headers = {Authorization: 'Token personal-token'}

test('asks about an organization\'s content, never a person\'s', () => {
  assert.deepEqual(getOwnerAccessRequest({...API, owner: '/orgs/Example/'}), {
    url: 'https://api.example.org/capabilities/orgs/Example/', params: undefined, headers,
  })
  for(const owner of ['/users/someone/', '/orgs/Example/sources/', '/orgs//', '', null, undefined]) {
    assert.equal(isAskedAbout(owner), false, owner)
    assert.equal(getOwnerAccessRequest({...API, owner}), null, owner)
  }
  assert.equal(getOwnerAccessRequest({...API, token: '', owner: '/orgs/Example/'}), null)
  assert.equal(getOwnerAccessRequest({...API, baseURL: '', owner: '/orgs/Example/'}), null)
})

test('the person has what the API says on that content, and stays themselves', () => {
  const user = {username: 'someone', url: '/users/someone/', auth_groups: ['a'], capabilities: [{name: 'x', limit: 1}], permissions: ['p']}
  const access = toOwnerAccess({capabilities: [{name: 'x', limit: 15}], permissions: ['p', 'q'], other: 1})
  assert.deepEqual(withOwnerAccess(user, access, true), {
    ...user, capabilities: [{name: 'x', limit: 15}], permissions: ['p', 'q'], ownerAccess: access
  })
  for(const none of [null, undefined])
    assert.equal(withOwnerAccess(user, none, true), user)
  assert.equal(withOwnerAccess(null, access, true), null)
})

test('until the project is saved, what its requests use is the person\'s own', () => {
  const own = [{name: 'mapper.match_operations', limit: 100}, {name: 'ai_assistant.calls', limit: 5}, {name: 'mapper.rows_per_project', limit: 25}]
  const owners = [{name: 'mapper.match_operations', limit: 1250}, {name: 'mapper.rows_per_project', limit: 2000}]
  const access = {capabilities: owners, permissions: []}
  const limits = user => Object.fromEntries(user.capabilities.map(({ name, limit }) => [name, limit]))
  assert.deepEqual(limits(withOwnerAccess({capabilities: own}, access, false)), {
    'mapper.rows_per_project': 2000, 'mapper.match_operations': 100, 'ai_assistant.calls': 5
  })
  assert.deepEqual(limits(withOwnerAccess({}, access, false)), {'mapper.rows_per_project': 2000})
  assert.deepEqual(limits(withOwnerAccess({capabilities: own}, access, true)), {
    'mapper.rows_per_project': 2000, 'mapper.match_operations': 1250
  })
})

test('only a whole answer counts', () => {
  for(const data of [null, undefined, '', 'text', [], {}, {capabilities: []}, {permissions: []}, {capabilities: {}, permissions: []}])
    assert.equal(toOwnerAccess(data), null, JSON.stringify(data))
})

test('asks which organizations can own a new project, in the UI language', () => {
  assert.deepEqual(getProjectOwnersRequest({...API, lang: 'pt-BR'}), {
    url: 'https://api.example.org/capabilities/mapper.projects/owners/', params: {lang: 'pt-BR'}, headers,
  })
  assert.equal(getProjectOwnersRequest({...API, token: ''}), null)
})

test('an organization is available only when the API says so, and the reason is the API\'s', () => {
  const link = {label: 'Read more', url: 'https://example.org/more'}
  assert.deepEqual(toProjectOwners({owners: {
    '/orgs/A/': {available: true, reason: 'x', link},
    '/orgs/B/': {available: false, reason: ' Not this one ', link},
    '/orgs/C/': {available: 'yes', reason: 3, link: {label: 'Bad', url: 'javascript:alert(1)'}},
    '/orgs/D/': null,
    '/users/someone/': {available: true},
  }}), {
    '/orgs/A/': {available: true, reason: null, link: null},
    '/orgs/B/': {available: false, reason: 'Not this one', link},
    '/orgs/C/': {available: false, reason: null, link: null},
    '/orgs/D/': {available: false, reason: null, link: null},
  })
  for(const data of [null, undefined, 'text', {}, {owners: null}, {owners: []}])
    assert.equal(toProjectOwners(data), null, JSON.stringify(data))
})

test('the first organization that can own one', () => {
  assert.equal(getAvailableOwner({'/orgs/A/': {available: false}, '/orgs/B/': {available: true}, '/orgs/C/': {available: true}}), '/orgs/B/')
  for(const owners of [null, undefined, {}, {'/orgs/A/': {available: false}}])
    assert.equal(getAvailableOwner(owners), null)
})

test('an organization joined since signing in is listed too', () => {
  const orgs = [{url: '/orgs/A/', id: 'A', name: 'First'}]
  assert.deepEqual(withProjectOwners(orgs, {'/orgs/A/': {available: true}, '/orgs/B/': {available: true}}), [
    ...orgs, {url: '/orgs/B/', id: 'B', name: 'B', type: 'Organization'}
  ])
  assert.deepEqual(withProjectOwners(orgs, undefined), orgs)
})
