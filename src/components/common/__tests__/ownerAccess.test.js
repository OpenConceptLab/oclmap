import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import babel from '@babel/core'

const {
  getKeptAnswer, getOwnerAccessRequest, getProjectOwnersRequest, keepAnswer, toOwnerAccess, toProjectOwners,
  withProjectOwners,
} = await import('../capabilityNote.js')
const { getProjectUser } = await import('../../map-projects/autoMatchCheck.js')

// utils.js can't be loaded here (it has JSX, and its imports have no
// extensions), so its getAvailableOwner is read from its source and loaded as
// a module of its own.
const loadFromSource = async (path, name) => {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const ast = babel.parseSync(source, {babelrc: false, configFile: false, parserOpts: {plugins: ['jsx']}})
  // only the top-level `export const`, the one the app imports
  const declarator = ast.program.body
    .filter(node => node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'VariableDeclaration')
    .flatMap(node => node.declaration.declarations)
    .find(node => node.id.name === name && node.init)
  assert.ok(declarator, `${path} exports ${name}`)
  const code = source.slice(declarator.init.start, declarator.init.end)
  return (await import(`data:text/javascript,${encodeURIComponent(`export default ${code}`)}`)).default
}
const getAvailableOwner = await loadFromSource('../../../common/utils.js', 'getAvailableOwner')

const API = {baseURL: 'https://api.example.org/', token: 'personal-token'}
const headers = {Authorization: 'Token personal-token'}

test('asks about an organization\'s content, never a person\'s', () => {
  assert.deepEqual(getOwnerAccessRequest({...API, owner: '/orgs/Example/'}), {
    url: 'https://api.example.org/capabilities/orgs/Example/', params: undefined, headers,
  })
  for(const owner of ['/users/someone/', '/orgs/Example/sources/', '/orgs//', '', null, undefined])
    assert.equal(getOwnerAccessRequest({...API, owner}), null, owner)
  assert.equal(getOwnerAccessRequest({...API, token: '', owner: '/orgs/Example/'}), null)
  assert.equal(getOwnerAccessRequest({...API, baseURL: '', owner: '/orgs/Example/'}), null)
})

test('the person has what the API says on that content, and stays themselves', () => {
  const user = {username: 'someone', url: '/users/someone/', auth_groups: ['a'], capabilities: [{name: 'x', value: 1}], permissions: ['p']}
  const access = toOwnerAccess({capabilities: [{name: 'x', value: 2}], permissions: ['p', 'q'], other: 1})
  for(const isSaved of [true, false])
    assert.deepEqual(getProjectUser({user, ownerAccess: access, isSaved}), {
      ...user, capabilities: [{name: 'x', value: 2}], permissions: ['p', 'q'], ownerAccess: access
    })
  for(const none of [null, undefined])
    assert.equal(getProjectUser({user, ownerAccess: none, isSaved: true}), user)
  assert.equal(getProjectUser({user: null, ownerAccess: access, isSaved: true}), null)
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
    '/orgs/B/': {available: false, reason: ' Not this one ', link},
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

test('a failed answer kept from before a new ask counts as not in yet, for the owners', () => {
  const failed = keepAnswer({key: null, version: undefined, answer: null}, 'en', 'token-1', null)
  assert.equal(getKeptAnswer(failed, 'en', 'token-1', true), null, 'nothing more to wait for')
  assert.equal(getKeptAnswer(failed, 'en', 'token-2', true), undefined, 'asked again with the new token')
  assert.equal(getKeptAnswer(keepAnswer(failed, 'en', 'token-2', null), 'en', 'token-2', true), null,
    'failed again: the person\'s own limit applies')
  const owners = {'/orgs/A/': {available: true, reason: null, link: null}}
  const answered = keepAnswer(failed, 'en', 'token-2', owners)
  assert.equal(getKeptAnswer(answered, 'en', 'token-2', true), owners)
  assert.equal(getKeptAnswer(answered, 'en', 'token-3', true), owners, 'an answer stays until the next')
  assert.equal(getKeptAnswer(keepAnswer(answered, 'en', 'token-3', null), 'en', 'token-3', true), owners,
    'a failed ask keeps the last answer')
  assert.equal(getKeptAnswer(answered, 'pt-BR', 'token-2', true), undefined, 'another language is another ask')
})

test('elsewhere a kept null is an answer, as the owner\'s access gives the person\'s own', () => {
  const failed = keepAnswer({key: null, version: undefined, answer: null}, '/orgs/A/', '1.0', null)
  assert.equal(getKeptAnswer(failed, '/orgs/A/', '2.0'), null)
  const source = readFileSync(new URL('../useCapabilityNote.js', import.meta.url), 'utf8')
  assert.match(source, /toProjectOwners,\s*version,\s*true\s*\)/, 'only the owners ask for it')
  assert.doesNotMatch(source, /toOwnerAccess,\s*version,\s*true/)
})

