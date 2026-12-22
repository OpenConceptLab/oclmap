/**
 * Unit tests for the normalizers module.
 *
 * Run with: npm test
 *
 * Fixtures here are synthesized from the response shapes documented in
 * plans/unified-mapper-model.md and observed in MapProject.jsx
 * (fromScispacyResultsToConcepts at line 2315; bridge handling at 1083-1097;
 * search_meta usage at Score.jsx:18-46).
 *
 * They should be replaced/refined against captured real responses during the
 * verification pass — see plans/unified-mapper-model.md "Verification Plan".
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import {
  createAlgorithmResponse,
  hasSuccessfulAlgorithmResponse,
  getAlgorithmStagesFromResponses,
  toStoredRowMatchState,
  serializeCandidates,
  normalizeAlgoResult,
  normalizeAlgorithmInvocation,
  filterPropertyBySummary,
  buildRecommendableConceptEntry,
  buildRerankRow,
  conceptDefHasUsableName,
  compactProperty,
  stripConstantClassAndDatatype,
  filterAndTrimNames,
  MAX_NAMES_PER_CANDIDATE,
  dropMissingBridgeTargets,
  filterAndTrimDescriptions,
  primarySubtag,
  uniqByPrimarySubtag,
  buildLookupConceptUrl
} from '../normalizers.js'
import { makeConceptKey, parseConceptKey, referencesEqual } from '../conceptKey.js'

// ---------- Project context (shared across tests) ----------

const projectContext = {
  namespace: '/orgs/MyOrg/',
  target_repo: {
    relative_url: '/orgs/Regenstrief/sources/LOINC/',
    canonical_url: 'http://loinc.org',
    canonical_url_source: 'repo'
  },
  bridge_repo: {
    relative_url: '/orgs/CIEL/sources/CIEL/',
    canonical_url: 'https://CIELterminology.org',
    canonical_url_source: 'repo'
  }
}

// ---------- Algorithm configs (would live in algorithms.jsx) ----------

const oclSearchAlgo = {
  id: 'ocl-search',
  type: 'ocl-search',
  concept_identity: {
    reference_source: 'target_repo',
    code_field: 'id',
    ocl_url_field: 'url'
  }
}

const oclSemanticAlgo = {
  id: 'ocl-semantic',
  type: 'ocl-semantic',
  concept_identity: {
    reference_source: 'target_repo',
    code_field: 'id',
    ocl_url_field: 'url'
  }
}

const oclScispacyAlgo = {
  id: 'ocl-scispacy-loinc',
  type: 'ocl-scispacy',
  concept_identity: {
    reference_source: 'fixed',
    canonical_url: 'http://loinc.org',
    code_field: 'id'
    // no ocl_url_field — scispacy responses don't include it
  }
}

const oclBridgeAlgo = {
  id: 'ocl-bridge',
  type: 'ocl-bridge',
  concept_identity: {
    reference_source: 'bridge_repo',
    code_field: 'id',
    ocl_url_field: 'url',
    cascade_target: {
      reference_source: 'target_repo',
      code_field: 'cascade_target_concept_code',
      ocl_url_field: 'cascade_target_concept_url'
    }
  }
}

// ---------- Fixtures ----------

const oclSearchResult_LOINC_glucose_full = {
  id: '49494-3',
  display_name: 'Glucose [Mass/volume] in Blood',
  url: '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/',
  source: 'LOINC',
  owner: 'Regenstrief',
  names: [
    { name: 'Glucose [Mass/volume] in Blood', locale: 'en', preferred: true }
  ],
  descriptions: [
    { description: 'Glucose mass per volume in blood', locale: 'en' }
  ],
  concept_class: 'LOINC',
  datatype: 'Numeric',
  retired: false,
  search_meta: {
    search_score: 0.85,
    search_normalized_score: 85,
    search_highlight: { name: ['<em>Glucose</em>'] },
    algorithm: 'ocl-search'
  }
}

const oclSemanticResult_LOINC_glucose_full = {
  ...oclSearchResult_LOINC_glucose_full,
  search_meta: {
    search_score: 0.91,
    search_normalized_score: 91,
    search_highlight: { synonyms: ['Glucose'] },
    algorithm: 'ocl-semantic'
  }
}

// scispacy results (post fromScispacyResultsToConcepts) — partial, NO url field
const scispacyResult_partial = {
  id: '49494-3',
  display_name: 'Glucose [Mass/volume] in Blood',
  source: 'LOINC',
  search_meta: {
    search_score: 0.78,
    search_normalized_score: 78,
    algorithm: 'ocl-scispacy-loinc'
  },
  extras: { LOINC_NUM: '49494-3', composite_score: 0.78 }
}

const bridgeResult_CIEL_to_LOINC = {
  id: 'CIEL_12345',
  display_name: 'Blood glucose measurement',
  url: '/orgs/CIEL/sources/CIEL/concepts/CIEL_12345/',
  source: 'CIEL',
  owner: 'CIEL',
  names: [{ name: 'Blood glucose measurement', locale: 'en', preferred: true }],
  search_meta: {
    search_score: 0.92,
    search_normalized_score: 92,
    search_highlight: { name: ['<em>blood glucose</em>'] },
    algorithm: 'ocl-bridge'
  },
  mappings: [
    {
      cascade_target_concept_code: '49494-3',
      cascade_target_concept_url: '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/',
      cascade_target_concept_name: 'Glucose [Mass/volume] in Blood',
      cascade_target_source_name: 'LOINC',
      map_type: 'SAME-AS'
    }
  ]
}

const bridgeResult_multiTarget = {
  id: 'CIEL_99999',
  display_name: 'Hypertension',
  url: '/orgs/CIEL/sources/CIEL/concepts/CIEL_99999/',
  source: 'CIEL',
  owner: 'CIEL',
  search_meta: { search_score: 0.88, algorithm: 'ocl-bridge' },
  mappings: [
    {
      cascade_target_concept_code: 'I10',
      cascade_target_concept_url: '/orgs/WHO/sources/ICD-10/concepts/I10/',
      cascade_target_concept_name: 'Essential hypertension',
      cascade_target_source_name: 'ICD-10',
      map_type: 'SAME-AS'
    },
    {
      cascade_target_concept_code: '38341003',
      cascade_target_concept_url: '/orgs/IHTSDO/sources/SNOMED-CT/concepts/38341003/',
      cascade_target_concept_name: 'Hypertensive disorder',
      cascade_target_source_name: 'SNOMED-CT',
      map_type: 'NARROWER-THAN'
    }
  ]
}

// ---------- conceptKey helpers ----------

test('makeConceptKey + parseConceptKey roundtrip without version', () => {
  const ref = { url: 'http://loinc.org', code: '49494-3' }
  const key = makeConceptKey(ref)
  const back = parseConceptKey(key)
  assert.deepEqual(back, ref)
})

test('makeConceptKey + parseConceptKey roundtrip with version', () => {
  const ref = { url: 'http://loinc.org', code: '49494-3', version: '2.74' }
  const key = makeConceptKey(ref)
  const back = parseConceptKey(key)
  assert.deepEqual(back, ref)
})

test('makeConceptKey throws on missing url or code', () => {
  assert.throws(() => makeConceptKey({ url: 'x' }), TypeError)
  assert.throws(() => makeConceptKey({ code: 'x' }), TypeError)
  assert.throws(() => makeConceptKey(null), TypeError)
})

test('referencesEqual ignores undefined-vs-null version', () => {
  const a = { url: 'http://loinc.org', code: '49494-3' }
  const b = { url: 'http://loinc.org', code: '49494-3', version: undefined }
  assert.equal(referencesEqual(a, b), true)
})

test('two references with the same url+code produce the same key', () => {
  const a = { url: 'http://loinc.org', code: '49494-3' }
  const b = { url: 'http://loinc.org', code: '49494-3' }
  assert.equal(makeConceptKey(a), makeConceptKey(b))
})

// ---------- createAlgorithmResponse ----------

test('createAlgorithmResponse preserves raw response and stamps metadata', () => {
  const raw = { foo: 'bar' }
  const response = createAlgorithmResponse(raw, 'ocl-search', { rowIndex: 3 })

  assert.equal(response.algorithm_id, 'ocl-search')
  assert.equal(response.row_index, 3)
  assert.equal(response.status, 'success')
  assert.equal(response.raw, raw, 'raw should be preserved by reference')
  assert.match(response.id, /.+/)
  assert.match(response.received_at, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(response.error, undefined)
})

test('createAlgorithmResponse records error when status=failed', () => {
  const response = createAlgorithmResponse(null, 'ocl-bridge', {
    status: 'failed',
    error: 'Network timeout'
  })

  assert.equal(response.status, 'failed')
  assert.equal(response.error, 'Network timeout')
})

// An axios response as APIService resolves it: the body, plus the request
// config (request headers included), response headers and the XHR request.
const httpResponse = (data) => ({
  data,
  status: 200,
  statusText: 'OK',
  headers: { 'content-type': 'application/json' },
  config: {
    url: 'https://api.example.org/concepts/$match/',
    method: 'post',
    headers: { Authorization: 'Token test', 'Content-Type': 'application/json' },
    data: '{"rows":[]}'
  },
  request: {}
})

test('createAlgorithmResponse keeps only data and status from an HTTP response', () => {
  const data = [{ row: { __index: 3 }, results: [] }]
  const response = createAlgorithmResponse(httpResponse(data), 'ocl-search', { rowIndex: 3 })

  assert.deepEqual(response.raw, { data, status: 200 })
})

// ---------- toStoredRowMatchState ----------

// A row saved before AlgorithmResponses were reduced: the full HTTP response
// in `raw`, next to payload-only responses from other algorithms.
const savedRow = () => ({
  algorithm_responses: {
    'ar-http': {
      id: 'ar-http', algorithm_id: 'ocl-search', row_index: 0, status: 'success',
      received_at: '2026-01-01T00:00:00.000Z',
      raw: httpResponse([{ row: { __index: 0 }, results: [] }])
    },
    'ar-bridge': {
      id: 'ar-bridge', algorithm_id: 'ocl-ciel-bridge', row_index: 0, status: 'success',
      raw: [{ row: { __index: 0 }, results: [] }]
    },
    'ar-envelope': {
      id: 'ar-envelope', algorithm_id: 'ocl-semantic', row_index: 0, status: 'success',
      raw: { row: { __index: 0 }, results: [] }
    }
  },
  candidates: { 'c-1': { id: 'c-1', algorithm_response_id: 'ar-http', concept_key: 'k1' } },
  concept_rows: { k1: { concept_key: 'k1', rerank_score: 0.9 } }
})

test('toStoredRowMatchState reduces HTTP responses in saved rows to data and status', () => {
  const row = savedRow()
  const stored = toStoredRowMatchState({ 0: row })

  assert.deepEqual(stored[0].algorithm_responses['ar-http'], {
    id: 'ar-http', algorithm_id: 'ocl-search', row_index: 0, status: 'success',
    received_at: '2026-01-01T00:00:00.000Z',
    raw: { data: row.algorithm_responses['ar-http'].raw.data, status: 200 }
  })
  assert.ok('config' in row.algorithm_responses['ar-http'].raw, 'input rows are not mutated')
})

test('toStoredRowMatchState leaves payloads, candidates and concept rows as they are', () => {
  const row = savedRow()
  const stored = toStoredRowMatchState({ 0: row })

  assert.equal(stored[0].algorithm_responses['ar-bridge'], row.algorithm_responses['ar-bridge'])
  assert.equal(stored[0].algorithm_responses['ar-envelope'], row.algorithm_responses['ar-envelope'])
  assert.equal(stored[0].candidates, row.candidates)
  assert.equal(stored[0].concept_rows, row.concept_rows)
})

// ---------- serializeCandidates (the `candidates` field onSave persists) ----------

// Project state holding a row saved before AlgorithmResponses were reduced
// (row 0) and a row matched in this session from an HTTP response (row 1).
const projectState = () => {
  const invocation = normalizeAlgorithmInvocation(
    { row: { __index: 1 }, results: [oclSearchResult_LOINC_glucose_full] },
    {
      algorithmId: 'ocl-search',
      algorithmConfig: oclSearchAlgo,
      projectContext,
      rowIndex: 1,
      rawResponse: httpResponse([{ row: { __index: 1 }, results: [oclSearchResult_LOINC_glucose_full] }])
    }
  )
  const rowMatchState = {
    0: savedRow(),
    1: {
      algorithm_responses: { [invocation.algorithm_response.id]: invocation.algorithm_response },
      candidates: Object.fromEntries(invocation.candidates.map(c => [c.id, c])),
      concept_rows: Object.fromEntries(invocation.concept_rows.map(cr => [cr.concept_key, cr]))
    }
  }
  const conceptCache = Object.fromEntries(invocation.concept_definitions.map(cd => [cd.key, cd]))
  return { rowMatchState, conceptCache }
}

const keysAtAnyDepth = (value, keys = new Set()) => {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (!Array.isArray(value)) keys.add(key)
      keysAtAnyDepth(child, keys)
    }
  }
  return keys
}

test('saved candidates contain no request config, headers, request or Authorization', () => {
  const { rowMatchState, conceptCache } = projectState()

  const saved = JSON.stringify(serializeCandidates(rowMatchState, conceptCache))

  assert.doesNotMatch(saved, /Authorization/)
  const keys = keysAtAnyDepth(JSON.parse(saved))
  for (const key of ['config', 'headers', 'request', 'statusText'])
    assert.ok(!keys.has(key), `saved candidates contain "${key}"`)
})

test('serializeCandidates writes v2 candidates with response data, status and payloads intact', () => {
  const { rowMatchState, conceptCache } = projectState()

  const saved = JSON.parse(JSON.stringify(serializeCandidates(rowMatchState, conceptCache)))

  assert.equal(saved.mapper_schema_version, 2)
  const [[defKey, def]] = saved.concept_definitions
  assert.equal(defKey, Object.keys(conceptCache)[0])
  assert.equal(def.key, undefined, 'the derived key is re-attached on load, not saved')
  const [invocationResponse] = Object.values(saved.rows[1].algorithm_responses)
  assert.deepEqual(invocationResponse.raw, {
    data: [{ row: { __index: 1 }, results: [oclSearchResult_LOINC_glucose_full] }],
    status: 200
  })
  assert.deepEqual(saved.rows[0].algorithm_responses['ar-http'].raw, {
    data: [{ row: { __index: 0 }, results: [] }],
    status: 200
  })
  assert.deepEqual(saved.rows[0].algorithm_responses['ar-bridge'].raw, [{ row: { __index: 0 }, results: [] }])
  assert.deepEqual(saved.rows[0].algorithm_responses['ar-envelope'].raw, { row: { __index: 0 }, results: [] })
  assert.deepEqual(saved.rows[1].candidates, JSON.parse(JSON.stringify(rowMatchState[1].candidates)))
})

// ---------- normalizeAlgoResult: standard ----------

test('standard result produces 1 candidate + 1 ConceptDefinition + 1 ConceptRow', () => {
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-1',
    projectContext
  })

  assert.equal(out.candidates.length, 1)
  assert.equal(out.concept_definitions.length, 1)
  assert.equal(out.concept_rows.length, 1)

  const [cand] = out.candidates
  assert.equal(cand.type, 'standard')
  assert.equal(cand.algorithm_id, 'ocl-search')
  assert.equal(cand.algorithm_response_id, 'ar-1')
  assert.equal(cand.score, 0.85)
  assert.deepEqual(cand.highlights, { name: ['<em>Glucose</em>'] })
  assert.equal(cand.bridge_concept_key, undefined)
  assert.equal(cand.parent_candidate_id, undefined)
})

test('standard ConceptDefinition has reference {url, code} from target_repo', () => {
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-1',
    projectContext
  })
  const [def] = out.concept_definitions

  assert.deepEqual(def.reference, { url: 'http://loinc.org', code: '49494-3' })
  assert.equal(def.key, makeConceptKey(def.reference))
  assert.equal(def.ocl_url, '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/')
  assert.equal(def.lookup_status, 'full')
  assert.equal(def.lookup_source_type, 'algorithm')
  assert.equal(def.lookup_source, 'ocl-search')
  assert.equal(def.display_name, 'Glucose [Mass/volume] in Blood')
})

test('Candidate.concept_key matches ConceptDefinition.key', () => {
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-1',
    projectContext
  })
  assert.equal(out.candidates[0].concept_key, out.concept_definitions[0].key)
})

test('ConceptRow picks up search_normalized_score as rerank_score (single-algo reranker:true path)', () => {
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-1',
    projectContext,
    // The caller must opt in: only trust the server's normalized score when
    // it was produced by reranker:true (single-algo native OCL path).
    trustServerRerank: true
  })
  const [row] = out.concept_rows
  assert.equal(row.concept_key, out.concept_definitions[0].key)
  // The fixture has search_normalized_score=85 (set by $match's
  // reranker:true). The normalizer carries that onto the ConceptRow so no
  // separate $rerank round-trip is needed for the single-algo OCL path.
  assert.equal(row.rerank_score, 85)
})

test('ConceptRow.rerank_score ignored when the caller did not opt in (multi-algo path)', () => {
  // OCL $match emits search_normalized_score unconditionally — for top
  // FAISS hits the value is ~100. Without the trustServerRerank opt-in
  // (multi-algo, bridge, scispacy, custom paths) the normalizer must NOT
  // propagate it: the value isn't a unified rerank score, just a per-algo
  // native score, and treating it as rerank produces a misleading "100%"
  // chip until the debounced $rerank/ pass runs.
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-multi',
    projectContext
    // trustServerRerank omitted — defaults to falsy
  })
  assert.equal(out.concept_rows[0].rerank_score, undefined,
    'response had search_normalized_score=85 but caller did not opt in → ignored')
})

test('ConceptRow.rerank_score is undefined when the algorithm did not provide search_normalized_score', () => {
  const noScoreResult = {
    ...oclSearchResult_LOINC_glucose_full,
    search_meta: { ...oclSearchResult_LOINC_glucose_full.search_meta, search_normalized_score: undefined }
  }
  const out = normalizeAlgoResult(noScoreResult, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-1b',
    projectContext,
    trustServerRerank: true
  })
  assert.equal(out.concept_rows[0].rerank_score, undefined)
})

// ---------- normalizeAlgoResult: scispacy (no url, no ocl_url) ----------

test('scispacy result with fixed canonical produces a partial ConceptDefinition with no ocl_url', () => {
  const out = normalizeAlgoResult(scispacyResult_partial, {
    algorithmId: 'ocl-scispacy-loinc',
    algorithmConfig: oclScispacyAlgo,
    algorithmResponseId: 'ar-2',
    projectContext
  })

  assert.equal(out.candidates.length, 1)
  assert.equal(out.concept_definitions.length, 1)

  const [def] = out.concept_definitions
  assert.deepEqual(def.reference, { url: 'http://loinc.org', code: '49494-3' })
  assert.equal(def.ocl_url, undefined,
    'scispacy has no ocl_url field — must remain undefined until ensureLoaded fills it')
  assert.equal(def.lookup_status, 'partial',
    'has id+display_name but no names/descriptions => partial')
  assert.equal(def.lookup_source_type, 'algorithm')
  assert.equal(def.lookup_source, 'ocl-scispacy-loinc')
})

test('scispacy result merges with ocl-search result on the same canonical reference', () => {
  // Same code from both algos → identical reference → identical key → ONE ConceptRow,
  // TWO Candidates. Demonstrated via two separate invocations into the same row.
  const a = normalizeAlgorithmInvocation(
    { row: { __index: 0 }, results: [oclSearchResult_LOINC_glucose_full] },
    { algorithmId: 'ocl-search', algorithmConfig: oclSearchAlgo, projectContext, rowIndex: 0 }
  )
  const b = normalizeAlgorithmInvocation(
    { row: { __index: 0 }, results: [scispacyResult_partial] },
    { algorithmId: 'ocl-scispacy-loinc', algorithmConfig: oclScispacyAlgo, projectContext, rowIndex: 0 }
  )

  assert.equal(a.candidates[0].concept_key, b.candidates[0].concept_key,
    'same canonical reference => same key, regardless of algorithm')
})

// ---------- normalizeAlgoResult: schema-specific property capture ----------

test('verbose response (with `property` array) → ConceptDefinition captures it and lookup_status=full', () => {
  // OCL ConceptDetailSerializer (?verbose=true on $match) emits `property`
  // sourced from the model's `properties` getter — schema-specific dict for
  // sources like LOINC: [{code: 'COMPONENT', valueString: 'X'}, ...]. The
  // UI's ConceptSummaryProperties reads `concept.property` directly.
  const verboseResult = {
    id: '49494-3',
    display_name: 'Glucose [Mass/volume] in Blood',
    url: '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/',
    source: 'LOINC',
    names: [{ name: 'Glucose [Mass/volume] in Blood', locale: 'en', preferred: true }],
    // no descriptions — many LOINC concepts have none
    property: [
      { code: 'COMPONENT', valueString: 'Glucose' },
      { code: 'PROPERTY', valueString: 'MCnc' },
      { code: 'TIME_ASPCT', valueString: 'Pt' }
    ],
    extras: { LOINC_NUM: '49494-3' },
    search_meta: { search_score: 0.85, algorithm: 'ocl-semantic' }
  }
  const out = normalizeAlgoResult(verboseResult, {
    algorithmId: 'ocl-semantic',
    algorithmConfig: oclSemanticAlgo,
    algorithmResponseId: 'ar-verbose',
    projectContext
  })
  const [def] = out.concept_definitions
  assert.equal(def.lookup_status, 'full',
    'response carries `property` array → full, even without descriptions')
  assert.equal(def.property.length, 3, 'property array survives normalization')
  assert.equal(def.property[0].code, 'COMPONENT')
  assert.deepEqual(def.extras, { LOINC_NUM: '49494-3' }, 'extras survives normalization')
})

test('verbose response with empty `property` array still promotes to lookup_status=full', () => {
  // A source with no schema-property definitions returns `property: []`.
  // We still have full payload data — ensureLoaded shouldn't refetch.
  const result = {
    id: 'X-1',
    display_name: 'No-Schema Concept',
    url: '/orgs/Test/sources/Plain/concepts/X-1/',
    source: 'Plain',
    property: [],
    search_meta: { search_score: 0.7, algorithm: 'ocl-search' }
  }
  const out = normalizeAlgoResult(result, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-verbose-empty',
    projectContext
  })
  assert.equal(out.concept_definitions[0].lookup_status, 'full',
    'verbose payload marker is property field presence, not its length')
})

test('brief response (no `property`, no `names`) stays at lookup_status=partial', () => {
  // ConceptMinimalSerializer omits `property` entirely. We have id +
  // display_name but no schema data — ensureLoaded should fire.
  const briefResult = {
    id: '49494-3',
    display_name: 'Glucose [Mass/volume] in Blood',
    url: '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/',
    source: 'LOINC',
    // no property, no names, no descriptions
    search_meta: { search_score: 0.85, algorithm: 'ocl-search' }
  }
  const out = normalizeAlgoResult(briefResult, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-brief',
    projectContext
  })
  assert.equal(out.concept_definitions[0].lookup_status, 'partial',
    'no verbose-payload marker, no names → still partial → ensureLoaded eligible')
  assert.equal(out.concept_definitions[0].property, undefined,
    'no property in response → field stays undefined on the ConceptDefinition')
})

// ---------- normalizeAlgoResult: missing data ----------

test('result without id (missing code field) returns empty entities', () => {
  const out = normalizeAlgoResult(
    { display_name: 'orphan' },
    { algorithmId: 'ocl-search', algorithmConfig: oclSearchAlgo, algorithmResponseId: 'ar', projectContext }
  )
  assert.equal(out.candidates.length, 0)
  assert.equal(out.concept_definitions.length, 0)
  assert.equal(out.concept_rows.length, 0)
})

test('null/undefined result returns empty entities', () => {
  assert.deepEqual(
    normalizeAlgoResult(null, { algorithmId: 'x', algorithmConfig: oclSearchAlgo, algorithmResponseId: 'y', projectContext }),
    { candidates: [], concept_definitions: [], concept_rows: [] }
  )
})

test('missing algorithmConfig returns empty entities', () => {
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmResponseId: 'ar',
    projectContext
  })
  assert.equal(out.candidates.length, 0)
})

test('reference_source=target_repo with no target_repo in context returns empty', () => {
  const out = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar',
    projectContext: {} // no target_repo
  })
  assert.equal(out.candidates.length, 0,
    'cannot resolve identity without target_repo canonical_url')
})

// ---------- normalizeAlgoResult: bridge ----------

test('bridge result produces 1 bridge candidate + N bridge_child candidates', () => {
  const out = normalizeAlgoResult(bridgeResult_CIEL_to_LOINC, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    algorithmResponseId: 'ar-3',
    projectContext
  })

  assert.equal(out.candidates.length, 2)

  const bridge = out.candidates.find(c => c.type === 'bridge')
  const child = out.candidates.find(c => c.type === 'bridge_child')

  assert.ok(bridge && child)
  assert.equal(bridge.score, 0.92)
  assert.deepEqual(bridge.highlights, { name: ['<em>blood glucose</em>'] })

  assert.equal(child.parent_candidate_id, bridge.id)
  assert.equal(child.bridge_concept_key, bridge.concept_key)
  assert.equal(child.map_type, 'SAME-AS')
  assert.equal(child.score, undefined)
  assert.equal(child.highlights, undefined)
})

test('bridge result: bridge concept uses bridge_repo canonical, target uses target_repo canonical', () => {
  const out = normalizeAlgoResult(bridgeResult_CIEL_to_LOINC, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    algorithmResponseId: 'ar-3',
    projectContext
  })

  assert.equal(out.concept_definitions.length, 2)

  const bridgeDef = out.concept_definitions.find(d => d.reference.code === 'CIEL_12345')
  const targetDef = out.concept_definitions.find(d => d.reference.code === '49494-3')

  assert.deepEqual(bridgeDef.reference, {
    url: 'https://CIELterminology.org', code: 'CIEL_12345'
  })
  assert.equal(bridgeDef.ocl_url, '/orgs/CIEL/sources/CIEL/concepts/CIEL_12345/')
  assert.equal(bridgeDef.lookup_source_type, 'algorithm')
  assert.equal(bridgeDef.lookup_source, 'ocl-bridge')

  assert.deepEqual(targetDef.reference, {
    url: 'http://loinc.org', code: '49494-3'
  })
  assert.equal(targetDef.ocl_url, '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/')
  assert.equal(targetDef.lookup_status, 'pending',
    'cascade target is a stub — must be enriched by ensureLoaded')
})

test('bridge result creates ConceptRows for BOTH intermediary and target', () => {
  const out = normalizeAlgoResult(bridgeResult_CIEL_to_LOINC, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    algorithmResponseId: 'ar-3',
    projectContext
    // No trustServerRerank — bridge scores are unreliable as unified rerank
    // (the bridge endpoint scores intermediaries against a vector index that
    // doesn't speak the project's query semantics). Client-side $rerank/
    // fills both ConceptRows once they're eligible.
  })

  assert.equal(out.concept_rows.length, 2)
  // Bridge intermediary's row stays unscored: even though the response
  // carries search_normalized_score, the bridge path doesn't opt into
  // trustServerRerank so it's ignored. Cascade target was already unscored
  // (bridge response doesn't score cascade targets at all). Both fill in
  // when $rerank/ lands.
  const bridgeRow = out.concept_rows.find(r => r.concept_key === out.concept_definitions.find(d => d.reference.url === 'https://CIELterminology.org').key)
  const targetRow = out.concept_rows.find(r => r.concept_key === out.concept_definitions.find(d => d.reference.url === 'http://loinc.org').key)
  assert.equal(bridgeRow.rerank_score, undefined)
  assert.equal(targetRow.rerank_score, undefined)
})

test('bridge result with multiple cascade targets fans out 1 + N candidates', () => {
  const out = normalizeAlgoResult(bridgeResult_multiTarget, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    algorithmResponseId: 'ar-4',
    projectContext
  })

  assert.equal(out.candidates.length, 3)
  assert.equal(out.candidates.filter(c => c.type === 'bridge').length, 1)
  assert.equal(out.candidates.filter(c => c.type === 'bridge_child').length, 2)
  assert.equal(out.concept_definitions.length, 3)
  assert.equal(out.concept_rows.length, 3)

  const bridge = out.candidates.find(c => c.type === 'bridge')
  for (const child of out.candidates.filter(c => c.type === 'bridge_child')) {
    assert.equal(child.parent_candidate_id, bridge.id)
    assert.equal(child.bridge_concept_key, bridge.concept_key)
  }

  // Note: cascade target canonicals are derived from project target_repo, NOT from the
  // cascade response's source_name. So both targets here land under the project's
  // target_repo canonical (http://loinc.org), not under ICD-10/SNOMED-CT canonicals.
  // Real multi-cascade-target scenarios would have a single target_repo at project setup.
  for (const def of out.concept_definitions.filter(d => d !== out.concept_definitions[0])) {
    assert.equal(def.reference.url, 'http://loinc.org')
  }
})

// ---------- normalizeAlgorithmInvocation ----------

test('invocation wraps a multi-result payload into one AlgorithmResponse + flat entities', () => {
  const payload = {
    row: { __index: 7 },
    results: [oclSearchResult_LOINC_glucose_full]
  }
  const out = normalizeAlgorithmInvocation(payload, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    projectContext,
    rowIndex: 7
  })

  assert.equal(out.algorithm_response.algorithm_id, 'ocl-search')
  assert.equal(out.algorithm_response.row_index, 7)
  assert.equal(out.algorithm_response.status, 'success')
  assert.equal(out.candidates.length, 1)
  assert.equal(out.candidates[0].algorithm_response_id, out.algorithm_response.id,
    'candidate must FK to the response wrapper')
})

test('invocation deduplicates ConceptDefinitions by key within a payload', () => {
  // Realistic case: two bridge results in one invocation, both cascading to the
  // same LOINC target. The cascade target should appear once.
  const bridgeResultB_to_sameLOINC = {
    id: 'CIEL_88888',
    display_name: 'Serum glucose',
    url: '/orgs/CIEL/sources/CIEL/concepts/CIEL_88888/',
    source: 'CIEL',
    search_meta: { search_score: 0.81, algorithm: 'ocl-bridge' },
    mappings: [
      {
        cascade_target_concept_code: '49494-3',
        cascade_target_concept_url: '/orgs/Regenstrief/sources/LOINC/concepts/49494-3/',
        cascade_target_concept_name: 'Glucose [Mass/volume] in Blood',
        cascade_target_source_name: 'LOINC',
        map_type: 'SAME-AS'
      }
    ]
  }
  const payload = {
    row: { __index: 0 },
    results: [bridgeResult_CIEL_to_LOINC, bridgeResultB_to_sameLOINC]
  }
  const out = normalizeAlgorithmInvocation(payload, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    projectContext,
    rowIndex: 0
  })

  // 3 distinct keys: 2 bridge concepts (CIEL_12345, CIEL_88888) + 1 shared LOINC target.
  assert.equal(out.concept_definitions.length, 3)
  assert.equal(out.concept_rows.length, 3)

  // 4 candidates: 2 bridges + 2 bridge_children (one per cascade)
  assert.equal(out.candidates.length, 4)
  assert.equal(out.candidates.filter(c => c.type === 'bridge').length, 2)
  assert.equal(out.candidates.filter(c => c.type === 'bridge_child').length, 2)

  // Both bridge_children share the same target concept_key
  const children = out.candidates.filter(c => c.type === 'bridge_child')
  assert.equal(children[0].concept_key, children[1].concept_key,
    'both cascades to the same target should produce candidates with the same concept_key')
})

// OCL's $match answers without reranking when its reranker is unavailable:
// search_rerank_score is null, and the row's best hit is at 100.
const matchScore = (meta, { row = { __index: 5, name: 'glucose' }, algo = { ...oclSearchAlgo, provider: 'ocl' }, trustServerRerank = true } = {}) => {
  const result = { ...oclSearchResult_LOINC_glucose_full, search_meta: { ...oclSearchResult_LOINC_glucose_full.search_meta, ...meta } }
  const out = normalizeAlgorithmInvocation({ row, results: [result] }, {
    algorithmId: algo.id, algorithmConfig: algo, projectContext, rowIndex: 5, trustServerRerank
  })
  return out.concept_rows[0].rerank_score
}

test('a single OCL algorithm\'s score is the unified score when $match reranked the row', () => {
  assert.equal(matchScore({ search_normalized_score: 12, search_rerank_score: 0.12 }), 12)
  assert.equal(matchScore({ search_normalized_score: 0, search_rerank_score: 0 }), 0)
})

test('a named row that $match could not rerank has no unified score', () => {
  assert.equal(matchScore({ search_normalized_score: 100, search_rerank_score: null }), undefined)
  assert.equal(matchScore({ search_normalized_score: 100, search_rerank_score: undefined }), undefined)
})

test('a row without a name is never reranked, so it keeps the search\'s score', () => {
  assert.equal(matchScore({ search_normalized_score: 100, search_rerank_score: null }, { row: { __index: 5, id: '49494-3' } }), 100)
})

test('a custom algorithm on its own keeps the unified score it returns', () => {
  const custom = { id: 'my-algo', type: 'custom', provider: 'external', concept_identity: { reference_source: 'fixed', canonical_url: 'http://loinc.org', code_field: 'id' } }
  assert.equal(matchScore({ search_normalized_score: 87, search_rerank_score: undefined }, { algo: custom }), 87)
})

test('with several algorithms $match\'s score is never the unified score', () => {
  assert.equal(matchScore({ search_normalized_score: 12, search_rerank_score: 0.12 }, { trustServerRerank: false }), undefined)
})

test('invocation with empty results still produces an AlgorithmResponse', () => {
  const out = normalizeAlgorithmInvocation({ row: { __index: 5 }, results: [] }, {
    algorithmId: 'ocl-semantic',
    algorithmConfig: oclSemanticAlgo,
    projectContext,
    rowIndex: 5
  })

  assert.equal(out.candidates.length, 0)
  assert.equal(out.concept_definitions.length, 0)
  assert.equal(out.concept_rows.length, 0)
  assert.equal(out.algorithm_response.algorithm_id, 'ocl-semantic')
  assert.equal(out.algorithm_response.status, 'success')
})

test('invocation with failure status records the error on AlgorithmResponse', () => {
  const out = normalizeAlgorithmInvocation(null, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    projectContext,
    rowIndex: 2,
    status: 'failed',
    error: 'HTTP 500',
    rawResponse: { detail: 'HTTP 500' }
  })

  assert.equal(out.algorithm_response.status, 'failed')
  assert.equal(out.algorithm_response.error, 'HTTP 500')
  assert.deepEqual(out.algorithm_response.raw, { detail: 'HTTP 500' })
  assert.equal(out.candidates.length, 0)
})

// ---------- Multi-algo convergence ----------

test('multi-algo: same concept from ocl-search and ocl-semantic produces matching keys', () => {
  const a = normalizeAlgorithmInvocation(
    { row: { __index: 0 }, results: [oclSearchResult_LOINC_glucose_full] },
    { algorithmId: 'ocl-search', algorithmConfig: oclSearchAlgo, projectContext, rowIndex: 0 }
  )
  const b = normalizeAlgorithmInvocation(
    { row: { __index: 0 }, results: [oclSemanticResult_LOINC_glucose_full] },
    { algorithmId: 'ocl-semantic', algorithmConfig: oclSemanticAlgo, projectContext, rowIndex: 0 }
  )

  assert.equal(a.candidates[0].concept_key, b.candidates[0].concept_key)
  assert.equal(a.candidates[0].algorithm_id, 'ocl-search')
  assert.equal(b.candidates[0].algorithm_id, 'ocl-semantic')
  assert.equal(a.candidates[0].score, 0.85)
  assert.equal(b.candidates[0].score, 0.91)
})

// ---------- target_repo version alignment across algorithm paths (#2520) ----------
//
// A mapping project pins to ONE explicit target_repo version. Concept identity
// for dedup must be anchored to that pin across ALL algorithm paths that hit
// the same target repo:
//   - target_repo reference_source (ocl-search, ocl-semantic) — inherits pin via projectContext
//   - bridge_repo cascade_target (ocl-bridge cascade hits) — inherits pin via the cascade's target_repo branch
//   - fixed reference_source (ocl-scispacy) whose canonical_url matches the project's target_repo
//     — must also inherit the pin so it dedups with the other paths
//
// Without the fixed-branch inheritance, scispacy LOINC produced concept_keys
// with `version: null` while every other path keyed on the project's pin
// (e.g. "2.81"), splitting the same logical concept into separate
// recommendable_concepts entries with split evidence in the v2 LLM payload.

test('fixed-canonical algo whose URL matches target_repo inherits the project version pin', () => {
  const pinnedCtx = {
    ...projectContext,
    target_repo: { ...projectContext.target_repo, version: '2.81' }
  }
  const out = normalizeAlgoResult(scispacyResult_partial, {
    algorithmId: 'ocl-scispacy-loinc',
    algorithmConfig: oclScispacyAlgo,
    algorithmResponseId: 'ar-scispacy',
    projectContext: pinnedCtx
  })

  const def = out.concept_definitions.find(d => d.reference.code === '49494-3')
  assert.ok(def, 'scispacy ConceptDefinition was emitted')
  assert.equal(def.reference.version, '2.81',
    'fixed canonical matching target_repo must inherit the project version pin')
  assert.deepEqual(def.reference, { url: 'http://loinc.org', code: '49494-3', version: '2.81' })
})

test('all algorithm paths converge on the same concept_key under a pinned target_repo version', () => {
  // Released-version pin (the common case). Four paths hit the same LOINC
  // concept and must produce identical concept_keys for dedup to work:
  //   1. ocl-search direct  (target_repo)
  //   2. ocl-semantic direct (target_repo)
  //   3. ocl-bridge cascade target (target_repo via cascade)
  //   4. ocl-scispacy direct (fixed canonical matching target_repo)
  const pinnedCtx = {
    ...projectContext,
    target_repo: { ...projectContext.target_repo, version: '2.81' }
  }

  const searchOut = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-search',
    projectContext: pinnedCtx
  })
  const semanticOut = normalizeAlgoResult(oclSemanticResult_LOINC_glucose_full, {
    algorithmId: 'ocl-semantic',
    algorithmConfig: oclSemanticAlgo,
    algorithmResponseId: 'ar-semantic',
    projectContext: pinnedCtx
  })
  const bridgeOut = normalizeAlgoResult(bridgeResult_CIEL_to_LOINC, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    algorithmResponseId: 'ar-bridge',
    projectContext: pinnedCtx
  })
  const scispacyOut = normalizeAlgoResult(scispacyResult_partial, {
    algorithmId: 'ocl-scispacy-loinc',
    algorithmConfig: oclScispacyAlgo,
    algorithmResponseId: 'ar-scispacy',
    projectContext: pinnedCtx
  })

  const expectedKey = makeConceptKey({ url: 'http://loinc.org', code: '49494-3', version: '2.81' })

  const searchDef = searchOut.concept_definitions.find(d => d.reference.code === '49494-3')
  const semanticDef = semanticOut.concept_definitions.find(d => d.reference.code === '49494-3')
  const bridgeCascadeDef = bridgeOut.concept_definitions.find(d => d.reference.code === '49494-3')
  const scispacyDef = scispacyOut.concept_definitions.find(d => d.reference.code === '49494-3')

  assert.ok(searchDef && semanticDef && bridgeCascadeDef && scispacyDef,
    'all four paths emit a ConceptDefinition for the target concept')
  assert.equal(searchDef.key, expectedKey, 'ocl-search keys on pinned version')
  assert.equal(semanticDef.key, expectedKey, 'ocl-semantic keys on pinned version')
  assert.equal(bridgeCascadeDef.key, expectedKey, 'ocl-bridge cascade target keys on pinned version')
  assert.equal(scispacyDef.key, expectedKey, 'ocl-scispacy keys on pinned version (fixed→target_repo alignment)')
})

test('all paths converge under HEAD pin too (degenerate but supported)', () => {
  // HEAD is an explicit, valid project pin — uncommon but allowed. The
  // alignment must hold whether the pin is a released version or HEAD.
  const headCtx = {
    ...projectContext,
    target_repo: { ...projectContext.target_repo, version: 'HEAD' }
  }
  const searchOut = normalizeAlgoResult(oclSearchResult_LOINC_glucose_full, {
    algorithmId: 'ocl-search',
    algorithmConfig: oclSearchAlgo,
    algorithmResponseId: 'ar-search',
    projectContext: headCtx
  })
  const bridgeOut = normalizeAlgoResult(bridgeResult_CIEL_to_LOINC, {
    algorithmId: 'ocl-bridge',
    algorithmConfig: oclBridgeAlgo,
    algorithmResponseId: 'ar-bridge',
    projectContext: headCtx
  })
  const scispacyOut = normalizeAlgoResult(scispacyResult_partial, {
    algorithmId: 'ocl-scispacy-loinc',
    algorithmConfig: oclScispacyAlgo,
    algorithmResponseId: 'ar-scispacy',
    projectContext: headCtx
  })
  const expectedKey = makeConceptKey({ url: 'http://loinc.org', code: '49494-3', version: 'HEAD' })

  assert.equal(searchOut.concept_definitions.find(d => d.reference.code === '49494-3').key, expectedKey)
  assert.equal(bridgeOut.concept_definitions.find(d => d.reference.code === '49494-3').key, expectedKey)
  assert.equal(scispacyOut.concept_definitions.find(d => d.reference.code === '49494-3').key, expectedKey)
})

test('fixed-canonical algo whose URL does NOT match target_repo does not inherit project version', () => {
  // Safety: the version-inheritance only applies when the fixed canonical
  // points at the same repo as target_repo. A fixed algo targeting a
  // different canonical (e.g. SNOMED while the project's target is LOINC)
  // must continue to produce version-less references — those concepts live
  // in a different repo entirely and have no relationship to the pin.
  const pinnedCtx = {
    ...projectContext,
    target_repo: { ...projectContext.target_repo, version: '2.81' }
  }
  const snomedAlgo = {
    id: 'custom-snomed',
    type: 'custom',
    concept_identity: {
      reference_source: 'fixed',
      canonical_url: 'http://snomed.info/sct',
      code_field: 'id'
    }
  }
  const snomedResult = {
    id: '12345678',
    display_name: 'Some SNOMED concept',
    search_meta: { search_score: 0.7, algorithm: 'custom-snomed' }
  }
  const out = normalizeAlgoResult(snomedResult, {
    algorithmId: 'custom-snomed',
    algorithmConfig: snomedAlgo,
    algorithmResponseId: 'ar-snomed',
    projectContext: pinnedCtx
  })

  const def = out.concept_definitions.find(d => d.reference.code === '12345678')
  assert.ok(def)
  assert.equal(def.reference.version, undefined,
    'fixed canonical pointing at a different repo than target_repo does NOT inherit the pin')
  assert.deepEqual(def.reference, { url: 'http://snomed.info/sct', code: '12345678' })
})

test('fixed-canonical algo with no target_repo.version on project (unpinned) still produces version-less key', () => {
  // Backward-compat: when the project's target_repo has no version field
  // (legacy projects or in-flight setup), the fixed-branch inheritance is a
  // no-op — scispacy continues to emit version-less references as before.
  // Once the form-level "version required" validation lands (separate
  // follow-up), this case stops occurring in production.
  const out = normalizeAlgoResult(scispacyResult_partial, {
    algorithmId: 'ocl-scispacy-loinc',
    algorithmConfig: oclScispacyAlgo,
    algorithmResponseId: 'ar-scispacy',
    projectContext  // no target_repo.version
  })
  const def = out.concept_definitions.find(d => d.reference.code === '49494-3')
  assert.ok(def)
  assert.equal(def.reference.version, undefined)
  assert.deepEqual(def.reference, { url: 'http://loinc.org', code: '49494-3' })
})

// ============================================================================
// filterPropertyBySummary — producer-side property filter for AI Assistant
// v2 payload. See unified-mapper-model.md (PR3-D1).
// ============================================================================

// LOINC concept 2345-7 (Glucose [Mass/volume] in Serum or Plasma) property
// dict. Shape matches GET /orgs/Regenstrief/sources/LOINC/concepts/2345-7/
// on prod (verified 2026-05-14): array of {code, valueCoding} pairs from
// ConceptDetailSerializer.property = JSONField(source='properties').
const loincProperty = [
  { code: 'COMPONENT', valueCoding: 'Glucose' },
  { code: 'PROPERTY', valueCoding: 'MCnc' },
  { code: 'TIME_ASPCT', valueCoding: 'Pt' },
  { code: 'SYSTEM', valueCoding: 'Ser/Plas' },
  { code: 'SCALE_TYP', valueCoding: 'Qn' },
  { code: 'METHOD_TYP', valueCoding: '' },
  { code: 'CLASS', valueCoding: 'CHEM' },
  { code: 'STATUS', valueCoding: 'ACTIVE' },
  { code: 'VersionLastChanged', valueCoding: '2.74' }
]

// Real production concept_summary_properties pinned on the LOINC repo
// (https://api.openconceptlab.org/orgs/Regenstrief/sources/LOINC/, verified
// 2026-05-14). Drops VersionLastChanged + STATUS; includes EXAMPLE_UCUM_UNITS /
// ORDER_OBS / COMMON_TEST_RANK which the test fixture above doesn't carry —
// representative of real filter behavior: matched-codes-only.
const loincSummaryProperties = [
  'COMPONENT', 'PROPERTY', 'TIME_ASPCT', 'SYSTEM', 'SCALE_TYP', 'METHOD_TYP',
  'CLASS', 'EXAMPLE_UCUM_UNITS', 'ORDER_OBS', 'COMMON_TEST_RANK'
]

test('filterPropertyBySummary: passes property through when no summary codes configured', () => {
  assert.equal(filterPropertyBySummary(loincProperty, undefined), loincProperty)
  assert.equal(filterPropertyBySummary(loincProperty, null), loincProperty)
  assert.equal(filterPropertyBySummary(loincProperty, []), loincProperty)
})

test('filterPropertyBySummary: filters to the summary subset (real LOINC summary pins)', () => {
  const out = filterPropertyBySummary(loincProperty, loincSummaryProperties)
  // 7 of the 9 fixture entries are in the summary (the other 3 summary codes
  // — EXAMPLE_UCUM_UNITS, ORDER_OBS, COMMON_TEST_RANK — aren't in the fixture).
  assert.equal(out.length, 7)
  assert.deepEqual(out.map(p => p.code).sort(),
    ['CLASS', 'COMPONENT', 'METHOD_TYP', 'PROPERTY', 'SCALE_TYP', 'SYSTEM', 'TIME_ASPCT'])
  // Bookkeeping fields (STATUS, VersionLastChanged) are dropped — they
  // aren't in the LOINC repo's summary pin.
  assert.ok(!out.some(p => p.code === 'STATUS'))
  assert.ok(!out.some(p => p.code === 'VersionLastChanged'))
})

test('filterPropertyBySummary: returns undefined when property is missing/empty', () => {
  assert.equal(filterPropertyBySummary(undefined, ['COMPONENT']), undefined)
  assert.equal(filterPropertyBySummary(null, ['COMPONENT']), undefined)
  assert.equal(filterPropertyBySummary([], ['COMPONENT']), undefined)
})

test('filterPropertyBySummary: filtered result drops entries whose code is not in the summary', () => {
  const out = filterPropertyBySummary(loincProperty, ['COMPONENT', 'SYSTEM'])
  assert.deepEqual(out, [
    { code: 'COMPONENT', valueCoding: 'Glucose' },
    { code: 'SYSTEM', valueCoding: 'Ser/Plas' }
  ])
})

test('filterPropertyBySummary: tolerates entries without a code field', () => {
  const property = [
    { code: 'COMPONENT', valueCoding: 'Glucose' },
    { valueCoding: 'orphan' },
    { code: undefined, valueCoding: 'still orphan' },
    { code: 'SYSTEM', valueCoding: 'Ser/Plas' }
  ]
  const out = filterPropertyBySummary(property, ['COMPONENT', 'SYSTEM'])
  assert.equal(out.length, 2)
  assert.deepEqual(out.map(p => p.code), ['COMPONENT', 'SYSTEM'])
})

// ============================================================================
// buildRecommendableConceptEntry — per-concept push into recommendable_concepts.
// Exercises the 3 PR3-D1 producer additions: property (filtered by summary),
// rerank_score (from rowState), retired (truthy-only).
// ============================================================================

// LOINC ConceptDefinition fixture matching the shape produced by
// toConceptDefinition (normalizers.js) for LOINC 2345-7.
const loincDef = {
  reference: { url: 'http://loinc.org', code: '2345-7', version: '2.74' },
  key: 'http://loinc.org|2345-7|2.74',
  ocl_url: '/orgs/Regenstrief/sources/LOINC/concepts/2345-7/',
  id: '2345-7',
  display_name: 'Glucose [Mass/volume] in Serum or Plasma',
  source: 'LOINC',
  owner: 'Regenstrief',
  names: [{ name: 'Glucose [Mass/volume] in Serum or Plasma', locale: 'en', locale_preferred: true }],
  descriptions: [],
  concept_class: 'LP',
  datatype: 'Qn',
  retired: false,
  property: loincProperty,
  lookup_status: 'full',
  lookup_source_type: 'algorithm',
  lookup_source: 'ocl-search'
}

const stdEvidence = [
  { algorithm_id: 'ocl-search', candidate_type: 'standard', score: 0.93, highlights: ['glucose'] }
]

test('buildRecommendableConceptEntry: standard target-repo concept — all 3 PR3-D1 fields wired correctly + PR3-D3-lite trims applied', () => {
  const rowState = {
    concept_rows: { 'http://loinc.org|2345-7|2.74': { rerank_score: 0.87 } }
  }
  const entry = buildRecommendableConceptEntry({
    def: loincDef,
    key: loincDef.key,
    evidence: stdEvidence,
    rowState,
    summaryPropertyCodes: loincSummaryProperties
  })

  // Identity + display passthrough
  assert.equal(entry.concept_key, loincDef.key)
  assert.deepEqual(entry.canonical_reference, loincDef.reference)
  assert.equal(entry.display_name, loincDef.display_name)
  assert.equal(entry.concept_class, 'LP')
  assert.equal(entry.datatype, 'Qn')

  // PR3-D3-lite (L-2): ocl_url is dropped entirely — UI deeplink, LLM doesn't need it
  assert.equal('ocl_url' in entry, false)

  // PR3-D3-lite (L-8): descriptions omitted when empty
  assert.equal('descriptions' in entry, false)

  // (1) property is the filtered subset — 7 entries match the real-prod
  //     LOINC summary pin from the fixture, and PR3-D3-lite (L-5) compacts
  //     to {code: value} object form.
  assert.equal(typeof entry.property, 'object')
  assert.equal(Array.isArray(entry.property), false)
  assert.equal(Object.keys(entry.property).length, 7)
  assert.deepEqual(Object.keys(entry.property).sort(),
    ['CLASS', 'COMPONENT', 'METHOD_TYP', 'PROPERTY', 'SCALE_TYP', 'SYSTEM', 'TIME_ASPCT'])
  assert.ok(!('STATUS' in entry.property))
  assert.ok(!('VersionLastChanged' in entry.property))

  // (2) rerank_score wired from rowState
  assert.equal(entry.rerank_score, 0.87)

  // (3) retired is absent (def.retired === false → not emitted)
  assert.equal('retired' in entry, false)

  assert.deepEqual(entry.evidence, stdEvidence)
})

test('buildRecommendableConceptEntry: retired:true on def emits retired:true on entry', () => {
  const entry = buildRecommendableConceptEntry({
    def: { ...loincDef, retired: true },
    key: loincDef.key,
    evidence: stdEvidence,
    rowState: undefined,
    summaryPropertyCodes: loincSummaryProperties
  })
  assert.equal(entry.retired, true)
})

test('buildRecommendableConceptEntry: retired absent for def.retired === false / undefined / "true" (truthy-string)', () => {
  for (const retired of [false, undefined, null, 0, '', 'true']) {
    const entry = buildRecommendableConceptEntry({
      def: { ...loincDef, retired },
      key: loincDef.key,
      evidence: stdEvidence,
      rowState: undefined,
      summaryPropertyCodes: undefined
    })
    assert.equal('retired' in entry, false,
      `retired=${JSON.stringify(retired)} should produce entry WITHOUT retired key`)
  }
})

test('buildRecommendableConceptEntry: rerank_score is undefined when rowState is empty or concept_key absent', () => {
  const entryNoRowState = buildRecommendableConceptEntry({
    def: loincDef, key: loincDef.key, evidence: stdEvidence,
    rowState: undefined, summaryPropertyCodes: undefined
  })
  assert.equal(entryNoRowState.rerank_score, undefined)

  const entryDifferentKey = buildRecommendableConceptEntry({
    def: loincDef, key: loincDef.key, evidence: stdEvidence,
    rowState: { concept_rows: { 'http://loinc.org|99999-9|2.74': { rerank_score: 0.5 } } },
    summaryPropertyCodes: undefined
  })
  assert.equal(entryDifferentKey.rerank_score, undefined)
})

test('buildRecommendableConceptEntry: property passes through whole when summary codes are not pinned (still compacted)', () => {
  const entry = buildRecommendableConceptEntry({
    def: loincDef, key: loincDef.key, evidence: stdEvidence,
    rowState: undefined, summaryPropertyCodes: undefined
  })
  // No summary filter applied — full 9-entry fixture passes through, but
  // PR3-D3-lite (L-5) compacts to a 9-key object.
  assert.equal(typeof entry.property, 'object')
  assert.equal(Array.isArray(entry.property), false)
  assert.equal(Object.keys(entry.property).length, 9)
})

test('buildRecommendableConceptEntry: property is undefined when def has no property data', () => {
  const entry = buildRecommendableConceptEntry({
    def: { ...loincDef, property: undefined }, key: loincDef.key, evidence: stdEvidence,
    rowState: undefined, summaryPropertyCodes: loincSummaryProperties
  })
  assert.equal(entry.property, undefined)
})

test('buildRecommendableConceptEntry: bridge_child evidence carries via.bridge_concept_key into entry untouched', () => {
  const bridgeEvidence = [
    { algorithm_id: 'ocl-ciel-bridge', candidate_type: 'bridge_child', score: 0.88,
      highlights: undefined,
      via: { bridge_concept_key: 'https://CIELterminology.org|887|2024-01', bridge_map_type: 'SAME-AS' } }
  ]
  const entry = buildRecommendableConceptEntry({
    def: loincDef, key: loincDef.key, evidence: bridgeEvidence,
    rowState: { concept_rows: { [loincDef.key]: { rerank_score: 0.91 } } },
    summaryPropertyCodes: loincSummaryProperties
  })
  assert.deepEqual(entry.evidence, bridgeEvidence)
  assert.equal(entry.rerank_score, 0.91)
})

// ============================================================================
// PR3-D3-lite (L-8) — descriptions omitted only when source array is empty;
// non-empty arrays still ship.
// ============================================================================

test('buildRecommendableConceptEntry (L-8): descriptions kept when non-empty', () => {
  const descs = [{ description: 'A clinical glucose measurement', locale: 'en' }]
  const entry = buildRecommendableConceptEntry({
    def: { ...loincDef, descriptions: descs },
    key: loincDef.key, evidence: stdEvidence,
    rowState: undefined, summaryPropertyCodes: undefined
  })
  assert.deepEqual(entry.descriptions, descs)
})

test('buildRecommendableConceptEntry (L-8): descriptions absent when missing/null/undefined', () => {
  for (const descriptions of [undefined, null, []]) {
    const entry = buildRecommendableConceptEntry({
      def: { ...loincDef, descriptions },
      key: loincDef.key, evidence: stdEvidence,
      rowState: undefined, summaryPropertyCodes: undefined
    })
    assert.equal('descriptions' in entry, false,
      `descriptions=${JSON.stringify(descriptions)} should be omitted from entry`)
  }
})

// ============================================================================
// PR3-D3-lite (L-5) — compactProperty: array → {code: value} with safe
// fallback when codes collide (FHIR allows repeats per concept).
// ============================================================================

test('compactProperty: empty / missing input passes through', () => {
  assert.equal(compactProperty(undefined), undefined)
  assert.equal(compactProperty(null), null)
  assert.deepEqual(compactProperty([]), [])
})

test('compactProperty: unique codes — compacts to object preserving values', () => {
  const property = [
    { code: 'COMPONENT', valueCoding: 'Glucose' },
    { code: 'PROPERTY', valueCoding: 'MCnc' },
    { code: 'SYSTEM', valueCoding: 'Ser/Plas' }
  ]
  const out = compactProperty(property)
  assert.equal(typeof out, 'object')
  assert.equal(Array.isArray(out), false)
  assert.deepEqual(out, { COMPONENT: 'Glucose', PROPERTY: 'MCnc', SYSTEM: 'Ser/Plas' })
})

test('compactProperty: code collision triggers safe fallback (returns array unchanged)', () => {
  const property = [
    { code: 'parent', valueCoding: 'A' },
    { code: 'parent', valueCoding: 'B' },
    { code: 'COMPONENT', valueCoding: 'Glucose' }
  ]
  const out = compactProperty(property)
  // Identity-preserving fallback when collision detected — no data loss.
  assert.equal(out, property)
})

test('compactProperty: entry without a code field triggers safe fallback', () => {
  const property = [
    { code: 'COMPONENT', valueCoding: 'Glucose' },
    { valueCoding: 'orphan' }
  ]
  const out = compactProperty(property)
  assert.equal(out, property)
})

test('compactProperty: prefers .valueCoding, falls back to .value, then null', () => {
  const property = [
    { code: 'A', valueCoding: 'coded' },
    { code: 'B', value: 'plain' },
    { code: 'C' }
  ]
  assert.deepEqual(compactProperty(property),
    { A: 'coded', B: 'plain', C: null })
})

// ============================================================================
// PR3-D3-lite (L-3) — stripConstantClassAndDatatype: drop fields when constant
// across the set, keep them when heterogeneous.
// ============================================================================

test('stripConstantClassAndDatatype: drops both fields when constant across LOINC set', () => {
  const entries = [
    { concept_key: 'a', concept_class: 'LOINC', datatype: 'Nom' },
    { concept_key: 'b', concept_class: 'LOINC', datatype: 'Nom' },
    { concept_key: 'c', concept_class: 'LOINC', datatype: 'Nom' }
  ]
  stripConstantClassAndDatatype(entries)
  for (const e of entries) {
    assert.equal('concept_class' in e, false)
    assert.equal('datatype' in e, false)
  }
})

test('stripConstantClassAndDatatype: keeps concept_class when heterogeneous, drops datatype when constant', () => {
  const entries = [
    { concept_key: 'a', concept_class: 'LP', datatype: 'Qn' },
    { concept_key: 'b', concept_class: 'LOINC', datatype: 'Qn' }
  ]
  stripConstantClassAndDatatype(entries)
  assert.equal(entries[0].concept_class, 'LP')
  assert.equal(entries[1].concept_class, 'LOINC')
  assert.equal('datatype' in entries[0], false)
  assert.equal('datatype' in entries[1], false)
})

test('stripConstantClassAndDatatype: no-op on a single-entry set (nothing to compare)', () => {
  const entries = [{ concept_key: 'a', concept_class: 'LOINC', datatype: 'Nom' }]
  stripConstantClassAndDatatype(entries)
  assert.equal(entries[0].concept_class, 'LOINC')
  assert.equal(entries[0].datatype, 'Nom')
})

test('stripConstantClassAndDatatype: undefined values everywhere — treated as constant, dropped', () => {
  const entries = [
    { concept_key: 'a' },
    { concept_key: 'b' }
  ]
  stripConstantClassAndDatatype(entries)
  // Loop's `first !== undefined` guard means undefined-everywhere is NOT stripped
  // (since there's nothing to strip). Verified: no fields added or changed.
  assert.deepEqual(entries, [{ concept_key: 'a' }, { concept_key: 'b' }])
})

test('stripConstantClassAndDatatype: returns the same array reference (in-place)', () => {
  const entries = [
    { concept_class: 'LOINC' },
    { concept_class: 'LOINC' }
  ]
  const out = stripConstantClassAndDatatype(entries)
  assert.equal(out, entries)
})

// ============================================================================
// PR3-H — locale helpers (primarySubtag, uniqByPrimarySubtag).
// ============================================================================

test('primarySubtag: extracts language subtag, lowercased', () => {
  assert.equal(primarySubtag('en'), 'en')
  assert.equal(primarySubtag('en-US'), 'en')
  assert.equal(primarySubtag('EN-US'), 'en')
  assert.equal(primarySubtag('pt-BR'), 'pt')
  assert.equal(primarySubtag('zh-Hant-TW'), 'zh')
})

test('primarySubtag: empty / null / undefined / non-string → empty string', () => {
  assert.equal(primarySubtag(''), '')
  assert.equal(primarySubtag(null), '')
  assert.equal(primarySubtag(undefined), '')
  assert.equal(primarySubtag(42), '')
})

test('uniqByPrimarySubtag: dedupes on primary subtag preserving first-seen order', () => {
  assert.deepEqual(uniqByPrimarySubtag(['en', 'en-US', 'EN', 'pt-BR', 'pt', 'fr']),
    ['en', 'pt', 'fr'])
})

test('uniqByPrimarySubtag: ignores empty / nullish entries', () => {
  assert.deepEqual(uniqByPrimarySubtag(['en', '', null, undefined, 'pt']),
    ['en', 'pt'])
})

test('uniqByPrimarySubtag: non-array input → []', () => {
  assert.deepEqual(uniqByPrimarySubtag(null), [])
  assert.deepEqual(uniqByPrimarySubtag(undefined), [])
  assert.deepEqual(uniqByPrimarySubtag('en'), [])
})

// ============================================================================
// PR3-H — filterAndTrimNames: locale filter + per-entry structural trim.
// ============================================================================

const multiLocaleNames = [
  { name: 'Glucose [Mass/volume] in Serum or Plasma', locale: 'en', name_type: 'FULLY_SPECIFIED', locale_preferred: true, external_id: 'LP21407-6' },
  { name: 'Glucose mass per vol', locale: 'en', name_type: 'SHORT', locale_preferred: false, external_id: 'LP21408-1' },
  { name: 'Glucosa', locale: 'es-MX', name_type: 'FULLY_SPECIFIED', locale_preferred: true, external_id: 'LP-ES-1' },
  { name: 'Glicose', locale: 'pt-BR', name_type: 'FULLY_SPECIFIED', locale_preferred: true, external_id: 'LP-PT-1' },
  { name: 'Glucose-FR', locale: 'fr-CA', name_type: 'SYNONYM', locale_preferred: false, external_id: 'LP-FR-1' },
  { name: '葡萄糖', locale: 'zh', name_type: 'FULLY_SPECIFIED', locale_preferred: true, external_id: 'LP-ZH-1' }
]

test('filterAndTrimNames: empty effectiveLocales → identity locale-wise, but trim still applied (drops external_id, drops locale_preferred:false)', () => {
  const out = filterAndTrimNames(multiLocaleNames, [])
  assert.equal(out.length, multiLocaleNames.length)
  for (const n of out) {
    assert.equal('external_id' in n, false)
    assert.ok('name' in n)
    assert.ok('locale' in n)
    assert.ok('name_type' in n) // preserved — semantically meaningful
  }
  // locale_preferred only when true
  assert.equal(out[0].locale_preferred, true)
  assert.equal('locale_preferred' in out[1], false)
})

test('filterAndTrimNames: effectiveLocales=["en"] → only en/en-* survive, trimmed', () => {
  const out = filterAndTrimNames(multiLocaleNames, ['en'])
  assert.equal(out.length, 2)
  for (const n of out) {
    assert.equal(primarySubtag(n.locale), 'en')
    assert.equal('external_id' in n, false)
  }
})

test('filterAndTrimNames: primary-subtag match — "en" matches en-US/en-GB/en-AU', () => {
  const names = [
    { name: 'A', locale: 'en' },
    { name: 'B', locale: 'en-US' },
    { name: 'C', locale: 'en-GB' },
    { name: 'D', locale: 'en-AU' },
    { name: 'E', locale: 'fr' }
  ]
  const out = filterAndTrimNames(names, ['en'])
  assert.deepEqual(out.map(n => n.name), ['A', 'B', 'C', 'D'])
})

test('filterAndTrimNames: a regional input like "pt-BR" matches all pt-* names (filter is reduced to primary subtag)', () => {
  // Real-world use case: user picks pt-BR as input locale, expects the
  // AI Assistant to receive all Portuguese names (pt, pt-PT, pt-AO),
  // not just pt-BR. The effective filter set is normalized to {pt}.
  const names = [
    { name: 'Glicose pt', locale: 'pt' },
    { name: 'Glicose pt-BR', locale: 'pt-BR' },
    { name: 'Glicose pt-PT', locale: 'pt-PT' },
    { name: 'Glicose pt-AO', locale: 'pt-AO' },
    { name: 'Glucose en', locale: 'en' },
    { name: 'Glucosa es', locale: 'es-MX' }
  ]
  const out = filterAndTrimNames(names, ['pt-BR'])
  assert.deepEqual(out.map(n => n.name), [
    'Glicose pt', 'Glicose pt-BR', 'Glicose pt-PT', 'Glicose pt-AO'
  ])
})

test('filterAndTrimNames: case-insensitive matching', () => {
  const names = [
    { name: 'A', locale: 'EN' },
    { name: 'B', locale: 'En-Us' },
    { name: 'C', locale: 'FR' }
  ]
  const out = filterAndTrimNames(names, ['en'])
  assert.deepEqual(out.map(n => n.name), ['A', 'B'])
})

test('filterAndTrimNames: union via multi-locale effective set', () => {
  const out = filterAndTrimNames(multiLocaleNames, ['en', 'pt'])
  assert.deepEqual(out.map(n => primarySubtag(n.locale)).sort(), ['en', 'en', 'pt'])
})

test('filterAndTrimNames: entries with no locale pass through even when filter active (defensive)', () => {
  const names = [
    { name: 'No-locale name', name_type: 'FULLY_SPECIFIED' },
    { name: 'En name', locale: 'en' },
    { name: 'Pt name', locale: 'pt-BR' }
  ]
  const out = filterAndTrimNames(names, ['en'])
  assert.equal(out.length, 2)
  assert.ok(out.find(n => n.name === 'No-locale name'))
  assert.ok(out.find(n => n.name === 'En name'))
})

test('filterAndTrimNames: filter that excludes all entries → empty array (not undefined)', () => {
  const out = filterAndTrimNames(multiLocaleNames, ['ja'])
  assert.deepEqual(out, [])
})

test('filterAndTrimNames: non-array input → identity', () => {
  assert.equal(filterAndTrimNames(undefined, ['en']), undefined)
  assert.equal(filterAndTrimNames(null, ['en']), null)
})

test('filterAndTrimNames: skips null/undefined entries inside the array', () => {
  const names = [
    { name: 'A', locale: 'en' },
    null,
    undefined,
    { name: 'B', locale: 'en' }
  ]
  const out = filterAndTrimNames(names, ['en'])
  assert.deepEqual(out.map(n => n.name), ['A', 'B'])
})

test('filterAndTrimNames: trim preserves locale_preferred only when true', () => {
  const names = [
    { name: 'A', locale: 'en', locale_preferred: true },
    { name: 'B', locale: 'en', locale_preferred: false },
    { name: 'C', locale: 'en' },
    { name: 'D', locale: 'en', locale_preferred: 'true' } // truthy-string is NOT true
  ]
  const out = filterAndTrimNames(names, ['en'])
  assert.equal(out[0].locale_preferred, true)
  assert.equal('locale_preferred' in out[1], false)
  assert.equal('locale_preferred' in out[2], false)
  assert.equal('locale_preferred' in out[3], false)
})

// ============================================================================
// filterAndTrimNames: duplicates dropped and a per-candidate cap
// (OpenConceptLab/ocl_issues#3088).
// ============================================================================

// Shaped like ICD-11 NE61 as an AutoMatch run sent it: one name repeated 814
// times, same locale and name type.
const NE61_NAME = 'Harmful effects of or exposure to noxious substances, chiefly nonmedicinal as to source, not elsewhere classified'
const ne61Names = Array.from({ length: 814 }, () => ({
  name: NE61_NAME, locale: 'en', name_type: 'Fully Specified', locale_preferred: true
}))

test('filterAndTrimNames: a name repeated 814 times is sent once', () => {
  const out = filterAndTrimNames(ne61Names, ['en'])
  assert.deepEqual(out, [{ name: NE61_NAME, locale: 'en', name_type: 'Fully Specified', locale_preferred: true }])
})

test('filterAndTrimNames: duplicates are matched on name, locale and name type together', () => {
  const names = [
    { name: 'Fever', locale: 'en', name_type: 'FULLY_SPECIFIED', external_id: 'a' },
    { name: 'Fever', locale: 'en', name_type: 'FULLY_SPECIFIED', external_id: 'b' }, // same three: dropped
    { name: 'Fever', locale: 'en-GB', name_type: 'FULLY_SPECIFIED' },                // other locale: kept
    { name: 'Fever', locale: 'en', name_type: 'SHORT' },                             // other name type: kept
    { name: 'Fever', locale: 'en' },                                                 // no name type: kept
    { name: 'Fever', locale: 'en' },                                                 // dropped
    { name: 'fever', locale: 'en', name_type: 'SHORT' }                              // other spelling: kept
  ]
  const out = filterAndTrimNames(names, [])
  assert.deepEqual(out, [
    { name: 'Fever', locale: 'en', name_type: 'FULLY_SPECIFIED' },
    { name: 'Fever', locale: 'en-GB', name_type: 'FULLY_SPECIFIED' },
    { name: 'Fever', locale: 'en', name_type: 'SHORT' },
    { name: 'Fever', locale: 'en' },
    { name: 'fever', locale: 'en', name_type: 'SHORT' }
  ])
})

test('filterAndTrimNames: the kept copy of a duplicate stays where it first appeared and keeps a later copy\'s locale_preferred', () => {
  const names = [
    { name: 'A', locale: 'en', name_type: 'SHORT' },
    { name: 'B', locale: 'en', name_type: 'SHORT' },
    { name: 'A', locale: 'en', name_type: 'SHORT', locale_preferred: true }
  ]
  const out = filterAndTrimNames(names, ['en'])
  assert.deepEqual(out, [
    { name: 'A', locale: 'en', name_type: 'SHORT', locale_preferred: true },
    { name: 'B', locale: 'en', name_type: 'SHORT' }
  ])
  // The caller's entries are left as they were.
  assert.equal('locale_preferred' in names[0], false)
})

test('filterAndTrimNames: a list within the cap and without duplicates comes back whole, in its own order', () => {
  const names = Array.from({ length: MAX_NAMES_PER_CANDIDATE }, (_, i) => ({ name: `Name ${i}`, locale: 'en', name_type: i === 7 ? 'FULLY_SPECIFIED' : 'SYNONYM' }))
  const out = filterAndTrimNames(names, ['en'])
  assert.deepEqual(out.map(n => n.name), names.map(n => n.name))
})

test('filterAndTrimNames: past the cap, the preferred and fully specified names are kept first, and the order is the source\'s', () => {
  const synonyms = Array.from({ length: MAX_NAMES_PER_CANDIDATE + 30 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' }))
  const names = [
    ...synonyms,
    { name: 'Acetaminophen', locale: 'en', name_type: 'FULLY_SPECIFIED' },
    { name: 'Paracetamol', locale: 'en', locale_preferred: true },
    { name: 'Acétaminophène', locale: 'fr', name_type: 'Fully Specified' }
  ]
  const out = filterAndTrimNames(names, [])
  assert.equal(out.length, MAX_NAMES_PER_CANDIDATE)
  assert.deepEqual(out.slice(-3).map(n => n.name), ['Acetaminophen', 'Paracetamol', 'Acétaminophène'])
  assert.deepEqual(out.slice(0, -3).map(n => n.name), synonyms.slice(0, MAX_NAMES_PER_CANDIDATE - 3).map(n => n.name))
})

test('filterAndTrimNames: past the cap, names in the requested locales are kept ahead of names with no usable locale', () => {
  const noLocale = Array.from({ length: 10 }, (_, i) => ({ name: `Untagged ${i}` }))
  const english = Array.from({ length: MAX_NAMES_PER_CANDIDATE }, (_, i) => ({ name: `English ${i}`, locale: 'en-US' }))
  const out = filterAndTrimNames([...noLocale, { name: 'Bad tag', locale: '-US' }, ...english, { name: 'Français', locale: 'fr' }], ['en'])
  assert.equal(out.length, MAX_NAMES_PER_CANDIDATE)
  assert.deepEqual(out.map(n => n.name), english.map(n => n.name))
})

test('filterAndTrimNames: the cap counts names after duplicates are dropped', () => {
  const distinct = Array.from({ length: 10 }, (_, i) => ({ name: `Name ${i}`, locale: 'en' }))
  const out = filterAndTrimNames([...ne61Names, ...distinct], ['en'])
  assert.equal(out.length, 11)
  assert.equal(out[0].name, NE61_NAME)
})

test('buildRecommendableConceptEntry: an NE61-shaped candidate is sent with one name', () => {
  const entry = buildRecommendableConceptEntry({
    def: { reference: { code: 'NE61' }, display_name: NE61_NAME, names: ne61Names },
    key: 'icd11|NE61', evidence: [], effectiveLocales: ['en']
  })
  assert.equal(entry.names.length, 1)
  // The 814 names alone made the entry over 100 KB of JSON.
  assert.ok(JSON.stringify(ne61Names).length > 100000)
  assert.ok(JSON.stringify(entry).length < 1000)
})

// ============================================================================
// buildRerankRow: each candidate's names, deduped and capped, on the $rerank
// path too (OpenConceptLab/ocl_issues#3106).
// ============================================================================

// The texts oclapi2's reranker scores a row as: its display name, and each
// plain string or name not retired, trimmed, matched case-insensitively. Two
// rows with the same texts get the same rerank score.
const rerankedTexts = ({ display_name, names }) => {
  const out = new Set()
  for (const n of [display_name, ...(names || [])]) {
    const name = typeof n === 'string' ? n : (n?.retired ? null : n?.name)
    if (typeof name !== 'string' || !name.trim()) continue
    out.add(name.trim().toLowerCase())
  }
  return [...out].sort()
}

// What a row's names look like on the wire.
const sent = (names) => JSON.parse(JSON.stringify(names))

test('buildRerankRow: an NE61-shaped candidate is sent with its display name and no copies of it', () => {
  const def = { reference: { code: 'NE61' }, display_name: NE61_NAME, names: ne61Names }
  const row = buildRerankRow(def, 'icd11|NE61')
  assert.deepEqual(row.names, [])
  assert.deepEqual(rerankedTexts(row), rerankedTexts(def))
  assert.ok(JSON.stringify(row).length < 1000)
})

test('buildRerankRow: a list within the cap keeps every name but the display name\'s copy, in every locale, in its own order', () => {
  const names = [
    { name: 'Fever', locale: 'en', name_type: 'FULLY_SPECIFIED', locale_preferred: true, external_id: 'a', uuid: '1' },
    { name: 'Fièvre', locale: 'fr', name_type: 'FULLY_SPECIFIED', locale_preferred: true, uuid: '2' },
    { name: 'Pyrexia', locale: 'en', name_type: 'SYNONYM', locale_preferred: false, uuid: '3' },
    { name: 'Febre', locale: 'pt-BR', uuid: '4' },
    { name: 'Untagged', uuid: '5' }
  ]
  const def = { reference: { code: '140238' }, display_name: 'Fever', names }
  const row = buildRerankRow(def, 'ciel|140238')
  assert.deepEqual(row.names.map(n => n.name), names.slice(1).map(n => n.name))
  assert.deepEqual(rerankedTexts(row), rerankedTexts(def))
})

test('buildRerankRow: duplicates and retired names leave the texts the reranker scores as they were', () => {
  const names = [
    { name: 'Old name', locale: 'en', retired: true },
    { name: 'Malaria', locale: 'en', name_type: 'FULLY_SPECIFIED', retired: true },
    { name: 'Malaria', locale: 'en', name_type: 'FULLY_SPECIFIED' },
    { name: 'Malaria', locale: 'en', name_type: 'FULLY_SPECIFIED' },
    { name: 'Paludisme', locale: 'fr', retired: false },
    null
  ]
  const def = { reference: { code: '116128' }, names }
  const row = buildRerankRow(def, 'ciel|116128')
  assert.deepEqual(row.names, [
    { name: 'Malaria', locale: 'en', name_type: 'FULLY_SPECIFIED' },
    { name: 'Paludisme', locale: 'fr' }
  ])
  assert.deepEqual(rerankedTexts(row), rerankedTexts(def))
})

test('buildRerankRow: past the cap, a candidate sends MAX_NAMES_PER_CANDIDATE names, its preferred and fully specified ones kept', () => {
  const synonyms = Array.from({ length: MAX_NAMES_PER_CANDIDATE + 30 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' }))
  const names = [...synonyms, ...synonyms, { name: 'Acetaminophen', locale: 'en', name_type: 'FULLY_SPECIFIED' }]
  const row = buildRerankRow({ reference: { code: '70116' }, names }, 'ciel|70116')
  assert.equal(row.names.length, MAX_NAMES_PER_CANDIDATE)
  assert.equal(row.names.at(-1).name, 'Acetaminophen')
})

test('buildRerankRow: names given as plain strings are sent as names', () => {
  const row = buildRerankRow({ reference: { code: '70116' }, display_name: 'Acetaminophen', names: ['Paracetamol'] }, 'custom|70116')
  assert.deepEqual(sent(row.names), [{ name: 'Paracetamol' }])
})

test('buildRerankRow: a blank name takes no slot under the cap', () => {
  const valid = [
    ...Array.from({ length: MAX_NAMES_PER_CANDIDATE - 1 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' })),
    { name: 'Paracetamol', locale: 'en' }
  ]
  for (const blank of ['', '  ', { name: '' }, { name: ' \t ', locale: 'en' }, { name: null }, {}]) {
    const row = buildRerankRow({ reference: { code: '70116' }, display_name: 'Acetaminophen', names: [blank, ...valid] }, 'ciel|70116')
    assert.deepEqual(row.names.map(n => n.name), valid.map(n => n.name), JSON.stringify(blank))
  }
})

test('buildRerankRow: a text in two locales counts once, so 50 distinct texts are all sent', () => {
  const names = [
    { name: 'Fever', locale: 'en' },
    { name: 'Fever', locale: 'fr' },
    ...Array.from({ length: MAX_NAMES_PER_CANDIDATE - 2 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' })),
    { name: 'Paracetamol', locale: 'en' }
  ]
  const def = { reference: { code: '70116' }, display_name: 'Acetaminophen', names }
  const row = buildRerankRow(def, 'ciel|70116')
  assert.equal(row.names.length, MAX_NAMES_PER_CANDIDATE)
  assert.deepEqual(row.names[0], { name: 'Fever', locale: 'en' })
  assert.equal(row.names.at(-1).name, 'Paracetamol')
  assert.deepEqual(rerankedTexts(row), rerankedTexts(def))
})

test('buildRerankRow: a name repeating the display name takes no slot, so 50 other texts are all sent', () => {
  const names = [
    { name: 'Acetaminophen', locale: 'en', name_type: 'FULLY_SPECIFIED', locale_preferred: true },
    ...Array.from({ length: MAX_NAMES_PER_CANDIDATE - 1 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' })),
    { name: 'Paracetamol', locale: 'en' }
  ]
  const def = { reference: { code: '70116' }, display_name: 'Acetaminophen', names }
  const row = buildRerankRow(def, 'ciel|70116')
  assert.deepEqual(row.names.map(n => n.name), names.slice(1).map(n => n.name))
  assert.deepEqual(rerankedTexts(row), rerankedTexts(def))
  // The display name is matched as the server matches it: trimmed, any case.
  const spaced = buildRerankRow({ ...def, display_name: ' ACETAMINOPHEN\u0085' }, 'ciel|70116')
  assert.equal(spaced.names.at(-1).name, 'Paracetamol')
})

test('buildRerankRow: within the cap, a spelling repeated with other spacing is sent once, where it first appears, and spellings differing in case are all sent', () => {
  const names = ['fever ', { name: 'Pyrexia', locale: 'en' }, { name: 'FEVER', locale: 'en' }, ' Fever', 'fever']
  const row = buildRerankRow({ reference: { code: '140238' }, display_name: 'Raised temperature', names }, 'ciel|140238')
  assert.deepEqual(sent(row.names), [{ name: 'fever ' }, { name: 'Pyrexia', locale: 'en' }, { name: 'FEVER', locale: 'en' }, { name: ' Fever' }])
})

test('buildRerankRow: within the cap, a name differing from the display name in case alone is sent', () => {
  // Unicode 16 lowercases U+A7CB to U+0264; the server's Python 3.12 (Unicode 15) doesn't, so it scores both.
  const row = buildRerankRow({ reference: { code: 'X' }, display_name: '\uA7CB syndrome', names: ['\u0264 syndrome'] }, 'k')
  assert.deepEqual(sent(row.names), [{ name: '\u0264 syndrome' }])
  assert.deepEqual(sent(buildRerankRow({ reference: { code: 'X' }, display_name: 'Fever', names: ['FEVER'] }, 'k').names), [{ name: 'FEVER' }])
})

test('buildRerankRow: past the cap, spellings differing in case alone count once, so 50 distinct texts are all sent', () => {
  const names = [
    { name: 'Fever', locale: 'en' },
    { name: 'FEVER', locale: 'fr' },
    ...Array.from({ length: MAX_NAMES_PER_CANDIDATE - 2 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' })),
    { name: 'Paracetamol', locale: 'en' }
  ]
  const def = { reference: { code: '70116' }, display_name: 'Acetaminophen', names }
  const row = buildRerankRow(def, 'ciel|70116')
  assert.deepEqual(row.names.map(n => n.name), names.filter(n => n.name !== 'FEVER').map(n => n.name))
  assert.deepEqual(rerankedTexts(row), rerankedTexts(def))
})

test('buildRerankRow: past the cap, a text whose later copy is preferred is kept, as first spelled', () => {
  const names = [
    ...Array.from({ length: MAX_NAMES_PER_CANDIDATE + 10 }, (_, i) => ({ name: `Brand ${i}`, locale: 'en' })),
    { name: 'Paracetamol', locale: 'en' },
    { name: 'PARACETAMOL', locale: 'fr', locale_preferred: true }
  ]
  const row = buildRerankRow({ reference: { code: '70116' }, display_name: 'Acetaminophen', names }, 'ciel|70116')
  assert.equal(row.names.length, MAX_NAMES_PER_CANDIDATE)
  assert.deepEqual(row.names.at(-1), { name: 'Paracetamol', locale: 'fr', locale_preferred: true })
})

test('buildRerankRow: names are trimmed as the server trims them, by Python\'s whitespace', () => {
  // U+FEFF isn't whitespace to Python, so the server scores both spellings.
  const variants = ['Paracetamol1', 'Paracetamol2', 'Paracetamol3', 'Paracetamol4', 'Paracetamol5', '\uFEFFParacetamol', 'Paracetamol']
  assert.deepEqual(sent(buildRerankRow({ reference: { code: '70116' }, names: variants }, 'k').names).map(n => n.name), variants)
  // U+001C-U+001F and U+0085 are whitespace to Python, not to JavaScript's trim().
  const names = ['\u001c\u0085', { name: '\u001f' }, 'Fever', '\u0085Fever\u001c']
  assert.deepEqual(sent(buildRerankRow({ reference: { code: '140238' }, names }, 'k').names), [{ name: 'Fever' }])
})

test('buildRerankRow: a name with a long run of inner spaces is trimmed in linear time', () => {
  const name = `Para${' '.repeat(200000)}cetamol`
  const started = Date.now()
  const row = buildRerankRow({ reference: { code: '70116' }, names: [name, ` ${name} `] }, 'k')
  assert.ok(Date.now() - started < 1000)
  assert.deepEqual(row.names.map(n => n.name), [name])
})

test('conceptDefHasUsableName: a display name or a name, given as an object or a non-blank string', () => {
  assert.equal(conceptDefHasUsableName({ display_name: 'Fever' }), true)
  assert.equal(conceptDefHasUsableName({ display_name: '  ', names: [{ name: 'Fever', locale: 'en' }] }), true)
  assert.equal(conceptDefHasUsableName({ names: ['Paracetamol'] }), true)
  assert.equal(conceptDefHasUsableName({ display_name: '', names: ['  ', '\u0085', null, {}] }), false)
  assert.equal(conceptDefHasUsableName({ lookup_status: 'pending' }), false)
  assert.equal(conceptDefHasUsableName(undefined), false)
})

test('buildRerankRow: carries the concept_key passthrough and the fields $rerank reads; names that are not a list pass through', () => {
  const def = {
    reference: { code: 'NE61' }, ocl_url: '/orgs/WHO/sources/ICD-11/concepts/NE61/', display_name: 'Harmful effects',
    descriptions: [{ description: 'Kept as is', locale: 'en', external_id: 'x' }], source: 'ICD-11', owner: 'WHO'
  }
  assert.deepEqual(buildRerankRow(def, 'icd11|NE61'), {
    concept_key: 'icd11|NE61',
    id: 'NE61',
    url: '/orgs/WHO/sources/ICD-11/concepts/NE61/',
    display_name: 'Harmful effects',
    names: undefined,
    descriptions: def.descriptions,
    source: 'ICD-11',
    owner: 'WHO'
  })
  assert.equal(buildRerankRow({ ...def, id: 'own-id' }, 'icd11|NE61').id, 'own-id')
})

// ============================================================================
// PR3-H — filterAndTrimDescriptions: same shape, keeps `type`.
// ============================================================================

const multiLocaleDescriptions = [
  { description: 'Definition in en', locale: 'en', type: 'Definition', external_id: 'D1' },
  { description: 'Usage in en', locale: 'en-US', type: 'Usage', external_id: 'D2' },
  { description: 'Definição em pt', locale: 'pt-BR', type: 'Definition', external_id: 'D3' },
  { description: 'Definition zh', locale: 'zh', type: 'Definition', external_id: 'D4' }
]

test('filterAndTrimDescriptions: drops external_id, keeps type', () => {
  const out = filterAndTrimDescriptions(multiLocaleDescriptions, ['en'])
  assert.equal(out.length, 2)
  for (const d of out) {
    assert.equal('external_id' in d, false)
    assert.equal(d.type !== undefined, true)
    assert.equal(primarySubtag(d.locale), 'en')
  }
})

test('filterAndTrimDescriptions: empty effective set → identity locale-wise with trim applied', () => {
  const out = filterAndTrimDescriptions(multiLocaleDescriptions, [])
  assert.equal(out.length, multiLocaleDescriptions.length)
  for (const d of out)
    assert.equal('external_id' in d, false)
})

test('filterAndTrimDescriptions: non-array input → identity', () => {
  assert.equal(filterAndTrimDescriptions(undefined, ['en']), undefined)
  assert.equal(filterAndTrimDescriptions(null, ['en']), null)
})

// ============================================================================
// PR3-H — buildRecommendableConceptEntry integration with effectiveLocales.
// ============================================================================

test('buildRecommendableConceptEntry: with effectiveLocales=["en"], a 13-locale LOINC concept ships only en/en-* names', () => {
  const fatLoincDef = {
    ...loincDef,
    names: multiLocaleNames,
    descriptions: multiLocaleDescriptions
  }
  const entry = buildRecommendableConceptEntry({
    def: fatLoincDef,
    key: fatLoincDef.key,
    evidence: stdEvidence,
    rowState: undefined,
    summaryPropertyCodes: undefined,
    effectiveLocales: ['en']
  })

  // names locales — only en/en-*
  assert.ok(Array.isArray(entry.names))
  for (const n of entry.names)
    assert.equal(primarySubtag(n.locale), 'en')

  // external_id stripped on every name
  for (const n of entry.names)
    assert.equal('external_id' in n, false)

  // name_type preserved (semantic signal)
  assert.ok(entry.names.some(n => n.name_type === 'FULLY_SPECIFIED'))

  // descriptions same treatment, type preserved
  assert.ok(Array.isArray(entry.descriptions))
  for (const d of entry.descriptions) {
    assert.equal(primarySubtag(d.locale), 'en')
    assert.equal('external_id' in d, false)
    assert.ok(d.type)
  }
})

test('buildRecommendableConceptEntry: no effectiveLocales → keeps every locale but still trims external_id (zero-regression path)', () => {
  const fatLoincDef = {
    ...loincDef,
    names: multiLocaleNames,
    descriptions: multiLocaleDescriptions
  }
  const entry = buildRecommendableConceptEntry({
    def: fatLoincDef,
    key: fatLoincDef.key,
    evidence: stdEvidence,
    rowState: undefined,
    summaryPropertyCodes: undefined
    // effectiveLocales omitted — backwards-compatible path
  })

  assert.equal(entry.names.length, multiLocaleNames.length)
  assert.equal(entry.descriptions.length, multiLocaleDescriptions.length)
  for (const n of entry.names)
    assert.equal('external_id' in n, false)
  for (const d of entry.descriptions)
    assert.equal('external_id' in d, false)
})

test('buildRecommendableConceptEntry: filter that excludes all descriptions omits the field entirely (L-8 preserved)', () => {
  const fatLoincDef = {
    ...loincDef,
    names: multiLocaleNames,
    descriptions: multiLocaleDescriptions
  }
  const entry = buildRecommendableConceptEntry({
    def: fatLoincDef,
    key: fatLoincDef.key,
    evidence: stdEvidence,
    rowState: undefined,
    summaryPropertyCodes: undefined,
    effectiveLocales: ['ja']
  })
  assert.equal('descriptions' in entry, false)
  assert.deepEqual(entry.names, [])
})

test('buildRecommendableConceptEntry: union effectiveLocales=["pt","en"] surfaces both pt and en names', () => {
  const fatLoincDef = {
    ...loincDef,
    names: multiLocaleNames,
    descriptions: multiLocaleDescriptions
  }
  const entry = buildRecommendableConceptEntry({
    def: fatLoincDef,
    key: fatLoincDef.key,
    evidence: stdEvidence,
    rowState: undefined,
    summaryPropertyCodes: undefined,
    effectiveLocales: ['pt', 'en']
  })

  const langs = entry.names.map(n => primarySubtag(n.locale)).sort()
  assert.deepEqual(langs, ['en', 'en', 'pt'])
})

// ---------- buildLookupConceptUrl ----------
// URL builder used by MapProject.ensureLoaded to divert target-repo concept
// fetches to the configured custom lookup source. ocl_issues#2558.
// (The "should this divert?" predicate is conceptBelongsToTargetRepo in
// viewBuilders.js; this helper only builds the lookup-source URL.)

const LOOKUP_URL = '/orgs/OpenMRS-OCL-Squad/sources/ICD-11-WHO-Mapper/'

test('buildLookupConceptUrl: builds a lookup-source concept URL by code', () => {
  assert.equal(
    buildLookupConceptUrl(LOOKUP_URL, 'BD11.Z'),
    '/orgs/OpenMRS-OCL-Squad/sources/ICD-11-WHO-Mapper/concepts/BD11.Z/'
  )
})

test('buildLookupConceptUrl: double-encodes cluster (&) and compound (/) codes', () => {
  // Matches the $resolveReference (Branch 2) double-encode so both fetch paths
  // address the same concept (verified against successful run fetches).
  assert.equal(
    buildLookupConceptUrl(LOOKUP_URL, 'ND92.1&XA55T2'),
    '/orgs/OpenMRS-OCL-Squad/sources/ICD-11-WHO-Mapper/concepts/ND92.1%2526XA55T2/'
  )
  assert.equal(
    buildLookupConceptUrl(LOOKUP_URL, 'GB4Y/MF8Y'),
    '/orgs/OpenMRS-OCL-Squad/sources/ICD-11-WHO-Mapper/concepts/GB4Y%252FMF8Y/'
  )
})

test('buildLookupConceptUrl: appends a trailing slash to the base when missing', () => {
  assert.equal(
    buildLookupConceptUrl('/orgs/X/sources/Y', 'QC00.5'),
    '/orgs/X/sources/Y/concepts/QC00.5/'
  )
})

test('buildLookupConceptUrl: returns null on missing input', () => {
  assert.equal(buildLookupConceptUrl(undefined, 'BD11.Z'), null)
  assert.equal(buildLookupConceptUrl('', 'BD11.Z'), null)
  assert.equal(buildLookupConceptUrl(LOOKUP_URL, undefined), null)
  assert.equal(buildLookupConceptUrl(LOOKUP_URL, ''), null)
})

// ocl_online#283 review: a failed single-row $match stores an algorithm
// response with status 'failed'. It must not count as a result to reuse, or
// the row never retries and shows the algorithm as done.
const rowWith = (...responses) => ({ algorithm_responses: Object.fromEntries(responses.map((r, i) => [`ar${i}`, r])) })

test('hasSuccessfulAlgorithmResponse: a successful response counts, even with no candidates', () => {
  assert.equal(hasSuccessfulAlgorithmResponse(rowWith({ algorithm_id: 'ocl-semantic', status: 'success' }), 'ocl-semantic'), true)
  // saved before statuses were recorded
  assert.equal(hasSuccessfulAlgorithmResponse(rowWith({ algorithm_id: 'ocl-semantic' }), 'ocl-semantic'), true)
})

test('hasSuccessfulAlgorithmResponse: a failed response alone does not count', () => {
  assert.equal(hasSuccessfulAlgorithmResponse(rowWith({ algorithm_id: 'ocl-semantic', status: 'failed' }), 'ocl-semantic'), false)
  assert.equal(hasSuccessfulAlgorithmResponse(rowWith({ algorithm_id: 'ocl-semantic', status: 'failed' }, { algorithm_id: 'ocl-semantic', status: 'success' }), 'ocl-semantic'), true)
  assert.equal(hasSuccessfulAlgorithmResponse(rowWith({ algorithm_id: 'ocl-search', status: 'success' }), 'ocl-semantic'), false)
  assert.equal(hasSuccessfulAlgorithmResponse(undefined, 'ocl-semantic'), false)
})

test('getAlgorithmStagesFromResponses: done (1) when any response succeeded, failed (-2) when all failed', () => {
  assert.deepEqual(getAlgorithmStagesFromResponses(rowWith(
    { algorithm_id: 'ocl-semantic', status: 'success' },
    { algorithm_id: 'ocl-search', status: 'failed' },
    { algorithm_id: 'custom-1', status: 'failed' },
    { algorithm_id: 'custom-1' },
  )), { 'ocl-semantic': 1, 'ocl-search': -2, 'custom-1': 1 })
  assert.deepEqual(getAlgorithmStagesFromResponses({}), {})
})

// ---------------------------------------------------------------------------
// dropMissingBridgeTargets
// ---------------------------------------------------------------------------

test('dropMissingBridgeTargets drops bridge_child candidates for missing codes and their concept_rows', () => {
  const rowState = {
    algorithm_responses: {r1: {id: 'r1'}},
    candidates: {
      p: {id: 'p', type: 'bridge', concept_key: 'ciel|1'},
      a: {id: 'a', type: 'bridge_child', concept_key: 'loinc|missing'},
      b: {id: 'b', type: 'bridge_child', concept_key: 'loinc|present'}
    },
    concept_rows: {'ciel|1': {}, 'loinc|missing': {}, 'loinc|present': {}}
  }
  const result = dropMissingBridgeTargets(rowState, new Set(['loinc|missing']))
  assert.deepEqual(Object.keys(result.candidates), ['p', 'b'])
  assert.deepEqual(Object.keys(result.concept_rows), ['ciel|1', 'loinc|present'])
  assert.equal(result.algorithm_responses, rowState.algorithm_responses)
})

test('dropMissingBridgeTargets keeps a missing key another algorithm also proposed', () => {
  const rowState = {
    candidates: {
      a: {id: 'a', type: 'bridge_child', concept_key: 'loinc|x'},
      s: {id: 's', type: 'standard', concept_key: 'loinc|x'}
    },
    concept_rows: {'loinc|x': {}}
  }
  const result = dropMissingBridgeTargets(rowState, new Set(['loinc|x']))
  assert.deepEqual(Object.keys(result.candidates), ['s'])
  assert.deepEqual(Object.keys(result.concept_rows), ['loinc|x'])
})

test('dropMissingBridgeTargets returns the same row when nothing is missing', () => {
  const rowState = {candidates: {a: {id: 'a', type: 'bridge_child', concept_key: 'loinc|y'}}, concept_rows: {'loinc|y': {}}}
  assert.equal(dropMissingBridgeTargets(rowState, new Set(['loinc|z'])), rowState)
  assert.equal(dropMissingBridgeTargets(rowState, new Set()), rowState)
})
