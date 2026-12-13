import React from 'react'
import { useTranslation } from 'react-i18next'
import ListItemButton from '@mui/material/ListItemButton'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Tooltip from '@mui/material/Tooltip'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import map from 'lodash/map'

import Retired from '../common/Retired'
import Score from './Score'
import MapButton from './MapButton'
import ConceptSummaryProperties from '../concepts/ConceptSummaryProperties'
import { conceptBelongsToTargetRepo, conceptForMapping } from './viewBuilders.js'
import { localizedDisplayName, getMatchedName } from './conceptNames.js'

// Format a contributor descriptor for the convergence tooltip:
//   "via CIEL:1234 Activated partial thromboplastin time — SAME-AS"
const formatBridgeContributor = (entry) => {
  const def = entry?.bridgeConceptDefinition
  if(!def) return ''
  const code = def.id || def.reference?.code || ''
  const head = `via ${def.source || ''}:${code} ${def.display_name || ''}`.trim()
  return entry.map_type ? `${head} — ${entry.map_type}` : head
}

// Inline map-type chip — sized to fit the surrounding text line-height so
// it doesn't disrupt vertical flow when embedded mid-sentence (e.g.
// "CIEL:1234 ... [SAME-AS] LOINC:52767-1 ..."). Exported so the unified
// ConceptDetailsPanel's Bridge Concepts tab uses the same styling.
export const MAP_TYPE_CHIP_SX = {
  height: '18px',
  borderRadius: '4px',
  margin: '0 6px 0 0',
  verticalAlign: 'baseline',
  '.MuiChip-label': {
    padding: '0 6px',
    fontSize: '11px',
    fontWeight: 500,
    letterSpacing: '0.02em'
  }
}

