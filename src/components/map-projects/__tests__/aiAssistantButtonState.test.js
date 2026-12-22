import test from 'node:test'
import assert from 'node:assert/strict'

import { getAIAssistantButtonState } from '../aiAssistantButtonState.js'

const LOCK = 'Checking whether this project can be edited…'

test('unlocked, the button runs an analysis', () => {
  assert.deepEqual(getAIAssistantButtonState({lock: null}), {offerExistingAnalysis: false, canRun: true, isDisabled: false, isLocked: false})
})

test('locked with no analysis to view, the button is disabled and says why', () => {
  assert.deepEqual(getAIAssistantButtonState({lock: LOCK}), {offerExistingAnalysis: false, canRun: false, isDisabled: true, isLocked: true})
})

test('locked with an analysis to view, the button opens it but runs no new one', () => {
  assert.deepEqual(getAIAssistantButtonState({lock: LOCK, hasExistingAnalysis: true}), {offerExistingAnalysis: true, canRun: false, isDisabled: false, isLocked: false})
})

test('locked while the analysis is already open, nothing more is offered', () => {
  const state = getAIAssistantButtonState({lock: LOCK, hasExistingAnalysis: true, isAnalysisOpen: true})
  assert.equal(state.isDisabled, true)
  assert.equal(state.isLocked, true)
})

test('a run in progress disables the split button but not the panel', () => {
  assert.equal(getAIAssistantButtonState({lock: null, isInProgress: true}).isDisabled, true)
  assert.equal(getAIAssistantButtonState({lock: null, isInProgress: true, inPanel: true}).isDisabled, false)
  assert.equal(getAIAssistantButtonState({lock: null, disabled: true, inPanel: true}).isDisabled, true)
})
