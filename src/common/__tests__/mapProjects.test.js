import test from 'node:test'
import assert from 'node:assert/strict'

const { decideNewProjectGate, getOwnersToken, projectCount } = await import('../mapProjects.js')

test('projectCount sums num_found across user and organization lists', () => {
  assert.equal(projectCount({headers: {num_found: '4'}}, {headers: {num_found: '3'}}), 7)
  assert.equal(projectCount({headers: {}}, undefined), 0)
})

test('the new-project gate decides once per new project', () => {
  const blocked = () => 'projects'
  const open = () => null
  const NEW = '/map-projects/new'
  assert.deepEqual(decideNewProjectGate({checked: false, key: NEW, admitted: null, getReason: blocked}), {reason: null, admitted: null},
    'nothing before the check')
  assert.deepEqual(decideNewProjectGate({checked: true, key: NEW, admitted: null, getReason: blocked}), {reason: 'projects', admitted: null})
  const letIn = decideNewProjectGate({checked: true, key: NEW, admitted: null, getReason: open})
  assert.deepEqual(letIn, {reason: null, admitted: NEW})
  assert.deepEqual(decideNewProjectGate({checked: true, key: NEW, admitted: letIn.admitted, getReason: blocked}),
    {reason: null, admitted: NEW}, 'a later count or answer leaves the draft alone')
  const COPY = '/map-projects/new?templateFrom=%2Fusers%2Fa%2Fmap-projects%2F1%2F'
  assert.deepEqual(decideNewProjectGate({checked: true, key: COPY, admitted: letIn.admitted, getReason: blocked}),
    {reason: 'projects', admitted: NEW}, 'another new project is checked again')
})

test('a token briefly empty during a sign-in asks the owners nothing new', () => {
  assert.equal(getOwnersToken(null, 'token-1'), 'token-1')
  assert.equal(getOwnersToken('token-1', null), 'token-1')
  assert.equal(getOwnersToken('token-1', ''), 'token-1')
  assert.equal(getOwnersToken('token-1', 'token-2'), 'token-2')
})

