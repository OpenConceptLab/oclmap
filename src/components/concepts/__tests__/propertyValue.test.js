import test from 'node:test'
import assert from 'node:assert/strict'

import { getPropertyLabel, getPropertyValue, getPropertyValueKey, getSummaryPropertyCodes } from '../propertyValue.js'

test('getPropertyValue reads the value in API key order', () => {
  assert.equal(getPropertyValue({code: 'concept_class', valueString: 'Procedure', display: 'Class'}), 'Procedure')
})

test('getPropertyValue reads the value after jsonb puts display first', () => {
  assert.equal(getPropertyValue({code: 'concept_class', display: 'Class', valueString: 'Procedure'}), 'Procedure')
  assert.equal(getPropertyValue({code: 'datatype', display: 'Datatype', valueString: 'N/A'}), 'N/A')
})

test('getPropertyValue reads any typed value key and plain value', () => {
  assert.equal(getPropertyValue({code: 'SCALE_TYP', display: 'Scale', valueCode: 'Qn'}), 'Qn')
  assert.equal(getPropertyValue({code: 'x', display: 'X', valueBoolean: false}), false)
  assert.equal(getPropertyValue({code: 'x', display: 'X', value: 3}), 3)
})

test('getPropertyValue keeps a null value instead of falling back to display', () => {
  assert.equal(getPropertyValueKey({code: 'datatype', display: 'Datatype', valueString: null}), 'valueString')
  assert.equal(getPropertyValue({code: 'datatype', display: 'Datatype', valueString: null}), null)
})

test('getPropertyValue falls back to the first non-code, non-display key', () => {
  assert.equal(getPropertyValue({code: 'COMPONENT', display: 'Component', COMPONENT: 'Glucose'}), 'Glucose')
  assert.equal(getPropertyValue({code: 'x', display: 'X'}), undefined)
  assert.equal(getPropertyValue(undefined), undefined)
})

test('getPropertyLabel prefers display over code', () => {
  assert.equal(getPropertyLabel({code: 'SCALE_TYP', display: 'Scale'}), 'Scale')
  assert.equal(getPropertyLabel({code: 'SCALE_TYP'}), 'SCALE_TYP')
})

test('getPropertyLabel uses the fallback only when there is no display', () => {
  assert.equal(getPropertyLabel({code: 'concept_class', display: 'Class'}, 'Concept Class'), 'Class')
  assert.equal(getPropertyLabel({code: 'concept_class'}, 'Concept Class'), 'Concept Class')
  assert.equal(getPropertyLabel({code: 'concept_class'}, undefined), 'concept_class')
})

// OpenConceptLab/ocl_online#929: a reopened project's targets wait for the
// target version instead of showing the class and datatype fallback.
test('getSummaryPropertyCodes is null while the target version is being read', () => {
  assert.equal(getSummaryPropertyCodes(false, true), null)
  assert.equal(getSummaryPropertyCodes(undefined, true), null)
})

test('getSummaryPropertyCodes falls back once a target version read fails or finds none', () => {
  assert.deepEqual(getSummaryPropertyCodes(false, false), [])
  assert.deepEqual(getSummaryPropertyCodes(undefined), [])
})

test('getSummaryPropertyCodes gives the version\'s pinned codes', () => {
  const version = {version_url: '/orgs/Regenstrief/sources/LOINC/2.82/', meta: {display: {concept_summary_properties: ['COMPONENT', 'SYSTEM']}}}
  assert.deepEqual(getSummaryPropertyCodes(version), ['COMPONENT', 'SYSTEM'])
})

test('getSummaryPropertyCodes gives none for a version without pinned codes', () => {
  assert.deepEqual(getSummaryPropertyCodes({version_url: '/orgs/CIEL/sources/CIEL/v1/'}), [])
})
