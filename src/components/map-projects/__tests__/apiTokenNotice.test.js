/**
 * The notices that hold AutoMatch until the algorithms' API tokens or the
 * lookup token are entered (ocl_issues#3090), in each language.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import i18next from 'i18next'

const LOCALES = ['en', 'es', 'pt-BR', 'zh']

const load = async lng => {
  const i18n = i18next.createInstance()
  const translations = JSON.parse(readFileSync(new URL(`../../../i18n/locales/${lng}/translations.json`, import.meta.url), 'utf8'))
  await i18n.init({lng, resources: {[lng]: {translations}}, ns: ['translations'], defaultNS: 'translations', interpolation: {escapeValue: false}})
  return i18n
}

const EXPECTED_STARTS = {
  en: ['alpha needs its API token', 'alpha and beta need their API tokens', 'alpha, beta, and gamma need their API tokens'],
  es: ['alpha necesita su token de API', 'alpha y beta necesitan sus tokens de API', 'alpha, beta y gamma necesitan sus tokens de API'],
  'pt-BR': ['alpha precisa do token de API', 'alpha e beta precisam dos tokens de API', 'alpha, beta e gamma precisam dos tokens de API'],
  zh: ['alpha 在本次会话中需要 API 令牌', 'alpha和beta 在本次会话中需要 API 令牌', 'alpha、beta和gamma 在本次会话中需要 API 令牌'],
}

for (const lng of LOCALES) {
  test(`the API token notice lists one, two and three algorithms in ${lng}`, async () => {
    const i18n = await load(lng)
    const notice = names => i18n.t('map_project.auto_match_blocked_api_token_needed', {count: names.length, names})
    const [one, two, three] = EXPECTED_STARTS[lng]
    assert.ok(notice(['alpha']).startsWith(one), notice(['alpha']))
    assert.ok(notice(['alpha', 'beta']).startsWith(two), notice(['alpha', 'beta']))
    assert.ok(notice(['alpha', 'beta', 'gamma']).startsWith(three), notice(['alpha', 'beta', 'gamma']))
  })

  test(`the lookup token notice is in ${lng}`, async () => {
    const i18n = await load(lng)
    assert.ok(i18n.exists('map_project.auto_match_blocked_lookup_token_needed'))
  })
}
