/**
 * Suggested mapped fields for uploaded column headers (ocl_issues#2907).
 *
 * Run with: npm test
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import i18next from 'i18next'

import { suggestColumnLabels, isCodeLikeHeader, updateColumnState, resuggestColumns, applyTemplateColumns, getMissingColumns, getMissingRequired, getColumnHeader, toRestoredColumn } from '../columnSuggestions.js'

const BASE = [
  {label: 'ID'},
  {label: 'Name'},
  {label: 'Synonyms'},
  {label: 'Description'},
  {label: 'Mapping: Code'},
  {label: 'Mapping: List'},
  {label: 'Property: Class'},
  {label: 'Property: Datatype'},
]
const LOINC = [...BASE, {label: 'Property: SYSTEM'}]

test('suggestColumnLabels: term, test and description headers suggest Name, once', () => {
  assert.deepEqual(
    suggestColumnLabels(['Test Name', 'Term', 'Lab test', 'Test description'], BASE),
    ['Name', null, null, null]
  )
})

test('suggestColumnLabels: Name goes to the strongest header, not the first', () => {
  assert.deepEqual(
    suggestColumnLabels(['Test Date', 'Test Description', 'Test Name'], BASE),
    [null, null, 'Name']
  )
})

test('suggestColumnLabels: clinical headers suggest Name (OpenConceptLab/ocl_online#841)', () => {
  const headers = ['Diagnosis', 'Diagnoses', 'Procedure', 'Drug', 'Medication', 'Condition', 'Primary diagnosis', 'generic_drug']
  headers.forEach(header => assert.deepEqual(suggestColumnLabels([header], BASE), ['Name'], header))
  assert.deepEqual(suggestColumnLabels(['Local Code', 'Diagnosis', 'Group'], BASE), [null, 'Name', null])
})

test('suggestColumnLabels: a clinical word that only describes another one suggests nothing', () => {
  const headers = [
    'Diagnosis Date', 'Drug Dose', 'Procedure Code', 'Medication Route', 'Drug class', 'Conditional',
    'Year of diagnosis', 'Age at Diagnosis', 'Reason for procedure', 'Number of drugs', 'Code/ID - Diagnosis'
  ]
  headers.forEach(header => assert.deepEqual(suggestColumnLabels([header], BASE), [null], header))
  assert.deepEqual(suggestColumnLabels(['Description of diagnosis'], BASE), ['Name'])
})

test('suggestColumnLabels: a date column never takes Name from the column that holds names', () => {
  assert.deepEqual(suggestColumnLabels(['Test Date', 'Date of Diagnosis', 'Diagnosis'], BASE), [null, null, 'Name'])
  const dates = ['Test Date/Time', 'Test (Date/Time)', 'Test (date)', 'Test datetime']
  dates.forEach(header => assert.deepEqual(suggestColumnLabels([header, 'Diagnosis'], BASE), [null, 'Name'], header))
  assert.deepEqual(suggestColumnLabels(['Test update'], BASE), ['Name'])
  assert.deepEqual(suggestColumnLabels(['Test Date', 'Diagnosis_Date'], BASE), [null, null])
})

test('suggestColumnLabels: a clinical word only takes Name when no other header has one of the general words', () => {
  assert.deepEqual(suggestColumnLabels(['Drug', 'Drug Name'], BASE), [null, 'Name'])
  assert.deepEqual(suggestColumnLabels(['Diagnosis', 'Diagnosis Description'], BASE), [null, 'Name'])
  assert.deepEqual(suggestColumnLabels(['Drug Name/Strength', 'Generic Drug Name'], BASE), [null, 'Name'])
})

test('suggestColumnLabels: exact matches are left alone', () => {
  assert.deepEqual(suggestColumnLabels(['Name', 'Description'], BASE), [null, null])
})

test('suggestColumnLabels: synonym headers suggest Synonyms', () => {
  assert.deepEqual(suggestColumnLabels(['Alternate synonym'], BASE), ['Synonyms'])
})

test('suggestColumnLabels: specimen, system and sample suggest Property: SYSTEM when the target has it', () => {
  assert.deepEqual(
    suggestColumnLabels(['Specimen', 'System', 'Sample type'], LOINC),
    ['Property: SYSTEM', null, null]
  )
})

test('suggestColumnLabels: no Property: SYSTEM suggestion when the target lacks it', () => {
  assert.deepEqual(suggestColumnLabels(['Specimen'], BASE), [null])
})

test('suggestColumnLabels: class headers are left alone, since they are already recognised', () => {
  assert.deepEqual(suggestColumnLabels(['Class', 'Lab class'], BASE), [null, null])
})

test('suggestColumnLabels: code-like headers stay unmapped', () => {
  assert.deepEqual(
    suggestColumnLabels(['Local Code', 'Sample ID', 'external_id', 'UUID'], LOINC),
    [null, null, null, null]
  )
})

test('suggestColumnLabels: unrelated headers get no suggestion', () => {
  assert.deepEqual(suggestColumnLabels(['Notes', 'Units'], LOINC), [null, null])
})

test('isCodeLikeHeader: matches code-like words as whole tokens', () => {
  assert.equal(isCodeLikeHeader('Local Code'), true)
  assert.equal(isCodeLikeHeader('ID'), true)
  assert.equal(isCodeLikeHeader('Identity'), false)
  assert.equal(isCodeLikeHeader('Test Name'), false)
})

// Mirrors the upload path: every column starts as an auto suggestion.
const upload = (headers, validColumns = BASE) => resuggestColumns(
  headers.map(original => ({label: original, original, dataKey: original, auto: true})),
  validColumns
)

test('suggestColumnLabels: an exact match keeps its field, even when a pattern column comes first', () => {
  assert.deepEqual(suggestColumnLabels(['Test Name', 'Name'], BASE), [null, null])
})

test('suggestColumnLabels: exact matches reserve their fields in mixed headers', () => {
  assert.deepEqual(
    suggestColumnLabels(['Name', 'Test Name', 'Synonyms', 'Alternate synonym'], BASE),
    [null, null, null, null]
  )
})

test('suggestColumnLabels: labels the user already chose are reserved', () => {
  assert.deepEqual(suggestColumnLabels(['Test Name'], BASE, ['Name']), [null])
})

test('upload: an exact Name column and a Test Name column do not both map to Name', () => {
  const labels = upload(['Test Name', 'Name', 'Specimen'], LOINC).map(col => col.label)
  assert.deepEqual(labels, ['Test Name', 'Name', 'Property: SYSTEM'])
})

test('upload: a suggestion still applies when nothing collides', () => {
  const labels = upload(['Test Name', 'Synonym'], BASE).map(col => col.label)
  assert.deepEqual(labels, ['Name', 'Synonyms'])
})

test('regression: a manual Name choice is not duplicated when the target reloads', () => {
  let cols = upload(['Notes', 'Test Name'], LOINC)
  cols = updateColumnState(cols, 0, 'Name')
  const afterLoad = resuggestColumns(cols, LOINC)
  assert.deepEqual(afterLoad.map(col => col.label), ['Name', 'Test Name'])
  assert.equal(afterLoad[1].suggested, false)
})

test('updateColumnState: keeps columns an array after a user edit', () => {
  const cols = updateColumnState(upload(['Code', 'Name']), 0, 'Name')
  assert.ok(Array.isArray(cols))
  assert.equal(cols[0].label, 'Name')
  assert.equal(cols[0].auto, false)
})

test('regression: editing a column, then the target loads, does not throw and keeps the edit', () => {
  let cols = upload(['Specimen', 'Code'])
  cols = updateColumnState(cols, 1, '')
  assert.equal(cols[1].unmapped, true)
  const afterLoad = resuggestColumns(cols, LOINC)
  assert.ok(Array.isArray(afterLoad))
  assert.equal(afterLoad[0].label, 'Property: SYSTEM')
  assert.equal(afterLoad[0].suggested, true)
  assert.equal(afterLoad[1].label, '')
  assert.equal(afterLoad[1].unmapped, true)
})

test('resuggestColumns: a manual choice is not overwritten when the target changes', () => {
  let cols = upload(['Specimen'])
  cols = updateColumnState(cols, 0, 'Name')
  assert.equal(resuggestColumns(cols, LOINC)[0].label, 'Name')
})

test('resuggestColumns: suggests Property: SYSTEM once the target loads it', () => {
  const cols = upload(['Specimen'])
  assert.equal(resuggestColumns(cols, BASE)[0].label, 'Specimen')
  assert.equal(resuggestColumns(cols, LOINC)[0].label, 'Property: SYSTEM')
})

test('resuggestColumns: a cleared column does not hold the field it would have been suggested', () => {
  let cols = upload(['Specimen', 'Sample'])
  cols = updateColumnState(cols, 0, '')
  assert.deepEqual(resuggestColumns(cols, LOINC).map(col => col.label), ['', 'Property: SYSTEM'])
})

test('resuggestColumns: a manual choice takes its field back from a suggestion', () => {
  let cols = upload(['Notes', 'Test Name'])
  assert.equal(cols[1].label, 'Name')
  cols = resuggestColumns(updateColumnState(cols, 0, 'Name'), BASE)
  assert.deepEqual(cols.map(col => col.label), ['Name', 'Test Name'])
})

test('applyTemplateColumns carries over the copied project mapping by sheet header', () => {
  const uploaded = [
    {label: 'LOINC', dataKey: 'LOINC', original: 'LOINC', auto: true},
    {label: 'Component', dataKey: 'Component', original: 'Component', auto: true},
    {label: 'Extra', dataKey: 'Extra', original: 'Extra', auto: true},
  ]
  const template = [
    {label: 'ID', dataKey: 'LOINC', original: 'LOINC'},
    {label: 'Name', dataKey: 'Component', original: 'Component', hidden: true},
    {label: 'Extra', dataKey: 'Extra', original: 'Extra', unmapped: true},
  ]
  const result = applyTemplateColumns(uploaded, template)
  assert.deepEqual(result.map(col => col.label), ['ID', 'Name', 'Extra'])
  assert.ok(result.every(col => col.auto === false))
  assert.equal(result[2].unmapped, true)
  assert.equal(result[1].hidden, undefined)
})

test('applyTemplateColumns leaves unmatched columns as suggestions and ignores an empty template', () => {
  const uploaded = [{label: 'Other', dataKey: 'Other', original: 'Other', auto: true}]
  assert.equal(applyTemplateColumns(uploaded, []), uploaded)
  assert.deepEqual(applyTemplateColumns(uploaded, [{label: 'Name', original: 'Component'}]), uploaded)
})

test('getMissingColumns: a save needs a column mapped to Name', () => {
  const missing = headers => getMissingColumns(upload(headers))
  assert.deepEqual(missing(['Local Code', 'Diagnosis']), [])
  assert.deepEqual(missing(['Name']), [])
  assert.deepEqual(missing(['name']), [])
  assert.deepEqual(missing(['Local Code', 'Synonyms']), ['Name'])
  assert.deepEqual(getMissingColumns(updateColumnState(upload(['Diagnosis']), 0, null)), ['Name'])
  assert.deepEqual(getMissingColumns([]), ['Name'])
  assert.deepEqual(getMissingColumns([{label: undefined}]), ['Name'])
})

test('getMissingColumns: any other column can be required too', () => {
  const columns = upload(['Local Code', 'Diagnosis'])
  assert.deepEqual(getMissingColumns(columns, ['Name', 'Synonyms', 'Property: SYSTEM']), ['Synonyms', 'Property: SYSTEM'])
})

// OpenConceptLab/ocl_online#929: a reopened project shows each column under the
// file's own name, with its mapping, before and after the target version loads.
test('getColumnHeader shows the file\'s name with a recognised mapping', () => {
  const column = {dataKey: 'Specimen', original: 'Specimen', label: 'Property: SYSTEM'}
  assert.deepEqual(getColumnHeader(column, true, true), {name: 'Specimen', mapping: 'Property: SYSTEM'})
})

test('getColumnHeader keeps a saved mapping while the target version loads', () => {
  const column = {dataKey: 'Specimen', original: 'Specimen', label: 'Property: SYSTEM'}
  assert.deepEqual(getColumnHeader(column, false, false), {name: 'Specimen', mapping: 'Property: SYSTEM'})
})

test('getColumnHeader shows no mapping the loaded target does not recognise', () => {
  const column = {dataKey: 'Specimen', original: 'Specimen', label: 'Property: SYSTEM'}
  assert.equal(getColumnHeader(column, false, true).mapping, null)
})

test('getColumnHeader shows no mapping for an unmapped column while loading', () => {
  assert.equal(getColumnHeader({dataKey: 'Code', original: 'Code', label: 'Code'}, false, false).mapping, null)
  assert.equal(getColumnHeader({dataKey: 'Lab', original: 'Lab', label: '', unmapped: true}, false, false).mapping, null)
})

test('getColumnHeader names a column saved without its original by its dataKey', () => {
  assert.equal(getColumnHeader({dataKey: 'Specimen', label: 'Property: SYSTEM'}, true, true).name, 'Specimen')
})

test('toRestoredColumn keeps the file\'s name and drops suggestion state', () => {
  assert.deepEqual(
    toRestoredColumn({dataKey: 'Specimen', label: 'Property: SYSTEM', hidden: false, auto: true, suggested: true, width: 120}),
    {dataKey: 'Specimen', label: 'Property: SYSTEM', width: 120, original: 'Specimen'}
  )
  assert.equal(toRestoredColumn({dataKey: 'Specimen', original: 'Specimen ', label: 'Name'}).original, 'Specimen ')
})

const translator = async locale => {
  const catalog = JSON.parse(readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url), 'utf8'))
  const i18n = i18next.createInstance()
  await i18n.init({lng: locale, resources: {[locale]: {translations: catalog}}, ns: ['translations'], defaultNS: 'translations', interpolation: {escapeValue: false}})
  return i18n.t
}

// A form with everything a save needs.
const READY = {owner: 'sam', name: 'Clinic diagnoses', file: {name: 'diagnoses.csv'}, repo: {url: '/orgs/WHO/sources/ICD-11-WHO/'}, columns: upload(['Diagnosis']), isVersionMissing: false}

test('getMissingRequired: one message names every missing field, in the form\'s order', async () => {
  const t = await translator('en')
  const missing = changes => getMissingRequired({...READY, ...changes}, t)
  assert.deepEqual(missing({}), [])
  assert.deepEqual(missing({file: null}), ['Missing required field: Upload file.'])
  assert.deepEqual(missing({name: '', file: null, repo: null, isVersionMissing: true}), ['Missing required fields: Name, Upload file, Repository, Version.'])
  assert.deepEqual(missing({owner: null, name: '  '}), ['Missing required fields: Project Owner, Name.'])
})

test('getMissingRequired: Repository counts only when the version is missing too', async () => {
  const t = await translator('en')
  assert.deepEqual(getMissingRequired({...READY, repo: null}, t), [])
  assert.deepEqual(getMissingRequired({...READY, isVersionMissing: true}, t), ['Missing required field: Version.'])
  assert.deepEqual(getMissingRequired({...READY, repo: null, isVersionMissing: true}, t), ['Missing required fields: Repository, Version.'])
})

test('getMissingRequired: a missing column mapping has its own sentence, once there is a file', async () => {
  const t = await translator('en')
  const codesOnly = upload(['Local Code'])
  assert.deepEqual(getMissingRequired({...READY, columns: codesOnly}, t), ['Missing required column mapping: Name.'])
  assert.deepEqual(getMissingRequired({...READY, columns: codesOnly, isVersionMissing: true}, t), ['Missing required field: Version.', 'Missing required column mapping: Name.'])
  assert.deepEqual(getMissingRequired({...READY, file: null, columns: []}, t), ['Missing required field: Upload file.'])
})

test('getMissingRequired: every catalog has the singular, the plural and the column message', async () => {
  for (const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const t = await translator(locale)
    const [one] = getMissingRequired({...READY, file: null}, t)
    const [several, column] = getMissingRequired({...READY, name: '', repo: null, columns: upload(['Local Code']), isVersionMissing: true}, t)
    assert.ok(one.includes(t('map_project.upload_file')) && !one.includes('map_project.'), `${locale}: ${one}`)
    assert.ok(several.includes([t('common.name'), t('map_project.repository'), t('common.version')].join(', ')) && !several.includes('map_project.'), `${locale}: ${several}`)
    assert.ok(column.includes('Name') && !column.includes('map_project.'), `${locale}: ${column}`)
  }
})