// The name the match was made on, with its locale, as a line under the name
// a concept leads with (getMatchedName). Exported for the row panel's
// Target Code header (MappingDecisionResult), whose box has a fixed height:
// `noWrap` keeps it to one line there, with the whole of it on hover.
export const MatchedName = ({ matchedName, noWrap }) => {
  const { t } = useTranslation()
  if(!matchedName) return null
  const label = `${t('map_project.matched_name')}${matchedName.locale ? ` (${matchedName.locale})` : ''}:`
  return (
    <span
      className='col-xs-12 padding-0'
      style={{display: 'block', fontSize: '12px', ...(noWrap ? {whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'} : {})}}
      title={noWrap ? `${label} ${matchedName.text}` : undefined}
    >
      {label}&nbsp;
      <span className='searchable' dangerouslySetInnerHTML={{__html: matchedName.html}}/>
    </span>
  )
}

// Table view's name column, naming each concept as the cards do: in the
// project's input language, with the name it matched on below. It changes
// only how the column renders: rows, which Map and the concept panel read,
// keep the concept's display_name.
export const localizedNameColumn = (inputLocale, locales) => ({
  id: 'name',
  renderer: item => {
    const displayName = localizedDisplayName(item, inputLocale)
    const matchedName = getMatchedName({
      highlights: item.search_meta?.search_highlight,
      concept: item,
      displayName,
      filterLocales: locales
    })
    return (
      <span>
        {item.retired && <Retired style={{marginRight: '8px'}}/>} {displayName}
        <MatchedName matchedName={matchedName} />
      </span>
    )
  }
})


const Item = ({candidate, conceptDefinition, conceptRow, bridgeConceptDefinition, bridgeContributors, contributingAlgorithms, contributingAlgorithmIds, openConceptPanel, AIRecommendedCandidateId, AIAlternateCandidateIds, onMap, isSelectedForMap, noScore, repoVersion, isTargetLoading, inputLocale, matchedName, isAIRecommended, isAIAlternate, showAlgo, candidatesScore, algoScoreFirst, placeholderMap, bridgeChild}) => {
  const conceptToMap = conceptForMapping({candidate, conceptDefinition, conceptRow, bridgeConceptDefinition})
  const idLabel = conceptDefinition?.id || conceptDefinition?.reference?.code
  const sourceLabel = conceptDefinition?.source
  // Each concept leads with its name in the project's input language
  // (OpenConceptLab/ocl_issues#2909); the name that matched comes second.
  const displayName = localizedDisplayName(conceptDefinition, inputLocale)
  const mapTypeToApply = candidate?.map_type
  const bridgePrefixLabel = bridgeConceptDefinition
    ? `${bridgeConceptDefinition.source || ''}:${bridgeConceptDefinition.id || bridgeConceptDefinition.reference?.code} ${localizedDisplayName(bridgeConceptDefinition, inputLocale) || ''}`.trim()
    : ''
  // Score chip click opens the unified ConceptDetailsPanel with the Match
  // Details tab focused. openConceptPanel resolves the per-concept enrichment
  // (multi-algo contributingAlgorithms, bridge contributors, AI flags) via
  // the row's quality views; no rowView-shape coupling here.
  const onScoreClick = openConceptPanel
    ? () => openConceptPanel(conceptToMap, {
        initialTab: 'match',
        AIRecommendedCandidateId,
        AIAlternateCandidateIds,
      })
    : null
  const convergenceTooltip = (bridgeContributors || []).length
    ? bridgeContributors.map(formatBridgeContributor).filter(Boolean).join('\n')
    : ''
  const algoChips = (contributingAlgorithms || []).length
    ? contributingAlgorithms
    : ((contributingAlgorithmIds || []).length
      ? contributingAlgorithmIds.map(algorithm_id => ({ algorithm_id, rawScore: null }))
      : (candidate?.algorithm_id ? [{ algorithm_id: candidate.algorithm_id, rawScore: candidate?.score ?? null }] : []))
  const multiAlgoScoreText = !algoScoreFirst && algoChips.length > 1
    ? '(...)'
    : null
  return (
    <>
      <ListItemText
        primary={
          <span>
            <span>
              {
                bridgeChild ? (
                  // Two cases:
                  //   - Quality view (algoScoreFirst=false): render full cascade
                  //     inline so the user sees both ends (CIEL:1234 [SAME-AS]
                  //     LOINC:52767-1 ...). bridgePrefixLabel carries the
                  //     intermediary's source:id name.
                  //   - Algo view (algoScoreFirst=true): the parent bridge
                  //     intermediary is already rendered as the ConceptItem
                  //     above this nested child, so repeating its source:id
                  //     name on every child line is noise. Suppress the prefix.
                  <>
                    {!algoScoreFirst && bridgePrefixLabel && (
                      <span className='searchable'>{bridgePrefixLabel}</span>
                    )}
                    {candidate?.map_type && (
                      <Chip size='small' label={candidate.map_type} sx={MAP_TYPE_CHIP_SX} />
                    )}
                    <span className='searchable'>
                      {`${sourceLabel || ''}:${idLabel} ${displayName || ''}`.trim()}
                    </span>
                  </>
                ) : (
                  <>
                    <span className='searchable'>{`${sourceLabel || ''}:${idLabel}`}</span>
                    <span style={{marginLeft: '4px'}} className='searchable'>
                      {displayName}
                    </span>
                    {
                      // Legacy algo-view path: a target row with bridge
                      // metadata attached. Renders target → [maptype] → target
                      // (the duplication is preserved from the prior render —
                      // touched-up here only structurally).
                      bridgePrefixLabel &&
                        <span>
                          <span style={{margin: '0 5px'}}>&rarr;</span>
                          {candidate?.map_type ? `[${candidate.map_type}]` : ''}
                          <span style={{margin: '0 5px'}}>&rarr;</span>
                          <span className='searchable'>
                            {displayName
                              ? `${sourceLabel || ''}:${idLabel} ${displayName}`
                              : ''}
                          </span>
                        </span>
                    }
                  </>
                )
              }
            </span>
            {
              conceptDefinition?.retired &&
                <Retired size='small' style={{margin: '0 12px'}} />
            }
          </span>
        }
        secondary={
          <div className='col-xs-12 padding-0'>
            {!bridgeConceptDefinition && <MatchedName matchedName={matchedName} />}
            <div className='col-xs-12 padding-0'>
              <ConceptSummaryProperties concept={conceptDefinition} repoVersion={repoVersion} isTargetLoading={isTargetLoading} />
            </div>
            {
              showAlgo && algoChips.length ?
                <div className='col-xs-12 padding-0' style={{marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                  {
                    algoChips.map(({ algorithm_id: algoId }) => {
                      const showBridgeInfo = Boolean(convergenceTooltip) && algoId === 'ocl-ciel-bridge'
                      const chip = (
                        <Chip
                          key={algoId}
                          size='small'
                          label={algoId}
                          variant='outlined'
                          color='warning'
                          deleteIcon={showBridgeInfo ? <InfoOutlinedIcon sx={{fontSize: '14px', color: 'text.secondary !important', cursor: 'help'}} /> : undefined}
                          onDelete={showBridgeInfo ? () => {} : undefined}
                        />
                      )
                      if(!showBridgeInfo)
                        return chip
                      return (
                        <Tooltip key={algoId} title={<span style={{whiteSpace: 'pre-line'}}>{convergenceTooltip}</span>} placement='top'>
                          {chip}
                        </Tooltip>
                      )
                    })
                  }
              </div> : null
            }
          </div>
        }
        slotProps={{secondary: {component: 'div'}}}
        sx={{margin: '2px 0', '.MuiListItemText-primary': {fontSize: '14px'}, '.MuiListItemText-secondary': {fontSize: '12px'}}}
      />
      <span style={{display: 'flex', alignItems: 'flex-start'}}>
        {
          !noScore &&
            <Score
              size='small'
              candidate={candidate}
              conceptRow={conceptRow}
              onScoreClick={onScoreClick}
              isAIRecommended={isAIRecommended}
              isAIAlternate={isAIAlternate}
              candidatesScore={candidatesScore}
              algoScoreFirst={algoScoreFirst}
              secondaryScoreText={multiAlgoScoreText}
            />
        }
        {
          isSelectedForMap && conceptToMap &&
            <MapButton
              simple
              selected={mapTypeToApply}
              onClick={(event, applied, mapType) => onMap(event, conceptToMap, !applied, candidate?.map_type || mapType)}
              isMapped={isSelectedForMap(conceptToMap)}
              sx={{marginLeft: '8px'}}
            />
        }
        {
          !isSelectedForMap && placeholderMap &&
            <Button size='small' sx={{visibility: 'none', minWidth: '100px'}} />
        }
      </span>
    </>
  )
}


const ConceptItem = ({_id, notClickable, isSelectedToShow, firstChild, lastChild, sx, onCardClick, id,  ...rest}) => {
  const props = {
    selected: isSelectedToShow,
    sx: {
      padding: '4px',
      borderTop: firstChild ? undefined : '1px solid rgba(0, 0, 0, 0.1)',
      borderBottom: lastChild ? '1px solid rgba(0, 0, 0, 0.1)' : undefined,
      alignItems: 'flex-start',
      ...sx
    }
  }

  let item = <Item {...rest} />

  return notClickable ? (
    <ListItem {...props} id={_id}>{item}</ListItem>
  ) : (
    <ListItemButton {...props} onClick={onCardClick ? event => onCardClick(event, id) : undefined}>
      {item}
    </ListItemButton>
  )
}


// Wrap a legacy concept-shape object (id/display_name/url/search_meta) into
// a synthetic rowView so Concept renders identically whether it gets a
// unified-model tuple from Candidates or a mapSelected/searchedConcepts
// projection from the Target Code column / decision tables. The legacy
// callers don't have candidate/conceptRow context, so we synthesize
// minimal stand-ins from search_meta.
const legacyToRowView = (legacy) => {
  if(!legacy || typeof legacy !== 'object') return null
  const meta = legacy.search_meta || {}
  return {
    type: 'standard',
    candidate: {
      algorithm_id: meta.algorithm,
      score: meta.search_score,
      highlights: meta.search_highlight,
      map_type: meta.map_type
    },
    conceptDefinition: {
      reference: legacy.reference,
      ocl_url: legacy.url || legacy.ocl_url,
      id: legacy.id,
      display_name: legacy.display_name,
      source: legacy.source || legacy.repo?.short_code || legacy.repo?.id,
      owner: legacy.owner,
      names: legacy.names,
      descriptions: legacy.descriptions,
      concept_class: legacy.concept_class,
      datatype: legacy.datatype,
      retired: legacy.retired,
      properties: legacy.properties,
      // `property` (singular) is the schema-specific dict (LOINC's
      // COMPONENT/PROPERTY/TIME_ASPCT/...). ConceptSummaryProperties reads
      // this directly. The search endpoint returns it under verbose=true,
      // so forward it here or search rows render without their schema chips.
      property: legacy.property,
      extras: legacy.extras
    },
    conceptRow: {
      rerank_score: meta.search_normalized_score
    }
  }
}

// `concept` here is normally a row view object built by Candidates.jsx from
// rowMatchState + conceptCache:
//   {
//     type: 'standard' | 'bridge' | 'bridge_child',
//     candidate, conceptDefinition, conceptRow,
//     bridgeConceptDefinition?,   // when type='bridge_child'
//     bridgeChildren?             // when type='bridge' (algo view nested rendering)
//   }
// Legacy callers (Target Code column, decision tables, search results)
// pass a flat concept-shape object instead — legacyToRowView wraps those
// so a single render path covers both worlds while PR3 cleanup is pending.
//
// `inputLocale` is the project's input language: each concept leads with its
// name in it. `locales` is the project's name-locale filter, which hides a
// matched name in any other language.
const Concept = ({_id, firstChild, lastChild, concept, openConceptPanel, isShown, onCardClick, onMap, isSelectedForMap, noScore, repoVersion, isTargetLoading, isAIRecommended, sx, notClickable, inputLocale, locales, showAlgo, candidatesScore, algoScoreFirst, asTarget, AIRecommendedCandidateId, AIAlternateCandidateIds, targetCanonical, targetRelativeUrl}) => {
  const rowView = concept?.conceptDefinition ? concept : legacyToRowView(concept)
  if(!rowView?.conceptDefinition) return null
  const { type, candidate, conceptDefinition, conceptRow, bridgeConceptDefinition, bridgeChildren, bridgeContributors, contributingAlgorithmIds, contributingAlgorithms } = rowView
  // Map action is gated on canonical alignment with the project's target
  // repo. Bridge intermediaries (e.g. CIEL when target is ICD) aren't
  // mappable themselves — they're reference metadata about the cascade.
  // Pass isSelectedForMap=false to Item so it renders the placeholder
  // spacer instead of a MapButton.
  const isMappable = (!targetCanonical && !targetRelativeUrl)
    || conceptBelongsToTargetRepo(conceptDefinition, targetCanonical, targetRelativeUrl)
  const effectiveIsSelectedForMap = isMappable ? isSelectedForMap : false
  const idForUI = conceptDefinition.ocl_url || conceptDefinition.id || conceptDefinition.reference?.code
  const isSelectedToShow = isShown ? isShown(idForUI) : false
  const aiAlternateIds = Array.isArray(AIAlternateCandidateIds) ? AIAlternateCandidateIds : []

  const matchedName = getMatchedName({
    highlights: candidate?.highlights,
    concept: conceptDefinition,
    displayName: localizedDisplayName(conceptDefinition, inputLocale),
    filterLocales: locales
  })

  const baseProps = {
    id: idForUI,
    isTargetLoading: isTargetLoading,
    _id: _id,
    notClickable: notClickable,
    firstChild: firstChild,
    lastChild: lastChild,
    isSelectedToShow: isSelectedToShow,
    sx: sx,
    onCardClick: onCardClick,
    inputLocale: inputLocale
  }

  if(type === 'bridge') {
    const bridgeCode = conceptDefinition.reference?.code
    const isBridgeAIRecommended = AIRecommendedCandidateId && bridgeCode === AIRecommendedCandidateId
    const isBridgeAIAlternate = aiAlternateIds.includes(bridgeCode)
    // Click the bridge intermediary header → open the panel for THIS bridge
    // concept. openConceptPanel's buildPanelPayload detects it's a bridge
    // intermediary and surfaces a "Bridge Children" tab. Bypass the SearchResults
    // row-lookup since rowViews don't carry top-level url/version_url/id.
    const onIntermediaryCardClick = openConceptPanel
      ? (event) => {
          event.preventDefault()
          event.stopPropagation()
          openConceptPanel(rowView, {
            AIRecommendedCandidateId,
            AIAlternateCandidateIds,
          })
        }
      : undefined
    return (
      <>
        {
          algoScoreFirst &&
            <ConceptItem
              {...baseProps}
              onCardClick={onIntermediaryCardClick}
              candidate={candidate}
              conceptDefinition={conceptDefinition}
              conceptRow={conceptRow}
              repoVersion={repoVersion}
              matchedName={matchedName}
              openConceptPanel={openConceptPanel}
              AIRecommendedCandidateId={AIRecommendedCandidateId}
              AIAlternateCandidateIds={AIAlternateCandidateIds}
              // Bridge intermediary itself is NOT a target-repo concept and
              // can't be mapped — render a spacer instead of a MapButton.
              // Children below (cascade targets, which ARE in target_repo)
              // get the real Map action.
              isSelectedForMap={false}
              placeholderMap
              onMap={onMap}
              noScore={noScore}
              showAlgo={showAlgo}
              candidatesScore={candidatesScore}
              algoScoreFirst={algoScoreFirst}
              isAIRecommended={isBridgeAIRecommended}
              isAIAlternate={isBridgeAIAlternate}
            />
        }
        {
          asTarget ?
            <ConceptItem
              {...baseProps}
              candidate={candidate}
              conceptDefinition={conceptDefinition}
              conceptRow={conceptRow}
              repoVersion={repoVersion}
              isSelectedForMap={false}
              placeholderMap
              noScore
              showAlgo={false}
            /> :
          <div className='col-xs-12' style={{paddingRight: 0, paddingLeft: algoScoreFirst ? '12px' : 0}}>
            {
              map(bridgeChildren || [], (child, index) => {
                const childCode = child.conceptDefinition?.reference?.code
                const childAIRecommended = AIRecommendedCandidateId && childCode === AIRecommendedCandidateId
                const childAIAlternate = aiAlternateIds.includes(childCode)
                // Bridge children are nested inside the parent bridge row in
                // Algo view, so SearchResults' `rows` (top-level rowViews
                // only) doesn't contain them — its handleRowClick lookup
                // returns false and would close the panel. Bypass that lookup
                // by wiring a direct onCardClick that passes the child tuple
                // (with the bridge intermediary attached) straight to
                // openConceptPanel.
                const onChildCardClick = openConceptPanel
                  ? (event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      openConceptPanel({
                        ...child,
                        bridgeConceptDefinition: conceptDefinition,
                      }, {
                        AIRecommendedCandidateId,
                        AIAlternateCandidateIds,
                      })
                    }
                  : undefined
                return <ConceptItem
                  key={`${index}-${child.candidate?.id}`}
                  {...baseProps}
                  // baseProps inherits the outer card's firstChild flag, which
                  // suppresses borderTop on the first nested child — leaves a
                  // visual gap between the bridge intermediary and its first
                  // cascade target. Bridge children always have a row above
                  // them (the intermediary), so always render the divider.
                  firstChild={false}
                  onCardClick={onChildCardClick}
                  candidate={child.candidate}
                  conceptDefinition={child.conceptDefinition}
                  conceptRow={child.conceptRow}
                  bridgeConceptDefinition={conceptDefinition}
                  repoVersion={repoVersion}
                  openConceptPanel={openConceptPanel}
                  AIRecommendedCandidateId={AIRecommendedCandidateId}
                  AIAlternateCandidateIds={AIAlternateCandidateIds}
                  isSelectedForMap={isSelectedForMap}
                  onMap={onMap}
                  bridgeChild
                  showAlgo={showAlgo}
                  candidatesScore={candidatesScore}
                  algoScoreFirst={algoScoreFirst}
                  isAIRecommended={childAIRecommended}
                  isAIAlternate={childAIAlternate}
                />
              })
            }
          </div>
        }
      </>
    )
  }

  // type === 'standard' or 'bridge_child' (the latter only when rendered
  // directly, i.e. in the score-grouped view as the target concept).
  const code = conceptDefinition.reference?.code
  const isAIMatch = AIRecommendedCandidateId && code === AIRecommendedCandidateId
  const isAIAlternate = aiAlternateIds.includes(code)
  return <ConceptItem
    {...baseProps}
    candidate={candidate}
    conceptDefinition={conceptDefinition}
    conceptRow={conceptRow}
    bridgeConceptDefinition={bridgeConceptDefinition}
    bridgeContributors={bridgeContributors}
    contributingAlgorithms={contributingAlgorithms}
    contributingAlgorithmIds={contributingAlgorithmIds}
    repoVersion={repoVersion}
    matchedName={matchedName}
    openConceptPanel={openConceptPanel}
    AIRecommendedCandidateId={AIRecommendedCandidateId}
    AIAlternateCandidateIds={AIAlternateCandidateIds}
    isAIRecommended={isAIRecommended || isAIMatch}
    isAIAlternate={isAIAlternate}
    isSelectedForMap={effectiveIsSelectedForMap}
    placeholderMap={!isMappable}
    onMap={onMap}
    noScore={noScore}
    bridgeChild={type === 'bridge_child' && Boolean(bridgeConceptDefinition)}
    showAlgo={showAlgo}
    candidatesScore={candidatesScore}
    algoScoreFirst={algoScoreFirst}
  />
}

export default Concept;
