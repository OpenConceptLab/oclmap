import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// OpenConceptLab/ocl_online#926: the Mapper counts match operations, not rows.
// One row can take more than one match operation, so no catalog calls the
// count "rows matched".
const LOCALES = {
  en: { label: 'Match operations', banned: /rows? matched/i },
  es: { label: 'Operaciones de coincidencia', banned: /filas emparejadas/i },
  'pt-BR': { label: 'Operações de correspondência', banned: /linhas correspondidas/i },
  zh: { label: '匹配操作', banned: /已匹配行数/ },
}

const load = locale =>
  JSON.parse(readFileSync(new URL(`../locales/${locale}/translations.json`, import.meta.url), 'utf8'))

const strings = (node, path = []) => typeof node === 'string' ?
  [[path.join('.'), node]] :
  Object.entries(node).flatMap(([key, value]) => strings(value, [...path, key]))

for (const [locale, { label, banned }] of Object.entries(LOCALES)) {
  test(`${locale}: the match count is labeled "match operations"`, () => {
    const catalog = load(locale)
    assert.equal(catalog.map_project.preview_quota_match_operations, label)
    assert.deepEqual(strings(catalog).filter(([, value]) => banned.test(value)).map(([key]) => key), [])
  })
}
