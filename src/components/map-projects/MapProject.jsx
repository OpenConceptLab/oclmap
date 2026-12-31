/*eslint no-process-env: 0*/

import React from 'react'
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import moment from 'moment'
import Split from 'react-split';
import BridgeMatch from '../../services/LazyLoader'
import GAService from '../../services/GAService'

import { useParams, useHistory, useLocation, Redirect } from 'react-router-dom'
import { getAppTitle } from '../app/DocumentTitle'

import Paper from '@mui/material/Paper'
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton'
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Snackbar from '@mui/material/Snackbar';
import { DataGrid, GRID_CHECKBOX_SELECTION_COL_DEF } from '@mui/x-data-grid';


import DoneIcon from '@mui/icons-material/Done';
import CloseIcon from '@mui/icons-material/Close';
import ClearIcon from '@mui/icons-material/Clear';
import AssistantIcon from '@mui/icons-material/Assistant';
import PendingIcon from '@mui/icons-material/HourglassBottom';

import orderBy from 'lodash/orderBy'
import filter from 'lodash/filter'
import map from 'lodash/map'
import forEach from 'lodash/forEach'
import snakeCase from 'lodash/snakeCase'
import values from 'lodash/values'
import find from 'lodash/find'
import without from 'lodash/without'
import has from 'lodash/has'
import chunk from 'lodash/chunk'
import get from 'lodash/get'
import omit from 'lodash/omit'
import omitBy from 'lodash/omitBy'
import uniq from 'lodash/uniq'
import compact from 'lodash/compact'
import keyBy from 'lodash/keyBy'
import flatten from 'lodash/flatten'
import keys from 'lodash/keys'
import pickBy from 'lodash/pickBy'
import every from 'lodash/every'
import isEmpty from 'lodash/isEmpty'
import findIndex from 'lodash/findIndex'
import isString from 'lodash/isString'
import isNaN from 'lodash/isNaN'
import isArray from 'lodash/isArray'
import isBoolean from 'lodash/isBoolean'
import isNumber from 'lodash/isNumber'
import times from 'lodash/times'
import pick from 'lodash/pick'

import { OperationsContext } from '../app/LayoutContext';

import APIService, { getThrottlingDetails, isTransientNetworkError, retryWithBackoff } from '../../services/APIService';
import { matchToken, lookupTokenFor, needsSessionToken, needsSessionLookupToken, withoutTokens, withSavedTokenURL, withoutLocalKeys, isAbsoluteURL } from '../../services/tokenScope'
import { buildAttributionHeaders, buildConfigSnapshot, findRerunParent, summarizeRunCompletion, matchesOnOCL } from '../../services/attribution'
import { CAPACITY_LIMIT, RATE_LIMIT, CAPACITY_WAIT_CAP_MS, HEAVY_REQUEST_TIMEOUT_MS, LIGHT_REQUEST_TIMEOUT_MS, createCapacityGate, createLimiter, createOutageGuard, isRetryableError, requestWithCapacityRetry, sleepUnlessCancelled, untilCancelled } from '../../services/capacity'
import { decideNewProjectGate, getOwnersToken } from '../../common/mapProjects'
import { getAPIURL, highlightTexts, dropVersion, getCurrentUser, hasAuthGroup, hasCapability, getMapperPreview, getNewProjectBlockReason, getAvailableOwner, downloadObject, currentUserToken, refreshCapabilitiesAndAIAssistantUsage, refreshAIAssistantUsageCache, keepAIAssistantUsageFromReply, isLoggedIn, signInWait } from '../../common/utils';
import { withoutAIAssistantUsage } from '../../common/aiAssistantUsage';
import { WHITE, SURFACE_COLORS, TEXT_GRAY } from '../../common/colors';

import { useDoubleClick } from '../common/useDoubleClick'
import CloseIconButton from '../common/CloseIconButton';
import DataGridPageSelectionHeaderCheckbox from '../common/DataGridPageSelectionHeaderCheckbox'
import ConceptDetailsPanel from './ConceptDetailsPanel'
import { buildPanelPayload } from './openConceptPanel'
import LoaderDialog from '../common/LoaderDialog'
import Error403 from '../errors/Error403'
import { HEADERS, SEMANTIC_SEARCH_HEADERS, ROW_STATES, VIEWS, DECISION_TABS, ROW_STAGES, PROMPTS_KEY_DEFAULT, PROMPTS_ACTION_TYPE_DEFAULT, SCORES_COLOR } from './constants'
import { updateColumnState, resuggestColumns, applyTemplateColumns, getMissingRequired, getColumnHeader, toRestoredColumn } from './columnSuggestions'
import MapProjectDeleteConfirmDialog from './MapProjectDeleteConfirmDialog';
import ConfigurationForm from './ConfigurationForm'
import Controls from './Controls'
import DataGridControls from './DataGridControls'
import { getPreviewEligibleRowIndexes, getRowsToProcess, countAIOnlyRows, getAutoMatchAIOnOpen, takeRunRows, clearRunRowStatuses, canRunAlgorithm, getBridgeToLoad, spendsMatchQuota, shouldStopAIStep, createAILimit, getCancelledAIStage, getAIRequestIdempotencyKey, getCandidatePoolFingerprint, hasCurrentAnalysis, getScispacyRowResults, getPendingRowLookups, waitForLookups, AI_LOOKUP_WAIT_MS, RERANK_LOOKUP_WAIT_MS, hasUnsentRerankRows, RERANK_MAX_IN_FLIGHT, isScispacyWarmingUp } from './autoMatchRows'
import { aiOnByDefault, getMaxRunRows, getMapperSettings, getProjectUser } from '@openconceptlab/oclmap-extensions'
import { createAutosaveScheduler, createLatestSender, hasSaveInFlight, isToldOnLeave, recordReadOnlyRefusal, saveOnLeave, sendAfter, trackSave, whenSaved, installUnloadGuard, SAVE_SKIPPED } from './autosave'
import { blockLeaving, continueLeaving, createEditTracker, createRunClosers, getRunLeaveMessageKey, isUnsavedNewProject, shouldAskBeforeLeaving, shouldWarnBeforeUnload } from './leaveGuard'
import { editProposed, getColumnsSnapshot } from './unsavedEdits'
import { getAlgosForRelease, toSelectedAlgo } from './selectedAlgos'
import MatchSummaryCard from './MatchSummaryCard'
import MappingDecisionResult from './MappingDecisionResult'
import DecisionSelector from './DecisionSelector'
import ReviewNote from './ReviewNote'
import Propose from './Propose'
import Candidates from './Candidates'
import Search from './Search'
import Discuss from './Discuss'
import Concept from './Concept'
import ImportToCollection from './ImportToCollection'
import ProjectLogs from './ProjectLogs';
import { useAlgos, ensureConceptIdentity } from './algorithms'
import { applyRequestSettings, getRequestLimits, getRequestSettings } from './requestLimits'
import { countQualityBuckets, createBestCandidateScoreCache, filterRowsByQualityBucket, getRowQualities } from './rowQuality'
import AutoMatchDialog from './AutoMatchDialog'
import PreviewLimitDialog from './PreviewLimitDialog'
import QuotaDialog from '../common/QuotaDialog'
import { getQuotaError } from '../common/quotaErrors'
import LimitNotice from '../common/LimitNotice.jsx'
import { EditLockContext, LockedIcon, LockMark, LockTooltip } from '../common/NoticeLock'
import useResourceNotice from '../common/useResourceNotice'
import { createReadOnlyLock } from './readOnlyLock'
import { fitsStrip, forRows, toLimitRefusal } from '../common/limitNotice.js'
import { useOwnerAccess, useProjectOwners } from '../common/useCapabilityNote'
import MapperQuotaChip from './MapperQuotaChip'
import MapProjectBreadcrumb from './MapProjectBreadcrumb'
import { getPreviewLimitError, isAIPreviewLimitError, isPreviewLimitError } from './previewLimits'
import { fetchNewProjectNotice } from '../common/useCapabilityNote'
import { formatRowNumbers, rowNumberOf, runMatchBatch, requestSingleMatch, runRerankPass, runWithConcurrency, INTERACTIVE_WAIT_CAP_MS } from './matchBatch'
import { getAIAssistantChoices, getModelUsed, getPromptTemplateKey, createLatestRequestGate } from './aiVisibility'
import { DEFAULT_ENCODER_MODEL } from './rerankerModels'
import { normalizeAlgorithmInvocation, hasSuccessfulAlgorithmResponse, getAlgorithmStagesFromResponses, lookupStatusRank, buildRecommendableConceptEntry, buildRerankRow, conceptDefHasUsableName, stripConstantClassAndDatatype, buildLookupConceptUrl, serializeCandidates, toStoredRowMatchState } from './normalizers'
import { createLookupSession, LOOKUP_NOT_FOUND } from './lookupSession'
import { parseConceptKey } from './conceptKey'
import { normalizeLookupConfig } from './lookupConfigFields'
import { getDeclaredLocales, getDefaultTargetRepoVersion, getProjectTargetRepoVersion, getSavedTargetRepoVersion, getTargetRepoState, getTargetRepoVersionFromUrl, getTargetRepoVersionId, getVersionsFromResponse } from './projectTargetRepo'
import { buildBridgeTargetDownloadEntries, buildQualityRowViews, conceptBelongsToTargetRepo, conceptForMapping, findTargetRowView, formatBridgeTargetDownloadEntry, resolveAICandidateID, getScoreDetails, getAIAnalysisCandidateIDs, getAIIndicatorTooltip, withCachedConcept, withCandidateNames, buildMatchEntries, restoredNote, withOwnNames, withSavedMatch } from './viewBuilders.js'
import { formatClockTime, getCapacityWaitLabel, mergeCapacityWaits } from './rowProgress.js'
import { createLatestRead, getRetryAt, isSameTargetRepo, settleRepoRead } from './targetReads'
import { createProjectLogsLoader, mergeSavedLogs, savedLogsFromResult } from './projectLogSync'
import { withSavedOwner } from './projectOwner'
import { createMappedSourcesReader, MAPPED_SOURCES_PAGE_SIZE, probeBridgeMappedSources } from './mappedSources'

import './MapProject.scss'
import '../common/ResizablePanel.scss'

/**
 * Feature flag for the unified candidate/concept data model
 * (plans/unified-mapper-model.md, ocl_issues#2337). Flipped to true in PR2b
 * once: (a) the write-side parallel state was wired up in PR1, (b) PR2a
 * routed all algorithm types (bridge, scispacy, AI payload v2) through the
 * normalizer, (c) PR2b flipped reads (Candidates / Concept / Score /
 * setAutoMatched / setStateViews) to consume rowMatchState + conceptCache
 * via structured tuples, and (d) PR3-C dropped the legacy allCandidates
 * state + v1 save/load format. The wire format is now v2 only
 * (mapper_schema_version: 2); prod data was migrated under
 * OpenConceptLab/ocl_issues#2540.
 */

// const LOG = {
//   action: '',
//   user: '',
//   description: '',
//   extras: {},
//   created_at: ''
// }

const NEW_PROJECT_BLOCK_ERROR_CODES = {access: 'mapper_access_denied', projects_not_entitled: 'mapper_projects_not_entitled', projects: 'mapper_projects_limit_reached'}
// How many of a project's newest runs a new run looks through for the run it re-runs
const RERUN_PARENT_LOOKBACK = 25
// A run waits this long at most to find the run it re-runs, then starts unlinked
const RERUN_PARENT_LOOKUP_TIMEOUT_MS = 5 * 1000
const MAPPER_QUOTA_SURFACE = {match_operations: 'auto_match', ai_assistant_calls: 'auto_match', projects: 'new_project', rows: 'import'}

// Raw, so a failed or throttled read settles and isn't kept.
const fetchMappedSourcesPage = (url, page) => APIService.new().overrideURL(url).appendToUrl('mapped-sources/').get(null, null, {
  excludeSelf: false, brief: true, limit: MAPPED_SOURCES_PAGE_SIZE, offset: (page - 1) * MAPPED_SOURCES_PAGE_SIZE, page
}, true)

const MapProject = () => {
  const { t, i18n } = useTranslation();
  const { toggles, setAlert: baseSetAlert, setProjectRowSearch } = React.useContext(OperationsContext);
  const signedInUser = getCurrentUser()
  const [mapperQuotaCacheVersion, setMapperQuotaCacheVersion] = React.useState(0)
  const [, setAIAssistantUsageVersion] = React.useState(0)
  // {usage: false} skips asking the OCL AI Assistant, when its reply already
  // carried the usage (OpenConceptLab/ocl_online#641). The report asked for is
  // the open project's.
  const usageProjectIdRef = React.useRef(null)
  const refreshMapperQuotaCache = React.useCallback(({usage = true} = {}) => {
    refreshCapabilitiesAndAIAssistantUsage({
      onCapabilities: () => setMapperQuotaCacheVersion(version => version + 1),
      onUsage: () => setAIAssistantUsageVersion(version => version + 1),
      usage,
      project: usageProjectIdRef.current,
    })
  }, [])
  const params = useParams()
  usageProjectIdRef.current = params.projectId
  const history = useHistory()
  const location = useLocation()
  const templateFromProjectURL = React.useMemo(() => {
    const queryParams = new URLSearchParams(location.search)
    return queryParams.get('templateFrom')
  }, [location.search])

  const bridgeRef = React.useRef()
  // In state, so that the page shows BridgeMatch's answer, which comes only once it has loaded.
  // It sets its ref on every render, so null alone doesn't mean that it's gone.
  const [canBridge, setCanBridge] = React.useState(false)
  const setBridgeMatch = React.useCallback(bridgeMatch => {
    bridgeRef.current = bridgeMatch
    if(bridgeMatch)
      setCanBridge(Boolean(bridgeMatch.canBridge()))
  }, [])
  React.useEffect(() => {
    if(!bridgeRef.current)
      setCanBridge(false)
  })
  // Column mapping of the project being copied, applied to the next upload.
  const templateColumnsRef = React.useRef([])
  const facetsRequestsRef = React.useRef({})
  const latestFacetRequestRef = React.useRef({})
  // project state
  const [project, setProject] = React.useState(null)
  const [name, setName] = React.useState('')
  const [owner, setOwner] = React.useState(signedInUser?.url)
  // What the API gives the person on the project's owner, not on their own
  // account, when it gives anything: `user` is the person as they are on this
  // project (getProjectUser, OpenConceptLab/ocl_online#654). A saved project goes
  // by the owner it has.
  const projectOwnerURL = project?.owner_url || (params.projectId ? `/${params.ownerType}/${params.owner}/` : owner)
  // asked again with each new count, and each time the AutoMatch dialog opens
  const [ownerAccessAsked, setOwnerAccessAsked] = React.useState(0)
  const ownerAccess = useOwnerAccess(projectOwnerURL, `${mapperQuotaCacheVersion}.${ownerAccessAsked}`)
  const user = getProjectUser({user: signedInUser, ownerAccess, isSaved: Boolean(params.projectId)})
  const isOwnerPending = ownerAccess === undefined
  // asked again when a sign-in renewed on this page changes the token, not
  // while it's briefly empty
  const ownersTokenRef = React.useRef(null)
  ownersTokenRef.current = getOwnersToken(ownersTokenRef.current, currentUserToken())
  const projectOwners = useProjectOwners(ownersTokenRef.current)
  const [description, setDescription] = React.useState('')
  const [file, setFile] = React.useState(false)
  const [data, setData] = React.useState(false)
  const [columns, setColumns] = React.useState([])
  const [rowStatuses, setRowStatuses] = React.useState({reviewed: [], readyForReview: [], unmapped: []})
  const [decisions, setDecisions] = React.useState({})
  const [decisionFilters, setDecisionFilters] = React.useState([])
  const [matchedConcepts, setMatchedConcepts] = React.useState([]);

  // Unified candidate/concept model (plans/unified-mapper-model.md). Shape:
  //   { [rowIndex]: {
  //       algorithm_responses: { [id]: AlgorithmResponse },
  //       candidates:          { [id]: Candidate },
  //       concept_rows:        { [concept_key]: ConceptRow },
  //   } }
  // ConceptDefinitions live in the project-wide conceptCache. The legacy
  // population of conceptCache is URL-keyed; new ConceptDefinitions written
  // via mergeIntoRowMatchState / ensureLoaded are keyed by the opaque
  // concept_key (makeConceptKey output). The two key namespaces don't
  // collide — opaque keys are JSON.stringify'd arrays, URLs start with '/'.
  // PR3 collapses to key-only when legacy save/load is dropped.
  const [rowMatchState, setRowMatchState] = React.useState({})
  const rowMatchStateRef = React.useRef({})

  const [searchedConcepts, setSearchedConcepts] = React.useState({});
  const [fetchedFacets, setFetchedFacets] = React.useState({});
  const [rowFacetKeys, setRowFacetKeys] = React.useState({});
  const [appliedFacets, setAppliedFacets] = React.useState({});
  const [searchResponse, setSearchResponse] = React.useState({});
  const [algosSelected, setAlgosSelected] = React.useState([])
  // Once the algorithms are someone's choice, OCL Semantic is no longer selected by
  // default (OpenConceptLab/ocl_online#841). A saved or copied project's already are.
  const algosChosenRef = React.useRef(Boolean(params.projectId || templateFromProjectURL))
  const [notes, setNotes] = React.useState({})
  const [mapTypes, setMapTypes] = React.useState({})
  const [proposed, setProposed] = React.useState({})
  const [mapSelected, setMapSelected] = React.useState({})
  const [startMatchingAt, setStartMatchingAt] = React.useState(false)
  const [endMatchingAt, setEndMatchingAt] = React.useState(false)
  const [bulkAIAnalysisStartedAt, setBulkAIAnalysisStartedAt] = React.useState(false)
  const [bulkAIAnalysisEndedAt, setBulkAIAnalysisEndedAt] = React.useState(false)
  const [bridgeCandidatesStartedAt, setBridgeCandidatesStartedAt] = React.useState(false)
  const [bridgeCandidatesEndedAt, setBridgeCandidatesEndedAt] = React.useState(false)
  const [scispacyCandidatesStartedAt, setScispacyCandidatesStartedAt] = React.useState(false)
  const [scispacyCandidatesEndedAt, setScispacyCandidatesEndedAt] = React.useState(false)
  const [searchStr, setSearchStr] = React.useState('') // concept search
  const [candidatesScore, setCandidatesScore] = React.useState({recommended: 99, available: 70})
  const [filters, setFilters] = React.useState({})
  const [AIModel, setAIModel] = React.useState('')
  const [promptTemplate, setPromptTemplate] = React.useState(false)
  const [promptTemplates, setPromptTemplates] = React.useState(false)
  const [projectPromptTemplateKey, setProjectPromptTemplateKey] = React.useState('')
  const promptTemplatesFetchedRef = React.useRef(false)
  const promptTemplateRequestGateRef = React.useRef(null)
  if(!promptTemplateRequestGateRef.current)
    promptTemplateRequestGateRef.current = createLatestRequestGate()

  const abortRef = React.useRef(false);
  // Numbers Auto Match runs. abortRef is reset when a run starts, so a batch
  // still waiting to retry from a cancelled run checks its ticket instead.
  const autoMatchRunGateRef = React.useRef(null)
  if(!autoMatchRunGateRef.current)
    autoMatchRunGateRef.current = createLatestRequestGate()
  // The latest run's ticket, for waits that must end when that run stops.
  const autoMatchRunTicketRef = React.useRef(null)
  // Waiting out a busy server (ocl_issues#2849). One gate per server: a 429 on
  // any request holds back this tab's others to that server, and the Auto
  // Match scheduler. At most RERANK_MAX_IN_FLIGHT $rerank calls at once, the
  // per-row reranks during a run included.
  const capacityGatesRef = React.useRef(new Map())
  const rerankLimiterRef = React.useRef(null)
  if(!rerankLimiterRef.current)
    rerankLimiterRef.current = createLimiter(RERANK_MAX_IN_FLIGHT)
  // Once a run finds the reranker down, its other rows don't wait and retry too.
  const rerankOutageRef = React.useRef(null)
  if(!rerankOutageRef.current)
    rerankOutageRef.current = createOutageGuard()
  // Rows whose last rerank failed, for the run's final pass and its notice.
  const rerankFailedRowsRef = React.useRef(new Set())
  // The run's rows until its final rerank pass ends, else null.
  const rerankRunRowsRef = React.useRef(null)
  // The requests waiting for capacity now, each with its rows, for the
  // "Waiting for capacity" notices.
  const capacityWaitsRef = React.useRef(new Map())
  const [capacityWaits, setCapacityWaits] = React.useState(null)
  // A run's rows the server stayed too busy for, by algorithm id ('rerank'
  // included), for the end-of-run notice.
  const throttledRunRowsRef = React.useRef({})
  const rowThrottlesRef = React.useRef({})
  // One logs POST at a time per project URL (see createLatestSender).
  const logsSendersRef = React.useRef(new Map())
  // The row a bridge $match is for, set around the call into the Bridge Match
  // component (see getBridgeMatchService).
  const bridgeCallContextRef = React.useRef(null)
  // The limit the current run's AI step met, if any. Each run has its own: a
  // limit can renew or be raised while the project is open.
  const aiLimitRef = React.useRef(createAILimit());
  // each row's AI requests in flight, so one that's cancelled leaves the row to the others
  const aiRowRequestsRef = React.useRef({});
  // What a limit did to the AI step, in a strip until it's closed: above the
  // rows for a run, or a row asked for from the table, and in its panel for a
  // row asked for there ({rowIndex: notice}). Each row it skipped shows it in
  // the table.
  const [aiNotice, setAINotice] = React.useState(null)
  const [aiRowNotices, setAIRowNotices] = React.useState({})
  const closeAIRowNotice = index => setAIRowNotices(prev => omit(prev, index))
  // Consecutive rows whose AI step failed for a reason other than quota. Reset
  // at the start of each run's AI step (see shouldStopAIStep).
  const aiFailuresInARowRef = React.useRef(0);
  // Single-row AI calls in flight, and whether any overlapped since none were
  // (OpenConceptLab/ocl_online#641).
  const singleAICallsInFlightRef = React.useRef(0);
  const singleAICallsOverlappedRef = React.useRef(false);
  const isBulkMatchRunningRef = React.useRef(false);
  // A run that hits a preview limit mid-way stops sending $match but still
  // finishes (rerank, AI, autosave) - unlike abortRef, which is the user's Stop.
  // Holds the limit's error_code, or null.
  const matchQuotaStopRef = React.useRef(null);
  const rerankQuotaStopRef = React.useRef(null);
  // The at-limit dialog opens once per run, not once per failed request.
  const runPreviewLimitShownRef = React.useRef(false);
  const bulkMatchAlgoIdsRef = React.useRef([]);
  // ocl_online#105 Phase 5: the active AutomatchRun ({id, algoIds}) or null.
  // A ref so every per-row backend call reads the run id synchronously without
  // prop-drilling or re-renders; null outside a run → 'mapper-ui-manual'.
  const automatchRunRef = React.useRef(null);
  // Lets leaving close open run records at once.
  const runClosersRef = React.useRef(null)
  if(!runClosersRef.current)
    runClosersRef.current = createRunClosers()
  const isRunActiveRef = React.useRef(false)
  const hasInputRef = React.useRef(false)
  const [leaveTarget, setLeaveTarget] = React.useState(null)
  const [isSavingToLeave, setIsSavingToLeave] = React.useState(false)
  const ownNavigationRef = React.useRef(false)
  const refreshRowStageSnapshotRef = React.useRef({});

  const [previewLimit, setPreviewLimit] = React.useState(null) // {errorCode, capability, owner, notice, detail, readOnly, phase} or null
  const previewLimitQuota = previewLimit ? getQuotaError({error_code: previewLimit.errorCode}) : null

  const [row, setRow] = React.useState(false)
  const [loadingMatches, setLoadingMatches] = React.useState(false)
  const [isLoadingInDecisionView, setIsLoadingInDecisionView] = React.useState(false)
  const [edit, setEdit] = React.useState([]);
  const [configure, setConfigure] = React.useState(!params.projectId);
  const [selectedRowStatus, setSelectedRowStatus] = React.useState('all')
  const [decisionTab, setDecisionTab] = React.useState('candidates')
  const [searchText, setSearchText] = React.useState('')  // csv row search
  const [headerRowSearch, setHeaderRowSearch] = React.useState(null)  // set by the header's search
  const [selectedCandidatesScoreBucket, setSelectedCandidatesScoreBucket] = React.useState(false)
  const [scoreBucketSortBy, setScoreBucketSortBy] = React.useState('desc')

  const [matchDialog, setMatchDialog] = React.useState(false)
  // An organization's counts are shared with its members, so they're asked for
  // again each time the AutoMatch dialog opens on its project. Only the
  // organization's: the person's own stay as their tabs keep them.
  React.useEffect(() => {
    if(matchDialog && ownerAccess)
      setOwnerAccessAsked(asked => asked + 1)
  }, [matchDialog])
  const [autoRetrieveCandidates, setAutoRetrieveCandidates] = React.useState(true)
  const [showItem, setShowItem] = React.useState(false)
  const [autoMatchScope, setAutoMatchScope] = React.useState('unmapped')
  const [autoRunAIAnalysis, setAutoRunAIAnalysis] = React.useState(false)
  const [alert, setAlert] = React.useState(false)
  const [columnVisibilityModel, setColumnVisibilityModel] = React.useState({})
  const [AIAssistantColumns, setAIAssistantColumns] = React.useState({})
  const [columnWidth, setColumnWidth] = React.useState({})
  const [logs, setLogs] = React.useState({})
  const [projectLogs, setProjectLogs] = React.useState([])
  const logsRef = React.useRef({})
  const projectLogsRef = React.useRef([])
  // A saved project's logs load after it opens. Until they have, AutoMatch
  // can't tell a project's first run from a later one, and the page sends no
  // log: the API would replace the saved one with the page's entries alone
  // (OpenConceptLab/ocl_issues#3068).
  const projectLogsLoaderRef = React.useRef(null)
  if(!projectLogsLoaderRef.current)
    projectLogsLoaderRef.current = createProjectLogsLoader({
      loaded: !params.projectId,
      read: (url, isCancelled) => readProjectLogs(url, isCancelled),
      onLoaded: (saved, {url, send}) => onProjectLogsLoaded(saved, url, send)
    })
  React.useEffect(() => {
    projectLogsLoaderRef.current.opened(params.projectId ? ['', params.ownerType, params.owner, 'map-projects', params.projectId, ''].join('/') : null)
  }, [])
  const autoMatchAIDefaultAppliedRef = React.useRef(false)
  const configSnapshotOnOpenRef = React.useRef(null)
  const getConfigurationSnapshotRef = React.useRef(null)
  const projectIdRef = React.useRef(null)
  const onSaveRef = React.useRef(null)
  const lookupTokenWarnedRef = React.useRef(false)
  const projectLogRef = React.useRef(() => {})
  // A save can complete after the user has left the project
  // (OpenConceptLab/ocl_issues#2829): these track the request still in flight
  // (accurate after unmount, unlike isSaving state) and whether this page is
  // still open.
  const inFlightSaveRef = React.useRef(null)
  const isMountedRef = React.useRef(true)
  const autosaveSchedulerRef = React.useRef(null)
  // Set when a save fails, cleared when one succeeds: the change is still unsaved.
  const lastSaveFailedRef = React.useRef(false)
  // Set while the project is read-only (OpenConceptLab/ocl_online#424): the API
  // refuses every save, so nothing autosaves or saves on leave. A save that
  // goes through clears it. readOnlyLockRef keeps it (createReadOnlyLock),
  // with the strip at the top of the project: {notice, detail}, or null.
  const readOnlyRef = React.useRef(false)
  const [isReadOnly, setIsReadOnly] = React.useState(false)
  const [projectNotice, setProjectNotice] = React.useState(null)
  // Set while a project opened here waits for the notices route's first say
  // on it: nobody knows whether it's read-only, so its controls stay locked
  // and nothing autosaves (OpenConceptLab/ocl_online#992). Never for a
  // project created here.
  const [isCheckingAccess, setIsCheckingAccess] = React.useState(false)
  // Renews a lookup of the notices route in flight (useResourceNotice): after a refusal
  const renewNoticeRef = React.useRef(() => {})
  const readOnlyLockRef = React.useRef(null)
  if(!readOnlyLockRef.current)
    readOnlyLockRef.current = createReadOnlyLock({
      onChange: ({readOnly, strip, checking}) => {
        readOnlyRef.current = readOnly
        setIsReadOnly(readOnly)
        setProjectNotice(strip)
        setIsCheckingAccess(checking)
      },
      onLock: () => autosaveSchedulerRef.current.cancel(),
      onUnlock: () => requeueUnsavedEdits(),
      onRefused: () => renewNoticeRef.current(),
      onAccessKnown: () => requeueUnsavedEdits('access_checked'),
    })
  // The edits no save has kept yet, which leaving a read-only project loses.
  const editTrackerRef = React.useRef(null)
  if(!editTrackerRef.current)
    editTrackerRef.current = createEditTracker()
  if(!autosaveSchedulerRef.current)
    autosaveSchedulerRef.current = createAutosaveScheduler({
      getProjectId: () => projectIdRef.current,
      isSaving: () => Boolean(inFlightSaveRef.current),
      isPaused: () => readOnlyLockRef.current.isHeld(),
      onFire: reasons => onSaveRef.current({source: 'auto', closeConfigure: false, reasons})
    })
  const [filterModel, setFilterModel] = React.useState({ items: [] });
  const [filterPanelAnchorEl, setFilterPanelAnchorEl] = React.useState(null)
  const [retired, setRetired] = React.useState(false)
  const [showProjectLogs, setShowProjectLogs] = React.useState(false)
  const [selectedRowIds, setSelectedRowIds] = React.useState([])
  const [bulkConfirm, setBulkConfirm] = React.useState(false)
  const [bulkDecisionAction, setBulkDecisionAction] = React.useState('')
  const [bulkMapType, setBulkMapType] = React.useState('SAME-AS')

  const alertDuration = React.useMemo(() => {
    if(!alert?.duration)
      return null
    return alert.duration < 100 ? alert.duration * 1000 : alert.duration
  }, [alert])

  const onAlertClose = React.useCallback((_, reason) => {
    if(reason === 'clickaway')
      return
    setAlert(false)
  }, [])

  React.useEffect(() => {
    logsRef.current = logs
  }, [logs])

  React.useEffect(() => {
    const appTitle = getAppTitle()
    document.title = name ? `${name} - ${appTitle}` : appTitle
    return () => document.title = appTitle
  }, [name, location.pathname])

  React.useEffect(() => {
    projectLogsRef.current = projectLogs
  }, [projectLogs])

  React.useEffect(() => {
    projectIdRef.current = project?.id
  }, [project])

  // Autosave fires long after it was scheduled, so it must call the current
  // onSave — an older render's closure would build the payload from state
  // captured when the change happened rather than what is on screen now.
  React.useEffect(() => {
    onSaveRef.current = onSave
    projectLogRef.current = projectLog
    getConfigurationSnapshotRef.current = getConfigurationSnapshot
  })

  // Configure's edits save when it closes, so leaving with it open and changed
  // would drop them.
  const hasUnsavedConfiguration = () => {
    const opened = configSnapshotOnOpenRef.current
    return Boolean(opened && getConfigurationSnapshotRef.current) && opened !== getConfigurationSnapshotRef.current()
  }

  // Leaving the project unmounts this page, often inside the autosave window:
  // save the pending change now rather than drop it
  // (OpenConceptLab/ocl_issues#2829). Nothing to save once signed out.
  const saveNowOnLeave = () => saveOnLeave({
    scheduler: autosaveSchedulerRef.current,
    inFlightSave: inFlightSaveRef.current,
    save: (reasons, {after}) => isLoggedIn() && onSaveRef.current({source: 'auto', closeConfigure: false, reasons, leaving: true, after})
  })

  // Leaving stops a run at once, not gracefully: its record closes now and
  // what it matched so far is saved. Once per run, whether or not leaving
  // unmounts this page: a navigation to another project URL reuses it.
  const stopRunOnLeave = () => {
    if(!runClosersRef.current.hasOpen() && !(isRunActiveRef.current && !abortRef.current))
      return
    abortRef.current = true
    projectLogRef.current({action: 'auto_match_stopped_on_leave'})
    autosaveSchedulerRef.current.schedule('auto_match_stopped')
    runClosersRef.current.closeAll(true)
  }

  React.useEffect(() => {
    isMountedRef.current = true
    installUnloadGuard()
    return () => {
      isMountedRef.current = false
      stopRunOnLeave()
      if(hasUnsavedConfiguration())
        autosaveSchedulerRef.current.schedule('configuration_change')
      saveNowOnLeave()
    }
  }, [])

  // Closing or reloading the tab, or following a link to another site, inside
  // the autosave window, while a save is in flight, or before a new project's
  // first save would lose work, so ask first. installUnloadGuard covers a save
  // that outlives this page.
  // The same work makes the page wait for a sign-in the API turned down, rather
  // than leave for it (OpenConceptLab/ocl_issues#3086).
  React.useEffect(() => {
    const hasWorkToLose = () => shouldWarnBeforeUnload({
      pendingAutosave: autosaveSchedulerRef.current.hasPending(),
      saveInFlight: inFlightSaveRef.current,
      saveFailed: lastSaveFailedRef.current,
      configChanged: hasUnsavedConfiguration(),
      ...getLeaveState(),
    })
    const warnIfUnsaved = event => {
      if(!hasWorkToLose())
        return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnIfUnsaved)
    const letPageGo = signInWait.keepPageWhile(hasWorkToLose)
    signInWait.keepPageWhile(hasSaveInFlight)
    return () => {
      window.removeEventListener('beforeunload', warnIfUnsaved)
      letPageGo()
    }
  }, [])

  // What leaving would lose, read as the user leaves, for the in-app guard and
  // the unload one alike. Configure's changes count before it closes.
  const getLeaveState = () => ({
    runActive: isRunActiveRef.current,
    projectId: projectIdRef.current,
    hasInput: hasInputRef.current,
    readOnly: readOnlyRef.current,
    unsavedEdits: editTrackerRef.current.hasUnsaved() || hasUnsavedConfiguration(),
  })

  // Closing the tab stops a run too, and closes its record.
  React.useEffect(() => {
    const stopRunOnPageHide = () => {
      if(!runClosersRef.current.hasUnsettled())
        return
      abortRef.current = true
      runClosersRef.current.closeAll(true, {keepalive: true})
    }
    window.addEventListener('pagehide', stopRunOnPageHide)
    return () => window.removeEventListener('pagehide', stopRunOnPageHide)
  }, [])

  // repo state
  const [repo, setRepo] = React.useState(false)
  const [repoVersion, setRepoVersion] = React.useState(false)
  // A required field that's empty shows its error after a save it refused,
  // until a save goes through.
  const [showRequiredErrors, setShowRequiredErrors] = React.useState(false)
  const [mappedSources, setMappedSources] = React.useState([])
  const [bridgeMappedSources, setBridgeMappedSources] = React.useState({})
  // One read of each version's list, shared by the target and the bridge probe.
  const [readMappedSources] = React.useState(() => createMappedSourcesReader(fetchMappedSourcesPage))
  const stopTargetMappedSourcesRef = React.useRef(() => {})
  React.useEffect(() => () => stopTargetMappedSourcesRef.current(), [])
  const [locales, setLocales] = React.useState([])
  const [versions, setVersions] = React.useState([])
  // 'loading' while the target repository, or its versions, are read,
  // 'failed' if that read failed, else null (OpenConceptLab/ocl_issues#3067).
  const [repoStatus, setRepoStatus] = React.useState(null)
  const [versionsStatus, setVersionsStatus] = React.useState(null)
  const [conceptCache, setConceptCache] = React.useState({})
  const [allMapTypes, setAllMapTypes] = React.useState([])
  // PR3-H: OCL Locales source provides the canonical language picker for
  // both Input Language and AI Output Locale. Fetched once per session.
  // Each concept: {id: 'por' (ISO 639-3), locale: 'pt' (BCP-47 subtag),
  // display_name: 'Portuguese'}. We use the BCP-47 `locale` field as the
  // stored value and `display_name` for the label.
  // Initial state is the fallback list so the dropdowns are usable
  // immediately on mount and on fetch failure. All language lists in the
  // app sort alphabetically by display name (English collation).
  const LOCALE_FALLBACK = [
    { id: 'en', name: 'English' },
    { id: 'fr', name: 'French' },
    { id: 'pt', name: 'Portuguese' },
    { id: 'es', name: 'Spanish' }
  ]
  const [oclLocales, setOclLocales] = React.useState(LOCALE_FALLBACK)
  const [random, setRandom] = React.useState(0)
  const [deleteProject, setDeleteProject] = React.useState(false)
  const [loadingProject, setLoadingProject] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)
  const [includeDefaultFilter, setIncludeDefaultFilter] = React.useState(true)
  const [analysis, setAnalysis] = React.useState({})
  const [AIModels, setAIModels] = React.useState([])
  const [lookupConfig, setLookupConfig] = React.useState({})
  const [encoderModel, setEncoderModel] = React.useState(DEFAULT_ENCODER_MODEL)
  const [promptOutputLocale, setPromptOutputLocale] = React.useState(null)
  // PR3-H: project-level input language. Default 'en' for new projects so
  // the auto-populate rule for target-repo name filter (see ConfigurationForm)
  // produces a useful starting set. Existing projects load whatever the
  // backend has stored (null for projects created before this field existed
  // — they observe the zero-regression "no filter" path).
  const [inputLocale, setInputLocale] = React.useState('en')
  const [useLexicalVariants, setUseLexicalVariants] = React.useState(false)
  // Project canonical-resolution context (plans/unified-mapper-model.md
  // "Project configuration: explicit canonical context"). Empty = use the
  // project owner as the default resolution namespace.
  const [namespace, setNamespace] = React.useState('')

  // import
  const [openImportToCollection, setOpenImportToCollection] = React.useState(false)
  const [imports, setImports] = React.useState([])

  const [permissionDenied, setPermissionDenied] = React.useState(false)

  const rowStageRef = React.useRef([]);
  const [, _setRowStage] = React.useState({})  // {'0': {'algo1': -2, -1, 0, 1, 'rerank': -2, -1, 0, 1}} --> -2: failed, -1: not run yet, 0: running, 1: done
  const setRowStage = React.useCallback((updater) => {
    const next = typeof updater === "function" ? updater(rowStageRef.current) : updater;
    // Keep the ref in lockstep with imperative consumers like rerank checks.
    rowStageRef.current = next;
    _setRowStage(next);
  }, []);

  /**
   * Merge a normalized invocation into the row's RowMatchState (in-place on
   * the ref, then setState to trigger renders once read paths are flipped).
   * Concept definitions are merged into conceptCache (project-wide). Concept
   * rows are merged per-row, preferring existing rerank_score over undefined.
   */
  const mergeIntoRowMatchState = React.useCallback((rowIndex, normalized, options = {}) => {
    if(!normalized) return
    // isRunTraffic (ocl_online#105 Phase 5): true only when the merge originates
    // from the bulk auto-match pipeline, so the ensureLoaded reads it triggers
    // are attributed to the run; manual merges leave it false → mapper-ui-manual.
    const { append = false, isRunTraffic = false } = options
    const { algorithm_response, candidates, concept_definitions, concept_rows } = normalized
    const incomingAlgoId = algorithm_response?.algorithm_id

    const prevAll = rowMatchStateRef.current
    const prevRow = prevAll[rowIndex] || {
      algorithm_responses: {},
      candidates: {},
      concept_rows: {},
    }

    // For fresh invocations (offset===0), drop existing candidates from
    // THIS algorithm before merging incoming ones — a re-run replaces the
    // previous results for the same (rowIndex, algorithmId). The legacy
    // onResponse path does the same via `reject(...)` on allCandidates.
    // Without this guard, repeated invocations stack candidates with
    // fresh UUIDs but identical concept_keys (same concept appears N
    // times in algorithm view).
    //
    // For pagination append (offset>0), pass append=true to preserve the
    // earlier page's candidates and just stack the new ones on top.
    const survivingCandidates = {}
    Object.entries(prevRow.candidates || {}).forEach(([id, c]) => {
      if(append || c?.algorithm_id !== incomingAlgoId) survivingCandidates[id] = c
    })

    const nextRow = {
      algorithm_responses: {
        ...prevRow.algorithm_responses,
        [algorithm_response.id]: algorithm_response,
      },
      candidates: {
        ...survivingCandidates,
        ...candidates.reduce((acc, c) => { acc[c.id] = c; return acc }, {}),
      },
      concept_rows: { ...prevRow.concept_rows },
    }

    // Prune concept_rows whose concept_key is no longer referenced by any
    // surviving candidate (only meaningful for the replace path; append
    // keeps everything). Without this, stale concept_rows from the prior
    // run keep appearing in quality view even though their candidates
    // were dropped.
    if(!append) {
      const referencedKeys = new Set(Object.values(nextRow.candidates).map(c => c?.concept_key))
      Object.keys(nextRow.concept_rows).forEach(k => {
        if(!referencedKeys.has(k)) delete nextRow.concept_rows[k]
        else if(nextRow.concept_rows[k]?.rerank_score !== undefined)
          nextRow.concept_rows[k] = { ...nextRow.concept_rows[k], rerank_score: undefined }
      })
    }

    concept_rows.forEach(cr => {
      const existing = nextRow.concept_rows[cr.concept_key]
      // On a fresh (non-append) run scores are already cleared above; on
      // append (pagination) preserve any existing rerank_score so partial
      // pages don't clobber scores from earlier pages.
      nextRow.concept_rows[cr.concept_key] = existing && existing.rerank_score !== undefined
        ? existing
        : cr
    })

    // Drop bridge targets already found missing from the target version.
    const keptRow = lookupSessionRef.current.dropMissing(rowIndex, nextRow)

    rowMatchStateRef.current = { ...prevAll, [rowIndex]: keptRow }
    setRowMatchState(rowMatchStateRef.current)

    // Merge ConceptDefinitions into the project-wide conceptCache, keyed by
    // the opaque concept_key. Prefer richer (lookup_status='full') over
    // stubs ('pending'/'partial'). Update conceptCacheRef synchronously so
    // same-tick consumers (setStateViews / setAutoMatched) read the just-
    // merged entries before React commits the setState.
    const nextCache = { ...conceptCacheRef.current }
    let cacheChanged = false
    concept_definitions.forEach(def => {
      const existing = nextCache[def.key]
      if(!existing || lookupStatusRank(def.lookup_status) > lookupStatusRank(existing.lookup_status)) {
        nextCache[def.key] = def
        cacheChanged = true
      }
    })
    if(cacheChanged) {
      conceptCacheRef.current = nextCache
      setConceptCache(nextCache)
    }

    // Auto-trigger ensureLoaded for any newly-arrived ConceptDefinitions
    // that aren't yet 'full' (bridge cascade targets land as 'pending';
    // sparse algorithm results land as 'partial'). The plan calls $lookup
    // "state-driven on ConceptDefinition" — this is the trigger point.
    // ensureLoaded is idempotent + in-flight-deduped so an extra call is
    // free. Forward-ref pattern because ensureLoaded is declared later.
    if(ensureLoadedRef.current) {
      const keysToLoad = concept_definitions
        .filter(d => d && d.lookup_status !== 'full' && !lookupSessionRef.current.isMissing(d.key))
        .map(d => d.key)
      if(keysToLoad.length) {
        ensureLoadedRef.current(keysToLoad, rowIndex, isRunTraffic).then(() => {
          if(scheduleRerankRef.current) scheduleRerankRef.current(rowIndex)
        })
      }
    }

    // Trigger a rerank if any newly-arrived ConceptRow lacks a rerank_score
    // (plans/unified-mapper-model.md — rerank trigger is debounce +
    // in-flight check, not "wait for all algos").
    const anyPending = concept_rows.some(cr => !isNumber(cr.rerank_score))
    if(anyPending && scheduleRerankRef.current)
      scheduleRerankRef.current(rowIndex)
  }, [])

  const conceptCacheRef = React.useRef({})

  // In-flight $lookup tracking (plans/unified-mapper-model.md "$lookup —
  // built on $resolveReference"). Map<concept_key, Promise>. ensureLoaded
  // dedupes concurrent calls for the same key by awaiting the existing
  // Promise instead of issuing a duplicate fetch.
  const inFlightLookupsRef = React.useRef(new Map())
  // Lookups a bulk AI step gave up waiting for (they may never settle), so
  // later rows don't wait on them again (ocl_online#258).
  const stuckLookupsRef = React.useRef(new WeakSet())

  // Per target version: URL-level fetch dedup for ensureLoaded (different
  // concept_keys can resolve to the same OCL URL), 404s included, and the
  // concept_keys found missing.
  const lookupSessionRef = React.useRef(null)
  if(!lookupSessionRef.current)
    lookupSessionRef.current = createLookupSession()

  // Rerank scheduling (plans/unified-mapper-model.md "Rerank — debounce +
  // in-flight check"). Replaces the legacy "wait for every algo to
  // complete" trigger with: any ConceptRow with rerank_score === undefined
  // makes its row eligible; debounce coalesces rapid algo completions;
  // in-flight map (row -> a promise that settles when its rerank ends)
  // prevents double-firing.
  const inFlightRerankRef = React.useRef(new Map())
  const rerankDebounceRef = React.useRef({})
  const rerankRerunNeededRef = React.useRef(new Set())
  // Forward-ref pointer for mergeIntoRowMatchState (declared earlier in
  // the component) to call scheduleRerank (declared later). The ref is
  // wired up via useEffect once scheduleRerank exists.
  const scheduleRerankRef = React.useRef(null)
  // Same forward-ref pattern for ensureLoaded — mergeIntoRowMatchState
  // calls it to auto-fill 'pending'/'partial' ConceptDefinitions as they
  // arrive, but ensureLoaded is defined later in the component.
  const ensureLoadedRef = React.useRef(null)

  /*eslint no-undef: 0*/
  const AI_ASSISTANT_API_URL = window.AI_ASSISTANT_API_URL || process.env.AI_ASSISTANT_API_URL
  const SCISPACY_API_URL = window.SCISPACY_LOINC_API_URL || process.env.SCISPACY_LOINC_API_URL
  const OCL_ONLINE_API_URL = window.OCL_ONLINE_API_URL || process.env.OCL_ONLINE_API_URL
  const inAIAssistantGroup = Boolean(hasCapability(user, 'users.mapper_ai_assistant') && AI_ASSISTANT_API_URL)
  // What the checkpoints in autoMatchCheck.js get about the OCL AI Assistant
  const aiAssistant = {
    usage: getMapperPreview({projectId: params.projectId, user}).aiAssistantUsage,
    projectId: params.projectId,
    apiURL: getAPIURL(),
  }
  const isCoreUser = hasAuthGroup(user, 'core_user')
  // Batch size and concurrent requests per algorithm the user can set
  // (ocl_online#274, ocl_issues#2849, ocl_online#517)
  const requestLimits = getRequestLimits(getMapperSettings(user))
  const mapperPreview = getMapperPreview({user})
  // Only staff choose the AI model and prompt template (canSelectAIModel gates
  // both pickers). Users granted it keep the output language; everyone else
  // gets the project's template and its default model.
  const { canSelectAIModel, canSetAIOutputLocale } = getAIAssistantChoices(user)
  const CANDIDATES_LIMIT = 15
  const canScispacy = Boolean(
    hasCapability(user, 'users.mapper_scispacy') && canBridge && SCISPACY_API_URL && toggles.SCISPACY_LOINC_TOGGLE === true
  )
  const runnableAlgos = filter(algosSelected, algo => canRunAlgorithm(algo, {canBridge, canScispacy}))
  const matchAlgorithmIds = map(filter(algosSelected, algo => spendsMatchQuota(algo, {canBridge})), 'id')
  const isMultiAlgo = algosSelected.length > 1
  const scispacyEnabled = find(algosSelected, {type: 'ocl-scispacy'})
  const bridgeAlgo = find(algosSelected, a => ['ocl-bridge', 'ocl-ciel-bridge'].includes(a.type))
  const bridgeEnabled = Boolean(bridgeAlgo)
  const selectedTargetRepoVersion = getTargetRepoVersionId(repoVersion)

  // Build projectContext for the unified-model normalizer. Reads target repo
  // canonical_url from repo metadata; if absent, derives
  // 'https://ns.openconceptlab.org' + relative URL (per OCL canonical
  // conventions — see plans/unified-mapper-model.md). When a bridge algo is
  // selected, includes bridge_repo derived from algo.target_repo_url.
  const buildProjectContext = React.useCallback(() => {
    if(!repo?.url || !selectedTargetRepoVersion) return null
    const targetCanonical = repo.canonical_url || `https://ns.openconceptlab.org${repo.url}`
    const ctx = {
      namespace: namespace || get(project, 'owner_url') || owner,
      target_repo: {
        relative_url: repo.url,
        canonical_url: targetCanonical,
        canonical_url_source: repo.canonical_url ? 'repo' : 'derived',
        version: selectedTargetRepoVersion
      }
    }
    // bridge_repo when a bridge algo is in use. Prefer the explicit canonical
    // URL captured on the algo's bridge_repo metadata (set via the
    // MultiAlgoSelector bridge canonical_url field, PR2b); fall back to the
    // derived form (https://ns.openconceptlab.org + relative_url) when only
    // the relative URL is known.
    const bridgeRelativeUrl = bridgeAlgo?.target_repo_url
    if(bridgeAlgo && bridgeRelativeUrl) {
      const explicitBridgeCanonical = bridgeAlgo?.bridge_repo?.canonical_url
      ctx.bridge_repo = {
        relative_url: bridgeRelativeUrl,
        canonical_url: explicitBridgeCanonical || `https://ns.openconceptlab.org${bridgeRelativeUrl}`,
        canonical_url_source: explicitBridgeCanonical ? 'repo' : 'derived',
        ...(bridgeAlgo?.target_repo_version ? { version: bridgeAlgo.target_repo_version } : {})
      }
    }
    return ctx
  }, [project, owner, repo, bridgeAlgo, namespace, selectedTargetRepoVersion])

  const baseAlgos = useAlgos(t)
  const [apiAlgos, setApiAlgos] = React.useState([]);
  // canBridge comes from the BridgeMatch component, which only mounts once it has a
  // bridge repo. Before any bridge algo is selected (new project) fall back to the
  // one the API offers, otherwise the option can never be enabled to select it.
  const bridgeProbeAlgo = getBridgeToLoad(bridgeAlgo, apiAlgos)
  React.useEffect(() => {
    if (!OCL_ONLINE_API_URL) return;

    const controller = new AbortController();

    (async () => {
      try {
        const service = APIService.new();
        service.URL = OCL_ONLINE_API_URL;
        service.appendToUrl('/match-algorithms/');

        const response = await service.get();
        const _algos = response?.data?.results || []
        setApiAlgos(_algos);
      } catch {
        // pass
      }
    })();

    return () => controller.abort();
  }, [OCL_ONLINE_API_URL]);

  const algos = React.useMemo(() => {
    const keyOf = (a) => `${a.id}::${a.type}`;

    const map = new Map();
    for (const a of baseAlgos || []) map.set(keyOf(a), a);
    for (const a of apiAlgos || []) map.set(keyOf(a), a); // API overrides

    return Array.from(map.values());
  }, [baseAlgos, apiAlgos]);

  const [targetSourcesFromRows, setTargetSourcesFromRows] = React.useState({}) //{dataKey: [source1_original_name, source2_original_name]}

  let headers = find(algosSelected, {type: 'ocl-semantic'})?.id ? SEMANTIC_SEARCH_HEADERS : HEADERS
  if(repoVersion?.properties)
    headers = [...headers, ...compact(repoVersion?.filters?.map(_filter => {
      if(_filter?.code && !['concept_class', 'datatype'].includes(_filter.code))
        return {id: `property__${_filter.code}`, label: `Property: ${_filter.code}`, description: _filter.description || ''}
    }))]

  // The target repo can load after the file (and so its properties), so
  // re-suggest columns the user has not edited yet (ocl_issues#2907).
  const headersKey = map(headers, 'label').join('|')
  React.useEffect(() => {
    setColumns(prev => resuggestColumns(prev, headers))
  }, [headersKey])

  React.useEffect(() => {
    fetchMapTypes()
    fetchOclLocales()
    fetchAIModels()

    if(params.projectId && params.owner) {
      fetchAndSetProject()
      return
    }
    if(templateFromProjectURL) {
      createProjectFromTemplate()
    }
    refreshMapperQuotaCache()
  }, [])

  React.useEffect(() => {
    setPermissionDenied(false)
  }, [params.projectId])

  // A project's first save gives the route its id, after the save's own
  // refresh, which named no project: the chip asks for the new project's
  // report then, with the capabilities, in case they grant the OCL AI
  // Assistant only now (OpenConceptLab/ocl_online#641).
  const usageRouteProjectIdRef = React.useRef(params.projectId)
  React.useEffect(() => {
    if(usageRouteProjectIdRef.current === params.projectId)
      return
    usageRouteProjectIdRef.current = params.projectId
    if(params.projectId)
      refreshMapperQuotaCache()
  }, [params.projectId])

  const isCheckedNewProject = !params.projectId && !project?.id && mapperQuotaCacheVersion > 0 && projectOwners !== undefined
  // decided once per new project: a later count or answer doesn't send the
  // person away from a draft
  const admittedNewProjectRef = React.useRef(null)
  const newProjectGate = decideNewProjectGate({
    checked: isCheckedNewProject,
    key: `${location.pathname}${location.search}`,
    admitted: admittedNewProjectRef.current,
    getReason: () => getNewProjectBlockReason(getMapperPreview(), projectOwners),
  })
  admittedNewProjectRef.current = newProjectGate.admitted
  const newProjectBlockReason = newProjectGate.reason

  // Someone who can start no more projects of their own starts one in an
  // organization that can own it.
  React.useEffect(() => {
    if(isCheckedNewProject && owner === signedInUser?.url && getNewProjectBlockReason(getMapperPreview()))
      setOwner(getAvailableOwner(projectOwners) || owner)
  }, [isCheckedNewProject])

  React.useEffect(() => {
    const isDefaultApplied = isRepoDefaultFilterApplied(repoVersion)
    if(project?.id)
      setIncludeDefaultFilter(Boolean(isDefaultApplied))
    else if(!isDefaultApplied && !isEmpty(repoVersion?.meta?.display?.default_filter || {})) {
      setProject({...project, filters: repoVersion?.meta?.display?.default_filter})
      setIncludeDefaultFilter(true)
    }
  }, [repoVersion, project])

  // Runs again only when an input it uses changes, not on every project change.
  const bridgeNamespace = namespace || get(project, 'owner_url') || owner
  React.useEffect(() => probeBridgeMappedSources({
    algo: bridgeProbeAlgo,
    selected: bridgeEnabled,
    namespace: bridgeNamespace,
    resolveVersion: (bridgeUrl, resolveNamespace) => APIService.new()
      .overrideURL('/$resolveReference/')
      .post([{url: bridgeUrl}], currentUserToken(), null, resolveNamespace ? {namespace: resolveNamespace} : undefined, true),
    readMappedSources,
    pinVersion: (algoId, version) => setAlgosSelected(prev => prev.map(algo =>
      algo?.id === algoId ? {...algo, target_repo_version: version} : algo
    )),
    onSources: (bridgeUrl, sources) => setBridgeMappedSources(prev => ({...prev, [bridgeUrl]: sources}))
  }), [bridgeProbeAlgo?.id, bridgeProbeAlgo?.target_repo_url, bridgeProbeAlgo?.target_repo_version, bridgeEnabled, bridgeNamespace])


  const createProjectFromTemplate = () => {
    setLoadingProject(true)
    // Columns are not part of the configurations; they come with the project.
    const columnsRequest = APIService.new().overrideURL(templateFromProjectURL).get()
      .then(response => response?.data?.columns || []).catch(() => [])
    APIService.new().overrideURL(templateFromProjectURL).appendToUrl('configurations/').get().then(async response => {
      const copiedProject = response.data
      templateColumnsRef.current = await columnsRequest
      setProject(null)
      setProjectPromptTemplateKey(copiedProject.prompt_template_key || '')
      setName(copiedProject.name ? t('map_project.create_similar_name', {name: copiedProject.name}) : '')
      setFilters(copiedProject.filters || {})
      // A copy starts without the original's saved tokens.
      setLookupConfig(normalizeLookupConfig(withoutTokens(copiedProject.lookup_config || {})))
      setNamespace(copiedProject.namespace || '')
      setCandidatesScore(copiedProject.score_configuration || {recommended: 99, available: 70})
      setRetired(Boolean(copiedProject.include_retired || false))
      setAlgosSelected(withoutTokens(copiedProject.algorithms || []))
      setEncoderModel(copiedProject.encoder_model || DEFAULT_ENCODER_MODEL)
      setUseLexicalVariants(Boolean(copiedProject.use_lexical_variants))
      setInputLocale((copiedProject.input_locales || [])[0] || '')
      if(copiedProject.target_repo_url) {
        const targetRepoVersion = getProjectTargetRepoVersion(copiedProject)
        fetchRepo(dropVersion(copiedProject.target_repo_url))
        fetchVersions(copiedProject.target_repo_url, targetRepoVersion)
      }
      setConfigure(true)
    }).finally(() => setLoadingProject(false))
  }

  const fetchAndSetProject = () => {
    setLoadingProject(true)
    let url = ['', params.ownerType, params.owner, 'map-projects', params.projectId, ''].join('/')
    // A save on leave may still be uploading: load after it lands, or the
    // stale copy's next autosave would overwrite it.
    whenSaved(params.projectId).then(() => APIService.new().overrideURL(url).get()).then(response => {
      if(response?.detail) {
        setPermissionDenied(true)
        baseSetAlert({message: response.detail, severity: 'error'})
        setLoadingProject(false)
        return
      }
      refreshMapperQuotaCache()
      setFilters(response.data?.filters || {})
      if(response.data?.url)
        projectLogsLoaderRef.current.load(response.data.url)
      if(response.data?.file_url) {
        fetch(response.data.file_url).then(res => res.text()).then(csvText => {
          const workbook = XLSX.read(csvText, { type: "string", raw: true });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const data = XLSX.utils.sheet_to_json(sheet, { raw: false, defval: '' })
          setProjectFromData(data, response.data)
          setAlgosSelected(map(response?.data?.algorithms || [], withSavedTokenURL))
          if (response?.data.columns?.length > 0) {
            // Saved mappings are the user's, so they are never re-suggested.
            const _columns = response.data.columns.map(toRestoredColumn)
            setColumns(_columns)
            setTargetSourcesFromRows(getTargetSourcesFromRows(_columns, data))
            let AIAssistantColVisibility = {}
            let colVisibility = {}
            let colWidth = {}
            response.data.columns.forEach(col => {
              if(col.hidden)
                colVisibility[col.dataKey] = false
              if(col.ai_assistant_hidden)
                AIAssistantColVisibility[col.dataKey] = false
              if(col.width) {
                if(isString(col.width)) {
                  let _width = parseInt(col.width.replace('px', ''))
                  if(!isNaN(_width))
                    col.width = _width
                }
                colWidth[col.dataKey] = col.width
              }
            })
            setColumnVisibilityModel(colVisibility)
            setAIAssistantColumns(AIAssistantColVisibility)
            setColumnWidth(colWidth)
          }
          setTimeout(() => {
            let _file = getFileObjectFromRows(response.data.input_file_name)
            setFile(_file)
            setName(response.data?.name || name || file?.name || '')
          }, 500)
          setLoadingProject(false)
        })
      } else {
        setLoadingProject(false)
      }
      // v2 wire format: candidates is {mapper_schema_version: 2,
      // concept_definitions: [[key, def], ...], rows: {idx: {...}, ...}}.
      // Direct deserialize into rowMatchState + conceptCache; no
      // normalizer round-trip needed (all data migrated to v2 in the
      // ocl_issues#2540 maintenance window).
      const savedCandidates = response.data?.candidates
      const isV2 = savedCandidates && !Array.isArray(savedCandidates) &&
                   savedCandidates.mapper_schema_version === 2
      const _cache = {}
      const _rowMatchState = {}
      const _rowStage = {}
      if(isV2) {
        for(const [defKey, def] of (savedCandidates.concept_definitions || [])) {
          _cache[defKey] = { ...def, key: defKey }
        }
        Object.assign(_rowMatchState, toStoredRowMatchState(savedCandidates.rows))
        // Reconstruct rowStage UI markers from rowMatchState:
        //   rerank: 1 if any concept_row has a rerank_score, else -1
        //   recommend: 1 if response.data.analysis[idx] is non-empty, else -1
        //   per-algo: 1 for each algorithm_response present on the row
        const analysis = response.data?.analysis || {}
        for(const [idxStr, row] of Object.entries(_rowMatchState)) {
          const hasRerank = Object.values(row?.concept_rows || {}).some(cr => isNumber(cr?.rerank_score))
          // A saved failed response reloads as failed (-2), not done (ocl_online#283).
          const stage = { rerank: hasRerank ? 1 : -1, recommend: isEmpty(analysis[idxStr]) ? -1 : 1, ...getAlgorithmStagesFromResponses(row) }
          _rowStage[idxStr] = stage
        }
      } else if(savedCandidates && !isEmpty(savedCandidates)) {
        // Pre-migration v1 data should not exist in prod after the
        // ocl_issues#2540 migration window. If it does, alert and skip —
        // the operator needs to re-run the migration script.
        setAlert({
          message: t(
            'map_project.candidates_legacy_shape',
            'This project was saved in the legacy candidates format. Contact an admin to re-run the v1->v2 migration.'
          ),
          severity: 'error',
          duration: 10
        })
      }
      setConceptCache(_cache)
      setRowMatchState(_rowMatchState)
      conceptCacheRef.current = _cache
      rowMatchStateRef.current = _rowMatchState
      setAlgosSelected(map(response.data.algorithms, withSavedTokenURL))
      setRowStage(_rowStage)

      setName(response.data?.name || '')
      setDescription(response.data?.description || '')
      setOwner(response.data?.owner_url)
      setRetired(Boolean(response.data?.include_retired))
      setCandidatesScore(response.data?.score_configuration)
      setLookupConfig(normalizeLookupConfig(withSavedTokenURL(response.data?.lookup_config)))
      lookupTokenWarnedRef.current = false
      setNamespace(response.data?.namespace || '')
      setEncoderModel(response.data?.encoder_model || DEFAULT_ENCODER_MODEL)
      setProjectPromptTemplateKey(response.data?.prompt_template_key || '')
      setPromptOutputLocale(response.data?.prompt_output_locale || null)
      // PR3-H: backend stores `input_locales` as a list; UI is single-select
      // for now, so we hydrate from the first element. Empty/missing on
      // older projects keeps the zero-regression "no filter" path active
      // until the user opens config and picks a language.
      setInputLocale((response.data?.input_locales || [])[0] || '')
      setUseLexicalVariants(Boolean(response.data?.use_lexical_variants))
      const rawAnalysis = response.data?.analysis || {}
      setAnalysis(Object.fromEntries(Object.entries(rawAnalysis).map(([k, v]) => [k, Array.isArray(v) ? v : [v]])))
      if(response.data?.url)
        readOnlyLockRef.current.awaitAccess()
      setProject(response.data)
      setConfigure(false)
    })
  }

  const isRepoDefaultFilterApplied = version => {
    const defaultFilter = version?.meta?.display?.default_filter || {};
    return !isEmpty(defaultFilter) && Object.keys(defaultFilter).every(key => has((project?.filters || {}), key));
  }

  const fetchMapTypes = () => APIService.orgs('OCL').sources('MapTypes').appendToUrl('concepts/lookup/').get().then(response => setAllMapTypes(response.data?.map(d => d.id)))

  // PR3-H: fetch the canonical locale catalog from /orgs/OCL/sources/Locales/.
  // ~486 concepts, each mapping a 3-letter ISO 639-3 id to a 2-letter BCP-47
  // `locale` and human-readable `display_name`. Like fetchMapTypes, this reads
  // the lookup endpoint, which returns only those fields and which the API
  // caches for 24 hours, instead of listing full concepts on every project
  // open (OpenConceptLab/ocl_issues#2902). The lookup has no `retired` field;
  // the source has no retired concepts. Concepts missing a `locale`
  // (e.g. macro-language groupings like "Creoles and pidgins") are filtered
  // out so the dropdown only offers usable filter values. The list is
  // sorted alphabetically by display name (English collation) to match the
  // convention used by browser/OS language pickers. On fetch failure the
  // state keeps the initial fallback list.
  const fetchOclLocales = () => APIService.orgs('OCL').sources('Locales').appendToUrl('concepts/lookup/').get(null, null, {verbose: true}).then(response => {
    const valid = (response?.data || []).filter(c => c?.locale)
    if (valid.length === 0) return
    const sorted = valid.map(c => ({id: c.locale, name: c.display_name}))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    setOclLocales(sorted)
  })

  const rowIndex = row?.__index

  const getColumns = row => {
    let _columns = []
    if(row) {
      _columns = map(row, (value, key) => {
        let width;
        if(['id', 'code'].includes(key.toLowerCase()))
          width = '60px'
        if(['changed by', 'creator'].includes(key.toLowerCase()))
          width = '75px'
        else if(['class', 'concept class', 'datatype'].includes(key.toLowerCase()))
          width = '100px'
        return {label: key, dataKey: key, width: width, original: key }
      })
    }
    return _columns
  }

  const getRowStateLabel = index => VIEWS[getStateFromIndex(index)]?.label || ''
  const getRowScoreDetails = index => getScoreDetails({search_meta: mapSelected[index]?.search_meta}, candidatesScore)
  const getRowMatchQualityLabel = index => {
    const qualityBucket = getRowScoreDetails(index).qualityBucket
    return qualityBucket ? t('map_project.' + qualityBucket) : t('map_project.unranked')
  }

  const getRowAIIndicatorMeta = (index, targetConcept) => {
    const status = rowStageRef.current[index]?.recommend
    const { latestAnalysis, primaryCandidateId, alternateCandidateIds } = getAIAnalysisCandidateIDs(analysis[index], conceptCacheRef.current)
    const targetCode = targetConcept?.id || targetConcept?.reference?.code
    return {
      status,
      latestAnalysis,
      primaryCandidateId,
      isPrimaryMatch: Boolean(targetCode && primaryCandidateId && targetCode === primaryCandidateId),
      isAlternateMatch: Boolean(targetCode && alternateCandidateIds.includes(targetCode)),
    }
  }

  const getColumnsForTable = () => {
    let cols = []
    forEach(columns, (column, idx) => {
      const isValidColumn = isValidColumnValue(column.label)
      const header = getColumnHeader(column, isValidColumn, Boolean(repoVersion?.version_url))
      const headerClass = header.mapping ? 'header-valid' : 'header-invalid'
      const isTextColumn = ['name', 'description', 'synonyms'].some(key => `${column.label} ${column.original}`.toLowerCase().includes(key))
      // first column also carries the row state icon
      let widthParams = {minWidth: isTextColumn ? 150 : (parseInt(idx) === 0 ? 100 : 60)}
      if(columns.length < 2)
        widthParams.flex = 1
      if (columnWidth[column.dataKey])
        widthParams.width = Math.max(Number(columnWidth[column.dataKey]) || 0, widthParams.minWidth)
      else if(isTextColumn)
        widthParams.width = 300
      else if(column.label.toLowerCase().includes('uuid') || column.label.toLowerCase().includes('external'))
        widthParams.width = 300
      else
        widthParams.width = 150
      cols.push({
        field: column.dataKey,
        headerName: column.label || column.original,
        headerClassName: headerClass,
        renderHeader: () => {
          if(header.mapping) {
            const isFiltered = filterModel.items.some((item) => item.field === column.dataKey && item.value);
            return <div style={{display: 'flex', alignItems: 'flex-start'}}>
                     {
                       parseInt(idx) === 0 &&
                         <span style={{display: 'inline-block', width: '32px', flexShrink: 0}} />
                     }
                     <div>
                     <div>
                       <span style={{ flexGrow: 1 }}>{header.name}</span>
                       {
                       isFiltered &&
                           <Tooltip title={t('map_project.clear_filter')}>
                             <IconButton
                               size="small"
                               onClick={(e) => {
                                 e.stopPropagation(); // prevent sorting on click
                                 const updatedItems = filterModel.items.filter((item) => item.field !== column.dataKey);
                                 setFilterModel({ ...filterModel, items: updatedItems });
                               }}
                             >
                               <ClearIcon fontSize="small" />
                             </IconButton>
                           </Tooltip>
                       }
                     </div>
                     <div><Chip color='warning' variant='outlined' size='small' label={header.mapping} sx={{fontSize: '12px', margin: '2px 0'}} /></div>
                     </div>
                   </div>
          }
        },
        renderCell: (params) => {
          if(parseInt(idx) === 0) {
            let val = has(params.row, column.dataKey + '__updated') ? params?.row[column.dataKey + '__updated'] : params.value
            const _state = VIEWS[getStateFromIndex(params.row.__index)]
            return <span style={{display: 'flex'}}>
                     <Tooltip title={_state.label}>
                       <Typography component='span' sx={{marginRight: '8px', color: _state.color + '.main'}}>
                         {_state.icon}
                       </Typography>
                     </Tooltip>
                     <span>{val}</span>
                   </span>
          }
        },
        valueGetter: (value, _row) => has(_row, column.dataKey + '__updated') ? _row[column.dataKey + '__updated'] : value,
        ...widthParams
      })
    })
    cols.push({
      field: '_targetCode_',
      headerName: t('map_project.target_code'),
      width: columnWidth['_targetCode_'] || 360,
      renderCell: params => {
        const targetConcept = getConcept(mapSelected[params.row.__index])
        const aiMeta = AI_ASSISTANT_API_URL ? getRowAIIndicatorMeta(params.row.__index, targetConcept) : null
        const isAISkipped = aiMeta?.status === -5
        // A row without a target shows the AI's progress, failure or skip too
        if(targetConcept?.id || [0, -2, -5].includes(aiMeta?.status)) {
          return (
            <span style={{display: 'flex', alignItems: 'flex-start', gap: '6px', width: '100%'}}>
              {
                aiMeta?.status === 0 ?
                  <Tooltip title={t('map_project.ai_recommendation_running')}>
                    <span style={{display: 'inline-flex', paddingTop: '7px'}}>
                      <CircularProgress size={14} />
                    </span>
                  </Tooltip> :
                (aiMeta?.status === -2 || isAISkipped) ?
                  // A locked project's retry isn't run (OpenConceptLab/ocl_online#992)
                  <Tooltip title={editLock || t(isAISkipped ? 'map_project.ai_recommendation_skipped_retry' : 'map_project.ai_recommendation_failed_retry')}>
                    <span style={{display: 'inline-flex'}}>
                      <IconButton size='small' disabled={Boolean(editLock)} sx={{padding: '4px', margin: '3px -4px 0'}} onClick={e => { e.stopPropagation(); fetchRecommendation(params.row) }}>
                        {editLock ? <LockedIcon icon={<AssistantIcon color='disabled' fontSize='small' />} /> : <AssistantIcon color={isAISkipped ? 'secondary' : 'error'} fontSize='small' />}
                      </IconButton>
                    </span>
                  </Tooltip> :
                aiMeta?.latestAnalysis ?
                  <Tooltip title={getAIIndicatorTooltip(aiMeta, t)}>
                    <span style={{display: 'inline-flex', paddingTop: '7px'}}>
                      <AssistantIcon color={aiMeta.isPrimaryMatch ? 'primary' : 'warning'} fontSize='small' />
                    </span>
                  </Tooltip> :
                null
              }
              {
                targetConcept?.id &&
                  <span style={{minWidth: 0, flex: 1}}>
                    <Concept key={`${params.row.__index}-${targetConcept.id}`} sx={{padding: 0}} repoVersion={repoVersion} isTargetLoading={versionsStatus === 'loading'} notClickable firstChild concept={withCandidateNames(targetConcept, rowMatchStateRef.current?.[params.row.__index], conceptCacheRef.current)} noScore onCardClick={false} inputLocale={inputLocale} locales={filters.locale || ''} asTarget />
                  </span>
              }
            </span>
          )
        }
      }
    })
    cols.push({
      field: '_rowState_',
      headerName: t('map_project.state'),
      width: columnWidth['_rowState_'] || 130,
      valueGetter: (_, row) => getRowStateLabel(row.__index),
      renderCell: params => {
        const state = VIEWS[getStateFromIndex(params.row.__index)]
        return (
          <Chip
            size='small'
            icon={state?.icon}
            label={state?.label || ''}
            color={state?.color || 'default'}
            variant='outlined'
          />
        )
      }
    })
    cols.push({
      field: '_matchQuality_',
      headerName: t('map_project.group_by_match_quality'),
      width: columnWidth['_matchQuality_'] || 160,
      align: 'left',
      headerAlign: 'left',
      valueGetter: (_, row) => {
        const quality = rowQualities[row.__index]
        if(quality?.source === 'candidate')
          return t('map_project.' + quality.bucket)
        return mapSelected[row.__index] ? getRowMatchQualityLabel(row.__index) : ''
      },
      renderCell: params => {
        // No match proposed yet: the row's best candidate, outlined.
        const quality = rowQualities[params.row.__index]
        if(quality?.source === 'candidate')
          return (
            <Tooltip title={t('map_project.best_candidate_quality')}>
              <Chip
                size='small'
                label={t('map_project.' + quality.bucket)}
                sx={{borderColor: SCORES_COLOR[quality.bucket], color: TEXT_GRAY}}
                variant='outlined'
              />
            </Tooltip>
          )
        if(!mapSelected[params.row.__index])
          return null
        const details = getRowScoreDetails(params.row.__index)
        const label = getRowMatchQualityLabel(params.row.__index)
        return (
          <Chip
            size='small'
            label={label}
            sx={details.qualityBucket ? {backgroundColor: SCORES_COLOR[details.qualityBucket], color: TEXT_GRAY} : undefined}
            variant={details.qualityBucket ? 'filled' : 'outlined'}
          />
        )
      }
    })
    cols.push({
      field: '_bestScore_',
      headerName: t('search.search_score'),
      width: columnWidth['_bestScore_'] || 130,
      align: 'left',
      headerAlign: 'left',
      type: 'number',
      valueGetter: (_, row) => getRowScoreDetails(row.__index).percentile,
      renderCell: params => {
        const details = getRowScoreDetails(params.row.__index)
        return details.rerankScore || ''
      }
    })
    cols.push({
      field: '_rawScore_',
      headerName: t('search.search_raw_score'),
      width: columnWidth['_rawScore_'] || 130,
      align: 'left',
      headerAlign: 'left',
      type: 'number',
      valueGetter: (_, row) => getRowScoreDetails(row.__index).score,
      renderCell: params => {
        const details = getRowScoreDetails(params.row.__index)
        return details.algoScore || ''
      }
    })
    cols.push({
      field: '_mapType_',
      headerName: t('map_project.map_type'),
      width: columnWidth['_mapType_'] || 150,
      valueGetter: (_, row) => mapSelected[row.__index] ? (mapTypes[row.__index] || '') : '',
      renderCell: params => {
        if(!mapSelected[params.row.__index])
          return null
        const mapType = mapTypes[params.row.__index]
        return mapType ? (
          <Chip
            size='small'
            label={mapType}
            variant='outlined'
            color='primary'
          />
        ) : null
      }
    })
    cols.push({
      field: '_algorithms_',
      headerName: t('map_project.algorithms'),
      width: columnWidth['_algorithms_'] || 220,
      sortable: false,
      valueGetter: (_, row) => {
        const targetConcept = getConcept(mapSelected[row.__index])
        const contributingAlgorithms = targetConcept?.search_meta?.contributing_algorithms || []
        const contributingAlgorithmIds = targetConcept?.search_meta?.contributing_algorithm_ids || targetConcept?.contributingAlgorithmIds || []
        return compact([
          ...contributingAlgorithms.map(algo => algo?.algorithm_id),
          ...contributingAlgorithmIds,
          targetConcept?.search_meta?.algorithm
        ]).join(', ')
      },
      renderCell: params => {
        const targetConcept = getConcept(mapSelected[params.row.__index])
        const contributingAlgorithms = targetConcept?.search_meta?.contributing_algorithms || []
        const contributingAlgorithmIds = targetConcept?.search_meta?.contributing_algorithm_ids || targetConcept?.contributingAlgorithmIds || []
        const algoIds = uniq(compact([
          ...contributingAlgorithms.map(algo => algo?.algorithm_id),
          ...contributingAlgorithmIds,
          targetConcept?.search_meta?.algorithm
        ]))
        return (
          <span style={{display: 'inline-flex', gap: '4px', flexWrap: 'wrap', padding: '4px 0'}}>
            {algoIds.map(algoId => <Chip key={algoId} size='small' label={algoId} variant='outlined' color='warning' />)}
          </span>
        )
      }
    })
    // Row number from the uploaded file, as a gutter ahead of the checkboxes.
    // Tied to __index, so it holds under sorting, filtering and search.
    const rowNumberDigits = String(rowNumberOf(Math.max((data?.length || 1) - 1, 0))).length
    const rowNumberWidth = Math.max(35, rowNumberDigits * 7 + 8)
    return [
      {
        field: '__rowNumber__',
        headerName: '',
        type: 'number',
        width: rowNumberWidth,
        minWidth: rowNumberWidth,
        resizable: false,
        hideable: false,
        filterable: false,
        disableColumnMenu: true,
        align: 'center',
        headerAlign: 'center',
        headerClassName: 'row-number-header',
        cellClassName: 'row-number-cell',
        valueGetter: (_, row) => rowNumberOf(row.__index),
      },
      {
        ...GRID_CHECKBOX_SELECTION_COL_DEF,
        renderHeader: () => (
          <DataGridPageSelectionHeaderCheckbox
            selectedRowIds={selectedRowIds}
            onSelectionChange={handleRowSelectionModelChange}
          />
        ),
      },
      ...cols
    ]
  }

  const getTargetSourcesFromRows = (cols, _data) => {
    let sources = {};
    let __data = _data || data
    filter(cols, {label: 'Mapping: List'})?.forEach(col => {
      let values = map(__data, row => row[col.dataKey].split(',').map(source => get(source?.trim()?.split(':'), '0')))
      sources[col.dataKey] = uniq(compact(flatten(values)))
    })
    filter(cols, {label: 'Mapping: Code'})?.forEach(col => {
      sources[col.dataKey] = col.dataKey.toLowerCase().replace('_code', '')
    })
    return sources
  }

  const getMapConfigs = () => {
    let configs = []
    forEach(filter(columns, col => ['Mapping: Code', 'Mapping: List'].includes(col?.label)), col => {
      const isList = col.label === 'Mapping: List'
      let config = {
        type: isList ? 'mapping-list' : 'mapping-code',
        input_column: col.dataKey,
      }
      if(isList)
        config.target_urls = col.targetSource
      else
        config.target_source_url = get(values(col.targetSource), '0')
      if((isList && !isEmpty(config.target_urls)) || (!isList && config.target_source_url))
        configs.push(config)
    })
    return configs
  }

  const updateColumn = (position, newValue, key) => {
    if(key === 'targetSource') {
      // Each source picker sets its value on mount, often several in one render,
      // so merge into the latest state; this render's copy would keep only the last.
      setColumns(prev => updateColumnState(prev, position, {...prev[position]?.targetSource, ...newValue}, key))
      return
    }
    // A manual choice takes its field back from any suggestion holding it.
    const cols = resuggestColumns(updateColumnState(columns, position, newValue, key), headers)
    setColumns(cols)
    setTargetSourcesFromRows(getTargetSourcesFromRows(cols))
  }

  const resetState = () => {
    facetsRequestsRef.current = {}
    latestFacetRequestRef.current = {}
    setRowStatuses({reviewed: [], readyForReview: [], unmapped: []})
    setDecisions({})
    setDecisionFilters([])
    setMatchedConcepts([])
    setRowMatchState({})
    rowMatchStateRef.current = {}
    setSearchedConcepts({})
    setFetchedFacets({})
    setRowFacetKeys({})
    setSearchResponse({})
    setNotes({})
    setMapTypes({})
    setProposed({})
    setMapSelected({})
    setStartMatchingAt(false)
    setEndMatchingAt(false)
    setBulkAIAnalysisStartedAt(false)
    setBulkAIAnalysisEndedAt(false)
    setBridgeCandidatesStartedAt(false)
    setBridgeCandidatesEndedAt(false)
    setScispacyCandidatesStartedAt(false)
    setScispacyCandidatesEndedAt(false)
    setSearchStr('')
    setRow(false)
    setLoadingMatches(false)
    setEdit([])
    setSelectedRowStatus('all')
    setDecisionTab('candidates')
    setSearchText('')
    setShowItem(false)
    setAutoMatchScope('unmapped')
    setSelectedRowIds([])
    setAlert(false)
    setSelectedCandidatesScoreBucket(false)
    setScoreBucketSortBy('desc')
    rowThrottlesRef.current = {}
    setRowStage({})
  }

  const handleFileUpload = event => {
    resetState()
    const file = event.target.files[0];
    setFile(file)
    if(!name)
      setName(file?.name || '')
    const reader = new FileReader();
    reader.onload = (e) => {
      const workbook = XLSX.read(e.target.result, { type: 'binary', raw: true, cellText: true, codepage: 65001 });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      setProjectFromData(XLSX.utils.sheet_to_json(sheet, { raw: false, defval: '' }))
    };
    reader.readAsBinaryString(file);
  };

  const setProjectFromData = (jsonData, projectData) => {
    let _data = []

    const reservedKeys = [
      '__Concept ID__', '__Concept URL__', '__Match Score__', '__Match Type__', '__Decision__', '__Note__', '__State__', '__Proposed__', '__Repo Version__', '__Repo ID__', '__Repo URL__', '__Map Type__',
      '__map_concept_id__',
      '__map_concept_name__',
      '__map_concept_url__',
      '__map_type__',
      '__map_score__',
      '__map_unified_score__',
      '__map_raw_score__',
      '__Match Type__',
      '__oclai_match_quality__',
      '__oclai_assessment__',
      '__oclai_confidence_score__',
      '__oclai_rec_concept_id__',
      '__oclai_rec_concept_name__',
      '__oclai_alt_concepts__',
      '__oclai_oos_suggestions__',
      '__oclai_rationale__',
      '__row_decision__',
      '__row_status__',
      '__row_map_status__',
      '__proposed__',
      '__map_repo_id__',
      '__map_repo_url__',
      '__match_type__',
      '__map_algorithm__'
    ]
    const optionalReservedKeys = ['__Concept Name__', '__map_concept_name__']
    let columns = keys(jsonData[0])
    let isResuming = params?.projectId || every(reservedKeys, key => columns.includes(key))
    let _decisions = {}
    let _mapSelected = {}
    let _notes = {}
    let _mapTypes = {}
    let _proposed = {}
    let _repo = null
    // The URL of the repository _repo came from, read from its own row.
    let _repoRowURL = ''
    let _states = {...rowStatuses}
    const savedMatches = keyBy(compact(projectData?.matches), 'rowIndex')
    const repoVersionURL = data['__Repo URL__'] || data['__map_repo_url__']
    const repoURL = dropVersion(repoVersionURL)
    const repoVersion = data['__Repo Version__'] || getTargetRepoVersionFromUrl(repoVersionURL)
    forEach(jsonData, (data, index) => {
      data.__index = index
      if(isResuming) {
        let repo = {
          id: data['__Repo ID__'] || data['__map_repo_id__'],
          version: repoVersion,
          url: repoURL,
          version_url: repoVersionURL
        }
        let concept = {
          id: data['__Concept ID__'] || data['__map_concept_id__'],
          display_name: data['__Concept Name__'] || data['__map_concept_name__'],
          url: data['__Concept URL__'] || data['__map_concept_url__'],
          search_meta: {
            search_normalized_score: data['__Match Score__'] || data['__map_score__'] || data['__map_unified_score__'],
            search_score: data['__map_raw_score__'],
            algorithm: data['__map_algorithm__']
          },
          repo: repo
        }
        if(concept?.id) {
          _mapSelected[index] = withSavedMatch(concept, savedMatches[index])
          _repo = repo
          _repoRowURL = data['__Repo URL__'] || data['__map_repo_url__'] || ''
        }
        let rowStateLabel = data['__State__'] || data['__row_status__'] || data['__row_map_status__']
        let state = keys(pickBy(VIEWS, info => info.label === rowStateLabel))[0]
        _states[state] = _states[state] || []
        _states[state].push(index)
        _decisions[index] = (data['__Decision__'] || data['__row_decision__']) === t('map_project.none') ? undefined : (data['__Decision__'] || data['__row_decision__'])
        _notes[index] = restoredNote(data['__Note__'], savedMatches[index])
        _mapTypes[index] = data['__Map Type__'] || data['__map_type__']
        _proposed[index] = (data['__Proposed__'] || data['__proposed__']) ? JSON.parse(data['__Proposed__'] || data['__proposed__']) : undefined
        data = omit(data, [...reservedKeys, ...optionalReservedKeys])
      }
      _data.push(data)
    })
    if(isResuming) {
      setNotes(_notes)
      setMapTypes(_mapTypes)
      setDecisions(_decisions)
      setMapSelected(_mapSelected)
      setRowStatuses(_states)
      setProposed(_proposed)

      let repoURL = projectData?.target_repo_url || _repo?.url
      let repoVersion = getProjectTargetRepoVersion(projectData) || _repo?.version || ''
      if(repoURL) {
        // The saved rows' repository stands in for a failed read only if it's
        // this project's target.
        fetchRepo(repoURL, isSameTargetRepo(_repo, _repoRowURL, repoURL) ? _repo : null)
        fetchVersions(repoURL, repoVersion)
      }
    }

    setData(_data);
    if(!isResuming) {
      // Preview projects hold the first N rows of the spreadsheet; say so at
      // import instead of surprising the user at Auto Match.
      const { rowsPerProject } = mapperPreview
      if(!rowsPerProject.unlimited && isNumber(rowsPerProject.limit) && _data.length > rowsPerProject.limit)
        baseSetAlert({
          severity: 'info',
          duration: 10000,
          message: t('map_project.preview_rows_activated_notice', {
            limit: rowsPerProject.limit.toLocaleString(),
            total: _data.length.toLocaleString()
          })
        })
    }
    if(!isResuming)
      setRowStatuses(prev => {
        prev.unmapped = map(_data, '__index')
        return prev
      })

    // Uploaded columns start as suggestions (`auto`) until the user edits them.
    const cols = map(getColumns(omit(_data[0], ['__index'])), col => ({...col, auto: true}))
    setColumns(resuggestColumns(applyTemplateColumns(cols, templateColumnsRef.current), headers))
  }

  const getReferencesForImport = (collection, scope, cascadeMethod, transformReferences) => {
    const approvedOnly = scope === 'approved'
    return map(mapSelected, (data, index) => {
      if(approvedOnly && !rowStatuses.reviewed.includes(parseInt(index)))
        return null
      let url = data?.url

      if(data?.repo?.version_url)
        url = data.repo.version_url + 'concepts/' + data.id + '/'
      else if(data?.repo?.url)
        url = data.repo.url + 'concepts/' + data.id + '/'
      const payload = {
        collection_url: collection.url,
        type: 'Reference',
        data: {expressions: [url]}
      }
      if(transformReferences)
        payload.__transform = 'extensional'
      if(['sourcemappings', 'sourcetoconcepts'].includes(cascadeMethod))
        payload.__cascade = cascadeMethod
      else if(cascadeMethod === 'OpenMRSCascade')
        payload.__cascade = {
          "method": "sourcetoconcepts",
          "cascade_levels": "*",
          "map_types": "Q-AND-A,CONCEPT-SET",
          "return_map_types": "*"
        }
      return payload
    })
  }

  const onImport = (collection, scope, cascadeMethod, transformReferences) => {
    setOpenImportToCollection(false)
    const references = compact(getReferencesForImport(collection, scope, cascadeMethod, transformReferences))
    if(references.length > 0) {
      const payload = {data: references}
      APIService.new().overrideURL('/importers/bulk-import/').post(payload).then(response => {
        if(response.status === 202) {
          setAlert({message: t('map_project.import_accepted'), duration: 5, severity: 'success'})
          const id = response.data.id
          if(['STARTED', 'PENDING', 'RECEIVED'].includes(response.data.state)) {
            response.data.interval = setInterval(() => updateImportStatus(id), 1000)
          }
          setImports([...imports, response.data])
          projectLog({
            action: 'saved_to_collection',
            extras: {collection_url: collection.url, id: collection.id, task_id: id}
          })
        } else {
          setAlert({message: t('map_project.import_failed'), duration: 2, severity: 'error'})
        }
      })
    }
  }

  const updateImportStatus = importId => {
    if(!importId)
      return
    APIService.new().overrideURL(`/importers/bulk-import/?task=${importId}`).get().then(response => {
      setImports(prev => {
        let index = findIndex(prev, {id: importId})
        let oldResponse = prev[index]
        if(oldResponse.interval && !['STARTED', 'PENDING', 'RECEIVED'].includes(response?.data?.state))
          clearInterval(oldResponse.interval)
        const updated = [...prev];
        updated[index] = {...response.data, interval: oldResponse.interval}
        return updated
      })
    })
  }

  const downloadImportReport = importId => {
    if(!importId)
      return
    GAService.recordActionEvent('MapProject Download', 'download_import_report')
    APIService.new().overrideURL('/importers/bulk-import/').get(null, null, {task: importId, result: 'json'}).then(res => {
      if(get(res, 'data')) {
        downloadObject(JSON.stringify(res.data, undefined, 2), 'application/json', `${importId}.json`)
      }
    })
  }

  const onSave = (options = {}) => {
    const isAutoSave = options.source === 'auto'
    if(isAutoSave && (!project?.id || readOnlyLockRef.current.isHeld()))
      return
    // Only a missing version refuses an autosave, and a saved project keeps its
    // work whatever else its settings lack. A refusal names all that's missing.
    const isVersionMissing = !repoVersion?.version_url || !selectedTargetRepoVersion
    const errors = getMissingRequired({owner, name, file, repo, columns, isVersionMissing}, t)
    if(isVersionMissing || (!isAutoSave && errors.length)) {
      setConfigure(true)
      setShowRequiredErrors(true)
      setAlert({message: errors.join(' '), severity: 'error', duration: 8, isRefusedSave: true})
      return
    }
    // After the checks, so a refused save leaves a pending autosave to run.
    if(!isAutoSave) {
      autosaveSchedulerRef.current.cancel()
      setAlert(prev => prev?.isRefusedSave ? false : prev)
    }
    const rowLogsForSave = options.logs || logsRef.current
    const projectLogsForSave = options.projectLogs || projectLogsRef.current
    const editsInSave = editTrackerRef.current.saving()
    setIsSaving(true)
    const f = getFileObjectFromRows()
    const selected = buildMatchEntries(map(data, row => row.__index), mapSelected, notes, (data, i) => {
      return {
        url: data?.url,
        repoURL: data?.repo?.version_url || data?.repo?.url,
        mapType: mapTypes[i],
        state: VIEWS[getStateFromIndex(parseInt(i))].label,
        decision: decisions[i] || 'None',
        note: notes[i] || undefined,
        proposed: isEmpty(proposed[i]) ? undefined : JSON.stringify(proposed[i]),
        rowIndex: i,
        concept: getConcept(data)
      }
    })
    // v2 wire format: rowMatchState + conceptCache (see serializeCandidates).
    const candidates = serializeCandidates(rowMatchStateRef.current, conceptCacheRef.current)
    const formData = new FormData();
    formData.append('file', f);
    formData.append('candidates', JSON.stringify(candidates))
    formData.append('analysis', JSON.stringify(analysis))
    formData.append('matches', JSON.stringify(selected))
    formData.append('name', name || f.name)
    formData.append('description', description)
    formData.append('columns', JSON.stringify(map(columns, col => ({...col, hidden: columnVisibilityModel[col.dataKey] === false, width: columnWidth[col.dataKey] || undefined, ai_assistant_hidden: AIAssistantColumns[col.dataKey] === false}))))
    formData.append('target_repo_url', repoVersion.version_url)
    // Persist the live target_repo canonical so reload doesn't need to wait
    // for fetchRepo. Without this the load path falls back to a derived
    // canonical (https://ns.openconceptlab.org/...) that doesn't match the
    // real repo canonical (e.g. http://loinc.org), causing the Quality-view
    // filter on conceptDefinition.reference.url to reject all candidates.
    if(repo?.canonical_url)
      formData.append('target_repo', JSON.stringify({
        canonical_url: repo.canonical_url,
        owner: repo.owner,
        owner_type: repo.owner_type,
        source: repo.short_code || repo.id,
        source_version: selectedTargetRepoVersion
      }))
    formData.append('algorithms', JSON.stringify(map(algosSelected, withoutLocalKeys)))
    formData.append('score_configuration', JSON.stringify(candidatesScore))
    formData.append('lookup_config', JSON.stringify(withoutLocalKeys(lookupConfig)))
    // Always send `namespace` (including empty string) so clearing the field
    // in the UI actually propagates to the server. The server reads empty
    // as "use the project owner default"; gating the append on truthiness
    // silently dropped the clear and kept the stale value in storage.
    formData.append('namespace', namespace || '')
    formData.append('encoder_model', encoderModel || DEFAULT_ENCODER_MODEL)
    formData.append('include_retired', retired)
    formData.append('filters', JSON.stringify(getFilters()))
    formData.append('prompt_template_key', getProjectPromptTemplateKey())
    formData.append('prompt_output_locale', promptOutputLocale || '')
    // PR3-H: backend field is plural (ArrayField) — single-select UI wraps
    // the value in a one-element list. Future multi-select can send N
    // elements without any backend change.
    if(inputLocale)
      formData.append('input_locales', JSON.stringify([inputLocale]))
    formData.append('use_lexical_variants', useLexicalVariants)
    const isUpdate = Boolean(project?.id)
    if(!isAutoSave)
      GAService.recordUpsertEvent('MapProject', isUpdate, 'map_project')
    // The read-only lock this save was sent under (readOnlyLockRef)
    let sentUnder = null
    const send = () => {
      sentUnder = readOnlyLockRef.current.stampSend()
      const service = APIService.new().overrideURL(owner).appendToUrl('map-projects/')
      if(isUpdate)
        return service.appendToUrl(project.id + '/')
          .put(formData, null, {"Content-Type": "multipart/form-data"}, undefined, true)
      return service.post(formData, null, {"Content-Type": "multipart/form-data"}, undefined, true)
    }
    // options.after: a save still in flight. This payload is built now and
    // sent once that settles, so the older one can't land after it, unless
    // that one turned the project read-only.
    const service = sendAfter(options.after, send, () => isAutoSave && readOnlyRef.current)

    // Where the user was when saving: a save that lands once they went
    // elsewhere mustn't pull them back.
    const pathAtSave = history.location.pathname
    // Resolves true once the project saved.
    const request = service.then(response => {
      setIsSaving(false)
      if(response === SAVE_SKIPPED)
        return false
      const status = response?.response?.status || response?.status
      const errorData = response?.response?.data || (response?.data?.id ? null : response?.data)
      if(response?.data?.id) {
        setShowRequiredErrors(false)
        const saveLog = {
          action: isAutoSave ? 'Auto Saved' : (isUpdate ? 'Updated' : 'Created'),
          description: isAutoSave ? t('map_project.auto_saved_changes') : undefined,
          created_at: moment().toDate(),
          user: user.username || user.id,
          extras: isAutoSave ? {reasons: options.reasons || []} : (isUpdate ? undefined : {project: withoutTokens(response.data)})
        }
        // Entries logged while the save was in flight are kept. A save that
        // lands after the user opened another project uses the logs as they
        // were when it started, and leaves the open project's alone
        // (ocl_issues#2849).
        const isOtherProjectOpen = isUpdate && String(projectIdRef.current) !== String(response.data.id)
        const savedProjectLogs = [saveLog, ...(isOtherProjectOpen ? projectLogsForSave : projectLogsRef.current)]
        const savedRowLogs = isOtherProjectOpen ? rowLogsForSave : logsRef.current
        if(!isOtherProjectOpen) {
          projectLogsRef.current = savedProjectLogs
          setProjectLogs(savedProjectLogs)
        }
        if(options.closeConfigure !== false) {
          configSnapshotOnOpenRef.current = null
          setConfigure(false)
        }
        setProjectPromptTemplateKey(response.data?.prompt_template_key || getProjectPromptTemplateKey())
        // The answer has no owner: the project keeps the one it was saved
        // under, so what names it is right before a reload (ocl_online#942).
        setProject(withSavedOwner(response.data, owner))
        // The new project's usage is asked for once the route has its id.
        if(!isUpdate)
          refreshMapperQuotaCache({usage: false})
        if(response.data.url && isMountedRef.current && !options.leaving && history.location.pathname === pathAtSave) {
          ownNavigationRef.current = true
          try {
            history.push(response.data.url, {mapProjectFrom: pathAtSave})
          } finally {
            ownNavigationRef.current = false
          }
        }
        if(!isAutoSave)
          baseSetAlert({severity: 'success', message: t('map_project.successfully_saved'), duration: 2000})

        // A save that went through ends read-only first, so its log is posted:
        // not while it turned read-only again after this save was sent. Its
        // edits then stay unsaved, and are queued once read-only ends.
        readOnlyLockRef.current.releaseAfterSave(sentUnder, () => editTrackerRef.current.saved(editsInSave))
        if(projectLogsLoaderRef.current.canSend(response.data.url))
          postProjectLogs(response.data.url, {row_logs: savedRowLogs, project_logs: savedProjectLogs})
        lastSaveFailedRef.current = false
        return true
      }
      lastSaveFailedRef.current = true
      // Recorded before it's shown, or not shown as the page closes, so a save
      // queued behind this one isn't sent.
      const readOnlyRefused = recordReadOnlyRefusal(response, body => readOnlyLockRef.current.enter(toLimitRefusal(body)))
      if(isToldOnLeave({leaving: options.leaving, mounted: isMountedRef.current, readOnlyRefused}) && status !== 401) {
        // The user has left the project, so no dialog can show: say so once.
        baseSetAlert({severity: 'error', message: t('map_project.leave_save_failed', {name: name || project?.name, detail: errorData?.detail || t('unknown_error')}), duration: 12000})
      } else if(status === 403 && errorData?.error_code) {
        setPreviewLimit(toLimitRefusal(errorData))
      } else if(!isAutoSave && status !== 429 && status !== 401) {
        baseSetAlert({severity: 'error', message: errorData?.detail || t('unknown_error'), duration: 8000})
      }
      return false
    }).finally(() => {
      setIsSaving(false)
      if(inFlightSaveRef.current === request)
        inFlightSaveRef.current = null
    })
    inFlightSaveRef.current = request
    if(isUpdate)
      trackSave(project.id, request)
    return request
  }

  // onSave takes options, so it can't be bound to onClick directly — the click
  // event would arrive where the options object is expected.
  const onManualSave = () => onSave({source: 'manual'})

  // Work on a row other than the one open in the side panel (a run's, a grid
  // button's) must pass its index (OpenConceptLab/ocl_issues#2887).
  const log = (data, index) => {
    let idx = index === undefined ? rowIndex : index
    const nextLogs = {...logsRef.current, [idx]: [{created_at: moment().toDate(), user: user.username || user.id, ...data}, ...(logsRef.current[idx] || [])]}
    logsRef.current = nextLogs
    setLogs(nextLogs)
  }

  // A comment is kept in the row log, which the next save posts: until then
  // it's an edit no save kept.
  const onComment = comment => {
    editTrackerRef.current.edited()
    log({action: 'commented', description: comment})
  }

  const projectLog = data => {
    const newLog = {...data, created_at: moment().toDate(), user: user.username || user.id}
    const newLogs = [newLog, ...projectLogsRef.current]
    projectLogsRef.current = newLogs
    setProjectLogs(newLogs)
    if(project?.url && projectLogsLoaderRef.current.canSend(project.url))
      postProjectLogs(project.url, {row_logs: logsRef.current, project_logs: newLogs})
  }

  // A throttled or failed read settles, and a refused one (a 4xx) isn't
  // retried on a timer. It stops once the project is open in a newer page.
  const readProjectLogs = (url, isCancelled) => requestWithCapacityRetry(
    () => APIService.new().overrideURL(url).appendToUrl('logs/').request('GET', null, null, {handlesThrottle: true, timeout: LIGHT_REQUEST_TIMEOUT_MS}),
    {maxWaitMs: INTERACTIVE_WAIT_CAP_MS, isCancelled}
  ).then(savedLogsFromResult)

  // The saved log goes under what this page logged while it loaded, and is
  // sent with it if the page held an entry back.
  const onProjectLogsLoaded = (saved, url, send) => {
    const opened = {action: 'Opened', created_at: moment().toDate(), user: user.username || user.id}
    const merged = mergeSavedLogs(saved, {row_logs: logsRef.current, project_logs: [opened, ...projectLogsRef.current]})
    logsRef.current = merged.row_logs
    projectLogsRef.current = merged.project_logs
    setLogs(merged.row_logs)
    setProjectLogs(merged.project_logs)
    if(send)
      postProjectLogs(url, merged)
  }

  // POSTs the project's logs, waiting out a busy server. One POST at a time
  // per project: each sends the whole log, so an older one that waited out a
  // 429 mustn't land after a newer one, and a retry sends the latest log
  // triggered for that project, never another project's (ocl_issues#2849).
  // Best effort, like before. Not while the project is read-only: the API
  // refuses it, and the next save that goes through sends the whole log.
  const postProjectLogs = (url, logs) => {
    if(!url || readOnlyRef.current)
      return
    if(!logsSendersRef.current.has(url))
      logsSendersRef.current.set(url, createLatestSender(getPayload => requestWithCapacityRetry(
        () => APIService.new().overrideURL(url).appendToUrl('logs/').request('POST', getPayload(), null, {handlesThrottle: true, timeout: LIGHT_REQUEST_TIMEOUT_MS}),
        {maxWaitMs: INTERACTIVE_WAIT_CAP_MS}
      )))
    logsSendersRef.current.get(url).trigger({logs})
  }

  // Not after unmount: frozen state plus a late run's refs would save an
  // inconsistent project. Not while it's read-only: the API refuses it, and
  // the edit stays unsaved.
  const scheduleAutoSave = reason => {
    if(!isMountedRef.current)
      return
    editTrackerRef.current.edited()
    if(!readOnlyRef.current)
      autosaveSchedulerRef.current.schedule(reason)
  }

  // Edits kept back while it was read-only, or while its access was checked,
  // are queued for autosave once it isn't, while the page is open: a save that
  // lands after the user left mustn't send the edits they chose to discard. A
  // prompt to discard them, open as it ends, closes: leaving now saves them.
  const requeueUnsavedEdits = (reason = 'read_only_ended') => {
    setLeaveTarget(prev => prev?.readOnlyEdits ? null : prev)
    if(isMountedRef.current && editTrackerRef.current.hasUnsaved())
      autosaveSchedulerRef.current.schedule(reason)
  }

  // Opens the dialog for a refusal (a 403 body): its notice when it sends one,
  // else today's limit dialog. A read-only refusal also turns the project
  // read-only.
  const showLimitRefusal = (body, phase) => {
    const refusal = toLimitRefusal(body)
    if(refusal.readOnly)
      readOnlyLockRef.current.enter({notice: refusal.notice, detail: refusal.detail})
    setPreviewLimit({...refusal, phase})
  }

  // The API's notice for this project (none from an API without the route),
  // applied to the read-only lock (applyAnswer), and asked again when the user
  // comes back to the page while it shows a strip or is read-only (access may
  // have been restored in another tab), and when a refusal turns it read-only
  // while a lookup is in flight, so an answer asked for after it can end it.
  const [resourceNotice, renewNotice] = useResourceNotice(project?.url || null, isReadOnly || Boolean(projectNotice))
  renewNoticeRef.current = renewNotice
  React.useEffect(() => {
    readOnlyLockRef.current.applyAnswer(resourceNotice)
  }, [resourceNotice])

  // The strips' height, taken off the table's so the page doesn't scroll.
  const projectNoticeRef = React.useRef(null)
  const [projectNoticeHeight, setProjectNoticeHeight] = React.useState(0)
  React.useLayoutEffect(() => {
    const el = projectNoticeRef.current
    if(!el) {
      setProjectNoticeHeight(0)
      return undefined
    }
    const update = () => setProjectNoticeHeight(el.offsetHeight)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [projectNotice, aiNotice])

  // ── Waiting out a busy server (ocl_issues#2849) ───────────────────────────
  // The gate for a request's server, shared by every request this tab sends it.
  const getCapacityGate = url => {
    let origin
    try {
      origin = new URL(url, window.location.href).origin
    } catch (_) {
      origin = String(url)
    }
    if(!capacityGatesRef.current.has(origin))
      capacityGatesRef.current.set(origin, createCapacityGate())
    return capacityGatesRef.current.get(origin)
  }

  const syncCapacityWaits = () => {
    if(!capacityWaitsRef.current.size)
      return setCapacityWaits(null)
    const rows = {}
    let all = null
    capacityWaitsRef.current.forEach(({rowIndexes, wait}) => {
      rowIndexes.forEach(index => { rows[index] = mergeCapacityWaits(rows[index], wait) })
      all = mergeCapacityWaits(all, wait)
    })
    setCapacityWaits({rows, wait: all})
  }

  // onWait/onWaitEnd for one request on these rows. While it waits out a busy
  // server (a 429, or a pause another request's 429 started; not an error
  // backoff), its rows show why (ocl_issues#2865), and its first wait goes in
  // each row's log with the server's capacity headers.
  const trackCapacityWait = (rowIndexes, logExtras = {}) => {
    const waitId = {}
    let logged = false
    return {
      onWait: ({reason, delayMs, retryAfterMs, capacity, limit}) => {
        if(reason === 'error')
          return
        const wait = {limit, retryAt: Date.now() + delayMs}
        capacityWaitsRef.current.set(waitId, {rowIndexes, wait})
        syncCapacityWaits()
        if(logged)
          return
        logged = true
        rowIndexes.forEach(index => log({
          action: 'capacity_wait',
          description: t(limit === RATE_LIMIT ? 'map_project.rate_limited_short' : 'map_project.waiting_for_capacity'),
          extras: {...logExtras, reason, limit, retry_after_ms: retryAfterMs ?? null, ...(capacity ? {capacity} : {})}
        }, index))
      },
      onWaitEnd: () => {
        if(capacityWaitsRef.current.delete(waitId))
          syncCapacityWaits()
      },
    }
  }

  // The server's X-OCL-Capacity-* headers are only logged for now; adapting to
  // them is OpenConceptLab/ocl_online#340.
  const noteCapacity = capacity => console.debug('OCL capacity', capacity)

  // Stop for the run in progress: true once the user stops it, or a newer run
  // starts. Waits in a run poll it.
  const getRunStopCheck = () => {
    const ticket = autoMatchRunTicketRef.current
    return () => Boolean(abortRef.current || ticket !== autoMatchRunTicketRef.current)
  }

  // A result that lands after the user stopped its run is kept (a graceful
  // stop), so save it too: the stopped run's own autosave may have gone
  // already (ocl_issues#2849).
  const saveLateRunResult = () => {
    if(abortRef.current)
      scheduleAutoSave('auto_match_stopped')
  }

  // Refusals retain the latest rate limit, even without a wait (ocl_issues#2865).
  const mergeThrottles = (a, b) => a?.limit === RATE_LIMIT && (b?.limit !== RATE_LIMIT || a.retryAt > b.retryAt) ? a : b
  const getThrottleExtras = throttle => ({
    limit: throttle?.limit || CAPACITY_LIMIT,
    ...(throttle?.limit === RATE_LIMIT ? {retry_at: throttle.retryAt} : {}),
  })
  const getThrottledRowDescription = throttle => t(throttle?.limit === RATE_LIMIT ? 'map_project.row_rate_limited_log' : 'map_project.row_throttled')
  const getThrottledAlgorithmMessage = throttle => throttle?.limit === RATE_LIMIT ?
    t('map_project.algorithm_rate_limited', {time: formatClockTime(throttle.retryAt)}) : t('map_project.algorithm_throttled')

  const noteThrottledRunRow = (algoId, index, throttle) => {
    throttledRunRowsRef.current = {
      ...throttledRunRowsRef.current,
      [algoId]: {
        ...mergeThrottles(throttledRunRowsRef.current[algoId], {limit: throttle?.limit, retryAt: throttle?.retryAt}),
        rows: uniq([...(throttledRunRowsRef.current[algoId]?.rows || []), index]),
      },
    }
  }

  // Once a request for an algorithm (or rerank) stayed refused for the whole
  // cap, the run stops asking for it: the rest of its rows end throttled at
  // once, "not run, retry", instead of each waiting out the cap again.
  const isRunThrottled = algoId => Boolean(throttledRunRowsRef.current[algoId]?.rows.length)
  const markRowsThrottled = (indexes, algoId, logExtras = {}, throttle = throttledRunRowsRef.current[algoId]) => indexes.forEach(index => {
    markAlgo(index, algoId, -4, throttle)
    log({action: algoId === 'rerank' ? 'rerank_throttled' : 'algo_throttled', description: getThrottledRowDescription(throttle), extras: {...logExtras, ...getThrottleExtras(throttle), skipped: true}}, index)
    noteThrottledRunRow(algoId, index, throttle)
  })

  // ── ocl_online#105 Phase 5: AutomatchRun attribution ──────────────────────
  // Build the X-OCL-Request-Source + X-OCL-Event-Metadata headers for a single
  // per-row backend call. Attribution is by explicit ORIGIN, not ambient: only
  // calls the bulk auto-match pipeline drives pass isRunTraffic, so a manual
  // call (panel open, single rerun, per-row AI) that overlaps a running
  // auto-match is correctly stamped 'mapper-ui-manual' — the active-run ref
  // alone can't distinguish concurrent manual traffic from run traffic.
  // capacityAware: the call waits out a capacity 429 (OpenConceptLab/ocl_online#275). Set it on OCL's gated calls
  // (semantic or reranked $match, $rerank), never on a custom algorithm's own server.
  const attrHeaders = ({rowIndex, rowIndices, batchSize, algorithmId, clientAttemptN, isRunTraffic = false, capacityAware = false} = {}) =>
    buildAttributionHeaders({
      runId: isRunTraffic ? (automatchRunRef.current?.id ?? null) : null,
      projectId: params.projectId,
      rowIndex, rowIndices, batchSize, algorithmId, clientAttemptN, capacityAware,
    })

  // The project's newest runs, with their rows, to find the run a new run re-runs.
  // No parent found, or the lookup failed: the run starts a chain of its own.
  const fetchRecentRuns = isStopped => () => APIService.new().overrideURL(project.url).appendToUrl('auto-match-runs/').request(
    'GET', null, null, {query: {verbose: true, limit: RERUN_PARENT_LOOKBACK}, handlesThrottle: true, isCancelled: isStopped, timeout: RERUN_PARENT_LOOKUP_TIMEOUT_MS})

  // Create the AutomatchRun system-of-record at run start (oclapi2#876), which
  // is also the rows_per_project cap enforcement chokepoint (core.capabilities):
  // the server rejects the whole run with 403 + error_code when it would cross
  // the per-project row cap. That case must abort the run and tell the user why.
  // match-operations is metered separately, per row-algorithm pair, by each
  // $match call the run fires below - not here, to avoid double-counting.
  // Any OTHER failure (network blip, unexpected shape) degrades gracefully as
  // before — the ref stays null and the run proceeds with per-row calls
  // falling back to 'mapper-ui-manual'; run-creation telemetry must never
  // block matching on its own.
  const createAutomatchRun = async (selectedAlgos, intendedRows) => {
    automatchRunRef.current = null
    if(!project?.url || !intendedRows?.length) return
    const withAI = Boolean(inAIAssistantGroup && autoRunAIAnalysis)
    const rowIndexes = map(intendedRows, '__index')
    const isStopped = getRunStopCheck()
    const parentRun = await findRerunParent({fetchRuns: fetchRecentRuns(isStopped), rowIndexes, isStopped})
    if(isStopped()) return
    const body = {
      intended_rows: intendedRows.length,
      trigger_source: parentRun ? 'ui-rerun-row' : 'ui-auto-match',
      ...(parentRun ? {parent_run: parentRun.id} : {}),
      config_snapshot: buildConfigSnapshot({
        selectedAlgos,
        encoderModel,
        scoreConfig: candidatesScore,
        filters: getFilters(),
        template: withAI ? getPromptTemplateRef() : null,
        // null: the template's default model (only staff pick one)
        aiModel: withAI ? (getRequestedAIModel()?.id || null) : null,
        rowIndexes,
      }),
    }
    try {
      // A busy server's 429 is waited out, and Stop ends the wait, and the
      // wait for an answer. Nothing else is retried: after a 502 or a timeout
      // the run may exist already, and a retry would open a second one
      // (ocl_issues#2849).
      const request = requestWithCapacityRetry(
        () => APIService.new().overrideURL(project.url).appendToUrl('auto-match-runs/').request('POST', body, null, {handlesThrottle: true, isCancelled: isStopped, timeout: LIGHT_REQUEST_TIMEOUT_MS}),
        {maxWaitMs: INTERACTIVE_WAIT_CAP_MS, isCancelled: isStopped, isRetryable: () => false, onCapacity: noteCapacity}
      )
      const outcome = await untilCancelled(request, isStopped)
      if(!outcome.settled) {
        // Stopped before the server answered: close a run it opens anyway.
        // Idempotent, so retried like the normal close; never rejects.
        request.then(late => {
          const lateId = late.ok && late.response?.data?.id
          if(lateId)
            requestWithCapacityRetry(
              () => APIService.new().overrideURL('/auto-match-runs/' + lateId + '/')
                .request('PATCH', {completed_rows: 0, failed_rows: 0, completion_status: 'cancelled'}, null, {handlesThrottle: true, timeout: LIGHT_REQUEST_TIMEOUT_MS}),
              {maxWaitMs: INTERACTIVE_WAIT_CAP_MS}
            )
        })
        return
      }
      const result = outcome.value
      const response = result.ok ? result.response : result.error?.response
      const status = response?.status
      const data = response?.data
      const id = data?.id
      if(id) {
        automatchRunRef.current = {id, algoIds: map(selectedAlgos, 'id'), aiOnly: !selectedAlgos?.length && withAI}
        return automatchRunRef.current
      }
      if(status === 403 && data?.error_code) {
        abortRef.current = true
        setLoadingMatches(false)
        setIsLoadingInDecisionView(false)
        showLimitRefusal(data)
        return
      }
      projectLog({action: 'automatch_run_create_failed', extras: {status: status || 'no-id', ...(result.ok ? {} : {reason: result.reason, error: result.error?.message || null})}})
    } catch (err) {
      projectLog({action: 'automatch_run_create_failed', extras: {error: err?.message || 'unknown'}})
    }
  }

  // PATCH the run to a terminal status at run end. completed/failed are derived
  // from the per-row algo stages (rowStageRef: -4 throttled, -2 failed, 1 done, -1 not run)
  // over the rows we set out to process; a row counts as failed only when EVERY
  // attempted algo failed for it. Never throws — a failed PATCH (or a run that
  // was never created) must not surface to the user.
  // Each run closes its own record, passed in: by the time a stopped run gets
  // here, a newer run's record may be the current one (ocl_issues#2849).
  // An AI-only run is recorded from aiOutcomes, its own AI results, not the
  // shared row stages a manual action or a stopped run's late call can change.
  const completeAutomatchRun = async (selectedAlgos, intendedRows, run, aborted, aiOutcomes = {}, {keepalive = false} = {}) => {
    if(automatchRunRef.current === run)
      automatchRunRef.current = null
    if(!run?.id) return
    const aiStages = {}
    forEach(aiOutcomes, (stage, index) => { aiStages[index] = {recommend: stage} })
    const payload = summarizeRunCompletion({
      rowStages: run.aiOnly ? aiStages : (rowStageRef.current || []),
      rowIndices: map(intendedRows, '__index'),
      algoIds: run.algoIds?.length ? run.algoIds : map(selectedAlgos, 'id'),
      aiOnly: Boolean(run.aiOnly),
      aborted,
      stoppedForQuota: Boolean(matchQuotaStopRef.current || (run.aiOnly && aiLimitRef.current.getCount() > 0)),
    })
    // The tab is closing: one request, sent before this function yields.
    if(keepalive)
      return APIService.new().overrideURL('/auto-match-runs/' + run.id + '/').keepalive('PATCH', payload)
    // Closing the run is idempotent, so a busy server or a gateway error is
    // retried; Stop doesn't end it, so a stopped run is closed too
    // (ocl_issues#2849). requestWithCapacityRetry never rejects.
    await requestWithCapacityRetry(
      () => APIService.new().overrideURL('/auto-match-runs/' + run.id + '/').request('PATCH', payload, null, {handlesThrottle: true, timeout: LIGHT_REQUEST_TIMEOUT_MS}),
      {maxWaitMs: INTERACTIVE_WAIT_CAP_MS}
    )
  }

  // Only the latest read may set the repository. A failed read falls back to
  // fallbackRepo, if given. Raw, so a rate-limited read settles too.
  const repoReadRef = React.useRef(null)
  if(!repoReadRef.current)
    repoReadRef.current = createLatestRead()
  const fetchRepo = (url, fallbackRepo) => {
    const isLatest = repoReadRef.current.begin(url, fallbackRepo)
    setRepoStatus('loading')
    APIService.new().overrideURL(url).get(undefined, undefined, undefined, true).then(response => {
      if(!isLatest() || !isMountedRef.current)
        return
      const settled = settleRepoRead(response, fallbackRepo)
      setRepo(settled.repo)
      setRepoStatus(settled.status)
      noteTargetReadThrottle(response)
    })
  }

  const onRepoVersionChange = (version, isRestored=false) => {
    setRepoVersion(version || false)
    // A slower read of an earlier version doesn't overwrite this one's list.
    stopTargetMappedSourcesRef.current()
    stopTargetMappedSourcesRef.current = () => {}
    if(version?.version_url) {
      setLocales(getDeclaredLocales(version))
      stopTargetMappedSourcesRef.current = readMappedSources(version.version_url, setMappedSources)
      updateAlgosByRepoVersion(version, isRestored)
    } else {
      setMappedSources([])
      setLocales([])
    }
  }

  // The versions can load after the algorithms change, so this works on the
  // list as it is then.
  const updateAlgosByRepoVersion = (version, isRestored) => {
    const defaultAlgo = algosChosenRef.current || projectIdRef.current ? null :
      toSelectedAlgo(find(algos, {type: 'ocl-semantic'}), requestLimits)
    setAlgosSelected(prev => getAlgosForRelease(prev, version, {defaultAlgo, isRestored}))
  }

  // The form's changes: only adding or removing an algorithm changes how many there are.
  const onAlgosSelectedChange = next => {
    if(Array.isArray(next) && next.length !== algosSelected.length)
      algosChosenRef.current = true
    setAlgosSelected(next)
  }

  const getFilters = () => {
    let defaultFilters = (repoVersion?.meta?.display?.default_filter || {})
    let allFilters = {...defaultFilters, ...omitBy(filters, value => !value)}
    return includeDefaultFilter ? allFilters : omit(allFilters, Object.keys(defaultFilters))
  }

  const getConfigurationSnapshot = () => JSON.stringify({
    owner,
    name,
    description,
    repo_url: repo?.url,
    repo_version_url: repoVersion?.version_url,
    algorithms: map(algosSelected, algo => omit(algo, ['__key'])),
    score_configuration: candidatesScore,
    lookup_config: lookupConfig,
    namespace,
    encoder_model: encoderModel || DEFAULT_ENCODER_MODEL,
    include_retired: retired,
    filters: getFilters(),
    prompt_template_key: getProjectPromptTemplateKey(),
    prompt_output_locale: promptOutputLocale || '',
    input_locale: inputLocale || '',
    use_lexical_variants: Boolean(useLexicalVariants),
    columns: getColumnsSnapshot(columns, {columnVisibilityModel, columnWidth, AIAssistantColumns})
  })

  const closeConfiguration = () => {
    const openedSnapshot = configSnapshotOnOpenRef.current
    const changed = openedSnapshot && openedSnapshot !== getConfigurationSnapshot()
    setConfigure(false)
    configSnapshotOnOpenRef.current = null
    if(changed)
      scheduleAutoSave('configuration_change')
  }

  const setConfigureWithAutosave = nextConfigure => {
    if(nextConfigure)
      setConfigure(true)
    else
      closeConfiguration()
  }

  React.useEffect(() => {
    if(configure && !configSnapshotOnOpenRef.current)
      configSnapshotOnOpenRef.current = getConfigurationSnapshot()
  }, [configure])

  const getPayloadForMatching = (rows, _repo, _filters) => {
    return {
      rows: map(rows, row => prepareRow(row)),
      target_repo_url: repoVersion?.version_url || _repo.version_url || _repo.url,
      target_repo: {
        'owner': _repo.owner,
        'owner_type': _repo.owner_type,
        'source_version': repoVersion?.id || _repo.version || _repo.id,
        'source': _repo.short_code || _repo.id
      },
      map_config: getMapConfigs(),
      filter: rows.length > 1 ? getFilters() : getFacetQueryParam(isEmpty(_filters) ? appliedFacets[rows[0].__index] : _filters),
      variants: useLexicalVariants
    }
  }

  const getMatchAPIService = (algo) => {
    let service;
    if(algo?.url && algo?.type === 'custom') {
      service = APIService.new()
      service.URL = algo.url
    } else {
      service = APIService.concepts().appendToUrl('$match/')
    }
    return service
  }

  // The service handed to the Bridge Match component (react-bridge-match),
  // which sends the bridge $match through its post(). APIService.post never
  // settled on a 429, which froze a run's bridge step, and resolved a 5xx as
  // its body. This post() waits out 429s, retries transient failures, and
  // always settles with what the component reads: the response, or a body
  // with a detail (ocl_issues#2849). A new instance each render, as before:
  // the component points it at its own URL for a GET.
  const getBridgeMatchService = () => {
    const service = getMatchAPIService()
    service.post = (body, token, headers, query) => {
      const context = bridgeCallContextRef.current || {}
      context.posted = true
      return requestWithCapacityRetry(() => service.request('POST', body, token, {headers: headers || {}, query, handlesThrottle: true, isCancelled: context.isCancelled, timeout: HEAVY_REQUEST_TIMEOUT_MS}), {
        gate: getCapacityGate(service.URL),
        isCancelled: context.isCancelled || (() => false),
        maxWaitMs: context.isBulk ? CAPACITY_WAIT_CAP_MS : INTERACTIVE_WAIT_CAP_MS,
        onCapacity: noteCapacity,
        ...(isNumber(context.rowIndex) ? trackCapacityWait([context.rowIndex], getAlgoLogExtras(bridgeAlgo)) : {}),
      }).then(result => {
        if(result.ok)
          return result.response
        if(result.reason === 'throttled')
          return {detail: getThrottledAlgorithmMessage(result), status: 429, throttled: true, limit: result.limit, retryAt: result.retryAt}
        if(result.reason === 'cancelled')
          return {detail: 'cancelled', cancelled: true}
        const data = result.error?.response?.data
        const hasServerBody = data && typeof data === 'object' && !Array.isArray(data) && (data.detail || data.error_code)
        return hasServerBody ? data : {
          detail: t('map_project.match_request_failed', {error: result.error?.response?.data?.detail || result.error?.message || t('unknown_error')}),
          status: result.error?.response?.status || null,
        }
      })
    }
    return service
  }

  // Pick the highest-scoring target-repo ConceptRow for a given rowIndex
  // from the unified-model state. Returns a RowView ({candidate,
  // conceptDefinition, conceptRow, bridgeConceptDefinition?}) or null.
  // The target canonical comes from buildProjectContext — the SAME source
  // the normalizer used to stamp ConceptDefinition.reference.url, so the
  // filter is guaranteed to agree with the data. Reading canonical from
  // the caller's `_repo` would risk the derived-vs-explicit mismatch the
  // unified-model spec exists to avoid.
  // (plans/unified-mapper-model.md — score-grouped view's bucketing rule.)
  const pickTopRowView = (rowIndex) => {
    const rowState = rowMatchStateRef.current[rowIndex]
    if(!rowState) return null
    const targetRepo = buildProjectContext()?.target_repo
    const targetCanonical = targetRepo?.canonical_url
    const targetRelativeUrl = targetRepo?.relative_url
    if(!targetCanonical && !targetRelativeUrl) return null
    const views = buildQualityRowViews(rowState, conceptCacheRef.current)
    // Auto-match must land on a target-repo concept. Bridge intermediaries
    // are excluded — even if their rerank_score is high, they're not
    // mappable. Score view already places bridge_child rows under the
    // target concept's ConceptRow, so filtering by canonical_url here is
    // the right invariant.
    const eligible = views.filter(v => conceptBelongsToTargetRepo(v.conceptDefinition, targetCanonical, targetRelativeUrl))
    if(!eligible.length) return null
    return orderBy(eligible, [v => v.conceptRow?.rerank_score ?? -1], ['desc'])[0]
  }

  // Each row's best target-repo candidate score, for the grid's match quality
  // (ocl_issues#2837). A row is recomputed only when its candidates, a concept
  // they use, or the target repo changes.
  const bestCandidateScoreCacheRef = React.useRef(null)
  if(!bestCandidateScoreCacheRef.current)
    bestCandidateScoreCacheRef.current = createBestCandidateScoreCache()
  const getBestCandidateScoreGetter = () => {
    const targetRepo = buildProjectContext()?.target_repo
    return bestCandidateScoreCacheRef.current.getter({
      rows: rowMatchStateRef.current,
      concepts: conceptCacheRef.current,
      targetKey: `${targetRepo?.canonical_url || ''}|${targetRepo?.relative_url || ''}`,
      // this render's pickTopRowView, which sees this render's target repo
      computeScore: index => pickTopRowView(index)?.conceptRow?.rerank_score,
    })
  }

  const setStateViews = (data, _repo) => {
    setRowStatuses(prev => {
      forEach(data, concept => {
        const rowIdx = concept?.row?.__index
        if(!isNumber(rowIdx)) return
        const top = pickTopRowView(rowIdx)
        const topScore = top?.conceptRow?.rerank_score
        if(isNumber(topScore) && topScore >= candidatesScore.recommended) {
          const _concept = {...conceptForMapping(top), repo: {..._repo, version: repoVersion?.id || _repo.version, version_url: repoVersion?.version_url || _repo.version_url}}
          setMapSelected(_prev => {
            _prev[rowIdx] = _concept
            return _prev
          })
          const mapType = top.candidate?.map_type || 'SAME-AS'
          prev.readyForReview = uniq([...prev.readyForReview, rowIdx])
          setDecisions(p => ({...p, [rowIdx]: 'map'}))
          setMapTypes(p => ({...p, [rowIdx]: mapType}))
          log({action: 'auto-matched', extras: {repoVersion: repoVersion?.version_url || _repo.version_url, name: getConceptLabel(_concept), map_type: mapType}}, rowIdx)
        } else {
          setMapSelected(prev => omit(prev, rowIdx))
          setDecisions(prev => omit(prev, rowIdx))
          setMapTypes(prev => omit(prev, rowIdx))
          prev.unmapped = uniq([...prev.unmapped, rowIdx])
        }
      })
      return prev
    })
  }

  const setAutoMatched = (indexes) => {
    forEach(indexes, index => {
      const top = pickTopRowView(index)
      const topScore = top?.conceptRow?.rerank_score
      if(isNumber(topScore) && topScore >= candidatesScore.recommended) {
        setRowStatuses(prev => {
          let newStatuses = {...prev}
          const _concept = {...conceptForMapping(top), repo: {...repo, version: repoVersion?.id || repo.version, version_url: repoVersion?.version_url || repo.version_url}}
          setMapSelected(_prev => {
            _prev[index] = _concept
            return _prev
          })
          const mapType = top.candidate?.map_type || 'SAME-AS'
          newStatuses.readyForReview = uniq([...newStatuses.readyForReview, index])
          setDecisions(_prev => ({..._prev, [index]: 'map'}))
          setMapTypes(_prev => ({..._prev, [index]: mapType}))
          log({action: 'auto-matched', extras: {repoVersion: repoVersion?.version_url || repo.version_url, name: getConceptLabel(_concept), map_type: mapType, algorithm: top.candidate?.algorithm_id}}, index)
          newStatuses.unmapped = without(newStatuses.unmapped, index)
          return newStatuses
        })
      } else {
        setMapSelected(prev => omit(prev, index))
        setDecisions(prev => omit(prev, index))
        setMapTypes(prev => omit(prev, index))
        setRowStatuses(prev => ({...prev, unmapped: uniq([...prev.unmapped, index])}))
      }
    })
  }

  const getAlgoLogExtras = algo => {
    if(!algo)
      return {}

    return {algo: algo.id, repo_url: algo.target_repo_url, ...(algo.target_repo_version ? {repo_version: algo.target_repo_version} : {})}
  }


  const getRowsResults = async (rows, selectedAlgos, { runRows, requested, maxRows, aiTurnedOff }) => {
    abortRef.current = false;
    matchQuotaStopRef.current = null;
    rerankQuotaStopRef.current = null;
    runPreviewLimitShownRef.current = false;
    aiLimitRef.current = createAILimit();
    setAINotice(null)
    setAIRowNotices({})
    const selectedRowIndexes = getSelectedRowIndexes(rows)
    const isAutoMatchUnmappedOnly = autoMatchScope === 'unmapped'
    const isAutoMatchAllIncludingApproved = autoMatchScope === 'allIncludingApproved'
    const isAutoMatchSelectedRows = autoMatchScope === 'selected'
    const selectedRowsLogExtras = isAutoMatchSelectedRows ? {
      selected_rows_count: selectedRowIndexes.length,
      selected_row_indexes: selectedRowIndexes
    } : {}
    GAService.recordActionEvent('MapProject', 'auto_match', undefined, {
      scope: autoMatchScope,
      selected_rows_count: selectedRowIndexes.length,
      algorithm_count: selectedAlgos.length,
      run_ai_analysis: Boolean(inAIAssistantGroup && autoRunAIAnalysis)
    })
    // Rows whose $match batch still failed after the retries, per algorithm id,
    // reported at the end of the run so the user knows which rows to re-run.
    const failedMatchRows = {}
    const runTicket = autoMatchRunGateRef.current.next()
    autoMatchRunTicketRef.current = runTicket
    const isCurrentRun = () => autoMatchRunGateRef.current.isCurrent(runTicket)
    // This run's Stop: the user stopped it, or a newer run started (which
    // resets abortRef). Every phase checks this, not abortRef alone, so a
    // stopped run can't carry on once the next one starts (ocl_issues#2849).
    const isRunStopped = () => Boolean(abortRef.current || !isCurrentRun())
    throttledRunRowsRef.current = {}
    rerankOutageRef.current.reset()
    rerankFailedRowsRef.current = new Set()
    rerankRunRowsRef.current = null

    // Function to process a single batch
    const processBatch = async (_repo, rowBatch, algo) => {
      if (isRunStopped()) {
        if(isCurrentRun())
          setLoadingMatches(false)
        return []
      };
      if (matchQuotaStopRef.current && spendsMatchQuota(algo, {canBridge}))
        return []

      const payload = getPayloadForMatching(rowBatch, _repo)
      payload.rows = filter(payload.rows, row => values(omit(row, '__index')).length > 0)
      if(!payload.rows.length) {
        setAlert({message: t('map_project.no_valid_columns_for_matching')})
        setTimeout(() => setAlert(false), 6000)
        return []
      }

      let extraParams = {
        limit: CANDIDATES_LIMIT,
        verbose: true,
        includeMappings: true,
        mappingBrief: true,
        mapTypes: 'SAME-AS,SAME AS,SAME_AS',
        reranker: !isMultiAlgo,
        ...(encoderModel ? { encoder_model: encoderModel } : {})
      }

      const service = getMatchAPIService(algo)
      const rowIndexes = map(rowBatch, '__index')
      const logExtras = getAlgoLogExtras(algo)
      // service.request rejects on a network error or a non-2xx; service.post
      // would resolve, and the failed batch would pass as a success with no
      // candidates (ocl_online#257). runMatchBatch retries transient failures,
      // and waits out a busy server's 429s (ocl_issues#2849).
      return runMatchBatch({
        rowIndexes,
        send: attempt => service.request(
          'POST',
          payload,
          matchToken(algo),
          {
            headers: attrHeaders({rowIndices: rowIndexes, batchSize: rowBatch.length, algorithmId: algo.id, clientAttemptN: attempt + 1, isRunTraffic: true, capacityAware: matchesOnOCL(algo)}),
            query: {
              includeSearchMeta: true,
              ...(algo.query_params || {}),
              ...extraParams
            },
            handlesThrottle: true,
            isCancelled: isRunStopped,
            timeout: HEAVY_REQUEST_TIMEOUT_MS,
          }
        ),
        retryOptions: {gate: getCapacityGate(service.URL), onCapacity: noteCapacity},
        ...trackCapacityWait(rowIndexes, logExtras),
        // A batch that outlives its run must not touch the next run's stages.
        setStage: (index, stage, throttle) => {
          if(isCurrentRun())
            markAlgo(index, algo.id, stage, throttle)
        },
        onRowFinished: index => log({action: 'algo_finished', extras: logExtras}, index),
        onRowFailed: (index, {error, status, attempts, previewLimit}) => {
          log({action: 'algo_failed', extras: {...logExtras, error, status, attempts}}, index)
          if(!previewLimit)
            failedMatchRows[algo.id] = [...(failedMatchRows[algo.id] || []), index]
        },
        // Still refused after the long cap: not run, and not a failure.
        onRowThrottled: (index, result) => {
          log({action: 'algo_throttled', description: getThrottledRowDescription(result), extras: {...logExtras, ...getThrottleExtras(result), attempts: result.attempts, waited_ms: result.waitedMs}}, index)
          if(isCurrentRun())
            noteThrottledRunRow(algo.id, index, result)
        },
        // Sets matchQuotaStopRef, which stops the rest of the $match requests
        // but lets the run finish with what it has.
        // Not once a newer run started: its quota state is its own.
        onPreviewLimit: err => {
          if(isCurrentRun())
            handlePreviewLimitError(err)
        },
        // A batch waiting to retry stops on a cancel, once another batch has
        // hit the match quota, or once a newer run has started.
        shouldStop: () => Boolean(
          !isCurrentRun() || abortRef.current || (matchQuotaStopRef.current && spendsMatchQuota(algo, {canBridge}))
        ),
      })
    };

    // Function to handle concurrency
    const processWithConcurrency = async (_repo, algo, _rows) => {
      // A project's saved settings run within this user's limits.
      const { batchSize, concurrentRequests } = getRequestSettings(algo, requestLimits)
      // While a 429 holds the server's gate, no new batch goes out: the queue
      // waits instead of draining into refusals (ocl_issues#2849).
      const isQuotaStopped = () => Boolean(matchQuotaStopRef.current && spendsMatchQuota(algo, {canBridge}))
      const finished = await runWithConcurrency(chunk(_rows, batchSize), {
        concurrency: concurrentRequests,
        gate: getCapacityGate(getMatchAPIService(algo).URL),
        maxHoldMs: CAPACITY_WAIT_CAP_MS,
        shouldAbort: isRunStopped,
        shouldSkipRest: () => isQuotaStopped() || isRunThrottled(algo.id),
        // A quota stop leaves the rest not run, as before; a server that
        // stayed too busy leaves them throttled.
        onSkipped: rowBatches => {
          if(!isQuotaStopped())
            markRowsThrottled(map(flatten(rowBatches), '__index'), algo.id, getAlgoLogExtras(algo))
        },
        run: rowBatch => processBatch(_repo, rowBatch, algo).then((data) => {
          // A batch that answers after a newer run started belongs to no run.
          if(!isCurrentRun())
            return
          // Populate rowMatchState before any consumer (setStateViews /
          // setAutoMatched) tries to read it. The per-row fetch flow
          // routes through `onResponse` which already calls
          // mergeIntoRowMatchState; bulk processBatch doesn't, so we
          // run the normalizer here.
          if(Array.isArray(data) && data.length) {
            const projectCtx = buildProjectContext()
            if(projectCtx) {
              const algoCfg = ensureConceptIdentity(algo)
              if(algoCfg) {
                data.forEach(rowEntry => {
                  const idx = rowEntry?.row?.__index
                  if(!isNumber(idx)) return
                  mergeIntoRowMatchState(idx, normalizeAlgorithmInvocation(rowEntry, {
                    algorithmId: algo.id,
                    algorithmConfig: algoCfg,
                    projectContext: projectCtx,
                    rowIndex: idx,
                    // Bulk auto-match's $match request sends reranker=!isMultiAlgo
                    // (line 1433). Trust the server's normalized score only when
                    // that flag was true — otherwise it's a per-algo native score
                    // (e.g. FAISS similarity × 100) masquerading as a rerank.
                    trustServerRerank: !isMultiAlgo
                  }), {isRunTraffic: true})
                })
              }
            }
          }
          if(!isMultiAlgo)
            setStateViews(data, _repo)
          setMatchedConcepts(prev => [...prev, ...data]);
          if(Array.isArray(data) && data.length)
            saveLateRunResult()
        }),
      })
      if(!finished && isCurrentRun())
        setLoadingMatches(false)
    };

    // Reranks the run's rows, at most maxConcurrent at once, through the same
    // limiter as every other rerank. Stop returns at once.
    const processRerankWithConcurrency = async (_rows, maxConcurrent = 2) => {
      const finished = await runRerankPass(_rows, {
        concurrency: maxConcurrent,
        shouldAbort: isRunStopped,
        shouldSkipRest: () => Boolean(rerankQuotaStopRef.current),
        outage: rerankOutageRef.current,
        isFailed: row => rerankFailedRowsRef.current.has(row.__index),
        run: (row, {once} = {}) => rerank(row.__index, true, true, once).catch(() => null),
      })
      if(!finished && isCurrentRun())
        setLoadingMatches(false)
    };
    // Capped users' algorithms carry the settings they run with, so the
    // AutomatchRun's config snapshot records what ran (ocl_online#274).
    let _selectedAlgos = map(
      filter(runnableAlgos, algo => selectedAlgos.includes(algo.id)),
      algo => applyRequestSettings(algo, requestLimits)
    )
    const isAIOnly = !_selectedAlgos.length && Boolean(inAIAssistantGroup && autoRunAIAnalysis)
    let subActions = [...map(_selectedAlgos, algo => algo.name || algo.id)]
    subActions.push('reranker')
    if(isAutoMatchUnmappedOnly)
      subActions.push('unmatched_only')
    if(isAutoMatchAllIncludingApproved)
      subActions.push('including_approved')
    if(isAutoMatchSelectedRows)
      subActions.push('selected_rows')
    if(inAIAssistantGroup && autoRunAIAnalysis)
      subActions.push('with_ai_analysis')

    projectLog({
      action: 'auto_match_started',
      extras: {
        sub_actions: subActions,
        ...(aiTurnedOff ? {ai_unavailable: true} : {}),
        ...selectedRowsLogExtras,
        ...(inAIAssistantGroup && autoRunAIAnalysis ? {
          ai_assistant: {
            model: getRequestedAIModel() || null,
            prompt_template: getPromptTemplateRef()
          }
        } : {})
      }
    })

    // Only the rows this run matches lose their statuses: the run sets them
    // again. An AI-only run doesn't match, so it changes none.
    if(!isAIOnly)
      setRowStatuses(prev => clearRunRowStatuses(prev, map(runRows, '__index')))
    if(maxRows !== null)
      projectLog({action: 'auto_match_pre_truncated', extras: {requested, allowed: maxRows}})

    setTimeout(async () => {
      const rowsToProcess = runRows

      // ocl_online#105 Phase 5: open the run record, then guarantee it is
      // closed out (completed / partial / failed / cancelled) via the finally,
      // even on cancel or an unexpected throw mid-pipeline.
      const runRecord = await createAutomatchRun(_selectedAlgos, rowsToProcess)
      // False when the run was refused (a preview limit) or stopped before it
      // began: it changed nothing to save.
      const runStarted = !isRunStopped()
      const aiOutcomes = {}
      const closeRun = runClosersRef.current.add((aborted, options) => completeAutomatchRun(_selectedAlgos, rowsToProcess, runRecord, aborted, aiOutcomes, options))
      try {
        bulkMatchAlgoIdsRef.current = map(_selectedAlgos, 'id')
        // Reset all algo stages to -1 for every row before starting so that
        // stages from a previous run don't make the "all algos done" check
        // pass prematurely when only the first algo has finished.
        rowsToProcess.forEach(row => { delete rowThrottlesRef.current[row.__index] })
        setRowStage(prev => {
          const next = { ...prev }
          rowsToProcess.forEach(row => {
            const rowId = row.__index
            const rowState = { ...(next[rowId] || {}) }
            _selectedAlgos.forEach(algo => { rowState[algo.id] = -1 })
            // A rerank an earlier run left throttled, or failed, is this run's to
            // retry. An AI-only run doesn't rerank, so there it stays failed.
            if(rowState.rerank === -4 || (rowState.rerank === -2 && _selectedAlgos.length))
              rowState.rerank = -1
            next[rowId] = rowState
          })
          rowStageRef.current = next
          return next
        })
        isBulkMatchRunningRef.current = true
        if(_selectedAlgos.length)
          rerankRunRowsRef.current = new Set(map(rowsToProcess, '__index'))
        try {
          for(const algo of _selectedAlgos) {
            if(isRunStopped()) break
            if(matchQuotaStopRef.current && spendsMatchQuota(algo, {canBridge})) continue
            if(['custom', 'ocl-search', 'ocl-semantic'].includes(algo.type))
              await processWithConcurrency(repo, algo, rowsToProcess)
            else if(['ocl-bridge', 'ocl-ciel-bridge'].includes(algo.type) && canBridge)
              await fetchBulkBridgeCandidates(rowsToProcess, algo, isRunStopped)
            else if(algo.type === 'ocl-scispacy' && canScispacy)
              await fetchBulkScispacyCandidates(rowsToProcess, algo, isRunStopped)
          }
        } finally {
          isBulkMatchRunningRef.current = false
          bulkMatchAlgoIdsRef.current = []
        }
        // After a quota stop, rerank and AI only the rows that got candidates;
        // the rows the run never reached have nothing to rank or recommend.
        const finishedRows = matchQuotaStopRef.current ?
          rowsToProcess.filter(row => _selectedAlgos.some(algo => rowStageRef.current[row.__index]?.[algo.id] === 1)) :
          rowsToProcess
        if(_selectedAlgos.length)
          await processRerankWithConcurrency(finishedRows, 2)
        if(isCurrentRun())
          rerankRunRowsRef.current = null
        const runAIStep = Boolean(inAIAssistantGroup && autoRunAIAnalysis && !isRunStopped())
        if(runAIStep)
          await new Promise(resolve => setTimeout(resolve, 1000))
        if(runAIStep && !isRunStopped()) {
          await runBulkAIAnalysis(finishedRows, {isStopped: isRunStopped, isCurrent: isCurrentRun, outcomes: aiOutcomes})
        } else if(isCurrentRun()) {
          // A newer run's loading state is its own.
          setIsLoadingInDecisionView(false)
          setLoadingMatches(false)
          setEndMatchingAt(moment())
        }
        const getAlgoLabel = algoId => {
          if(algoId === 'rerank')
            return t('map_project.rerank_step')
          const name = find(_selectedAlgos, {id: algoId})?.name
          return isString(name) && name ? name : algoId
        }
        const getRowsByAlgo = rowsPerAlgo => {
          const rowsByAlgo = {}
          keys(rowsPerAlgo).forEach(algoId => { rowsByAlgo[algoId] = uniq(rowsPerAlgo[algoId]).sort((a, b) => a - b) })
          return rowsByAlgo
        }
        const describeRows = rowsByAlgo => keys(rowsByAlgo).map(algoId => t('map_project.auto_match_rows_failed_algorithm', {
          algorithm: getAlgoLabel(algoId),
          rows: formatRowNumbers(rowsByAlgo[algoId]),
        })).join('; ')
        const endOfRunNotices = []
        const failedAlgoIds = keys(failedMatchRows)
        if(!isRunStopped() && failedAlgoIds.length) {
          const rowsByAlgo = getRowsByAlgo(failedMatchRows)
          projectLog({action: 'auto_match_rows_failed', extras: {row_indexes_by_algorithm: rowsByAlgo}})
          endOfRunNotices.push(t('map_project.auto_match_rows_failed', {
            count: uniq(flatten(values(rowsByAlgo))).length,
            details: describeRows(rowsByAlgo),
          }))
        }
        const unrankedRows = map(rowsToProcess, '__index').filter(index => rerankFailedRowsRef.current.has(index))
        if(!isRunStopped() && unrankedRows.length) {
          projectLog({action: 'auto_match_rows_unranked', extras: {row_indexes: unrankedRows}})
          endOfRunNotices.push(t('map_project.auto_match_rows_unranked', {count: unrankedRows.length, rows: formatRowNumbers(unrankedRows)}))
        }
        // Rows the server stayed too busy for weren't run: say so apart from
        // the failures (ocl_issues#2849).
        if(!isRunStopped() && keys(throttledRunRowsRef.current).length) {
          const rowsByAlgo = getRowsByAlgo(Object.fromEntries(Object.entries(throttledRunRowsRef.current).map(([algoId, info]) => [algoId, info.rows])))
          const throttle = values(throttledRunRowsRef.current).reduce(mergeThrottles, null)
          const rateLimited = throttle.limit === RATE_LIMIT
          const details = {count: uniq(flatten(values(rowsByAlgo))).length, details: describeRows(rowsByAlgo)}
          projectLog({
            action: 'auto_match_rows_throttled',
            description: t(rateLimited ? 'map_project.auto_match_rows_rate_limited_log' : 'map_project.auto_match_rows_throttled', details),
            extras: {row_indexes_by_algorithm: rowsByAlgo, ...getThrottleExtras(throttle)},
          })
          endOfRunNotices.push(t(rateLimited ? 'map_project.auto_match_rows_rate_limited' : 'map_project.auto_match_rows_throttled', {
            ...details, ...(rateLimited ? {time: formatClockTime(throttle.retryAt)} : {}),
          }))
        }
        if(!isRunStopped() && aiLimitRef.current.getRefusal())
          showAILimit(aiLimitRef.current.getRefusal(), {count: aiLimitRef.current.getCount(), isRun: true})
        if(endOfRunNotices.length)
          setAlert({severity: 'warning', message: endOfRunNotices.join(' ')})
        if(!isRunStopped() && matchQuotaStopRef.current)
          projectLog({action: 'auto_match_stopped_for_quota', extras: {reason: matchQuotaStopRef.current}})
        if(!isRunStopped())
          projectLog({
            action: 'auto_match_finished',
            extras: {
              ...(matchQuotaStopRef.current ? {stopped_for_quota: matchQuotaStopRef.current} : {}),
              sub_actions: subActions,
              ...selectedRowsLogExtras,
              ...(inAIAssistantGroup && autoRunAIAnalysis ? {
                ai_assistant: {
                  model: getRequestedAIModel() || null,
                  prompt_template: getPromptTemplateRef()
                }
              } : {})
            }
          })
      } finally {
        // Save what the run matched, also when it was stopped or failed part
        // way (ocl_issues#2849).
        if(runStarted)
          scheduleAutoSave(isRunStopped() ? 'auto_match_stopped' : 'auto_match')
        if(isCurrentRun())
          rerankRunRowsRef.current = null
        await closeRun(isRunStopped())
        refreshMapperQuotaCache()
      }
    }, 1000)
  };

  React.useEffect(() => {
    conceptCacheRef.current = conceptCache;
  }, [conceptCache]);

  // isStopped: the run's Stop; isCurrent: false once a newer run started, whose
  // loading state is its own (ocl_issues#2849). outcomes collects each row's
  // AI result (fetchRecommendation's return) for the run's record.
  const runBulkAIAnalysis = async (_rows, {isStopped = () => abortRef.current, isCurrent = () => true, outcomes = null} = {}) => {
    GAService.recordActionEvent('MapProject', 'ai_assistant_run', undefined, {
      mode: 'bulk',
      row_count: _rows.length
    })
    setLoadingMatches(true)
    setBulkAIAnalysisStartedAt(moment())
    let resolvedPromptTemplate
    try {
      // Stop doesn't wait on a call that never answers (ocl_issues#2849); the
      // AI Assistant calls' own retries are OpenConceptLab/ocl_online#206.
      const outcome = await untilCancelled(resolvePromptTemplateForInvocation(), isStopped)
      if(!outcome.settled) {
        if(isCurrent()) {
          const now = moment()
          setBulkAIAnalysisEndedAt(now)
          setEndMatchingAt(now)
          setLoadingMatches(false)
          setIsLoadingInDecisionView(false)
        }
        return
      }
      resolvedPromptTemplate = outcome.value
    } catch (err) {
      const now = moment()
      setBulkAIAnalysisEndedAt(now)
      setEndMatchingAt(now)
      setLoadingMatches(false)
      setIsLoadingInDecisionView(false)
      setAlert({message: err?.message || t('unknown_error'), severity: 'error'})
      return
    }
    aiFailuresInARowRef.current = 0
    for (let index = 0; index < _rows.length; index++) {
      if (isStopped()) break;
      // The AI service failing row after row: stop calling the AI step only.
      // Matching itself already finished before this loop starts, so nothing
      // else aborts. After a limit stops the step, fetchRecommendation asks
      // for no more rows and notes the ones that needed it (aiLimitRef).
      if (shouldStopAIStep({failuresInARow: aiFailuresInARowRef.current})) break;

      // A stopped run moves on; the row's call finishes in the background.
      const result = await untilCancelled(fetchRecommendation(_rows[index], resolvedPromptTemplate, true), isStopped);
      if(outcomes && result.settled && isNumber(result.value))
        outcomes[_rows[index].__index] = result.value
    }
    const isOver = isStopped() || shouldStopAIStep({failuresInARow: aiFailuresInARowRef.current})
    const rowToAskAgain = isOver ? null : aiLimitRef.current.getRowToAskAgain()
    if(rowToAskAgain !== null) {
      const result = await untilCancelled(fetchRecommendation(find(_rows, {__index: rowToAskAgain}), resolvedPromptTemplate, true), isStopped);
      if(outcomes && result.settled && isNumber(result.value))
        outcomes[rowToAskAgain] = result.value
    }
    if(!isCurrent())
      return
    const now = moment()
    setBulkAIAnalysisEndedAt(now)
    setEndMatchingAt(now)
    setLoadingMatches(false)
    setIsLoadingInDecisionView(false)
  }

  // isStopped: the run's Stop, which stays true once a newer run starts.
  const fetchBulkBridgeCandidates = async (_rows, algo, isStopped = () => abortRef.current) => {
    // A row answered after a newer run started belongs to no run.
    const runTicket = autoMatchRunTicketRef.current
    setLoadingMatches(true)
    setBridgeCandidatesStartedAt(moment())
    for (let index = 0; index < _rows.length; index++) {
      if (isStopped()) {
        // A newer run's loading state is its own.
        if(runTicket === autoMatchRunTicketRef.current)
          setLoadingMatches(false)
        break;
      };
      if (matchQuotaStopRef.current) break;
      if(isRunThrottled(algo.id)) {
        markRowsThrottled(map(_rows.slice(index), '__index'), algo.id, getAlgoLogExtras(algo))
        break
      }
      markAlgo(_rows[index].__index, algo.id, 0)

      // Stop doesn't wait on a request that never answers (ocl_issues#2849).
      await untilCancelled(fetchBridgeCandidates(_rows[index], 0, undefined, undefined, undefined, false, true, ((response, payload) => {
        if(runTicket !== autoMatchRunTicketRef.current)
          return
        saveLateRunResult()
        const index = payload.rows[0].__index
        const results = (isArray(response) ? response : response?.data)
        log({action: 'algo_finished', extras: getAlgoLogExtras(algo)}, index)
        markAlgo(index, algo.id, 1)
        // Route the bridge invocation through the normalizer (the per-row
        // path goes via onResponse, but the bulk path lives here).
        const algoDef = getAlgoDef(algo.id)
        const rowPayload = find(results, r => r?.row?.__index === index)
        if(rowPayload && algoDef) {
          mergeIntoRowMatchState(index, normalizeAlgorithmInvocation(rowPayload, {
            algorithmId: algo.id,
            algorithmConfig: algoDef,
            projectContext: buildProjectContext(),
            rowIndex: index,
            rawResponse: response
          }), {isRunTraffic: true})
        }
      })), isStopped); // wait for completion
      await new Promise(resolve => setTimeout(resolve, 200)); // 1s delay
    }
    const now = moment()
    setBridgeCandidatesEndedAt(now)
  }

  // isStopped: the run's Stop, which stays true once a newer run starts.
  const fetchBulkScispacyCandidates = async (_rows, algo, isStopped = () => abortRef.current) => {
    // A row answered after a newer run started belongs to no run.
    const runTicket = autoMatchRunTicketRef.current
    setLoadingMatches(true)
    setScispacyCandidatesStartedAt(moment())
    for (let index = 0; index < _rows.length; index++) {
      if (isStopped()) {
        // A newer run's loading state is its own.
        if(runTicket === autoMatchRunTicketRef.current)
          setLoadingMatches(false)
        break;
      };

      if(isRunThrottled(algo.id) || isRunThrottled('ocl-scispacy-loinc')) {
        markRowsThrottled(map(_rows.slice(index), '__index'), algo.id, getAlgoLogExtras(algo), throttledRunRowsRef.current[isRunThrottled(algo.id) ? algo.id : 'ocl-scispacy-loinc'])
        break
      }
      markAlgo(_rows[index].__index, algo.id, 0)

      setLoadingMatches(true)
      // Stop doesn't wait on a request that never answers (ocl_issues#2849).
      await untilCancelled(fetchScispacyCandidates(_rows[index], false, false, true, (response => {
        if(runTicket !== autoMatchRunTicketRef.current)
          return
        saveLateRunResult()
        const _index = _rows[index].__index
        const results = [{row: _rows[index], results: fromScispacyResultsToConcepts(getScispacyRowResults(response.data, _index))}]
        log({action: 'algo_finished', extras: getAlgoLogExtras(algo)}, _index)
        markAlgo(_index, algo.id, 1)
        // Mirror the bulk-bridge wiring — the per-row scispacy path goes via
        // onResponse, but the bulk path lives here.
        const algoDef = getAlgoDef(algo.id)
        const rowPayload = results[0]
        if(rowPayload && algoDef) {
          mergeIntoRowMatchState(_index, normalizeAlgorithmInvocation(rowPayload, {
            algorithmId: algo.id,
            algorithmConfig: algoDef,
            projectContext: buildProjectContext(),
            rowIndex: _index,
            rawResponse: response
          }), {isRunTraffic: true})
        }
      })), isStopped); // wait for completion
      await new Promise(resolve => setTimeout(resolve, 500)); // 1s delay
    }
    const now = moment()
    setScispacyCandidatesEndedAt(now)
  }

  const isRunningBulkAnalysis = bulkAIAnalysisEndedAt ? moment().isBetween(bulkAIAnalysisStartedAt, bulkAIAnalysisEndedAt) : Boolean(bulkAIAnalysisStartedAt)
  const isRunningBulkBridgeCandidates = bridgeCandidatesEndedAt ? moment().isBetween(bridgeCandidatesStartedAt, bridgeCandidatesEndedAt) : Boolean(bridgeCandidatesStartedAt)
  const isRunningBulkScispacyCandidates = scispacyCandidatesEndedAt ? moment().isBetween(scispacyCandidatesStartedAt, scispacyCandidatesEndedAt) : Boolean(scispacyCandidatesStartedAt)

  // The header's search can search this project's rows once it has some.
  const hasRows = Boolean(data?.length)
  React.useEffect(() => {
    if(!hasRows)
      return
    setProjectRowSearch({
      search: text => {
        setSearchText(text)
        setHeaderRowSearch({text})
      }
    })
    return () => setProjectRowSearch(null)
  }, [hasRows])

  // Leaving while a run is going, or before a new project's first save, asks first.
  const isRunActive = Boolean(loadingMatches || isRunningBulkAnalysis || isRunningBulkBridgeCandidates || isRunningBulkScispacyCandidates)
  isRunActiveRef.current = isRunActive
  hasInputRef.current = Boolean(file)
  const isUnsavedNew = isUnsavedNewProject({projectId: project?.id, hasInput: file})
  const askBeforeLeaving = shouldAskBeforeLeaving({runActive: isRunActive, projectId: project?.id, hasInput: file})
  const unblockLeavingRef = React.useRef(null)
  // A read-only project asks only when leaving would discard edits, known
  // only as the user leaves (OpenConceptLab/ocl_online#424).
  React.useEffect(() => {
    if(!askBeforeLeaving && !isReadOnly)
      return
    const unblock = blockLeaving(history, {
      isAllowed: () => ownNavigationRef.current || !shouldAskBeforeLeaving(getLeaveState()),
      onBlocked: next => {
        const state = getLeaveState()
        setLeaveTarget({...next, readOnlyEdits: !state.runActive && !isUnsavedNewProject(state)})
      },
    })
    unblockLeavingRef.current = unblock
    return () => {
      unblockLeavingRef.current = null
      unblock()
    }
  }, [askBeforeLeaving, isReadOnly])

  const onStopRunAndLeave = () => {
    const target = leaveTarget
    setLeaveTarget(null)
    stopRunOnLeave()
    saveNowOnLeave()
    leaveTo(target)
  }

  const leaveTo = target => {
    unblockLeavingRef.current?.()
    unblockLeavingRef.current = null
    if(target)
      continueLeaving(history, target)
  }

  const onLeaveUnsaved = () => {
    const target = leaveTarget
    setLeaveTarget(null)
    leaveTo(target)
  }

  // Leaves only once the first save lands; a save already in flight is
  // awaited rather than sent again, which would create a second project.
  const onSaveAndLeave = () => {
    const target = leaveTarget
    const request = inFlightSaveRef.current || onSave({source: 'manual'})
    if(!request) {
      setLeaveTarget(null)
      return
    }
    const done = saved => {
      setIsSavingToLeave(false)
      setLeaveTarget(null)
      if(saved === true)
        leaveTo(target)
    }
    setIsSavingToLeave(true)
    Promise.resolve(request).then(done, () => done(false))
  }

  // Only the latest request may set the version: a slower response is for a
  // repository no longer chosen.
  const versionsReadRef = React.useRef(null)
  if(!versionsReadRef.current)
    versionsReadRef.current = createLatestRead()

  // A rate-limited target read can be tried again once the app's countdown
  // ends; until then the dialog's Try again waits.
  const [targetReadsRetryAt, setTargetReadsRetryAt] = React.useState(0)
  const noteTargetReadThrottle = response => {
    if(response?.response?.status === 429)
      setTargetReadsRetryAt(getRetryAt(getThrottlingDetails(response.response).retryAfter, Date.now()))
  }
  React.useEffect(() => {
    if(!targetReadsRetryAt)
      return
    const timer = setTimeout(() => setTargetReadsRetryAt(0), Math.max(targetReadsRetryAt - Date.now(), 0))
    return () => clearTimeout(timer)
  }, [targetReadsRetryAt])

  // The AutoMatch dialog's Try again repeats whichever read failed.
  const retryTargetReads = () => {
    if(repoStatus === 'failed')
      fetchRepo(...repoReadRef.current.lastArgs())
    if(versionsStatus === 'failed')
      fetchVersions(...versionsReadRef.current.lastArgs())
  }

  // A newly chosen repository gets the default version. A saved project
  // passes its own version and keeps it (OpenConceptLab/ocl_issues#2906).
  const fetchVersions = (url, savedVersion) => {
    const isLatest = versionsReadRef.current.begin(url, savedVersion)
    setVersionsStatus('loading')
    // Raw, so a rate-limited read settles as failed instead of loading
    // forever; the app shows its countdown.
    APIService.new().overrideURL(dropVersion(url)).appendToUrl('versions/?verbose=true').get(undefined, undefined, undefined, true).then(response => {
      if(!isLatest() || !isMountedRef.current)
        return
      const fetchedVersions = getVersionsFromResponse(response)
      setVersions(fetchedVersions || [])
      setVersionsStatus(fetchedVersions ? null : 'failed')
      noteTargetReadThrottle(response)
      if(savedVersion === undefined)
        onRepoVersionChange(getDefaultTargetRepoVersion(fetchedVersions))
      else
        onRepoVersionChange(getSavedTargetRepoVersion(fetchedVersions, savedVersion), true)
    })
  }

  const onRepoChange = (newRepo) => {
    repoReadRef.current.invalidate()
    setRepo(newRepo)
    setRepoStatus(null)
    onRepoVersionChange(false)
    if(newRepo?.url) {
      fetchVersions(newRepo.url)
    } else {
      versionsReadRef.current.invalidate()
      setVersions([])
      setVersionsStatus(null)
    }
  }

  // Fetch the target repo's canonical_url when it isn't already present.
  // RepoSearchAutocomplete returns brief metadata that may omit it, and
  // saved-project loads may pre-date the canonical persistence in onSave.
  // Without this fetch, buildProjectContext falls back to a derived
  // ns.openconceptlab.org URL, the unified-model normalizer stamps every
  // ConceptDefinition.reference.url with the derived form, and any
  // fixed-canonical algorithm (scispacy → http://loinc.org) ends up with a
  // reference.url that doesn't match the live target canonical — so the
  // Quality view filter excludes the candidates even though they were
  // fetched successfully. Mirrors the bridge_repo canonical fetch in
  // MultiAlgoSelector.jsx (commit fdc60b8).
  const fetchedRepoCanonicalUrlRef = React.useRef(new Set())
  React.useEffect(() => {
    if(!repo?.url) return
    if(repo.canonical_url) return
    if(fetchedRepoCanonicalUrlRef.current.has(repo.url)) return
    fetchedRepoCanonicalUrlRef.current.add(repo.url)
    APIService.new()
      .overrideURL(repo.url)
      .get()
      .then(response => {
        const canonical = response?.data?.canonical_url
        if(canonical) setRepo(prev => prev?.url === repo.url ? {...prev, canonical_url: canonical} : prev)
      })
      .catch(() => {})
  }, [repo?.url, repo?.canonical_url])

  const prepareRow = (csvRow, additional=false, forRecommendation=false) => {
    let row = {}
    let metadata = {}
    forEach(csvRow,  (value, key) => {
      if((value === 0 || value) && !has(csvRow, key + '__updated')) {
        const column = find(columns, {original: key.replace('__updated', '')}) || find(columns, {dataKey: key.replace('__updated', '')})
        key = column?.label || key
        const dataKey = column?.dataKey || key
        if(!forRecommendation || AIAssistantColumns[dataKey] !== false) {
          if(columnVisibilityModel[dataKey] !== false && (dataKey === '__index' || isValidColumnValue(column?.label))) {
            let newValue = value
            let newKey = key === '__index' ? key : snakeCase(key.toLowerCase())
            let isList = key === '__index' ? false : newValue.includes('\n')
            if(['Mapping: Code', 'Mapping: List'].includes(column?.label))
              newKey = column.dataKey

            if(isList)
              newValue = newValue.split('\n')
            if(key.includes('__updated'))
              newKey = key.replace('__updated', '')
            if(newKey.includes('class'))
              newKey = 'concept_class'
            if(newKey.includes('datatype'))
              newKey = 'datatype'
            if(newKey === 'set_members')
              newKey = 'other_map_codes'
            if(newKey === 'same_as')
              newKey = 'same_as_map_codes'
            if(newKey.startsWith('property_'))
              newKey = newKey.replace('property_', 'properties__')
            if(isList)
              row[newKey] = [...(row[newKey] || []), ...newValue]
            else
              row[newKey] = newValue
          } else if(additional && !key?.startsWith('__')) {
            metadata[key] = value
          }
        }
      }
    })
    if(row.name) {
      row.synonyms = compact(flatten([row.synonyms]))
      if(!row.synonyms.includes(row.name))
        row.synonyms = [...row.synonyms, row.name]
      if(row.name.includes('%') && !row.properties__property && !row.properties__PROPERTY && repoVersion.url === '/orgs/Regenstrief/sources/LOINC/')
        row.properties__PROPERTY = 'NFr'
    }
    return additional ? {row: row, metadata: metadata} : row
  }

  const isAnyValidColumn = () => Boolean(find(columns, column => isValidColumnValue(column.label)))

  const isValidColumnValue = value => {
    if(!value)
      return false
    if(value.toLowerCase().includes('class'))
      return true
    if(find(headers, val => val.label.toLowerCase() === value.toLowerCase()))
      return true
    return false
  }

  const getValidColumns = () => filter(columns, column => isValidColumnValue(column.label))

  const onGetCandidates = event => {
    event.stopPropagation()
    event.preventDefault()
    setAutoMatchScope(getSelectedRowIndexes().length ? 'selected' : (rowStatuses.unmapped.length ? 'unmapped' : 'all'))
    applyAutoMatchAIDefault()
    setMatchDialog(true)
  }

  const applyAutoMatchAIDefault = () => {
    if(inAIAssistantGroup) {
      const { runAI, applied } = getAutoMatchAIOnOpen({
        current: autoRunAIAnalysis,
        applied: autoMatchAIDefaultAppliedRef.current,
        logsLoaded: projectLogsLoaderRef.current.isLoaded(),
        projectLogs: projectLogsRef.current,
        aiOnByDefault: aiOnByDefault(),
      })
      autoMatchAIDefaultAppliedRef.current = applied
      setAutoRunAIAnalysis(runAI)
    }
  }

  // The project's logs, and the user's access to the OCL AI Assistant, can load
  // after the dialog opened. The box takes its default then, unless the user
  // has already changed it.
  React.useEffect(() => {
    if(matchDialog && !autoMatchAIDefaultAppliedRef.current)
      applyAutoMatchAIDefault()
  }, [projectLogs, inAIAssistantGroup])

  const onAutoRunAIAnalysisChange = runAI => {
    autoMatchAIDefaultAppliedRef.current = true
    setAutoRunAIAnalysis(runAI)
  }

  const onAutoMatchConfigure = () => {
    setMatchDialog(false)
    setConfigureWithAutosave(true)
  }

  // A run that would do nothing opens no AutomatchRun (ocl_issues#2872).
  const hasAutoMatchWork = selectedAlgos => {
    if(filter(runnableAlgos, algo => selectedAlgos.includes(algo.id)).length)
      return true
    return Boolean(inAIAssistantGroup && autoRunAIAnalysis) && (aiOnlyRowCounts?.analyse || 0) > 0
  }

  // The rows a run includes, worked out before it changes anything: the
  // scope's rows, at most getMaxRunRows of them, and for a run without
  // algorithms the rows the OCL AI Assistant can analyse.
  const getAutoMatchRunRows = (rows, selectedAlgos) => {
    const algos = filter(runnableAlgos, algo => selectedAlgos.includes(algo.id))
    const scopeRows = getRowsToProcess(rows, rowStatuses, autoMatchScope, getSelectedRowIndexes(rows), getPreviewEligibleRowIndexes(rows, mapperPreview))
    const maxRows = getMaxRunRows({
      matchAlgorithmCount: filter(algos, algo => spendsMatchQuota(algo, {canBridge})).length,
      // read again: another tab may have used some since this one last rendered
      user: getProjectUser({user: getCurrentUser(), ownerAccess, isSaved: Boolean(params.projectId)})
    })
    const firstRows = takeRunRows(scopeRows, maxRows)
    const isAIOnly = !algos.length && Boolean(inAIAssistantGroup && autoRunAIAnalysis)
    return {
      runRows: isAIOnly ? getAIAnalysableRows(firstRows) : firstRows,
      requested: scopeRows.length,
      maxRows: firstRows.length < scopeRows.length ? maxRows : null,
    }
  }

  // aiTurnedOff: the dialog turned the OCL AI Assistant off, not the user
  const onGetCandidatesSubmit = (event, selectedAlgos, {aiTurnedOff = false} = {}) => {
    event.stopPropagation()
    event.preventDefault()
    // Not on a read-only project, from a dialog opened before it turned
    // read-only (OpenConceptLab/ocl_online#424).
    if(readOnlyRef.current) {
      setMatchDialog(false)
      return
    }
    setAlert(false)
    const algoWithoutKey = find(algosSelected, algo => selectedAlgos.includes(algo.id) && needsSessionToken(algo))
    const run = hasAutoMatchWork(selectedAlgos) ? getAutoMatchRunRows(data, selectedAlgos) : null
    if(algoWithoutKey) {
      setAlert({message: t('map_project.api_token_needed', {name: algoWithoutKey.name || algoWithoutKey.id}), severity: 'warning'})
    } else if(needsSessionLookupToken(lookupConfig, getAPIURL())) {
      // The run doesn't start, so not lookup_token_needed's "lookups go without it".
      setAlert({message: t('map_project.auto_match_blocked_lookup_token_needed'), severity: 'warning'})
    } else if(!run?.runRows.length) {
      setAlert({message: t('map_project.auto_match_nothing_to_run'), severity: 'warning'})
    } else if(isAnyValidColumn()){
      setStartMatchingAt(moment())
      setBulkAIAnalysisStartedAt(null)
      setBulkAIAnalysisEndedAt(null)
      setBridgeCandidatesStartedAt(null)
      setBridgeCandidatesEndedAt(null)
      setScispacyCandidatesStartedAt(null)
      setScispacyCandidatesEndedAt(null)
      setLoadingMatches(true)
      getRowsResults(data, selectedAlgos, {...run, aiTurnedOff})
    } else {
      setAlert({message: t('map_project.no_valid_columns_for_matching')})
      setTimeout(() => setAlert(false), 10000)
    }
    setMatchDialog(false)
  }

  const [_now, set_Now] = React.useState(() => moment());

  React.useEffect(() => {
    if (!loadingMatches) return;

    const id = setInterval(() => set_Now(moment()), 1000);
    return () => clearInterval(id);
  }, [loadingMatches]);

  const getMatchingDuration = (start, end) => {
    if (!start) return "00:00";

    const effectiveEnd = end || moment();
    const diffMs = Math.max(effectiveEnd?.diff(start), 0);

    const d = moment.duration(diffMs);
    const totalSeconds = Math.floor(d.asSeconds());

    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  const getCandidatesButtonLabel = () => {
    const effectiveEnd = loadingMatches ? _now : endMatchingAt;
    const matchingDuration = getMatchingDuration(startMatchingAt, effectiveEnd);

    if (loadingMatches || matchedConcepts?.length) {
      return `${t("map_project.auto_match")} (${matchingDuration ?? "0.00 mins"})`;
    }
    return t("map_project.auto_match");
  }

  // Has any row in rowMatchState produced a candidate from an algo whose
  // id matches the predicate? Used by the bulk-button labels to switch
  // copy once results have landed.
  const hasAnyCandidateForAlgoMatching = (algoIdPredicate) => {
    const rms = rowMatchStateRef.current || {}
    for(const row of Object.values(rms)) {
      for(const c of Object.values(row?.candidates || {})) {
        if(algoIdPredicate(c.algorithm_id)) return true
      }
    }
    return false
  }

  const getBulkBridgeCandidatesButtonLabel = () => {
    const effectiveEnd = loadingMatches ? _now : bridgeCandidatesEndedAt;
    const matchingDuration = getMatchingDuration(bridgeCandidatesStartedAt, effectiveEnd)
    if(loadingMatches || hasAnyCandidateForAlgoMatching(id => id?.includes('bridge')))
      return `${t('map_project.bridge_candidates')} (${matchingDuration})`
    return t('map_project.bridge_candidates')
  }

  const getBulkScispacyCandidatesButtonLabel = () => {
    const effectiveEnd = loadingMatches ? _now : scispacyCandidatesEndedAt;
    const matchingDuration = getMatchingDuration(scispacyCandidatesStartedAt, effectiveEnd)
    if(loadingMatches || hasAnyCandidateForAlgoMatching(id => id === 'ocl-scispacy-loinc'))
      return `${t('map_project.scispacy_candidates')} (${matchingDuration})`
    return t('map_project.scispacy_candidates')
  }

  const getBulkAIAnalysisButtonLabel = () => {
    const effectiveEnd = loadingMatches ? _now : bulkAIAnalysisEndedAt;
    const matchingDuration = getMatchingDuration(bulkAIAnalysisStartedAt, effectiveEnd)
    if(loadingMatches || !isEmpty(analysis))
      return `${t('map_project.ai_analysis')} (${matchingDuration})`
    return t('map_project.ai_analysis')
  }

  const getRows = () => {
    let rows = data?.length ? [...data] : []
    if(selectedRowStatus !== 'all')
      rows = filter(rows, r => rowStatuses[selectedRowStatus].includes(r.__index))
    if(searchText)
      rows = filter(rows, row =>
        find(values(row), v =>
          v?.toString().toLowerCase().includes(searchText.trim().toLowerCase())
        )
      )
    if(decisionFilters?.length > 0) {
      const hasNone = decisionFilters.includes('none')
      let indexes = keys(pickBy(decisions, value => (hasNone && !value) || decisionFilters.includes(value)))
      rows = filter(rows, row => indexes.includes(row.__index.toString()))
    }
    rows = filterRowsByQualityBucket(rows, rowQualities, selectedCandidatesScoreBucket, scoreBucketSortBy)
    return rows
  }

  // Rows with a proposed match count by its score; rows with candidates and no
  // decision yet, by their best candidate (ocl_issues#2837).
  const rowQualities = getRowQualities({
    rowIndexes: data?.length ? map(data, '__index') : [],
    mapSelected,
    decisions,
    getBestCandidateScore: getBestCandidateScoreGetter(),
  }, candidatesScore)
  const { recommended: recommendedCount, available: availableCount, low_ranked: lowRankedCount } = countQualityBuckets(rowQualities)

  const getStateFromIndex = index => {
    if(rowStatuses.reviewed.includes(index))
      return 'reviewed'
    if(rowStatuses.readyForReview.includes(index))
      return 'readyForReview'
    return 'unmapped'
  }

  const onDownloadClick = option => {
    let log = false
    if(option === 'csv') {
      GAService.recordActionEvent('MapProject Download', 'download_csv')
      const workbook = getWorkbook()
      XLSX.writeFile(workbook, `${name || t('map_project.matched')}.${moment().format('YYYYMMDDHHmmss')}.csv`, { compression: true });
      log = true
    } else if (option === 'candidates_metadata') {
      GAService.recordActionEvent('MapProject Download', 'download_candidates_metadata')
      let projectData = {
        project: getProjectMetadata(),
        rows: map(rows, _row => {
          const _rowData = prepareRow(_row)
          return {
            row: _rowData,
            metadata: _rowData.metadata,
            candidates: getAllCandidatesForRow(_row.__index),
          }
        })
      }
      downloadObject(JSON.stringify(projectData, undefined, 2), 'application/json', `${name}.candidates_metadata.json`)
      log = true
    } else if (option === 'full_export') {
      GAService.recordActionEvent('MapProject Download', 'download_full_export')
      downloadObject(JSON.stringify(project, undefined, 2), 'application/json', `${name}.full_export.json`)
      log = true
    }
    if(log)
      projectLog({action: 'downloaded', extras: {option: option}})
  }

  const getFileObjectFromRows = name => {
    const workbook = getWorkbook()
    const wbout = XLSX.write(workbook, {
      bookType: 'csv',  // or 'xlsx' if needed
      type: 'array',    // get it as an ArrayBuffer
      compression: true
    });
    const blob = new Blob([wbout], { type: 'text/csv;charset=utf-8;' });
    return new File([blob], name || file.name, {type: 'text/csv'})
  }

  const getWorkbook = () => {
    const rowsForDownload = getRowsForDownload()
    const headers = getDownloadHeaders()
    const aoa = [
      headers,
      ...map(rowsForDownload, _row => map(headers, key => _row[key]))
    ]
    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, t('map_project.dates'));
    return workbook
  }

  const twoDigit = n => String(n).padStart(2, '0')

  const getDownloadHeaders = () => {
    const sourceHeaders = filter(Object.keys(get(data, '0', {})), key => {
      if(key === '__index')
        return false
      // Exclude prior export/system columns so they don't pollute leading source order.
      if(key.startsWith('__') && key.endsWith('__'))
        return false
      if(key.startsWith('__status_') || key.startsWith('__result_') || key.startsWith('__map_') || key.startsWith('__oclai_'))
        return false
      return true
    })
    const allStages = uniq(flatten(map(data, _row => keys(rowStageRef.current[_row.__index] || {}))))
    const retrievalStages = filter(allStages, stage => !['rerank', 'recommend'].includes(stage)).sort()
    const statusHeaders = [
      ...map(retrievalStages, stage => `__status_retrieval:${stage}__`),
      ...(allStages.includes('rerank') ? ['__status_rerank__'] : []),
      ...(allStages.includes('recommend') ? ['__status_recommend__'] : [])
    ]

    const allAlgoIds = (() => {
      const ids = new Set()
      for(const row of Object.values(rowMatchStateRef.current || {})) {
        for(const ar of Object.values(row?.algorithm_responses || {})) {
          if(ar?.algorithm_id) ids.add(ar.algorithm_id)
        }
      }
      return [...ids].sort()
    })()
    const candidateHeaders = []
    forEach(allAlgoIds, algoId => {
      let algoKey = algoId.replaceAll('-', '').replaceAll(' ', '').replaceAll('_', '').toLowerCase()
      forEach(times(CANDIDATES_LIMIT, i => i + 1), i => {
        candidateHeaders.push(`__result_${algoKey}_${twoDigit(i)}__`)
      })
    })

    return uniq([
      ...sourceHeaders,
      '__row_map_status__',
      '__row_decision__',
      ...statusHeaders,
      '__map_repo_url__',
      '__map_repo_id__',
      '__map_concept_id__',
      '__map_concept_name__',
      '__map_concept_url__',
      '__map_type__',
      '__map_unified_score__',
      '__map_raw_score__',
      '__map_algorithm__',
      '__oclai_assessment__',
      '__oclai_confidence_score__',
      '__oclai_rec_concept_id__',
      '__oclai_rec_concept_name__',
      '__oclai_alt_concepts__',
      '__oclai_oos_suggestions__',
      '__oclai_rationale__',
      ...candidateHeaders,
      '__proposed__'
    ])
  }

  const getRowCandidatesForDownload = index => {
    let candidates = {};
    // Build a code → rerank_score lookup from rowMatchState. Some algos
    // (scispacy) intentionally omit search_normalized_score from allCandidates
    // so the rerank pipeline can fill rerank_score — but that only updates
    // rowMatchState, not allCandidates. This fallback makes the CSV reflect
    // the same unified score the UI shows.
    const rowState = rowMatchStateRef.current[index]
    const rerankScoreByCode = new Map()
    if(rowState?.concept_rows) {
      forEach(values(rowState.concept_rows), cr => {
        if(typeof cr.rerank_score === 'number') {
          try {
            const { code } = parseConceptKey(cr.concept_key)
            rerankScoreByCode.set(code, cr.rerank_score)
          } catch { console.log('Unable to parse', cr?.concept_key) }
        }
      })
    }
    const _derived = derivedAllCandidates()
    forEach(keys(_derived).sort(), algoId => {
      let algoKey = algoId.replaceAll('-', '').replaceAll(' ', '').replaceAll('_', '').toLowerCase()
      const isBridge = algoId.includes('bridge')
      let __candidates
      if(isBridge) {
        const rowState = rowMatchStateRef.current?.[index]
        __candidates = buildBridgeTargetDownloadEntries(rowState, conceptCacheRef.current, algoId)
      } else {
        const _candidates = _derived[algoId]
        __candidates = orderBy(
          find(_candidates, c => c.row?.__index === index)?.results || [],
          c => c?.search_meta?.search_normalized_score ?? rerankScoreByCode.get(c?.id) ?? -1,
          'desc'
        )
      }
      __candidates = times(CANDIDATES_LIMIT, i => __candidates[i])
      forEach(__candidates, (candidate, i) => {
        if(candidate?.id || candidate?.bridgeConceptId) {
          const unifiedScore = candidate?.search_meta?.search_normalized_score
            ?? rerankScoreByCode.get(candidate.id)
          candidates[`__result_${algoKey}_${twoDigit(i + 1)}__`] = (candidate?.id || candidate?.bridgeConceptId) ?
            (
              isBridge ?
                formatBridgeTargetDownloadEntry(candidate) :
                compact([`${candidate.id}:${candidate.display_name}`, `Unified Score: ${unifiedScore}`, `Raw Score: ${candidate?.search_meta?.search_score}`]).join('\n')
            ) :
            null
        }
      })

    })
    return candidates
  }

  const getRowsForDownload = () => {
    const headers = getDownloadHeaders()
    return map(data, row => {
      const index = row.__index
      const rowState = getStateFromIndex(index)
      const rowStateLabel = VIEWS[rowState].label
      let concept = mapSelected[index]
      let _repo = concept?.repo
      const rowAnalyses = get(analysis, index) || []
      const latestAnalysis = Array.isArray(rowAnalyses) ? rowAnalyses[rowAnalyses.length - 1] : rowAnalyses
      const aiRecommendation = latestAnalysis?.output || latestAnalysis
      const aiCandidate = get(aiRecommendation, 'primary_candidate')
      // v2 response: prefer concept_key (resolves via conceptCache for an
      // unambiguous match), then canonical_reference.code (the PR2a shim);
      // fall back to legacy concept_id/id when the v2 fields are absent.
      const aiCandidateID = resolveAICandidateID(aiCandidate, conceptCacheRef.current)
      const aiScore = compact([aiCandidate?.confidence_level, aiCandidate?.match_strength]).join(':')
      let  candidates = getRowCandidatesForDownload(index)
      const getOutOfScopeSuggestions = () => {
        let suggestions = get(aiRecommendation, 'out_of_scope_suggestions') || []
        return map(suggestions, sugg => {
          return [`Suggested: ${sugg.suggested_concept}`, `Rationale: ${sugg.rationale}`].join('\n')
        }).join('\n\n\n')
      }
      let rowAlgoStatuses = {}
      forEach(keys(rowStageRef.current[index] || {}).sort(), stage => {
        const status = rowStageRef.current[index][stage]
        let key = ['rerank', 'recommend'].includes(stage) ? `__status_${stage}__` : `__status_retrieval:${stage}__`
        rowAlgoStatuses[key] = ROW_STAGES[status.toString()]
      })
      let newRow = {
        ...row,
        '__row_map_status__': rowStateLabel,
        '__row_decision__': decisions[index] || 'None',
        ...rowAlgoStatuses,
        // __map_* columns describe the mapped concept; leave blank when
        // the row isn't mapped (concept is undefined) so the namespace is
        // internally consistent with __map_concept_id__ / __map_concept_name__.
        '__map_repo_url__': concept ? (_repo?.version_url || _repo?.url) : null,
        '__map_repo_id__': concept ? (_repo?.short_code || _repo?.id) : null,
        '__map_concept_id__': concept?.id,
        '__map_concept_name__': concept?.display_name,
        '__map_concept_url__': concept?.url,
        '__map_type__': mapTypes[index],
        '__map_unified_score__': concept?.search_meta?.search_normalized_score,
        '__map_raw_score__': concept?.search_meta?.search_score,
        '__map_algorithm__': concept?.search_meta?.algorithm,
        '__oclai_assessment__': get(aiRecommendation, 'recommendation') || null,
        '__oclai_confidence_score__': aiScore || null,
        '__oclai_rec_concept_id__': aiCandidateID || null,
        '__oclai_rec_concept_name__': get(aiCandidate, 'name') || null,
        '__oclai_alt_concepts__': compact(map(get(aiRecommendation, 'alternative_candidates', []), c => resolveAICandidateID(c, conceptCacheRef.current))).join('\n') || null,
        '__oclai_oos_suggestions__': getOutOfScopeSuggestions() || null,
        '__oclai_rationale__': aiRecommendation?.rationale?.narrative || aiRecommendation?.rationale || null,
        ...candidates,
        '__proposed__': isEmpty(proposed[index]) ? null : JSON.stringify(proposed[index]),
      }
      newRow = omitBy(newRow, (val, key) => key.startsWith('__') && key.endsWith('__') && (key.includes('_Top_') || key.startsWith('__candidates_') || ['__Concept ID__', '__Concept URL__', '__Match Score__', '__Match Type__', '__Decision__', '__Note__', '__State__', '__Proposed__', '__Repo Version__', '__Repo ID__', '__Repo URL__', '__Map Type__', '__Concept Name__', '__AI Recommendation__', '__AI Recommendation Candidate__', '__AI Recommendation Candidate Name__', '__AI Recommendation Score__', '__AI Recommendation Rationale__', '__AI Recommendation Alternative Candidates__', '__AI Recommendation Out Of Scope Suggestions__', '__row_status__', '__map_score__', '__oclai_match_quality__', '__match_type__'].includes(key)))
      delete newRow.__index
      const orderedRow = {}
      forEach(headers, key => {
        orderedRow[key] = has(newRow, key) ? newRow[key] : null
      })
      return orderedRow
    })
  }

  const onCSVRowSelect = (csvRow, options = {}) => {
    if(!isRowPreviewEligible(csvRow))
      return
    if(edit?.length > 0)
      return
    if(options.source !== 'approve_next')
      GAService.recordActionEvent('MapProject', 'row_click')

    const matched = get(find(matchedConcepts, concept => concept.row.__index === csvRow.__index), 'results.0') || mapSelected[csvRow.__index]
    let url = matched?.url
    if(url && !getKeyFromCache(url))
      APIService
      .new()
      .overrideURL(url)
      .get(null, null, {includeMappings: true, mappingBrief: true, mapTypes: 'SAME-AS,SAME AS,SAME_AS', verbose: true})
      .then(response => {
        const res = {...response?.data, search_meta: {...matched.search_meta}, repo: {...matched.repo}}
        // Source from the live ref, not closure-captured state. The .then
        // here is created when onCSVRowSelect runs (on user click); its
        // closure of `conceptCache` is whatever React state was at click
        // time, which by fetch-response time is stale relative to any
        // writeConceptCachePatch / mergeIntoRowMatchState writes that
        // landed in the interim. Spreading the stale state then
        // setConceptCache-ing it lets the useEffect at conceptCache state
        // sync copy that stale value back into the ref, wiping enrichment
        // for unrelated keys (OpenConceptLab/ocl_issues#2536, PR3-G).
        const next = {...conceptCacheRef.current, [url]: res}
        conceptCacheRef.current = next
        setConceptCache(next)
      })
    closeConfiguration()
    setShowProjectLogs(false)
    setRow(csvRow)
    setSearchStr(getRowNameValue(csvRow) || '')


    if(repo?.id) {
      const _filters = getFilters()
      if(!appliedFacets[csvRow.__index] && !isEmpty(_filters) && _filters) {
        setAppliedFacets({...appliedFacets, [csvRow.__index]: getAppliedFacetFromQueryParam(_filters)})
      }
      if(isEmpty(getFacetsForRow(csvRow.__index)))
        getFacets(true, csvRow.__index)
    }

    const el = document.querySelector(`div[data-id="${csvRow.__index}"]`)
    if(el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }

  const onRefreshClick = () => {
    refreshRowStageSnapshotRef.current[rowIndex] = rowStageRef.current?.[rowIndex]
      ? {...rowStageRef.current[rowIndex]}
      : null
    GAService.recordActionEvent('MapProject', 'refresh_candidates')
    // Drop this row's candidates from rowMatchState so the re-fetch
    // doesn't short-circuit on the existing algorithm_responses entries.
    setRowMatchState(prev => {
      if(!prev?.[rowIndex]) return prev
      const next = { ...prev }
      delete next[rowIndex]
      rowMatchStateRef.current = next
      return next
    })
    fetchAllCandidatesForRow(getFirstAlgoDef()?.id, row, 0, undefined, undefined, undefined, true)
  }

  const onCloseDecisions = () => {
    setRow(false)
    setShowItem(false)
    setSearchStr('')
  }

  const onMap = (event, concept, unmap=false, mapType='SAME-AS', closeConcept=false) => {
    event.preventDefault()
    event.stopPropagation()
    GAService.recordActionEvent('MapProject', unmap ? 'manual_unmap' : 'manual_map', undefined, { map_type: mapType })
    _onMap(concept, unmap, mapType)
    setRowStatuses(prev => {
      prev.reviewed = without(prev.reviewed, rowIndex)
      if(unmap) {
        prev.readyForReview = without(prev.readyForReview, rowIndex)
        prev.unmapped = uniq([...prev.unmapped, rowIndex])
      } else {
        prev.readyForReview = uniq([...prev.readyForReview, rowIndex])
        prev.unmapped = without(prev.unmapped, rowIndex)
        setMapTypes({...mapTypes, [rowIndex]: mapType})
        setTimeout(() => highlightTexts([concept], null, false), 100)
      }
      if(closeConcept)
        setShowItem(false)
      return prev
    })
    scheduleAutoSave('decision_change')
    return false
  }

  const _onMap = (concept, unmap=false, mapType='SAME-AS') => {
    setMapSelected(prev => ({...prev, [rowIndex]: unmap ? null : {...concept, repo: {...repo, version: repoVersion?.id || repo.version, version_url: repoVersion?.version_url || repo.version_url}}}))
    setDecisions(prev => ({...prev, [rowIndex]: unmap ? null : 'map'}))
    // Always log (don't gate on concept?.url) — bridge cascade targets may
    // arrive without an ocl_url until $resolveReference resolves them,
    // and dropping the log silently hides the mapping action from the
    // project history. Fall back to concept.id when url is absent.
    if(concept?.url || concept?.id)
      log({action: unmap ? 'unmapped' : 'mapped', extras: {object_url: concept?.url || null, object_id: concept?.id || null, map_type: mapType, name: getConceptLabel(concept), algorithm: concept?.search_meta?.algorithm}})
  }

  const onReviewDone = (next = false) => {
    GAService.recordActionEvent('MapProject', 'approve', undefined, { next: Boolean(next) })
    const newRowStatuses = {...rowStatuses, reviewed: uniq([...rowStatuses.reviewed, rowIndex]), readyForReview: without(rowStatuses.readyForReview, rowIndex), unmapped: without(rowStatuses.unmapped, rowIndex)}
    setRowStatuses(newRowStatuses)
    log({'action': 'approved'})
    scheduleAutoSave('decision_change')
    if(next){
      const nextRow = data[selectedRowStatus === 'all' ? rowIndex + 1 : find(rowStatuses[selectedRowStatus], idx => idx > rowIndex)]
      if(nextRow !== undefined)
        setTimeout(() => onCSVRowSelect(nextRow, {source: 'approve_next'}), 300)
    }
  }

  const getConceptLabel = concept => `${concept?.repo?.short_code || repo?.short_code || repo?.id}:${concept.repo?.version || concept.repo?.id || repo?.version || repo?.id}:${concept.id} ${concept.display_name || ''}`

  const isSelectedForMap = (concept, index) => {
    const selected = mapSelected[index || rowIndex]
    return (
      (selected?.url === concept.url && selected?.url) ||
        (
          (selected?.id === concept.id && selected?.id) &&
            (
              selected.repo?.url === concept.repo?.url ||
                selected.search_meta?.algorithm === concept?.search_meta?.algorithm
            )
        )
    ) && (concept?.url || concept?.id)
  }

  const onStateTabChange = newValue => {
    setSelectedRowStatus(newValue)
    setDecisionFilters([])
  }

  const onDecisionTabChange = (event, newValue) => {
    setShowItem(false)
    setDecisionTab(newValue)
    if(newValue === 'candidates' && repo?.id) {
      // Skip the refetch if the first algorithm has already produced a
      // response for this row (any response, including zero-result), or
      // if anything is currently in flight.
      const firstAlgoId = getFirstAlgoDef()?.id
      const rowStageForRow = rowStageRef.current?.[rowIndex] || {}
      const anyAlgoInFlight = selectedAlgoIds?.some(id => rowStageForRow[id] === 0)
      const rowMatchEntry = rowMatchStateRef.current?.[rowIndex]
      const hasCandidates = hasSuccessfulAlgorithmResponse(rowMatchEntry, firstAlgoId)
      if(firstAlgoId && !anyAlgoInFlight && !hasCandidates)
        fetchAllCandidatesForRow(firstAlgoId)
    }
    if(['candidates', 'search'].includes(newValue) && isEmpty(getFacetsForRow(rowIndex)))
      getFacets(true)
  }

  const onDecisionChange = (event, newValue) => {
    GAService.recordActionEvent('MapProject', 'decision_change', undefined, { decision: newValue || 'none' })
    if(newValue === 'rejected')
      GAService.recordActionEvent('MapProject', 'reject')
    let logged = false
    if(newValue === 'rejected') {
      let selected = mapSelected[rowIndex]
      selected = getConcept(selected) || selected
      if(selected?.id) {
        let conceptLabel = getConceptLabel(selected)
        let comment = `${t('map_project.rejected')} ${conceptLabel}`
        if(notes[rowIndex])
          comment = notes[rowIndex] + '\n' + comment
        setNotes({...notes, [rowIndex]: comment})
        log({action: newValue, description: comment, extras: {object_url: selected?.url, name: conceptLabel, mapType: mapTypes[rowIndex] || undefined}})
        logged = true
      } else {
        log({action: newValue})
        logged = true
      }
    }
    if(newValue !== 'map')
      _onMap(null, true)
    if(newValue != 'propose')
      setProposed(prev => ({...prev, [rowIndex]: undefined}))

    setDecisions(prev => ({...prev, [rowIndex]: newValue || undefined}))
    if(newValue === 'propose') {
      setAlert({message: t('map_project.proposed_successfully'), duration: 2, severity: 'success'})
      log({action: 'proposed'})
        logged = true
    }

    setRowStatuses(_prev => {
      let prev = {..._prev}
      prev.reviewed = without(prev.reviewed, rowIndex)
      if(newValue && newValue !== 'rejected') { // map or exclude or propose
        prev.readyForReview = uniq([...prev.readyForReview, rowIndex])
        prev.unmapped = without(prev.unmapped, rowIndex)
      } else {
        prev.readyForReview = without(prev.readyForReview, rowIndex)
        prev.unmapped = uniq([...prev.unmapped, rowIndex])
      }
      return prev
    })
    if(newValue !== 'map' && !logged)
      log({action: newValue || 'decision_changed', description: t('map_project.decision_changed_to_none'), extras: newValue ? {} : {decision: t('map_project.none')}})
    scheduleAutoSave('decision_change')
  }

  const getBulkActionLabel = action => {
    const labels = {
      approve: t('map_project.approve'),
      rejected: t('map_project.reject'),
      exclude: t('map_project.decision_exclude'),
      clear: t('map_project.bulk_clear'),
      map_type: t('map_project.bulk_change_map_type')
    }
    return labels[action] || action
  }

  const addBulkLogs = (indexes, action, description, extras = {}) => {
    const createdAt = moment().toDate()
    const next = {...logsRef.current}
    indexes.forEach(index => {
      const resolvedDescription = typeof description === 'function' ? description(index) : description
      const resolvedExtras = typeof extras === 'function' ? extras(index) : extras
      next[index] = [{
        created_at: createdAt,
        user: user.username || user.id,
        action,
        description: resolvedDescription,
        extras: {
          bulk_origin: 'mapper-left-panel-selection',
          bulk_action: action,
          ...resolvedExtras
        }
      }, ...(next[index] || [])]
    })
    logsRef.current = next
    setLogs(next)
  }

  const previewEligibleRowIndexes = React.useMemo(
    // until the owner's answer is in, none is left out: the selection keeps its rows
    () => isOwnerPending ? null : getPreviewEligibleRowIndexes(data, mapperPreview),
    [data, mapperQuotaCacheVersion, ownerAccess]
  )
  const previewEligibleRowIndexSet = React.useMemo(
    () => Array.isArray(previewEligibleRowIndexes) ? new Set(previewEligibleRowIndexes.map(id => id?.toString())) : null,
    [previewEligibleRowIndexes]
  )
  const isRowPreviewEligible = React.useCallback(
    rowOrId => {
      if(!previewEligibleRowIndexSet)
        return true
      const id = typeof rowOrId === 'object' ? rowOrId?.__index : rowOrId
      return previewEligibleRowIndexSet.has(id?.toString())
    },
    [previewEligibleRowIndexSet]
  )

  const getSelectedRowIndexes = (_rows = data) => {
    if(!isArray(_rows)) return []
    const selectedIds = new Set(selectedRowIds.map(id => id?.toString()))
    return _rows
      .filter(_row => selectedIds.has(_row.__index?.toString()))
      .filter(_row => isRowPreviewEligible(_row))
      .map(_row => _row.__index)
  }

  const rowSelectionModel = React.useMemo(() => ({
    type: 'include',
    ids: new Set(selectedRowIds),
  }), [selectedRowIds])

  const handleRowSelectionModelChange = React.useCallback((model) => {
    const ids = Array.from(model?.ids || [])
    setSelectedRowIds(ids.filter(id => isRowPreviewEligible(id)))
  }, [isRowPreviewEligible])

  const handleGridPointerDownCapture = React.useCallback((event) => {
    const headerButton = event.target?.closest?.('.MuiDataGrid-columnHeader button')
    if(headerButton) {
      setFilterPanelAnchorEl(headerButton)
      return
    }

    const headerCell = event.target?.closest?.('.MuiDataGrid-columnHeader')
    if(headerCell) {
      setFilterPanelAnchorEl(headerCell)
    }
  }, [])

  const openBulkConfirm = action => {
    const indexes = getSelectedRowIndexes()
    if(!indexes.length)
      return
    setBulkConfirm({action, count: indexes.length})
  }

  const closeBulkConfirm = React.useCallback(() => {
    setBulkConfirm(false)
    setBulkDecisionAction('')
  }, [])

  // Turning read-only closes the dialogs that would change the project: a bulk
  // decision's confirmation, and AutoMatch's.
  React.useEffect(() => {
    if(!isReadOnly)
      return
    closeBulkConfirm()
    setMatchDialog(false)
  }, [isReadOnly])

  // A read-only project's bulk decisions aren't applied, from a menu or a
  // dialog that was open as it turned read-only (OpenConceptLab/ocl_online#424).
  const onBulkDecisionChange = event => {
    const action = event.target.value
    if(!action || readOnlyRef.current)
      return
    setBulkDecisionAction(action)
    openBulkConfirm(action)
  }

  const onBulkMapTypeChange = event => {
    const nextMapType = event.target.value
    const indexes = getSelectedRowIndexes()
    if(!indexes.length || nextMapType === bulkMapType || readOnlyRef.current)
      return
    setBulkConfirm({action: 'map_type', count: indexes.length, mapType: nextMapType})
  }

  const clearBulkSelection = () => {
    setSelectedRowIds([])
    closeBulkConfirm()
  }

  const onBulkActionConfirm = () => {
    if(readOnlyRef.current) {
      closeBulkConfirm()
      return
    }
    const action = bulkConfirm?.action
    const indexes = getSelectedRowIndexes()
    GAService.recordActionEvent('MapProject', `bulk_${action}`, undefined, {
      count: indexes.length,
      map_type: action === 'map_type' ? (bulkConfirm?.mapType || bulkMapType) : undefined
    })
    const changed = []
    const skipped = []

    if(action === 'approve') {
      indexes.forEach(index => {
        if(decisions[index] && decisions[index] !== 'none')
          changed.push(index)
        else
          skipped.push(index)
      })
      if(changed.length) {
        setRowStatuses(prev => ({
          ...prev,
          reviewed: uniq([...prev.reviewed, ...changed]),
          readyForReview: without(prev.readyForReview, ...changed),
          unmapped: without(prev.unmapped, ...changed)
        }))
        addBulkLogs(changed, 'approved', t('map_project.bulk_log_approved'))
      }
    }

    if(action === 'rejected') {
      changed.push(...indexes)
      setMapSelected(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, null]))}))
      setDecisions(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, 'rejected']))}))
      setProposed(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, undefined]))}))
      setRowStatuses(prev => ({
        ...prev,
        reviewed: without(prev.reviewed, ...indexes),
        readyForReview: without(prev.readyForReview, ...indexes),
        unmapped: uniq([...prev.unmapped, ...indexes])
      }))
      addBulkLogs(indexes, 'rejected', t('map_project.bulk_log_rejected'))
    }

    if(action === 'exclude') {
      changed.push(...indexes)
      setMapSelected(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, null]))}))
      setProposed(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, undefined]))}))
      setDecisions(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, 'exclude']))}))
      setRowStatuses(prev => ({
        ...prev,
        reviewed: without(prev.reviewed, ...indexes),
        readyForReview: uniq([...prev.readyForReview, ...indexes]),
        unmapped: without(prev.unmapped, ...indexes)
      }))
      addBulkLogs(indexes, 'exclude', t('map_project.bulk_log_excluded'))
    }

    if(action === 'clear') {
      changed.push(...indexes)
      setMapSelected(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, null]))}))
      setProposed(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, undefined]))}))
      setDecisions(prev => ({...prev, ...Object.fromEntries(indexes.map(index => [index, undefined]))}))
      setRowStatuses(prev => ({
        ...prev,
        reviewed: without(prev.reviewed, ...indexes),
        readyForReview: without(prev.readyForReview, ...indexes),
        unmapped: uniq([...prev.unmapped, ...indexes])
      }))
      addBulkLogs(indexes, 'decision_changed', t('map_project.bulk_log_cleared'), {decision: t('map_project.none')})
    }

    if(action === 'map_type') {
      const nextMapType = bulkConfirm?.mapType || bulkMapType
      indexes.forEach(index => {
        if(mapSelected[index])
          changed.push(index)
        else
          skipped.push(index)
      })
      if(changed.length) {
        setBulkMapType(nextMapType)
        setMapTypes(prev => ({...prev, ...Object.fromEntries(changed.map(index => [index, nextMapType]))}))
        addBulkLogs(
          changed,
          'map_type_changed',
          t('map_project.bulk_log_map_type_changed'),
          index => ({
            map_type: nextMapType,
            old_map_type: mapTypes[index] || 'SAME-AS',
            new_map_type: nextMapType
          })
        )
      }
    }

    const severity = skipped.length && changed.length ? 'warning' : (changed.length ? 'success' : 'error')
    setAlert({
      severity,
      duration: 4,
      message: t('map_project.bulk_action_summary', {changed: changed.length, skipped: skipped.length})
    })
    if(changed.length)
      scheduleAutoSave('decision_change')
    clearBulkSelection()
  }

  const selectedAlgoIds = map(algosSelected, 'id')
  const ensureRow = (prev, rowId, selectedAlgoIds, needsRerank) => {
    const base = prev[rowId] ?? {};
    const next = { ...base };

    selectedAlgoIds.forEach(id => {
      if (!Number.isFinite(next[id])) next[id] = -1;
    });
    if (needsRerank && !has(next, 'rerank')) next.rerank = -1;
    if (!has(next, 'recommend')) next.recommend = -1;

    return next;
  };

  const markAlgo = (rowId, algoId, value, throttle) => {
    if(value === -4 && throttle)
      rowThrottlesRef.current[rowId] = mergeThrottles(rowThrottlesRef.current[rowId], {limit: throttle.limit, retryAt: throttle.retryAt})
    else if(value === 0 && !values(omit(rowStageRef.current[rowId], algoId)).includes(-4))
      delete rowThrottlesRef.current[rowId]
    setRowStage(prev => {
      const needsRerank = isMultiAlgo || find(algosSelected, { type: "custom" }) || find(algosSelected, { type: "ocl-scispacy" });
      const row = ensureRow(prev, rowId, selectedAlgoIds, needsRerank);

      row[algoId] = value;

      return { ...prev, [rowId]: row };
    });
  };
  const restoreRefreshRowStage = rowId => {
    if(!Object.prototype.hasOwnProperty.call(refreshRowStageSnapshotRef.current, rowId))
      return false
    const snapshot = refreshRowStageSnapshotRef.current[rowId]
    delete refreshRowStageSnapshotRef.current[rowId]
    setRowStage(prev => {
      const next = {...prev}
      if(snapshot)
        next[rowId] = snapshot
      else
        delete next[rowId]
      return next
    })
    return true
  }
  const clearRefreshRowStageSnapshot = rowId => {
    if(Object.prototype.hasOwnProperty.call(refreshRowStageSnapshotRef.current, rowId)) {
      delete refreshRowStageSnapshotRef.current[rowId]
      return true
    }
    return false
  }
  // Shows a refusal that made the AI skip rows, in a strip: above the rows with
  // their count, or in its panel for the row asked for there (`panelRow`). A
  // refusal whose notice doesn't fit a strip, or that has none, opens its
  // dialog, once a run.
  const showAILimit = (body, {count = 1, panelRow, isRun = false} = {}) => {
    const { notice } = toLimitRefusal(body)
    if(!fitsStrip(notice)) {
      if(!isRun || !runPreviewLimitShownRef.current)
        showLimitRefusal(body, 'ai')
    } else if(isNumber(panelRow))
      setAIRowNotices(prev => ({...prev, [panelRow]: {...notice, dismissible: true}}))
    else
      setAINotice({...forRows(notice, count), dismissible: true})
  }

  // Opens the at-limit dialog for a preview 403. During a bulk run it opens
  // once, and the run stops sending $match (every later request would 403 too);
  // the quota cache is refreshed once when the run ends instead of per row.
  // A run's AI step tells the user when it ends, with the rows it left.
  const handlePreviewLimitError = (value, rowId, algoId, options = {}) => {
    const response = getPreviewLimitError(value)
    if(!response)
      return false
    const isRun = options.isRun === undefined ? isBulkMatchRunningRef.current : options.isRun
    const stopPhase = options.stopPhase || (isAIPreviewLimitError(response.error_code) ? 'ai' : 'match')
    setIsLoadingInDecisionView(false)
    if(isNumber(rowId) && !restoreRefreshRowStage(rowId) && algoId)
      markAlgo(rowId, algoId, -2)
    if(isRun && stopPhase === 'ai') {
      // A superseded run's late one comes with no row, and isn't this run's.
      if(isNumber(rowId))
        aiLimitRef.current.refuse(response, rowId)
      return true
    }
    if(isRun) {
      if(stopPhase === 'match' && !matchQuotaStopRef.current)
        matchQuotaStopRef.current = response.error_code
      if(stopPhase === 'rerank' && !rerankQuotaStopRef.current)
        rerankQuotaStopRef.current = response.error_code
      if(runPreviewLimitShownRef.current)
        return true
      runPreviewLimitShownRef.current = true
    } else if(isNumber(rowId))
      refreshMapperQuotaCache()
    if(stopPhase === 'ai' && isNumber(rowId))
      showAILimit(response, {panelRow: options.inPanel ? rowId : undefined})
    else
      showLimitRefusal(response, stopPhase)
    return true
  }

  const getAlgoDef = algoId => {
    const algo = find(algosSelected, {id: algoId})
    if(!algo) return algo
    // Inject concept_identity for known algo types when missing (algorithms
    // sourced from the OCL Online API don't carry it) and for custom algos
    // (derived from user-entered canonical_url). When ensureConceptIdentity
    // can't produce one, return the raw algo so callers that don't need
    // concept_identity (e.g. fetching) still work; the normalizer path
    // performs its own null-guard.
    return ensureConceptIdentity(algo) || algo
  }
  const getNextAlgoDef = (algoId) => {
    const algoDef = getAlgoDef(algoId);
    if (!algoDef) return;

    const sorted = [...algosSelected].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const idx = sorted.findIndex(a => a.id === algoDef.id);

    return idx >= 0 ? sorted[idx + 1] : undefined;
  };

  const getFirstAlgoDef = () => getAlgoDef(get(orderBy(algosSelected, 'order')[0], 'id'))

  const fetchOCLOrCustomCandidates = (algoDef, _row, offset=0, _retired, _filters, callback) => {
    // can be algo=ocl-search | ocl-semantic | custom
    let __row = isEmpty(_row) ? row : _row
    const payload = getPayloadForMatching([__row], repo, _filters)

    if(!values(omit(payload.rows[0], '__index')).length){
      setAlert({message: t('map_project.no_valid_columns_for_matching')})
      setTimeout(() => setAlert(false), 6000)
      return
    }
    const service = getMatchAPIService(algoDef)
    // service.request rejects on a network error or a non-2xx; service.post
    // resolved, so a failed call showed as "no candidates" (ocl_online#283).
    // requestSingleMatch retries it like a bulk batch; a call that still fails
    // reaches the callback as an error body, which shows the error and marks
    // the algorithm failed for the row. A 429 is waited out, and a server
    // still busy at the cap marks the algorithm throttled (ocl_issues#2849).
    requestSingleMatch(() => service.request(
      'POST',
      payload,
      matchToken(algoDef),
      {
        ...(matchesOnOCL(algoDef) ? {headers: attrHeaders({rowIndex: __row.__index, algorithmId: algoDef.id, capacityAware: true})} : {}),
        query: {
          includeSearchMeta: true,
          includeRetired: isBoolean(_retired) ? _retired : retired,
          includeMappings: true,
          mappingBrief: true,
          mapTypes: 'SAME-AS,SAME AS,SAME_AS',
          verbose: true,
          limit: algoDef.limit || CANDIDATES_LIMIT,
          offset: offset || 0,
          semantic: ['ocl-semantic', 'custom'].includes(algoDef.type),
          reranker: !isMultiAlgo && algoDef.provider === 'ocl',
          encoder_model: !isMultiAlgo && encoderModel ? encoderModel : undefined
        },
        handlesThrottle: true,
        timeout: HEAVY_REQUEST_TIMEOUT_MS,
      }
    ), {retryOptions: {
      gate: getCapacityGate(service.URL),
      onCapacity: noteCapacity,
      ...trackCapacityWait([__row.__index], getAlgoLogExtras(algoDef)),
    }}).then(({ok, response, errorBody, previewLimit, throttled, limit, retryAt}) => {
      if(ok)
        return callback(response, payload)
      if(throttled)
        return callback({detail: getThrottledAlgorithmMessage({limit, retryAt}), status: 429, throttled: true, limit, retryAt}, payload)
      // A preview limit keeps the server's body, which opens the limit dialog.
      callback(previewLimit ? errorBody : {...errorBody, detail: t('map_project.match_request_failed', {error: errorBody.detail})}, payload)
    })
  }

  // keepAlert: set by the calls that go on to a row's next algorithm, so an
  // error an earlier algorithm showed stays up (ocl_online#283).
  const fetchAllCandidatesForRow = (algoId, _row, offset=0, _retired, scrollToBottom, _filters, forceReload=false, keepAlert=false) => {
    if(loadingMatches)
      return
    // Matching needs the target repository, which may still be loading or
    // may have failed to load (OpenConceptLab/ocl_issues#3067).
    if(!repo?.id) {
      setAlert({message: t('map_project.target_repository_not_loaded'), severity: 'error'})
      return
    }
    if(!keepAlert)
      setAlert(false)
    if(isAnyValidColumn()) {
      let algoDef
      if (!algoId) {
        algoDef = getFirstAlgoDef()
        algoId = algoDef?.id
      } else
        algoDef = getAlgoDef(algoId)
      if(!algoId)
        return
      let __row = isEmpty(_row) ? row : _row
      if(!keepAlert)
        delete rowThrottlesRef.current[__row.__index]

      // Reuse when the algo has already produced an AlgorithmResponse for
      // this row, regardless of whether it returned matches. Gating on
      // candidates.length > 0 would make any algo that legitimately
      // returned zero matches (e.g. scispacy on a row with no
      // in-vocabulary terms) look like it had never run — the outer flow
      // would then re-dispatch and the inner fetcher (which DOES
      // short-circuit on entry presence) would skip silently without
      // firing onResponse, leaving the "Running: …" indicator pinned.
      const rowMatchEntry = rowMatchStateRef.current?.[__row.__index]
      // A failed response doesn't count: the row fetches again (ocl_online#283).
      const hasAlgoResponse = hasSuccessfulAlgorithmResponse(rowMatchEntry, algoId)
      const canReuseExistingCandidates = !forceReload &&
        offset === 0 &&
        !_retired &&
        hasAlgoResponse

      if(canReuseExistingCandidates) {
        markAlgo(__row.__index, algoId, 1)
        // Re-highlight any results we already have for this row+algo.
        const existingResults = rowMatchEntry
          ? Object.values(rowMatchEntry.candidates || {})
              .filter(c => c.algorithm_id === algoId)
              .map(c => conceptCacheRef.current?.[c.concept_key])
              .filter(Boolean)
          : []
        setTimeout(() => highlightTexts(existingResults, null, false), 100)
        const nextAlgo = getNextAlgoDef(algoId)
        if(nextAlgo?.id && (offset === 0 || nextAlgo.type !== 'ocl-scispacy')) {
          markAlgo(__row.__index, nextAlgo.id, 0)
          fetchAllCandidatesForRow(nextAlgo.id, __row, offset, _retired, scrollToBottom, _filters, forceReload, true)
        } else {
          // Rerank is now debounce-driven from mergeIntoRowMatchState. If
          // any cached ConceptRow still lacks a rerank_score, scheduleRerank
          // picks it up; otherwise it's a no-op.
          markAlgo(__row.__index, 'rerank', 1)
          scheduleRerank(__row.__index)
        }
        return
      }
      markAlgo(__row.__index, algoId, 0)
      setIsLoadingInDecisionView(true)
      // One algorithm failing doesn't stop the row's others, and the panel
      // stops loading (ocl_online#283). ScispaCy and the bridge show their own
      // failures, then go on here too (ocl_issues#2849).
      const goOnAfterFailure = () => {
        setIsLoadingInDecisionView(false)
        const nextAlgoAfterFailure = getNextAlgoDef(algoId)
        if(nextAlgoAfterFailure?.id && (offset === 0 || nextAlgoAfterFailure.type !== 'ocl-scispacy')) {
          markAlgo(__row.__index, nextAlgoAfterFailure.id, 0)
          fetchAllCandidatesForRow(nextAlgoAfterFailure.id, __row, offset, _retired, scrollToBottom, _filters, forceReload, true)
        } else
          scheduleRerank(__row.__index)
      }
      const onResponse = (response, payload) => {
        const projectContext = buildProjectContext()
        const logExtras = getAlgoLogExtras(getAlgoDef(algoId))
        // A refusal is handled as one even without a detail.
        if(response?.detail || isPreviewLimitError(response)) {
          if(handlePreviewLimitError(response, __row.__index, algoId))
            return
          clearRefreshRowStageSnapshot(__row.__index)
          refreshMapperQuotaCache()
          // The server stayed too busy: the algorithm didn't run, it didn't
          // fail, and no failed response is kept (ocl_issues#2849).
          const isThrottled = Boolean(response.throttled)
          log({action: isThrottled ? 'algo_throttled' : 'algo_failed', ...(isThrottled ? {description: getThrottledRowDescription(response)} : {}), extras: {...logExtras, ...(isThrottled ? getThrottleExtras(response) : {}), error: isThrottled ? getThrottledRowDescription(response) : response.detail, status: response.status, ...(offset ? {offset} : {})}}, __row.__index)
          setAlert({message: response.detail, severity: isThrottled ? 'warning' : 'error'})
          if(offset) {
            // A failed "load more" keeps the pages already loaded. The
            // algorithm stays done if it loaded a page; "load more" also runs
            // algorithms that never did, and those stay failed.
            markAlgo(__row.__index, algoId, hasSuccessfulAlgorithmResponse(rowMatchStateRef.current?.[__row.__index], algoId) ? 1 : (isThrottled ? -4 : -2), response)
          } else if(isThrottled) {
            markAlgo(__row.__index, algoId, -4, response)
          } else {
            markAlgo(__row.__index, algoId, -2)
            mergeIntoRowMatchState(__row.__index, normalizeAlgorithmInvocation(null, {
              algorithmId: algoId,
              algorithmConfig: algoDef,
              projectContext,
              rowIndex: __row.__index,
              status: 'failed',
              error: response.detail,
              rawResponse: response
            }))
          }
          goOnAfterFailure()
          return
        }
        log({action: 'algo_finished', extras: logExtras}, __row.__index)
        let data = isArray(response) ? response : (response?.data || [])
        if(offset === 0) {
          const results = algoId === 'ocl-scispacy-loinc' ? [{row: __row, results: fromScispacyResultsToConcepts(getScispacyRowResults(response.data, __row.__index))}] : data
          // Normalize the invocation for this row and merge into rowMatchState.
          const rowPayload = find(results, r => r?.row?.__index === __row.__index)
          if(rowPayload) {
            mergeIntoRowMatchState(__row.__index, normalizeAlgorithmInvocation(rowPayload, {
              algorithmId: algoId,
              algorithmConfig: algoDef,
              projectContext,
              rowIndex: __row.__index,
              rawResponse: response,
              // Mirrors the reranker flag on the $match request: trust the
              // server's normalized score only for single-algo native OCL
              // (same condition that markAlgo('rerank', 1)s without firing
              // a separate $rerank/ pass).
              trustServerRerank: !isMultiAlgo && algoDef.provider === 'ocl'
            }))
          }
        } else {
          // Pagination append: feed just the new page's results into
          // rowMatchState with append=true so existing candidates from
          // previous pages stay put.
          const appendedResults = get(data, '0.results') || []
          const appendPayload = {row: get(data, '0.row') || __row, results: appendedResults}
          mergeIntoRowMatchState(__row.__index, normalizeAlgorithmInvocation(appendPayload, {
            algorithmId: algoId,
            algorithmConfig: algoDef,
            projectContext,
            rowIndex: __row.__index,
            rawResponse: response,
            trustServerRerank: !isMultiAlgo && algoDef.provider === 'ocl'
          }), {append: true})
        }
        markAlgo(__row.__index, algoId, 1)
        setIsLoadingInDecisionView(false)
        let items = get(response?.data, '0.results') || (isArray(get(response, '0.results')) ? response[0].results : [])
        if(items.length > 0){
          const synonyms = get(payload, 'rows.0.synonyms')
          setTimeout(() => highlightTexts(items, null, false, compact([get(payload, 'rows.0.name'), ...(isArray(synonyms) ? synonyms : [synonyms])])), 100)
        }
        const nextAlgo = getNextAlgoDef(algoId)
        if(nextAlgo?.id && (offset === 0 || nextAlgo.type !== 'ocl-scispacy')) {
          markAlgo(__row.__index, nextAlgo.id, 0)
          fetchAllCandidatesForRow(nextAlgo.id, __row, offset, _retired, scrollToBottom, _filters, forceReload, true)
        } else {
          clearRefreshRowStageSnapshot(__row.__index)
          refreshMapperQuotaCache()
          const currentAlgo = algoId ? getAlgoDef(algoId) : null
          // Single-algo native path: $match's reranker:true returns scores
          // inline, so mergeIntoRowMatchState already wrote rerank_score on
          // the ConceptRows. Mark rerank done.
          if(!isMultiAlgo && (currentAlgo?.provider === 'ocl' && !['ocl-bridge', 'ocl-ciel-bridge', 'ocl-scispacy'].includes(currentAlgo.type)))
            markAlgo(__row.__index, 'rerank', 1)
          // Every path: picks up ConceptRows still without a score, $match's
          // too when it couldn't rerank. A no-op when all have one.
          scheduleRerank(__row.__index)
        }
          if(scrollToBottom) {
            setTimeout(() => {
              const el = document.getElementById('candidates-list')
              if(el)
                el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
            }, 100)
          }
        }

      if(needsSessionToken(algoDef)) {
        // Fails this algorithm for the row and goes on with the others.
        setAlert({message: t('map_project.api_token_needed', {name: algoDef.name || algoDef.id}), severity: 'warning'})
        markAlgo(__row.__index, algoId, -2)
        goOnAfterFailure()
      } else if(['ocl-semantic', 'ocl-search', 'custom'].includes(algoDef.type)) {
        fetchOCLOrCustomCandidates(algoDef, _row, offset, _retired, _filters, onResponse)
      } else if (algoDef.type === 'ocl-scispacy') {
        fetchScispacyCandidates(__row, scrollToBottom, forceReload, false, onResponse, goOnAfterFailure)
      } else if (['ocl-bridge', 'ocl-ciel-bridge'].includes(algoDef.type)) {
        fetchBridgeCandidates(__row, offset, _retired, scrollToBottom, _filters, forceReload, false, onResponse, goOnAfterFailure)
      }
    } else {
      setAlert({message: t('map_project.no_valid_columns_for_matching')})
      setTimeout(() => setAlert(false), 6000)
    }
  }

  // onFailure: a row matched by hand goes on to its next algorithm after
  // ScispaCy fails or stays throttled (ocl_issues#2849).
  const fetchScispacyCandidates = async (_row, scrollToBottom, forceReload=false, isBulk=false, callback, onFailure) => {
    let __row = isEmpty(_row) ? row : _row
    // Gate on AlgorithmResponse presence, not candidate count: a successful
    // invocation that returned zero matches still writes an algorithm_response
    // into rowMatchState, and we shouldn't re-run on every tab visit just
    // because the count is 0. Failures don't write a 'completed' response,
    // so this correctly retries on the next visit.
    const rowEntry = rowMatchStateRef.current?.[__row.__index]
    const hasScispacyResponse = rowEntry && Object.values(rowEntry.algorithm_responses || {})
      .some(ar => ar?.algorithm_id === 'ocl-scispacy-loinc')
    if(!isBulk && !forceReload && hasScispacyResponse) {
      const existingCandidates = Object.values(rowEntry.candidates || {})
        .filter(c => c.algorithm_id === 'ocl-scispacy-loinc')
        .map(c => conceptCacheRef.current?.[c.concept_key])
        .filter(Boolean)
      if(existingCandidates.length > 0)
        setTimeout(() => highlightTexts(existingCandidates, null, false), 100)
      return { skipped: true }
    }
    if(!scispacyEnabled)
      return { skipped: true }
    let inputRow = prepareRow(__row)
    if(!inputRow.name) {
      return { skipped: true }
    }
    setIsLoadingInDecisionView(true)

    const payload = {rows: [{label: inputRow.name, itemid: __row.__index}]}
    const service = APIService.new()
    service.URL = SCISPACY_API_URL
    service.appendToUrl('/$match-scispacy-loinc/')
    // Note: the previous shape had `setIsLoadingInDecisionView(false)` inside
    // a `finally` block that fired synchronously *before* the POST resolved
    // (the .then was detached, not awaited). Result: isLoading flipped back
    // to false immediately, the Candidates panel rendered "no candidates"
    // before any response arrived. Now the loading flag is cleared inside
    // the response handler instead, after the actual response (success OR
    // error) arrives. 5xx responses (the scispacy service taking 2-5 min
    // to wake up returns 503) no longer get written as `results: []` —
    // we mark the algo as failed without persisting the empty entry, so
    // the next row visit retries.
    const SCISPACY_WARMUP_RETRY_MS = 2 * 60 * 1000
    const SCISPACY_WARMUP_MAX_MS = 10 * 60 * 1000
    const SCISPACY_ALGO_ID = 'ocl-scispacy-loinc'
    const SCISPACY_ERROR_MESSAGE = "OCL's scispacy matching service is starting up. This may take a couple minutes. You can safely leave this row and come back. Click Refresh if results aren't here in a couple of minutes."
    let warmupStart = Date.now()
    let signInWaits = signInWait.countWaits()
    let seenWarmingUp = false
    // A run's waits end when it stops; a row matched by hand isn't stopped.
    // (abortRef stays set after a Stop, so it can't gate a manual call.)
    const isCancelled = isBulk ? getRunStopCheck() : () => false
    // A run's call that ends after a newer run started leaves its stages alone.
    const runTicket = autoMatchRunTicketRef.current
    const isSuperseded = () => isBulk && runTicket !== autoMatchRunTicketRef.current
    const capacityWait = trackCapacityWait([__row.__index], {algo: SCISPACY_ALGO_ID})
    // A newer run's stages and panel state are its own.
    const endStopped = () => {
      if(isSuperseded())
        return
      markAlgo(__row.__index, SCISPACY_ALGO_ID, -1)
      setIsLoadingInDecisionView(false)
    }

    for(;;) {
      // service.request rejects on a non-2xx: service.post resolved a 5xx as
      // its body, and never settled on a 429 (ocl_issues#2849). A 429 waits
      // for Retry-After; a network error or a gateway error is retried, but
      // not a warm-up answer, which waits two minutes below.
      const result = await requestWithCapacityRetry(() => service.request('POST', payload, null, {
        // ocl_online#105 Phase 5: the scispacy service records its own
        // api_transactions (ocl-scispacy-loinc) via its AnalyticsMiddleware, so
        // attribute the $match like the others. Per-row (single-row payload) →
        // scalar row_index; isBulk distinguishes a run call from a manual one.
        headers: attrHeaders({rowIndex: __row.__index, algorithmId: SCISPACY_ALGO_ID, isRunTraffic: isBulk}),
        handlesThrottle: true,
        isCancelled,
        timeout: HEAVY_REQUEST_TIMEOUT_MS,
      }), {
        gate: getCapacityGate(service.URL),
        isCancelled,
        maxWaitMs: isBulk ? CAPACITY_WAIT_CAP_MS : INTERACTIVE_WAIT_CAP_MS,
        isRetryable: err => !isScispacyWarmingUp(err, seenWarmingUp) && isRetryableError(err),
        onCapacity: noteCapacity,
        ...capacityWait,
      })

      if(result.ok) {
        const response = result.response
        if(isSuperseded())
          return response
        // Clear ScispaCy's own warming-up or starting notice, but not an
        // error another algorithm for this row showed (ocl_online#283).
        setAlert(prev => (prev?.severity === 'error' ? prev : false))
        if(callback) callback(response, payload)
        setIsLoadingInDecisionView(false)
        return response
      }
      if(result.reason === 'cancelled') {
        endStopped()
        return
      }
      if(result.reason === 'throttled') {
        if(isSuperseded())
          return
        // Not run, not failed: the row can be run again.
        markAlgo(__row.__index, SCISPACY_ALGO_ID, -4, result)
        log({action: 'algo_throttled', description: getThrottledRowDescription(result), extras: {algo: SCISPACY_ALGO_ID, ...getThrottleExtras(result), attempts: result.attempts, waited_ms: result.waitedMs}}, __row.__index)
        if(isBulk)
          noteThrottledRunRow(SCISPACY_ALGO_ID, __row.__index, result)
        setAlert(prev => (prev?.severity === 'error' ? prev : {message: getThrottledAlgorithmMessage(result), severity: 'warning'}))
        setIsLoadingInDecisionView(false)
        onFailure?.()
        return
      }

      const err = result.error
      if(isSuperseded())
        return
      const body = err?.response?.data
      // The service's host is booting: it answers 503 warming_up, then 502
      // until the app is up.
      if(isScispacyWarmingUp(err, seenWarmingUp)) {
        seenWarmingUp = true
        // Time the page waited for a sign-in isn't the service's: it starts over.
        if(signInWait.countWaits() !== signInWaits) {
          signInWaits = signInWait.countWaits()
          warmupStart = Date.now()
        }
        const elapsed = Date.now() - warmupStart
        if(elapsed + SCISPACY_WARMUP_RETRY_MS > SCISPACY_WARMUP_MAX_MS) {
          markAlgo(__row.__index, SCISPACY_ALGO_ID, -2)
          log({action: 'algo_failed', extras: {algo: SCISPACY_ALGO_ID, status: 503, detail: 'warming_up_timeout'}}, __row.__index)
          setAlert({message: "OCL's scispacy service did not come up within 10 minutes.", severity: 'error'})
          setIsLoadingInDecisionView(false)
          onFailure?.()
          return body
        }
        // Don't cover an error an earlier algorithm for this row showed.
        setAlert(prev => (prev?.severity === 'error' ? prev : {message: t('map_project.scispacy_warming_up'), severity: 'info'}))
        if(!(await sleepUnlessCancelled(SCISPACY_WARMUP_RETRY_MS, isCancelled))) {
          endStopped()
          return
        }
        continue
      }

      if(handlePreviewLimitError(err, __row.__index, SCISPACY_ALGO_ID))
        return body
      clearRefreshRowStageSnapshot(__row.__index)
      refreshMapperQuotaCache()
      markAlgo(__row.__index, SCISPACY_ALGO_ID, -2)
      log({action: 'algo_failed', extras: {algo: SCISPACY_ALGO_ID, status: err?.response?.status || null, detail: body?.detail, error: err?.message}}, __row.__index)
      setAlert({message: body?.detail || SCISPACY_ERROR_MESSAGE, severity: 'warning'})
      setIsLoadingInDecisionView(false)
      onFailure?.()
      return body
    }
  }

  // Build the deduplicated rerank request body from the row's ConceptRows +
  // their ConceptDefinitions. Each row carries concept_key as a passthrough
  // anchor so we can match scored results back unambiguously, plus the
  // legacy concept-shaped fields the server expects.
  //
  // Only ConceptRows whose rerank_score is undefined are eligible — already-
  // scored rows are skipped so a late-arriving algo (e.g. scispacy 2+ min
  // after semantic+bridge) doesn't trigger a full re-rerank of every
  // candidate. The cross-encoder reranker is per-(query, candidate) so
  // scores from successive partial batches stay on the same scale.
  const buildRerankRowsForRow = (rowIndex) => {
    const rowState = rowMatchStateRef.current[rowIndex]
    if(!rowState) return []
    const seen = new Set()
    const rows = []
    Object.values(rowState.concept_rows || {}).forEach(conceptRow => {
      const key = conceptRow.concept_key
      if(seen.has(key)) return
      // Skip ConceptRows that already have a rerank_score. The debounced
      // scheduler can fire multiple times as algos complete at different
      // wall-clock times; sending already-scored rows back to $rerank/ is
      // wasted compute (and network bandwidth — a row's candidate list can
      // be hundreds of entries).
      if(typeof conceptRow.rerank_score === 'number') return
      const def = conceptCacheRef.current[key]
      if(!def) return
      // Skip concepts whose ConceptDefinition has no usable display_name —
      // typically bridge cascade targets still in 'pending' status before
      // ensureLoaded fills them. The reranker scores name-less entries as
      // -100000 sentinel, which renders as garbage in the candidate list.
      // scheduleRerank will re-fire after ensureLoaded completes (any
      // ConceptRow with rerank_score===undefined keeps the row eligible).
      if(!conceptDefHasUsableName(def)) return
      seen.add(key)
      rows.push(buildRerankRow(def, key))
    })
    return rows
  }

  // Match a rerank response item back to a ConceptRow concept_key by the
  // canonical concept_key passthrough that buildRerankRowsForRow sent up.
  // Throws on miss — fuzzy fallbacks (ocl_url, id+source) are deliberately
  // gone because the unified-model spec relies on canonical identity. A
  // miss here means either (a) the server stripped concept_key from the
  // response, or (b) project config is incomplete so the cache never saw
  // the key. Both are operator-visible bugs, not silent-skip cases.
  const matchRerankResultToKey = (result) => {
    if(!result?.concept_key)
      throw new Error('rerank response missing concept_key passthrough')
    if(!conceptCacheRef.current[result.concept_key])
      throw new Error(`rerank result references unknown concept_key: ${result.concept_key}`)
    return result.concept_key
  }

  // isBulk drives the auto-propose side-effect (setAutoMatched) for the
  // processRerankWithConcurrency path. isRunTraffic is attribution-only
  // (ocl_online#105 Phase 5) and defaults to isBulk; the debounced
  // scheduleRerank path passes isRunTraffic=true WITHOUT isBulk so a bulk-run
  // rerank is attributed to the run without doubling the setAutoMatched side
  // effect the explicit bulk call already performs. once sends it a single time,
  // even during an outage.
  const rerank = async (_index, isBulk=false, isRunTraffic=isBulk, once=false) => {
    const index = isNumber(_index) ? _index : rowIndex
    if(!isNumber(index)) return null
    // A run's rerank ends when the run stops, and a stopped run proposes no
    // more mappings; a row reranked by hand isn't stopped (ocl_issues#2849).
    const runStop = isRunTraffic ? getRunStopCheck() : () => false
    // Nothing is sent once the page is gone.
    const isStopped = () => !isMountedRef.current || runStop()
    if(!isMountedRef.current) return null
    // The run this call belongs to, captured now: a newer run's stages are
    // its own (ocl_issues#2849).
    const runTicket = autoMatchRunTicketRef.current
    const isSuperseded = () => isRunTraffic && runTicket !== autoMatchRunTicketRef.current
    // A proposal lands a second later: skip it if the run stopped meanwhile.
    const proposeMapping = () => setTimeout(() => {
      if(!isStopped())
        setAutoMatched([index])
    }, 1000)
    const rerankInFlight = inFlightRerankRef.current.get(index)
    if(rerankInFlight) {
      if(!isBulk) {
        // Another rerank is in flight, or waiting its turn, for this row:
        // flag a rerun for the candidates that arrive meanwhile.
        rerankRerunNeededRef.current.add(index)
        return null
      }
      // The run's sweep waits for it, then runs again for any candidates
      // that arrived meanwhile, and proposes the row's mapping, which only
      // the sweep's own call does (ocl_issues#2849).
      await rerankInFlight
      if(isStopped())
        return null
      return rerank(index, true, isRunTraffic, once)
    }
    // Wait for any in-flight $lookups for this row's concepts. buildRerankRowsForRow
    // filters out nameless entries, so running before lookups complete silently
    // drops candidates from the payload. This matters most for the bulk path
    // (processRerankWithConcurrency calls rerank() directly, bypassing scheduleRerank).
    const rowStateForLookup = rowMatchStateRef.current[index]
    if(rowStateForLookup?.concept_rows) {
      const pendingLookups = getPendingRowLookups(rowStateForLookup, inFlightLookupsRef.current)
      if(pendingLookups.length) {
        // Bounded, so a lookup that never settles can't stall rerank, and
        // with it a run (ocl_online#283).
        await waitForLookups(pendingLookups, RERANK_LOOKUP_WAIT_MS, stuckLookupsRef.current, signInWait)
        // The run may have stopped, and another started, during the wait:
        // touch nothing of the new run's (ocl_issues#2849).
        if(isStopped())
          return null
        // Another rerank for the row may have started meanwhile: join it.
        if(inFlightRerankRef.current.has(index))
          return rerank(index, isBulk, isRunTraffic, once)
      }
    }
    const rerankRows = buildRerankRowsForRow(index)
    const row = data[index]
    const query = get(prepareRow(row), 'name')
    if(!rerankRows.length || !query) {
      // Nothing to rerank, but bulk auto-match still needs its side effect.
      // After the Bug 9 filter (skip already-scored rows), this branch fires
      // every time bulk processRerankWithConcurrency races a debounced
      // scheduleRerank that already scored the row from algo onResponse.
      // Without the setAutoMatched trigger, auto-match would never propose
      // a mapping even for rows with a clearly-recommended top candidate.
      // Every candidate already has a score (e.g. inline, from a
      // single-algorithm $match): the row's rerank is done.
      const conceptRows = Object.values(rowMatchStateRef.current[index]?.concept_rows || {})
      if(query && conceptRows.length && conceptRows.every(cr => isNumber(cr?.rerank_score)) && rowStageRef.current[index]?.rerank !== 1 && !isSuperseded())
        markAlgo(index, 'rerank', 1)
      if(isBulk && isNumber(index))
        proposeMapping()
      return null
    }
    // A debounced rerank still waiting is for the same candidates. Firing
    // later, it would only send them again.
    if(rerankDebounceRef.current[index]) {
      clearTimeout(rerankDebounceRef.current[index])
      delete rerankDebounceRef.current[index]
    }
    // A rerank in this run already stayed refused for the whole cap: don't
    // ask again, the row's rerank is throttled ("not run, retry").
    if(isRunTraffic && isRunThrottled('rerank')) {
      markRowsThrottled([index], 'rerank', {algo: 'reranker'})
      return null
    }
    let settleInFlight
    const ownInFlight = new Promise(resolve => { settleInFlight = resolve })
    inFlightRerankRef.current.set(index, ownInFlight)
    rerankFailedRowsRef.current.delete(index)
    markAlgo(index, 'rerank', 0)
    const service = APIService.concepts().appendToUrl('$rerank/')
    const isCancelled = isStopped
    let release = null
    let sentRows = []
    try {
      // At most RERANK_MAX_IN_FLIGHT $rerank calls at once, whatever fired
      // them: every finished batch used to fire one per row (ocl_issues#2849).
      release = await rerankLimiterRef.current.acquire({isCancelled})
      if(!release) {
        // Stopped before its turn; a stopped run reranks nothing more.
        rerankRerunNeededRef.current.delete(index)
        if(!isSuperseded())
          markAlgo(index, 'rerank', -1)
        return null
      }
      // Another of the run's reranks stayed refused for the whole cap while
      // this one waited its turn: don't ask again.
      if(isRunTraffic && isRunThrottled('rerank')) {
        markRowsThrottled([index], 'rerank', {algo: 'reranker'})
        return null
      }
      // Score the candidates that arrived while this call waited its turn too.
      const latestRerankRows = buildRerankRowsForRow(index)
      sentRows = latestRerankRows.length ? latestRerankRows : rerankRows
      // service.request rejects on a non-2xx; service.post resolved a 5xx as if
      // it scored nothing, and never settled on a 429. A 429 is waited out.
      const result = await rerankOutageRef.current.request(() => service.request('POST', {
        q: query,
        rows: sentRows,
        ...(encoderModel ? { encoder_model: encoderModel } : {})
      }, null, {headers: attrHeaders({rowIndex: index, algorithmId: 'reranker', isRunTraffic, capacityAware: true}), handlesThrottle: true, isCancelled: isStopped, timeout: HEAVY_REQUEST_TIMEOUT_MS}), {
        gate: getCapacityGate(service.URL),
        isCancelled,
        onCapacity: noteCapacity,
        ...trackCapacityWait([index], {algo: 'reranker'}),
        always: once || !isRunTraffic,
        ...(once ? {maxRetries: 0} : {}),
      })
      if(result.reason === 'cancelled') {
        rerankRerunNeededRef.current.delete(index)
        if(!isSuperseded())
          markAlgo(index, 'rerank', -1)
        return null
      }
      if(result.reason === 'throttled') {
        log({action: 'rerank_throttled', description: getThrottledRowDescription(result), extras: {...getThrottleExtras(result), attempts: result.attempts, waited_ms: result.waitedMs}}, index)
        if(isSuperseded())
          return null
        markAlgo(index, 'rerank', -4, result)
        if(isRunTraffic)
          noteThrottledRunRow('rerank', index, result)
        return null
      }
      if(!result.ok) {
        if(isSuperseded())
          return null
        if(handlePreviewLimitError(result.error, index, 'rerank', {isRun: isRunTraffic, stopPhase: 'rerank'}))
          return null
        log({action: 'rerank_failed', description: `Rerank failed with ${encoderModel}`, extras: {status: result.error?.response?.status || null, error: result.error?.response?.data?.detail || result.error?.message || null, ...(result.skipped ? {skipped: true} : {})}}, index)
        rerankFailedRowsRef.current.add(index)
        markAlgo(index, 'rerank', -2)
        return null
      }
      const response = result.response
      // A newer run may rank with another encoder or input: its scores are
      // its own (ocl_issues#2849).
      if(isSuperseded())
        return null

      // Write rerank_score into the row's ConceptRows. matchRerankResultToKey
      // throws on canonical-identity miss; surface to the alert state so a
      // misconfigured project / server doesn't fail silently.
      const resultsByKey = new Map()
      const matchErrors = []
      forEach(response?.data || [], result => {
        let key
        try {
          key = matchRerankResultToKey(result)
        } catch (matchErr) {
          matchErrors.push(matchErr.message)
          return
        }
        const score = result?.search_meta?.search_normalized_score
        const rawScore = result?.search_meta?.search_rerank_score
        resultsByKey.set(key, { rerank_score: isNumber(score) ? score : (isNumber(rawScore) ? rawScore * 100 : undefined) })
      })
      if(matchErrors.length) {
        const summary = `Rerank: ${matchErrors.length} of ${response?.data?.length || 0} results could not be matched to a candidate. Check project configuration (canonical URLs) and server response.`
        log({action: 'rerank_match_failure', description: summary, extras: {samples: matchErrors.slice(0, 3)}}, index)
        setAlert({message: summary, severity: 'error', duration: 8})
      }
      const prevRow = rowMatchStateRef.current[index]
      if(prevRow) {
        const nextConceptRows = { ...prevRow.concept_rows }
        resultsByKey.forEach((patch, key) => {
          const existing = nextConceptRows[key]
          if(existing) nextConceptRows[key] = { ...existing, ...patch }
        })
        const nextRow = { ...prevRow, concept_rows: nextConceptRows }
        rowMatchStateRef.current = { ...rowMatchStateRef.current, [index]: nextRow }
        setRowMatchState(rowMatchStateRef.current)
      }

      // (Removed legacy allCandidates re-stamp: rerank_score now lives on
      //  rowMatchState[idx].concept_rows[concept_key], which we updated above.)
      // The scores stand either way; a newer run's stages are its own.
      if(!isSuperseded())
        markAlgo(index, 'rerank', 1)
      if(isRunTraffic)
        saveLateRunResult()
      log({action: 'rerank_finished', description: `Reranked with ${encoderModel}`}, index)
      if(isBulk)
        proposeMapping()
      return response
    } catch (e) {
      log({action: 'rerank_failed', description: `Rerank failed with ${encoderModel}`, extras: {error: e?.message || null}}, index)
      rerankFailedRowsRef.current.add(index)
      markAlgo(index, 'rerank', -2)
      return null
    } finally {
      release?.()
      if(inFlightRerankRef.current.get(index) === ownInFlight)
        inFlightRerankRef.current.delete(index)
      settleInFlight()
      // If new ConceptRows arrived while we were in flight, fire again,
      // through the current render's scheduler: this call's closure may hold
      // an older encoder or row input (ocl_issues#2849).
      if(rerankRerunNeededRef.current.has(index)) {
        rerankRerunNeededRef.current.delete(index)
        if(hasUnsentRerankRows(buildRerankRowsForRow(index), sentRows))
          scheduleRerankRef.current(index)
      }
    }
  }

  // scheduleRerank — debounced trigger. Coalesces rapid algo-completion
  // events for a given row into a single rerank call. The "all algos done"
  // implicit batch goes away; instead, any new ConceptRow that is BOTH
  // rerank-eligible (its ConceptDefinition has a usable display_name —
  // see buildRerankRowsForRow's filter) AND unscored drives a rerank.
  // Gating on display_name avoids an infinite loop where rows that get
  // dropped from the rerank payload (pending bridge cascade targets)
  // never receive a score and keep re-triggering this scheduler. Once
  // ensureLoaded fills the name, writeConceptCachePatch re-fires
  // scheduleRerank for affected rows.
  const RERANK_DEBOUNCE_MS = 300
  const scheduleRerank = (rowIndex) => {
    if(!isNumber(rowIndex) || !isMountedRef.current) return
    const stage = rowStageRef.current[rowIndex] || {}
    // ocl_online#105 Phase 5: this debounced path does most of the reranking
    // during a bulk auto-match (candidates stream in asynchronously, so the
    // explicit processRerankWithConcurrency call rarely wins the race). Derive
    // isRunTraffic from the SAME condition that decides bulk-vs-single gating
    // below and pass it to rerank(), so the $rerank call is attributed to the
    // active automatch_run_id (algorithm_id 'reranker') instead of defaulting
    // to mapper-ui-manual. Internally consistent: if we treat this as a
    // bulk-run rerank for gating, we attribute it to the run.
    const isMatching = Boolean(isBulkMatchRunningRef.current && bulkMatchAlgoIdsRef.current.length > 0)
    // A row whose lookups end after matching is still the run's.
    const isRunTraffic = isMatching || Boolean(rerankRunRowsRef.current?.has(rowIndex))
    // An algorithm the server stayed too busy for (-4), or that isn't
    // available to this user (-3), is settled too: the row's other
    // candidates still get ranked (ocl_issues#2849).
    const isSettled = value => value === 1 || value === -2 || value === -3 || value === -4
    if(isMatching) {
      // Bulk auto-match: wait until all selected algos are done (success or failed) for this row.
      const allDone = bulkMatchAlgoIdsRef.current.every(id => isSettled(stage[id]))
      if(!allDone) return
    } else {
      // Single-row: wait until every configured algo has either completed (1) or failed (-2).
      // Checking only === 0 (in-flight) wasn't enough — algos not yet started (-1) or
      // uninitialized (undefined) would let rerank fire before their candidates arrived.
      if(selectedAlgoIds.some(id => !isSettled(stage[id]))) return
    }
    const rowState = rowMatchStateRef.current[rowIndex]
    if(!rowState) return
    // Defer if any concept for this row still has an in-flight $lookup — rerank
    // needs display_name to be available. settle() in ensureLoaded re-fires
    // scheduleRerank once each lookup resolves, so the last settlement unblocks us.
    const hasInFlightLookup = Object.keys(rowState.concept_rows || {}).some(
      key => inFlightLookupsRef.current.has(key)
    )
    if(hasInFlightLookup) return
    const hasEligiblePending = Object.values(rowState.concept_rows || {}).some(cr => {
      if(isNumber(cr.rerank_score)) return false
      const def = conceptCacheRef.current[cr.concept_key]
      return conceptDefHasUsableName(def)
    })
    if(!hasEligiblePending) return
    if(rerankDebounceRef.current[rowIndex])
      clearTimeout(rerankDebounceRef.current[rowIndex])
    // A run's rerank belongs to that run: if a newer run started before the
    // timer fired, drop it (the newer run reranks its own rows) rather than
    // let it pass as the newer run's (ocl_issues#2849).
    const scheduledTicket = autoMatchRunTicketRef.current
    rerankDebounceRef.current[rowIndex] = setTimeout(() => {
      delete rerankDebounceRef.current[rowIndex]
      if(!isMountedRef.current || (isRunTraffic && scheduledTicket !== autoMatchRunTicketRef.current))
        return
      // isBulk=false (don't double the setAutoMatched side-effect the explicit
      // bulk rerank already performs); isRunTraffic carries the run attribution.
      rerank(rowIndex, false, isRunTraffic)
    }, RERANK_DEBOUNCE_MS)
  }
  // Keep the forward-ref consumed by mergeIntoRowMatchState fresh so the
  // current-closure scheduleRerank is what gets called.
  scheduleRerankRef.current = scheduleRerank

  const getCandidatesForRow = (index, _candidates, fullObject=false) => {
    const result = find(_candidates, candidate => candidate.row.__index === index)
    return fullObject ? result : (result?.results || [])
  }

  // Derived view of the legacy allCandidates shape, projected from
  // rowMatchState + conceptCache. Used by readers that haven't yet been
  // refactored to read rowMatchState directly (CSV export, fetch-dedup
  // checks, the "do we have any X candidates loaded?" indicators).
  // The v1 candidates wire format is gone; this derivation is the last
  // remaining v1-shape surface inside the runtime.
  //
  // TODO(post-PR3-C): refactor each reader below to consume rowMatchState
  // + conceptCache directly, then delete this helper.
  const derivedAllCandidates = () => {
    const out = {}
    const cache = conceptCacheRef.current || {}
    const rms = rowMatchStateRef.current || {}
    for(const [idxStr, row] of Object.entries(rms)) {
      const idx = parseInt(idxStr)
      const byAlgo = {}
      for(const c of Object.values(row?.candidates || {})) {
        const def = cache[c.concept_key]
        if(!def) continue
        if(!byAlgo[c.algorithm_id]) byAlgo[c.algorithm_id] = []
        byAlgo[c.algorithm_id].push({
          ...def,
          search_meta: {
            algorithm: c.algorithm_id,
            search_score: c.score,
            search_normalized_score: row?.concept_rows?.[c.concept_key]?.rerank_score,
            search_highlight: c.highlights,
          }
        })
      }
      for(const [algoId, results] of Object.entries(byAlgo)) {
        if(!out[algoId]) out[algoId] = []
        out[algoId].push({ row: { __index: idx }, results })
      }
    }
    return out
  }

  const getAllCandidatesForRow = index => flatten(map(derivedAllCandidates(), candidates => getCandidatesForRow(index, candidates)))

  // Build the ConceptDetailsPanel payload using current-row context: looks
  // up the concept in this row's quality views to enrich with multi-algo
  // contributingAlgorithms + bridgeContributors, surfaces the cross-row
  // chip when a Search-tab click matches the current row's candidates, and
  // wires in AI recommendation flags when the caller provides them.
  // Source-row identity ("ID: name") for the cross-tab "Also a candidate for X"
  // chip — derived the same way MappingDecisionResult shows the row's Source Code
  // (getLeftTitle), so the chip names the row with the identity the user already
  // sees. Looked up by __index (the grid's stable row id) with a positional
  // fallback; returns undefined when there's no active row.
  const getCurrentRowSourceCode = () => {
    if(!isNumber(rowIndex) || !data) return undefined
    const sourceRow = find(data, {__index: rowIndex}) || data[rowIndex]
    if(!sourceRow) return undefined
    const valueFor = field => {
      const col = find(columns, c => c?.label?.toLowerCase() === field.toLowerCase())
      let val
      if(col?.dataKey) val = sourceRow[col.dataKey]
      if(!val) val = get(sourceRow, field) || get(sourceRow, field.toLowerCase())
      return val
    }
    const id = valueFor('ID')
    const name = valueFor('name') || valueFor('synonyms')
    if(id && name) return `${id}: ${name}`
    return id || name || undefined
  }

  // Non-candidate entry points (Search tab, mapped-target summary) don't know
  // the active AI recommendation ids, but the panel should still show the same
  // AI chip state as the current row. Fall back to the latest analysis
  // available for this row when callers don't supply explicit ids.
  const getCurrentRowAIIds = () => {
    const { primaryCandidateId, alternateCandidateIds } = getAIAnalysisCandidateIDs(
      analysis?.[rowIndex],
      conceptCacheRef.current
    )
    return {
      recommendedId: primaryCandidateId ?? undefined,
      alternateIds: alternateCandidateIds
    }
  }

  const openConceptPanel = (concept, options = {}) => {
    if(!concept) {
      setShowItem(false)
      return
    }
    const { recommendedId, alternateIds } = getCurrentRowAIIds()
    const payload = buildPanelPayload({
      concept,
      rowMatchState: isNumber(rowIndex) ? rowMatchStateRef.current[rowIndex] : null,
      conceptCache: conceptCacheRef.current,
      currentRowCode: options.currentRowCode || getCurrentRowSourceCode(),
      AIRecommendedCandidateId: options.AIRecommendedCandidateId || recommendedId,
      AIAlternateCandidateIds: options.AIAlternateCandidateIds || alternateIds,
      initialTab: options.initialTab,
      fromCrossTab: options.fromCrossTab,
    })
    setShowItem(payload || false)
  }

  const fromScispacyResultsToConcepts = results => {
    let formatted = []
    forEach(results, (result) => {
      // Don't synthesize search_normalized_score from composite_score * 100.
      // The normalizer reads search_normalized_score straight into
      // ConceptRow.rerank_score (normalizers.js:178), so the synthesized
      // value masqueraded as a real rerank score — unified chips for
      // scispacy candidates were just (raw * 100) until the debounced
      // $rerank/ pass would have overwritten them (and didn't, since the
      // field was already populated). Leave normalized_score off; the
      // rerank pipeline fills rerank_score on these rows just like the
      // other algos.
      if(result?.LOINC_NUM)
        formatted.push({id: result.LOINC_NUM, display_name: result.LONG_COMMON_NAME, search_meta: {search_score: result.composite_score, algorithm: 'ocl-scispacy-loinc'}, extras: result, source: 'LOINC'})
    })
    return formatted
  }

  // onFailure: a row matched by hand goes on to its next algorithm after the
  // bridge fails or stays throttled (ocl_issues#2849).
  const fetchBridgeCandidates = (_row, offset=0, _retired, scrollToBottom, _filters, forceReload=false, isBulk=false, callback, onFailure) => {
    let __row = isEmpty(_row) ? row : _row
    const bridgeAlgoId = bridgeAlgo?.id || 'ocl-ciel-bridge'
    const rowEntry = rowMatchStateRef.current?.[__row.__index]
    const existingCandidates = rowEntry
      ? Object.values(rowEntry.candidates || {})
          .filter(c => c.algorithm_id === bridgeAlgoId)
          .map(c => conceptCacheRef.current?.[c.concept_key])
          .filter(Boolean)
      : []
    if(!isBulk && !forceReload && offset === 0 && !_retired && existingCandidates.length > 0) {
      setTimeout(() => highlightTexts(existingCandidates, null, false), 100)
      return Promise.resolve()
    }
    if(!bridgeEnabled)
      return Promise.resolve()
    setIsLoadingInDecisionView(true)
    const payload = getPayloadForMatching([__row], repo)
    let __offset = offset || 0
    const failBridgeRow = message => {
      clearRefreshRowStageSnapshot(__row.__index)
      markAlgo(__row.__index, bridgeAlgoId, -2)
      log({action: 'algo_failed', extras: {...getAlgoLogExtras(bridgeAlgo), error: message}}, __row.__index)
      setAlert({message, severity: 'error'})
      setIsLoadingInDecisionView(false)
    }
    return new Promise(resolve => {
      // The component calls its service's post() synchronously from here; the
      // context tells that post() the row, and whether a Stop ends its waits
      // (ocl_issues#2849).
      const context = {rowIndex: __row.__index, isBulk, isCancelled: isBulk ? getRunStopCheck() : () => false, posted: false}
      // A run's call that ends after a newer run started leaves its stages alone.
      const runTicket = autoMatchRunTicketRef.current
      const isSuperseded = () => isBulk && runTicket !== autoMatchRunTicketRef.current
      bridgeCallContextRef.current = context
      try {
        bridgeRef.current?.fetchBridgeCandidates(
          payload,
          __offset,
          isBoolean(_retired) ? _retired : retired,
          (candidates) => {
            if(callback) {
              const newCandidates = candidates?.map(candidate => ({
                ...candidate,
                results: candidate?.results?.map(result => ({
                  ...result,
                  search_meta: {
                    ...result?.search_meta,
                    algorithm: bridgeAlgoId
                  }
                }))
              }));
              callback(newCandidates, payload)
            }
            resolve()
          },
          (response, errorMsg) => {
            if(isSuperseded()) {
              resolve()
              return
            }
            if(response?.cancelled) {
              markAlgo(__row.__index, bridgeAlgoId, -1)
              setIsLoadingInDecisionView(false)
              resolve()
              return
            }
            // The server stayed too busy: not run, not failed.
            if(response?.throttled) {
              clearRefreshRowStageSnapshot(__row.__index)
              markAlgo(__row.__index, bridgeAlgoId, -4, response)
              log({action: 'algo_throttled', description: getThrottledRowDescription(response), extras: {...getAlgoLogExtras(bridgeAlgo), ...getThrottleExtras(response)}}, __row.__index)
              if(isBulk)
                noteThrottledRunRow(bridgeAlgoId, __row.__index, response)
              setAlert(prev => (prev?.severity === 'error' ? prev : {message: response.detail, severity: 'warning'}))
              setIsLoadingInDecisionView(false)
              onFailure?.()
              resolve()
              return
            }
            if(handlePreviewLimitError(response, __row.__index, bridgeAlgoId)) {
              resolve()
              return
            }
            clearRefreshRowStageSnapshot(__row.__index)
            refreshMapperQuotaCache()
            markAlgo(__row.__index, bridgeAlgoId, -2)
            log({action: 'algo_failed', extras: getAlgoLogExtras(bridgeAlgo)}, __row.__index)
            setAlert({message: response?.detail || errorMsg, severity: 'error'})
            setIsLoadingInDecisionView(false)
            onFailure?.()
            resolve()
          },
          // ocl_online#105 Phase 5: attribution headers for the bridge $match,
          // applied by the premium component (react-bridge-match). Per-row here
          // (single-row payload) → scalar row_index. isBulk distinguishes a run
          // call from a manual per-row bridge fetch.
          attrHeaders({rowIndex: __row.__index, algorithmId: bridgeAlgoId, isRunTraffic: isBulk, capacityAware: true})
        )
      } catch (err) {
        failBridgeRow(err?.message || t('unknown_error'))
        onFailure?.()
        resolve()
        return
      } finally {
        bridgeCallContextRef.current = null
      }
      // The component sent nothing (bridging isn't available to this user or
      // project), so no callback will come: mark it n/a and settle, rather
      // than leave the row "Running" and its rerank waiting for good.
      if(!context.posted) {
        markAlgo(__row.__index, bridgeAlgoId, -3)
        log({action: 'algo_skipped', extras: {...getAlgoLogExtras(bridgeAlgo), reason: 'bridge_unavailable'}}, __row.__index)
        setIsLoadingInDecisionView(false)
        onFailure?.()
        resolve()
      }
    })
  }

  const findConceptByIdOrURLFromCache = (id) => {
    let key = getKeyFromCache(id)
    let _cached = key ? conceptCache[key] : false
    if(!_cached?.id && keys(_cached).length) {
      delete conceptCache[key]
      return false
    }
    return _cached
  }

  const getKeyFromCache = id => {
    if(!id)
      return false
    return find(keys(conceptCache), url => url === id || url.endsWith(`/concepts/${id}/`) || url.endsWith(`/concepts/${encodeURIComponent(id)}/`)) || false
  }

  // Until the target version loads there's no URL to look up against
  const hasLookupURL = () => Boolean(lookupConfig?.url || repoVersion?.version_url)

  const getLookupService = () => {
    let service = APIService.new()
    if(lookupConfig?.url) {
      if(isAbsoluteURL(lookupConfig.url))
        service.URL = lookupConfig.url
      else
        service.overrideURL(lookupConfig.url)
    } else {
      service.overrideURL(repoVersion.version_url)
    }
    return service.appendToUrl('concepts/')
  }

  // The token a lookup request to this URL gets (see lookupTokenFor).
  const getLookupToken = url => lookupTokenFor(lookupConfig, url, getAPIURL(), currentUserToken())

  const requestLookup = query => {
    // Lookups still go out without the saved token, so say once why they may fail.
    if(!lookupTokenWarnedRef.current && needsSessionLookupToken(lookupConfig, getAPIURL())) {
      lookupTokenWarnedRef.current = true
      setAlert({message: t('map_project.lookup_token_needed'), severity: 'warning'})
    }
    const service = getLookupService()
    return service.request('GET', undefined, getLookupToken(service.URL), {query, handlesThrottle: true, timeout: LIGHT_REQUEST_TIMEOUT_MS})
  }

  // ensureLoaded — state-driven $lookup over $resolveReference
  // (plans/unified-mapper-model.md "$lookup — built on $resolveReference").
  // Idempotent over concept_keys: skips concepts already 'full' in the
  // conceptCache and dedupes concurrent calls via inFlightLookupsRef.
  // Branch 1: concepts with a known ocl_url -> direct GET on that URL.
  // Branch 2: concepts without an ocl_url -> batched POST /$resolveReference/
  //   (?namespace=) followed by per-resolved concept fetch from the repo
  //   the registry pointed at. Writes back into conceptCache keyed by
  //   concept_key with lookup_status='full'|'failed' and a lookup_source.
  // Apply a {[key]: mergedDef} update to both conceptCacheRef (synchronous
  // — so same-tick consumers read fresh data) and conceptCache state (so
  // React rerenders). Used by ensureLoaded.
  const writeConceptCachePatch = React.useCallback((key, def) => {
    if(!key || !def) return
    const prev = conceptCacheRef.current[key]
    const next = { ...conceptCacheRef.current, [key]: def }
    conceptCacheRef.current = next
    setConceptCache(next)
    // If this patch transitioned the concept's lookup_status to 'full' (or
    // any state where display_name is now usable when previously it wasn't),
    // re-fire scheduleRerank for every row that references this key. Those
    // rows became rerank-eligible at this moment and need a score.
    if(!conceptDefHasUsableName(prev) && conceptDefHasUsableName(def) && scheduleRerankRef.current) {
      Object.entries(rowMatchStateRef.current).forEach(([idx, rowState]) => {
        if(rowState?.concept_rows?.[key]) scheduleRerankRef.current(Number(idx))
      })
    }
  }, [])
  const writeLookupFailure = React.useCallback((key) => {
    const existing = conceptCacheRef.current[key]
    if(!existing) return
    writeConceptCachePatch(key, { ...existing, lookup_status: 'failed' })
  }, [writeConceptCachePatch])

  // Drop a missing concept's bridge_child candidates from every row, unless
  // the lookup was for an earlier target version.
  const dropMissingConcept = React.useCallback((key, generation) => {
    const session = lookupSessionRef.current
    if(!session.markMissing(generation, key)) return
    const prevAll = rowMatchStateRef.current
    let changed = false
    const nextAll = {}
    Object.entries(prevAll).forEach(([idx, rowState]) => {
      nextAll[idx] = session.dropMissing(idx, rowState)
      if(nextAll[idx] !== rowState) changed = true
    })
    if(changed) {
      rowMatchStateRef.current = nextAll
      setRowMatchState(nextAll)
    }
  }, [])

  const ensureLoaded = React.useCallback(async (conceptKeys, logRowIndex, isRunTraffic = false) => {
    if(!Array.isArray(conceptKeys) || conceptKeys.length === 0) return
    const ctx = buildProjectContext()
    const resolveNamespace = ctx?.namespace
    const cache = conceptCacheRef.current
    // Honor the user-configured lookup token when present (LookupConfig in
    // the project settings drawer). Falls back to the session's user token
    // for projects that don't override. Without this gate, the legacy
    // Search-tab fetches respected the user's token but the new unified
    // ensureLoaded path silently used the session token instead — leaving
    // the LookupConfig widget half-decorative. Without one, the session's user
    // token goes only to the OCL API (getLookupToken), never to another host.
    const currentToken = currentUserToken()
    // Results from before a target version change are ignored.
    const session = lookupSessionRef.current
    const generation = session.generation
    const inFlight = inFlightLookupsRef.current
    const isCurrent = () => session.isCurrent(generation)

    const directFetches = []
    const toResolve = []
    const settlers = new Map()
    const pending = []

    conceptKeys.forEach(key => {
      if(!key) return
      const def = cache[key]
      if(def?.lookup_status === 'full') return
      if(inFlight.has(key)) {
        pending.push(inFlight.get(key))
        return
      }
      const promise = new Promise(resolve => settlers.set(key, resolve))
      inFlight.set(key, promise)
      pending.push(promise)

      if(def?.ocl_url) {
        // The target repo may be a definition-only canonical repo whose content
        // is served from a configured custom lookup source (e.g. the public WHO
        // ICD-11 repo, kept content-empty under WHO's license). Concepts that
        // resolve to the target repo — notably ocl-bridge cascade targets, whose
        // ocl_url points INTO the (empty) target repo — 404 on a direct GET.
        // Divert those to the lookup source by code. Branch 2 ($resolveReference,
        // below) already honors lookupConfig.url; this brings the direct-fetch
        // branch in line. See ocl_issues#2558.
        const tr = ctx?.target_repo
        const divertedUrl = (lookupConfig?.url && tr && conceptBelongsToTargetRepo(def, tr.canonical_url, tr.relative_url))
          ? buildLookupConceptUrl(lookupConfig.url, def.reference?.code)
          : null
        directFetches.push({key, oclUrl: divertedUrl || def.ocl_url})
      } else {
        try {
          const reference = parseConceptKey(key)
          toResolve.push({key, reference})
        } catch (_) {
          inFlight.delete(key)
          settlers.get(key)()
        }
      }
    })

    const settle = (key) => {
      inFlight.delete(key)
      const fn = settlers.get(key)
      if(fn) fn()
    }

    const fetchConceptByOclUrl = async (key, oclUrl, source, logRowIndex) => {
      // URL-level dedup: reuse a fetch of the same OCL URL by another concept_key.
      const dataPromise = session.fetchOnce(oclUrl, () => {
        const attemptFetch = async () => {
          let service = APIService.new()
          if(isAbsoluteURL(oclUrl)) {
            service.URL = oclUrl
          } else {
            service = service.overrideURL(oclUrl)
          }
          // A busy server's 429 is waited out, and a gateway error retried
          // (ocl_issues#2849); a 404 is retried below.
          const result = await requestWithCapacityRetry(
            () => service.request('GET', undefined, getLookupToken(service.URL), {query: {includeMappings: true, mappingBrief: true, mapTypes: 'SAME-AS,SAME AS,SAME_AS', verbose: true}, headers: attrHeaders({rowIndex: logRowIndex, isRunTraffic}), handlesThrottle: true, timeout: LIGHT_REQUEST_TIMEOUT_MS}),
            {maxWaitMs: INTERACTIVE_WAIT_CAP_MS, onCapacity: noteCapacity}
          )
          if(!result.ok)
            throw result.error || new Error(result.reason)
          const data = result.response?.data
          return data?.id ? data : null
        }
        // Retry on 404: the lookup repo may still be lazily building the concept.
        // Attempts happen at t=0s, t=3s, t=7s.
        const code = parseConceptKey(key).code
        return retryWithBackoff(attemptFetch, {
          maxRetries: 2,
          baseDelayMs: 3000,
          backoffFactor: 4/3,
          jitterFactor: 0,
          isRetryable: err => err?.response?.status === 404,
          onAttemptFailed: (err, attempt) => {
            if(err?.response?.status === 404)
              log({action: 'lookup', description: t('map_project.lookup_concept_404', {code, attempt: attempt + 1}), extras: {url: oclUrl, error: t('map_project.lookup_concept_404', {code, attempt: attempt + 1})}}, logRowIndex)
          },
        })
      })

      try {
        const data = await dataPromise
        if(!isCurrent())
          return
        if(data?.id) {
          const existing = conceptCacheRef.current[key] || {}
          writeConceptCachePatch(key, {
            ...existing,
            ...data,
            ocl_url: oclUrl,
            lookup_status: 'full',
            lookup_source_type: '$lookup',
            lookup_source: source || oclUrl
          })
        } else {
          writeLookupFailure(key)
          if(data === LOOKUP_NOT_FOUND)
            dropMissingConcept(key, generation)
        }
      } catch (_) {
        if(isCurrent())
          writeLookupFailure(key)
      } finally {
        settle(key)
      }
    }

    const directPromise = Promise.all(directFetches.map(({key, oclUrl}) => fetchConceptByOclUrl(key, oclUrl, undefined, logRowIndex)))

    let resolvePromise = Promise.resolve()
    if(toResolve.length) {
      const body = toResolve.map(({reference}) => reference.version
        ? {url: reference.url, version: reference.version}
        : {url: reference.url})
      // A busy server's 429 is waited out (ocl_issues#2849); any other error,
      // or a server still busy at the cap, lands in the catch below, which
      // marks these lookups failed and settles them. APIService.post answers
      // a 429 with a promise that never settles, which left every wait on
      // these lookups hanging (ocl_online#283).
      resolvePromise = requestWithCapacityRetry(
        () => APIService.new().overrideURL('/$resolveReference/').request('POST', body, currentToken, {
          headers: attrHeaders({rowIndex: logRowIndex, isRunTraffic}),
          query: resolveNamespace ? {namespace: resolveNamespace} : {},
          handlesThrottle: true,
          timeout: LIGHT_REQUEST_TIMEOUT_MS,
        }),
        {maxWaitMs: INTERACTIVE_WAIT_CAP_MS, onCapacity: noteCapacity}
      )
        .then(result => {
          if(!result.ok)
            throw result.error || new Error(result.reason)
          return result.response
        })
        .then(async response => {
          const items = Array.isArray(response?.data) ? response.data : []
          await Promise.all(toResolve.map(async ({key, reference}, i) => {
            const item = items[i]
            const repoUrl = lookupConfig?.url || (item?.resolved === true ? item?.result?.url : null)
            if(!repoUrl) {
              if(isCurrent())
                writeLookupFailure(key)
              settle(key)
              return
            }
            const base = repoUrl.endsWith('/') ? repoUrl : `${repoUrl}/`
            const conceptUrl = `${base}concepts/${encodeURIComponent(encodeURIComponent(reference.code))}/`
            await fetchConceptByOclUrl(key, conceptUrl, `$resolveReference -> ${base}`, logRowIndex)
          }))
        })
        .catch(() => {
          toResolve.forEach(({key}) => {
            if(isCurrent())
              writeLookupFailure(key)
            settle(key)
          })
        })
    }

    await Promise.all([directPromise, resolvePromise, ...pending])
  }, [buildProjectContext, writeConceptCachePatch, writeLookupFailure, dropMissingConcept, lookupConfig?.url, lookupConfig?.token])

  // Wire the forward-ref consumed by mergeIntoRowMatchState. useEffect
  // so the ref always points at the latest closure (ensureLoaded captures
  // buildProjectContext which can change). Effect is cheap — just a ref
  // pointer update.
  React.useEffect(() => {
    ensureLoadedRef.current = ensureLoaded
  }, [ensureLoaded])

  // On a target version change, redo interrupted lookups and bring back the
  // bridge candidates dropped under the old version.
  React.useEffect(() => {
    const interrupted = new Set(inFlightLookupsRef.current.keys())
    inFlightLookupsRef.current = new Map()
    const { rowMatchState: nextState, restored } = lookupSessionRef.current.reset(rowMatchStateRef.current)
    if(nextState !== rowMatchStateRef.current) {
      rowMatchStateRef.current = nextState
      setRowMatchState(nextState)
    }
    Object.entries(nextState || {}).forEach(([idx, rowState]) => {
      const keysToLoad = uniq([
        ...(restored[idx] || []),
        ...Object.keys(rowState?.concept_rows || {}).filter(key => interrupted.has(key))
      ])
      if(keysToLoad.length && ensureLoadedRef.current)
        ensureLoadedRef.current(keysToLoad, Number(idx)).then(() => {
          if(scheduleRerankRef.current) scheduleRerankRef.current(Number(idx))
        })
    })
  }, [selectedTargetRepoVersion, lookupConfig?.url])

  // Lazily enrich a row's saved candidates when it is opened. The persisted
  // v2 candidates payload intentionally carries sparse ConceptDefinitions
  // ('partial'/'pending' — no descriptions, and for migrated projects no
  // rerank_score); these are designed to be $lookup-resolved on demand. The
  // refresh / auto-match path triggers that via mergeIntoRowMatchState ->
  // ensureLoaded -> scheduleRerank, but the project LOAD path
  // (fetchAndSetProject) deserializes straight into the cache without
  // enriching. So a saved/migrated row shows blank candidate definitions and
  // leaves them in the "Unranked" bucket until the user manually hits Refresh
  // (OpenConceptLab/ocl_issues#2557). Mirror the merge path here: resolve the
  // row's sparse defs, then rerank so scores land too. The explicit
  // scheduleRerank is required because writeConceptCachePatch only auto-fires
  // a rerank on a not-usable -> usable display_name transition — 'partial'
  // defs already have a usable name, so resolving them alone never re-scores.
  // ensureLoaded is idempotent + in-flight-deduped and we only fire for rows
  // that still have sparse defs, so fully-loaded rows are a no-op.
  React.useEffect(() => {
    if(!isNumber(rowIndex)) return
    const conceptRows = rowMatchStateRef.current?.[rowIndex]?.concept_rows
    if(!conceptRows) return
    const cache = conceptCacheRef.current || {}
    const keysToLoad = Object.keys(conceptRows).filter(k => cache[k]?.lookup_status !== 'full')
    if(keysToLoad.length && ensureLoadedRef.current) {
      ensureLoadedRef.current(keysToLoad, rowIndex).then(() => {
        if(scheduleRerankRef.current) scheduleRerankRef.current(rowIndex)
      })
    }
  }, [rowIndex])

  const onFetchMoreCandidates = () => {
    const algoDef = getFirstAlgoDef()
    const rowEntry = rowMatchStateRef.current?.[rowIndex]
    const currentResults = rowEntry
      ? Object.values(rowEntry.candidates || {}).filter(c => c.algorithm_id === algoDef?.id).length
      : 0
    fetchAllCandidatesForRow(algoDef?.id, null, currentResults, undefined, true)
  }

  const search = (event, page, pageSize, includeRetired, appliedFilters) => {
    if(!searchStr || !hasLookupURL())
      return
    GAService.recordActionEvent('MapProject Search', 'search_concepts', undefined, {
      term: searchStr,
      page: page || 1,
      page_size: pageSize || 25,
      include_retired: includeRetired === undefined ? retired : includeRetired,
      has_filters: !isEmpty(appliedFilters || appliedFacets[rowIndex])
    })
    setIsLoadingInDecisionView(true)
    const query = {
      includeSearchMeta: true,
      includeMappings: true,
      mappingBrief: true,
      mapTypes: 'SAME-AS,SAME AS,SAME_AS',
      verbose: true,
      limit: pageSize || 25,
      q: searchStr,
      page: page || 1,
      includeRetired: includeRetired === undefined ? retired : includeRetired,
      ...getFacetQueryParam(appliedFilters || appliedFacets[rowIndex]),
    }
    // service.get never settled on a 429 and resolved an error as its body,
    // which then threw here. A 429 is waited out; an error says so
    // (ocl_issues#2849).
    requestWithCapacityRetry(
      () => requestLookup(query),
      {maxWaitMs: INTERACTIVE_WAIT_CAP_MS, onCapacity: noteCapacity, ...trackCapacityWait([])}
    ).then(result => {
      if(!result.ok) {
        setIsLoadingInDecisionView(false)
        if(result.reason === 'throttled')
          setAlert({message: t('map_project.search_throttled'), severity: 'warning'})
        else
          setAlert({message: t('map_project.search_failed', {error: result.error?.response?.data?.detail || result.error?.message || t('unknown_error')}), severity: 'error'})
        return
      }
      const response = result.response
      let items = response.data || []
      setSearchedConcepts({...searchedConcepts, [row.__index]: items})
      setSearchResponse(response)
      setIsLoadingInDecisionView(false)
      const el = document.getElementById('search-results')
      if(el)
        el.scrollTo({ top: 0, behavior: 'smooth' });

      if(!page || page === 1)
        getFacets()
      if(items.length > 0)
        setTimeout(() => highlightTexts(items, null, false), 100)
    });
  }

  const getFacets = (firstLoad, rowIndex) => {
    const targetRowIndex = isNumber(rowIndex) ? rowIndex : row?.__index
    if(!isNumber(targetRowIndex) || !hasLookupURL())
      return Promise.resolve()

    const query = {
      q: firstLoad ? '' : searchStr,
      includeRetired: retired,
      facetsOnly: true
    }
    const requestKey = JSON.stringify({
      repoVersion: repoVersion?.version_url || '',
      lookupURL: lookupConfig?.url || '',
      query
    })

    latestFacetRequestRef.current[targetRowIndex] = requestKey

    if(fetchedFacets[requestKey]) {
      setRowFacetKeys(prev => ({...prev, [targetRowIndex]: requestKey}))
      return Promise.resolve(fetchedFacets[requestKey])
    }

    if(facetsRequestsRef.current[requestKey]) {
      return facetsRequestsRef.current[requestKey].then(response => {
        if(latestFacetRequestRef.current[targetRowIndex] === requestKey)
          setRowFacetKeys(prev => ({...prev, [targetRowIndex]: requestKey}))
        return response
      })
    }

    // A failed facets call isn't cached, so the next look tries again
    // (ocl_issues#2849).
    const request = requestWithCapacityRetry(
      () => requestLookup(query),
      {maxWaitMs: INTERACTIVE_WAIT_CAP_MS, onCapacity: noteCapacity, ...trackCapacityWait([])}
    ).then(result => {
      if(!result.ok)
        return undefined
      const response = result.response
      const fields = response?.data?.facets?.fields || {}
      setFetchedFacets(prev => ({...prev, [requestKey]: fields}))
      if(latestFacetRequestRef.current[targetRowIndex] === requestKey)
        setRowFacetKeys(prev => ({...prev, [targetRowIndex]: requestKey}))
      return response
    }).finally(() => {
      delete facetsRequestsRef.current[requestKey]
    })

    facetsRequestsRef.current[requestKey] = request
    return request
  }

  const getFacetsForRow = index => fetchedFacets[rowFacetKeys[index]] || {}

  const getFacetQueryParam = filters => {
    const queryParam = {}
    forEach(
      filters, (value, field) => {
        queryParam[field] = keys(pickBy(value, Boolean)).join(',')
      }
    )

    if(queryParam?.retired === 'true,false' || queryParam?.retired === 'false,true')
      queryParam['includeRetired'] = true

    return queryParam
  }

  const getAppliedFacetFromQueryParam = filters => {
    const applied = {}
    forEach(filters, (value, field) => {
      applied[field] = {}
      if(isBoolean(value)) {
        applied[field][value.toString()] = true
      } else
        forEach(value.split(','), val => applied[field][val] = true)
    })
    return applied
  }
  const equalSplitView = Boolean(rowIndex !== undefined) || (configure && file?.name)
  const isSplitView = equalSplitView || (project?.id && showProjectLogs)
  const rows = getRows()
  const visibleRowIds = rows.map(_row => _row.__index)
  const visibleRowIdKey = visibleRowIds.join(',')
  const selectedRowsCount = getSelectedRowIndexes(rows).length
  React.useEffect(() => {
    setSelectedRowIds(prev => {
      const visibleRowIdSet = new Set(visibleRowIds.map(id => id?.toString()))
      const next = prev.filter(id => visibleRowIdSet.has(id?.toString()) && isRowPreviewEligible(id))
      return next.length === prev.length ? prev : next
    })
  }, [visibleRowIdKey, isRowPreviewEligible])
  React.useEffect(() => {
    // the owner changed to one whose projects don't take the open row
    if(row && !isRowPreviewEligible(row))
      onCloseDecisions()
  }, [isRowPreviewEligible, rowIndex])
  const onDataGridCellClick = (params, event) => {
    if(params.field === '__check__')
      return
    if(!isRowPreviewEligible(params?.id))
      return
    doubleClickCallback(params, event)
  }

  const getConcept = (concept, returnSelf=true) => {
    const cached = withCachedConcept(concept, (concept?.url || concept?.id) ? findConceptByIdOrURLFromCache(concept?.url || concept?.id) : false)
    return returnSelf ? (cached || concept) : cached
  }

  // A read-only project's proposal isn't changed (OpenConceptLab/ocl_online#424).
  const onProposedUpdate = proposedState => {
    if(!readOnlyRef.current)
      editProposed({rowIndex, state: proposedState, setProposed, scheduleAutoSave})
  }

  const doubleClickCallback = useDoubleClick(onCSVRowSelect, () => {});

  const isConfigureInSplitView = configure && file?.name
  // until a file is uploaded the form sits in the header panel instead of the side panel
  const isConfigFormInline = configure && !file?.name
  // A read-only project locks every control that writes it, with its notice's
  // reason (OpenConceptLab/ocl_online#424), and so does one opened before the
  // notices route has had its say on it (ocl_online#992). Viewing, filters,
  // export and delete stay open.
  const editLock = isReadOnly ?
    (projectNotice?.notice?.tooltip || t('limit_notice.read_only')) :
    (isCheckingAccess ? t('limit_notice.checking_access') : null)

  const columnsForTable = getColumnsForTable()
  // A copy: the code below changes it, and mapSelected holds the mapped target.
  let targetConcept = mapSelected[rowIndex] ? {...getConcept(mapSelected[rowIndex], true)} : false
  const targetRowViews = rowMatchStateRef.current?.[rowIndex]
    ? buildQualityRowViews(rowMatchStateRef.current[rowIndex], conceptCacheRef.current)
    : []
  const selectedTargetRowView = targetConcept ? findTargetRowView(targetRowViews, targetConcept) : false
  if(selectedTargetRowView && targetConcept) {
    const mergedConcept = conceptForMapping(selectedTargetRowView)
    targetConcept = {
      ...targetConcept,
      ...mergedConcept,
      repo: targetConcept.repo,
      url: targetConcept.url || mergedConcept.url
    }
  }
  const targetConceptFromCandidate = (!isEmpty(rowMatchStateRef.current) && isNumber(rowIndex) && targetConcept?.url) ? find(getAllCandidatesForRow(rowIndex), {url: targetConcept.url}) : false
  if(targetConceptFromCandidate)
    targetConcept.search_meta = {
      ...(targetConceptFromCandidate.search_meta || {}),
      contributing_algorithms: targetConcept?.search_meta?.contributing_algorithms || targetConcept?.contributingAlgorithms,
      contributing_algorithm_ids: targetConcept?.search_meta?.contributing_algorithm_ids || targetConcept?.contributingAlgorithmIds
    }
  else if(!targetConcept?.search_meta?.search_normalized_score) {
    let meta = find(searchedConcepts[rowIndex], {url: targetConcept?.url})?.search_meta
    if(meta?.search_normalized_score)
      targetConcept.search_meta = meta
  }
  if(targetConcept)
    targetConcept = withOwnNames(targetConcept, mapSelected[rowIndex])

  const labelDisplayedRows = ({ from, to, count }) => {
    return `${from.toLocaleString()}–${to.toLocaleString()} of ${count?.toLocaleString()}`;
  };

  const getCandidateBucket = score => {
    if(score >= candidatesScore.recommended)
      return 'recommended'
    if(score >= candidatesScore.available)
      return 'available'
    return 'low_ranked'
  }

  const getPromptTemplateVersionFromURL = React.useCallback((url) => {
    if(!url)
      return ''
    const match = url.match(/\/prompts\/[^/]+\/([^/]+)\//)
    const version = match?.[1] || ''
    return version && version !== 'invoke' && version !== '$invoke' ? version : ''
  }, [])

  // Staff's pick wins; for everyone else the project's configured template does,
  // even while an earlier-fetched template is still in state.
  const getProjectPromptTemplateKey = React.useCallback((template = promptTemplate) => getPromptTemplateKey({
    canSelect: canSelectAIModel, selectedKey: template?.key, configuredKey: projectPromptTemplateKey, fallbackKey: template?.key
  }), [canSelectAIModel, projectPromptTemplateKey, promptTemplate])

  const getDefaultAIModelId = React.useCallback((template, models = AIModels) => (
    find(models, {id: template?.default_model})?.id || find(models, {is_default: true})?.id || ''
  ), [AIModels])

  const getResolvedPromptTemplateURI = React.useCallback((template, key) => {
    const uri = template?.prompt_template_uri || template?.uri || template?.url
    if(uri)
      return uri.endsWith('/') ? uri : `${uri}/`
    if(template?.version)
      return `/prompts/${key}/${template.version}/`
    return key ? `/prompts/${key}/` : ''
  }, [])

  const getPromptTemplateInvokeURL = React.useCallback((template, key) => {
    const resolvedURI = getResolvedPromptTemplateURI(template, key)
    if(!resolvedURI)
      return ''
    const invokeURI = `${resolvedURI}$invoke/`
    return /^https?:\/\//.test(invokeURI) ? invokeURI : new URL(invokeURI, AI_ASSISTANT_API_URL).toString()
  }, [AI_ASSISTANT_API_URL, getResolvedPromptTemplateURI])

  const getConfiguredPromptTemplateKey = React.useCallback(() => (
    projectPromptTemplateKey || PROMPTS_KEY_DEFAULT
  ), [projectPromptTemplateKey])

  const fetchAIModels = () => {
    if(!AIModels.length) {
      if(!AI_ASSISTANT_API_URL) {
        return
      }
      const service = APIService.new()
      service.URL = AI_ASSISTANT_API_URL
      service.appendToUrl('/match/models/').get().then(response => {
        // The AI Assistant service being unreachable resolves to a plain error
        // string (APIService swallows network errors into error.message, not an
        // object), so response.data is undefined here — guard for an actual
        // array rather than just `response?.detail`, or AIModels becomes
        // undefined and every `.length`/`.map()` on it downstream crashes.
        if(!Array.isArray(response?.data)) {
          return
        }
        setAIModels(response.data)
      })
    }
  }

  const getPromptTemplateRef = React.useCallback((template = promptTemplate) => {
    const key = getPromptTemplateKey({
      canSelect: canSelectAIModel, selectedKey: template?.key, configuredKey: projectPromptTemplateKey, fallbackKey: template?.key || PROMPTS_KEY_DEFAULT
    })
    if(!key)
      return undefined

    // Describe the template object only when it is the one that runs.
    const runTemplate = template?.key === key ? template : undefined
    const uri = runTemplate?.uri || runTemplate?.prompt_template_uri || runTemplate?.url || `/prompts/${key}/`

    return {
      key,
      version: runTemplate?.version || getPromptTemplateVersionFromURL(uri) || null,
      uri: uri || null
    }
  }, [canSelectAIModel, getPromptTemplateVersionFromURL, projectPromptTemplateKey, promptTemplate])

  const getSelectedAIModel = React.useCallback((modelId = AIModel) => (
    find(AIModels, {id: modelId})
  ), [AIModel, AIModels])

  // The model to request on $invoke/: the staff user's choice. Nobody else can
  // override the template's default model, so their calls name no model.
  const getRequestedAIModel = React.useCallback(() => (
    canSelectAIModel ? getSelectedAIModel() : undefined
  ), [canSelectAIModel, getSelectedAIModel])

  const onPromptTemplateChange = React.useCallback((template) => {
    setPromptTemplate(template || null)
    const nextModelId = getDefaultAIModelId(template, AIModels)
    if(nextModelId)
      setAIModel(nextModelId)
  }, [AIModels, getDefaultAIModelId])

  const fetchPromptTemplates = React.useCallback((models = AIModels) => {
    if(!AI_ASSISTANT_API_URL || !canSelectAIModel)
      return

    const service = APIService.new()
    service.URL = AI_ASSISTANT_API_URL
    service.appendToUrl('/prompts/').get(null, null, {action_type: PROMPTS_ACTION_TYPE_DEFAULT}).then(response => {
      if(response?.detail) {
        setAIModel(find(models, {is_default: true})?.id || '')
        return
      }
      setPromptTemplates(response.data || [])
    })
  }, [AIModels, AI_ASSISTANT_API_URL, canSelectAIModel])

  const fetchPromptTemplateByKey = React.useCallback((key, models = AIModels) => {
    if(!AI_ASSISTANT_API_URL || !key)
      return

    const ticket = promptTemplateRequestGateRef.current.next()
    const service = APIService.new()
    service.URL = AI_ASSISTANT_API_URL
    service.appendToUrl(`/prompts/${key}/`).get().then(response => {
      // A newer key was requested since (the project's arrived): drop this one.
      if(!promptTemplateRequestGateRef.current.isCurrent(ticket))
        return
      if(response?.detail) {
        setAIModel(find(models, {is_default: true})?.id || '')
        return
      }
      setPromptTemplate(response.data)
      setAIModel(getDefaultAIModelId(response.data, models))
    })
  }, [AIModels, AI_ASSISTANT_API_URL, getDefaultAIModelId])

  // Staff pick from the whole template list: fetch it once.
  React.useEffect(() => {
    if(!canSelectAIModel || !AIModels.length || !AI_ASSISTANT_API_URL)
      return
    if(promptTemplatesFetchedRef.current) return
    promptTemplatesFetchedRef.current = true
    fetchPromptTemplates(AIModels)
  }, [AIModels, AI_ASSISTANT_API_URL, fetchPromptTemplates, canSelectAIModel])

  // Everyone else runs the project's configured template. Its key arrives with
  // the project, which can load after the AI models, so fetch again whenever
  // the key changes. Fetching only once ran and saved the default template for
  // non-staff whenever the models loaded first.
  const configuredPromptTemplateKey = getConfiguredPromptTemplateKey()
  React.useEffect(() => {
    if(canSelectAIModel || !AIModels.length || !AI_ASSISTANT_API_URL)
      return
    fetchPromptTemplateByKey(configuredPromptTemplateKey, AIModels)
  }, [AIModels, AI_ASSISTANT_API_URL, canSelectAIModel, configuredPromptTemplateKey])

  React.useEffect(() => {
    if(!canSelectAIModel || !promptTemplates?.length)
      return

    const configuredKey = getConfiguredPromptTemplateKey()
    const nextTemplate = find(promptTemplates, {key: configuredKey}) || find(promptTemplates, {key: PROMPTS_KEY_DEFAULT}) || promptTemplates[0]
    if(!nextTemplate)
      return

    setPromptTemplate(nextTemplate)
    setAIModel(getDefaultAIModelId(nextTemplate))
  }, [getConfiguredPromptTemplateKey, getDefaultAIModelId, canSelectAIModel, promptTemplates])

  const resolvePromptTemplateForInvocation = React.useCallback(async (template = promptTemplate) => {
    const key = getPromptTemplateKey({
      canSelect: canSelectAIModel, selectedKey: template?.key, configuredKey: projectPromptTemplateKey, fallbackKey: PROMPTS_KEY_DEFAULT
    })
    if(!key || !AI_ASSISTANT_API_URL)
      throw new Error(t('map_project.ai_prompt_template_unavailable'))

    const service = APIService.new()
    service.URL = AI_ASSISTANT_API_URL
    const response = await service.appendToUrl(`/prompts/${key}/`).get()
    if(response?.detail) {
      throw new Error(response.detail)
    }

    const resolvedTemplate = response?.data || {}
    return {
      ...resolvedTemplate,
      key,
      uri: getResolvedPromptTemplateURI(resolvedTemplate, key),
      version: resolvedTemplate?.version || getPromptTemplateVersionFromURL(getResolvedPromptTemplateURI(resolvedTemplate, key)) || null
    }
  }, [AI_ASSISTANT_API_URL, canSelectAIModel, getPromptTemplateVersionFromURL, getResolvedPromptTemplateURI, projectPromptTemplateKey, promptTemplate, t])


  const getProjectMetadata = () => {
    let cols = filter(map(columns, col => ({...col, hidden: AIAssistantColumns[col.dataKey] === false, width: columnWidth[col.dataKey] || undefined})), col => {
      return !has(col, 'hidden') || col['hidden'] === false && col?.label
    })
    cols = compact(map(cols, col => {
      if(['id', 'description', 'mapping: list', 'mapping: code', 'concept_class', 'class', 'datatype', 'name', 'synonyms'].includes(col.label.toLowerCase()) || col.label.toLowerCase().startsWith('property:'))
        return col.label
    }))
    return {
      ...pick(project, ['include_retired', 'owner', 'owner_type', 'owner_url', 'url']),
      name: name,
      description: description,
      filters: filters,
      fields_mapped: cols,
      score_configuration: candidatesScore,
      encoder_model: encoderModel || DEFAULT_ENCODER_MODEL,
      target_repo: repo
    }
  }

  // Slim projection of project metadata for the AI Assistant payload.
  // The full getProjectMetadata() is used for save-as-JSON (legacy schema)
  // and carries UI / algorithm / save-state fields the LLM has no use for.
  // PR3-D3-lite (L-1): drop fields_mapped, score_configuration, encoder_model,
  // include_retired, owner*/url, target_repo (envelope target_repo carries
  // the load-bearing canonical_url/relative_url/version already).
  const getAIProjectMetadata = () => {
    return {
      name: name,
      description: description,
      filters: filters
    }
  }

  // Build the v2 AI Assistant payload sections (recommendable_concepts +
  // bridge_context + target_repo) by reading directly from rowMatchState +
  // conceptCache. See plans/unified-mapper-model.md "AI Assistant payload
  // (match-recommend)".
  const buildV2RecommendationPayload = (rowIndex) => {
    const projectContext = buildProjectContext()
    if(!projectContext?.target_repo?.canonical_url) return null

    const rowState = rowMatchStateRef.current?.[rowIndex]
    if(!rowState || !Object.keys(rowState.candidates || {}).length) return null

    const allNormCandidates = Object.values(rowState.candidates)
    const defsByKey = new Map()
    allNormCandidates.forEach(cand => {
      const def = conceptCacheRef.current[cand.concept_key]
      if(!def) return
      const existing = defsByKey.get(def.key)
      if(!existing || lookupStatusRank(def.lookup_status) > lookupStatusRank(existing.lookup_status))
        defsByKey.set(def.key, def)
      if(cand.bridge_concept_key) {
        const bridgeDef = conceptCacheRef.current[cand.bridge_concept_key]
        if(bridgeDef && !defsByKey.has(bridgeDef.key)) defsByKey.set(bridgeDef.key, bridgeDef)
      }
    })

    const targetCanonical = projectContext.target_repo.canonical_url
    // Project-pinned identifying property codes. When absent (FHIR-passthrough
    // sources or repos that haven't pinned a summary), filterPropertyBySummary
    // passes def.property through whole.
    const summaryPropertyCodes = repoVersion?.meta?.display?.concept_summary_properties
    // PR3-H: union of (input_locale, filters.locale). Empty set = no locale
    // filter applied (backwards-compatible for projects with neither set).
    const filterLocaleString = (filters?.locale || '')
    const filterLocales = filterLocaleString ? filterLocaleString.split(',').map(s => s.trim()).filter(Boolean) : []
    const effectiveLocales = [
      ...(inputLocale ? [inputLocale] : []),
      ...filterLocales
    ]
    const recommendable_concepts = []
    const bridge_context = []

    defsByKey.forEach((def, key) => {
      const isBridgeIntermediary = allNormCandidates.some(c => c.concept_key === key && c.type === 'bridge')

      if(isBridgeIntermediary) {
        // Bridges are CONTEXT only — never recommendable. Their target_concept_keys
        // tell the AI which recommendable_concepts they justify.
        const bridgeCandidate = allNormCandidates.find(c => c.concept_key === key && c.type === 'bridge')
        const target_concept_keys = [...new Set(
          allNormCandidates
            .filter(c => c.type === 'bridge_child' && c.bridge_concept_key === key)
            .map(c => c.concept_key)
        )]
        bridge_context.push({
          concept_key: key,
          canonical_reference: def.reference,
          display_name: def.display_name,
          score: bridgeCandidate?.score,
          target_concept_keys
        })
      } else if(conceptBelongsToTargetRepo(def, targetCanonical, projectContext.target_repo.relative_url)) {
        // Target-repo concepts only. Evidence shows which algorithms surfaced
        // this concept (and via which bridge, if applicable).
        const evidence = allNormCandidates
          .filter(c => c.concept_key === key)
          .map(c => {
            const e = {
              algorithm_id: c.algorithm_id,
              candidate_type: c.type,
              score: c.score,
              highlights: c.highlights
            }
            if(c.type === 'bridge_child' && c.bridge_concept_key)
              e.via = {bridge_concept_key: c.bridge_concept_key, bridge_map_type: c.map_type}
            return e
          })
        recommendable_concepts.push(buildRecommendableConceptEntry({
          def, key, evidence, rowState, summaryPropertyCodes, effectiveLocales
        }))
      }
      // Else: concept from a non-target, non-bridge source — skip
    })

    // PR3-D3-lite (L-3): drop `concept_class` / `datatype` from every entry
    // when constant across the surfaced set. LOINC always emits both as
    // constants ("LOINC" / "Nom"); for mixed-class repos the fields stay.
    stripConstantClassAndDatatype(recommendable_concepts)

    // PR3-D3-lite (L-6): strip `canonical_url_source` from the target_repo
    // projection. The field is admin metadata (tells UI whether the canonical
    // was explicit on the repo vs. derived) — the LLM has no use for it.
    // eslint-disable-next-line no-unused-vars
    const { canonical_url_source: _src, ...aiTargetRepo } = projectContext.target_repo
    return {
      target_repo: aiTargetRepo,
      recommendable_concepts,
      bridge_context
    }
  }

  // Rows with candidates and no analysis of them yet; fetchRecommendation skips the rest.
  const getAIAnalysableRows = _rows => filter(_rows, _row => {
    const concepts = isNumber(_row?.__index) ? buildV2RecommendationPayload(_row.__index)?.recommendable_concepts : null
    return Boolean(concepts?.length) && !hasCurrentAnalysis(analysis[_row.__index], getCandidatePoolFingerprint(concepts))
  })

  // Counted only while the dialog shows it, over the scope's rows, and again
  // as their candidates or analyses change.
  const isAutoMatchAIOnly = Boolean(inAIAssistantGroup && autoRunAIAnalysis) && !(autoRetrieveCandidates && runnableAlgos.length)
  const aiOnlyRowCounts = React.useMemo(() => {
    if(!matchDialog || !isAutoMatchAIOnly)
      return null
    const scopeRows = getRowsToProcess(data, rowStatuses, autoMatchScope, getSelectedRowIndexes(data), previewEligibleRowIndexes)
    return countAIOnlyRows(map(scopeRows, '__index'), map(getAIAnalysableRows(scopeRows), '__index'))
  }, [matchDialog, isAutoMatchAIOnly, data, rowStatuses, autoMatchScope, selectedRowIds, previewEligibleRowIndexes, analysis, rowMatchState, conceptCache, repoVersion, buildProjectContext, filters, inputLocale])

  const fetchRecommendation = async (_row, resolvedPromptTemplate = null, isBulk = false) => {
    let __row = row;
    let __index = rowIndex;
    // The open row's panel asks without naming a row
    const inPanel = !isNumber(_row?.__index)
    if(!inPanel){
      __row = _row
      __index = _row.__index
    }
    // Returns the row's AI outcome as a stage (1 analysed, -2 failed, -3 not
    // run), or null when the row was skipped or the run stopped. A run's call
    // that ends after a newer run started leaves that run's stages and failure
    // count alone (ocl_issues#2872), but still logs on its own row, like every
    // AI entry here: the row's history records each call made for it
    // (OpenConceptLab/ocl_issues#2887).
    const runTicket = autoMatchRunTicketRef.current
    const isSuperseded = () => isBulk && runTicket !== autoMatchRunTicketRef.current
    const markRecommend = stage => {
      if(!isSuperseded())
        markAlgo(__index, 'recommend', stage)
    }
    if(!AI_ASSISTANT_API_URL) {
      markRecommend(-3)
      console.error('AI ASSISTANT is not enabled for you.')
      return -3
    }
    // Auto Match (caller supplied resolvedPromptTemplate) skips a row whose
    // latest analysis saw this same candidate pool; a re-run whose candidates
    // changed analyses the row again (ocl_online#258). User-initiated
    // single-row clicks always append a new entry to the analysis history.
    const isAutoMatch = Boolean(resolvedPromptTemplate)
    const existingAnalyses = analysis[__index] || []
    // Once a limit stopped the run's AI step, this only finds out whether the
    // row needed it.
    const isLimitStopped = isBulk && aiLimitRef.current.isStopped()
    // After a rerank quota stop, a bulk run reaches this row without rerank
    // having waited for its lookups; wait here so the AI, and the pool
    // fingerprint, see the looked-up concepts. The wait is bounded: a lookup
    // can stay pending for good, and the run then goes ahead without it, and
    // doesn't wait on that lookup again for later rows.
    if(isBulk && isNumber(__index) && !isLimitStopped) {
      await waitForLookups(getPendingRowLookups(rowMatchStateRef.current[__index], inFlightLookupsRef.current), AI_LOOKUP_WAIT_MS, stuckLookupsRef.current, signInWait)
      // The user may have pressed Stop while this row waited.
      if(abortRef.current || isSuperseded())
        return null
    }
    const v2 = isNumber(__index) ? buildV2RecommendationPayload(__index) : null
    const candidatePoolFingerprint = getCandidatePoolFingerprint(v2?.recommendable_concepts)
    const alreadyAnalyzed = isAutoMatch && hasCurrentAnalysis(existingAnalyses, candidatePoolFingerprint)
    if(isNumber(__index) && repoVersion && !alreadyAnalyzed && (v2?.recommendable_concepts?.length || 0) > 0) {
      if(isLimitStopped) {
        aiLimitRef.current.skip(__index)
        markRecommend(-5)
        return null
      }
      if(!isBulk) {
        GAService.recordActionEvent('MapProject', 'ai_assistant_run', undefined, { mode: 'single' })
        closeAIRowNotice(__index)
        if(!inPanel)
          setAINotice(null)
      }
      markRecommend(0)
      // a request of a run that a newer one superseded can't set the row, so it isn't another owner
      const aiRequest = {isSuperseded}
      const rowRequests = aiRowRequestsRef.current[__index] = aiRowRequestsRef.current[__index] || new Set()
      rowRequests.add(aiRequest)
      let rowData = prepareRow(__row, true, true)

      const requestedModel = getRequestedAIModel()
      let activePromptTemplate
      try {
        activePromptTemplate = resolvedPromptTemplate || await resolvePromptTemplateForInvocation()
        if(!activePromptTemplate?.key) {
          setAlert({message: t('map_project.ai_prompt_template_unavailable'), severity: 'error'})
          markRecommend(-3)
          rowRequests.delete(aiRequest)
          return -3
        }
        // Single-row invocations (no caller-supplied resolvedPromptTemplate)
        // should always hit the latest prompt template, NOT a pinned version.
        // Version pinning matters for bulk auto-match runs (the resolved
        // template is captured once at the start and reused for every row so
        // a mid-run template publish can't shift behavior). For single-row
        // there's no such consistency requirement; pinning made the invoke
        // URL '/prompts/<key>/<version>/$invoke/' which 404s when the server
        // doesn't host that specific version path. Clear `version` and the
        // already-version-bearing `uri`/`url`/`prompt_template_uri` so
        // getResolvedPromptTemplateURI falls through to '/prompts/<key>/'.
        if(!resolvedPromptTemplate) {
          activePromptTemplate = {
            ...activePromptTemplate,
            version: null,
            uri: null,
            url: null,
            prompt_template_uri: null
          }
        }
      } catch (err) {
        markRecommend(-2)
        const errorMessage = err?.message || t('unknown_error')
        let timestamp = moment().toDate()
        log({created_at: timestamp, action: 'AIRecommendation', description: errorMessage, extras: {error: errorMessage, model: requestedModel, prompt_template: getPromptTemplateRef(), prompt_template_uri: getPromptTemplateRef()?.uri}}, __index)
        setAlert({message: errorMessage, severity: 'error'})
        rowRequests.delete(aiRequest)
        return -2
      }
      const promptTemplateRef = getPromptTemplateRef(activePromptTemplate)
      const payload = {
        variables: {
          project: getAIProjectMetadata(),
          row: rowData.row,
          metadata: rowData.metadata,
          target_repo: v2.target_repo,
          recommendable_concepts: v2.recommendable_concepts,
          bridge_context: v2.bridge_context
        }
      }

      if(promptOutputLocale && canSetAIOutputLocale)
        payload.variables.output_locale = promptOutputLocale
      if(requestedModel?.id)
        payload.model = requestedModel.id

      const service = APIService.new()
      service.URL = getPromptTemplateInvokeURL(activePromptTemplate, promptTemplateRef?.key)
      const invokeTs = Date.now()
      // The reply's usage is for this person and the project the call names,
      // whoever is signed in and whichever project is open when it lands.
      const invokeUsername = getCurrentUser()?.username
      const invokeProjectId = params.projectId
      const isCancelled = isBulk ? getRunStopCheck() : undefined
      let usageKept = false
      // Overlapping single-row calls can land out of order, and each reply's
      // usage is a snapshot: the last of them asks for the current count.
      if(!isBulk) {
        if(singleAICallsInFlightRef.current > 0)
          singleAICallsOverlappedRef.current = true
        singleAICallsInFlightRef.current += 1
      }
      try {
        const response = await retryWithBackoff(
          attempt => service.request('POST', payload, undefined, {headers: {
            'X-OCL-REQUEST-IDEMPOTENCY-KEY': getAIRequestIdempotencyKey(params.projectId, __index, invokeTs),
            // Discrete headers (read into event_metadata by the middleware); not
            // bundled into the JSON bag. attrHeaders adds request_source + the bag.
            ...(promptTemplateRef?.key ? {'X-OCL-PROMPT-TEMPLATE-KEY': promptTemplateRef.key} : {}),
            ...(promptTemplateRef?.version ? {'X-OCL-PROMPT-TEMPLATE-VERSION': String(promptTemplateRef.version)} : {}),
            ...attrHeaders({rowIndex: __index, clientAttemptN: attempt + 1, isRunTraffic: isBulk}),
          }, isCancelled}),
          {
            maxRetries: 2,
            baseDelayMs: 3000,
            backoffFactor: 4,
            jitterFactor: 0.25,
            isCancelled: () => abortRef.current || !isMountedRef.current,
            isRetryable: isTransientNetworkError,
            onAttemptFailed: (err, attempt) => {
              if(err?.cancelled)
                return
              const errorMessage = err?.response?.data?.detail || err?.message || t('unknown_error')
              const retrySuffix = attempt > 0 ? ` [Retry ${attempt}]` : ''
              log({created_at: moment().toDate(), action: 'AIRecommendation', description: `failed with ${errorMessage}${retrySuffix}`, extras: {error: errorMessage, model: requestedModel, prompt_template: promptTemplateRef, prompt_template_uri: promptTemplateRef?.uri}}, __index)
            },
          }
        )
        let timestamp = moment().toDate()
        if(handlePreviewLimitError(response, isSuperseded() ? null : __index, 'recommend', {isRun: isBulk, stopPhase: 'ai', inPanel})) {
          markRecommend(-5)
          log({created_at: timestamp, action: 'AIRecommendationLimitReached', extras: {model: requestedModel, prompt_template: promptTemplateRef, prompt_template_uri: promptTemplateRef?.uri}}, __index)
          return -3
        }
        if(response?.detail) {
          markRecommend(-2)
          if(!isSuperseded())
            aiFailuresInARowRef.current += 1
          log({created_at: timestamp, action: 'AIRecommendation', description: response.detail, extras: {error: response.detail, model: requestedModel, prompt_template: promptTemplateRef, prompt_template_uri: promptTemplateRef?.uri}}, __index)
          setAlert({message: response.detail, severity: 'error'})
          return -2
        }

        markRecommend(1)
        if(!isSuperseded())
          aiFailuresInARowRef.current = 0
        if(isBulk && !isSuperseded())
          aiLimitRef.current.answer(__index)
        // The chip follows the usage the reply reports, also during a run; the
        // project keeps the reply without it (OpenConceptLab/ocl_online#641).
        usageKept = keepAIAssistantUsageFromReply(response.data, invokeUsername, invokeProjectId)
        if(usageKept)
          setAIAssistantUsageVersion(version => version + 1)
        const reply = withoutAIAssistantUsage(response.data)
        // Record the model that answered, not the one the UI shows: the AI
        // Assistant runs the template's default for everyone but staff.
        const modelUsed = getModelUsed(reply) || requestedModel?.id || null
        const modelUsedRef = modelUsed ? (find(AIModels, {id: modelUsed}) || {id: modelUsed, name: modelUsed}) : null
        log({created_at: timestamp, action: 'AIRecommendation', description: get(reply, 'output.rationale') || get(reply, 'rationale'), extras: {...reply, model: modelUsedRef, prompt_template: promptTemplateRef, prompt_template_uri: promptTemplateRef?.uri}}, __index)
        const resolvedTemplate = reply?.template || {}
        const resolvedVersion = resolvedTemplate.version || promptTemplateRef?.version || null
        const resolvedPromptRef = {
          ...promptTemplateRef,
          version: resolvedVersion,
          uri: resolvedVersion && promptTemplateRef?.key ? `/prompts/${promptTemplateRef.key}/${resolvedVersion}/` : (promptTemplateRef?.uri || null)
        }
        const newEntry = {...reply, model: modelUsed, model_name: modelUsedRef?.name, prompt_template: resolvedPromptRef, prompt_template_uri: resolvedPromptRef.uri, output_locale: promptOutputLocale || null, candidate_pool_fingerprint: candidatePoolFingerprint, timestamp: timestamp, user: user.username || user.id}
        setAnalysis(prev => ({...prev, [__index]: [...(prev[__index] || []), newEntry]}))
        // Schedule a save, or leaving loses the result
        // (OpenConceptLab/ocl_issues#2833). Auto Match rows (isBulk) are saved
        // when the run completes. A result that lands after the user left
        // never reached this page's state, so a save would resend the old
        // state, possibly over a newer one.
        if(!isBulk && isMountedRef.current)
          scheduleAutoSave('ai_recommendation')
        return 1
      } catch (err) {
        // It waited for a sign-in, and wasn't sent as the run was stopped meanwhile.
        if(err?.cancelled) {
          const stage = getCancelledAIStage({
            skipped: aiLimitRef.current.isSkipped(__index),
            // no other request for the row in flight, and none set it since this one began
            owned: [...rowRequests].every(request => request === aiRequest || request.isSuperseded()) &&
              rowStageRef.current[__index]?.recommend === 0,
            analysed: existingAnalyses.length > 0,
          })
          if(stage !== null)
            markRecommend(stage)
          return null
        }
        if(handlePreviewLimitError(err, isSuperseded() ? null : __index, 'recommend', {isRun: isBulk, stopPhase: 'ai', inPanel})) {
          markRecommend(-5)
          log({created_at: moment().toDate(), action: 'AIRecommendationLimitReached', extras: {model: requestedModel, prompt_template: promptTemplateRef, prompt_template_uri: promptTemplateRef?.uri}}, __index)
          return -3
        }
        markRecommend(-2)
        if(!isSuperseded())
          aiFailuresInARowRef.current += 1
        const errorMessage = err?.detail || err?.response?.data?.detail || err?.message || t('unknown_error')
        setAlert({message: errorMessage, severity: 'error'})
        return -2
      } finally {
        rowRequests.delete(aiRequest)
        // A reply kept for another project than the open one (it was saved
        // while the call was in flight) leaves the open one's to ask for.
        const keptForOpenProject = invokeProjectId === usageProjectIdRef.current
        if(!isBulk) {
          singleAICallsInFlightRef.current -= 1
          const lastOfOverlapping = singleAICallsInFlightRef.current === 0 && singleAICallsOverlappedRef.current
          if(singleAICallsInFlightRef.current === 0)
            singleAICallsOverlappedRef.current = false
          refreshMapperQuotaCache({usage: !usageKept || lastOfOverlapping || !keptForOpenProject})
        } else if(usageKept && !keptForOpenProject)
          // only the report: a run's own refresh did the capabilities
          refreshAIAssistantUsageCache(() => setAIAssistantUsageVersion(version => version + 1), usageProjectIdRef.current)
      }
    } else {
      markRecommend(analysis[__index]?.length > 0 ? 1 : -3)
    }
    return null
  }

  const getRowNameValue = _row => get(_row, find(columns, {label: 'Name'})?.dataKey)


  const getSplitWidths = () => {
    if(!isSplitView)
      return [100, 0]
    if(equalSplitView)
      return [50, 50]
    return [70, 30]
  }

  // only creating one needs the permission
  const canUseOrgProjects = Boolean(project?.id) || (projectOwners?.[owner]?.available ?? (isOwnerPending || mapperPreview.hasOrgProjects))

  const getConfigurationForm = () => (
    <ConfigurationForm
      project={project}
      handleFileUpload={handleFileUpload}
      file={file}
      owner={owner}
      setOwner={setOwner}
      name={name}
      setName={setName}
      description={description}
      setDescription={setDescription}
      repo={repo}
      onRepoChange={onRepoChange}
      repoVersion={repoVersion}
      setRepoVersion={onRepoVersionChange}
      showRequiredErrors={showRequiredErrors}
      mappedSources={mappedSources}
      targetSourcesFromRows={targetSourcesFromRows}
      versions={versions}
      algos={algos}
      algosSelected={algosSelected}
      setAlgosSelected={onAlgosSelectedChange}
      validColumns={headers}
      columns={columns}
      isValidColumnValue={isValidColumnValue}
      updateColumn={updateColumn}
      configure={configure}
      setConfigure={setConfigureWithAutosave}
      columnVisibilityModel={columnVisibilityModel}
      setColumnVisibilityModel={setColumnVisibilityModel}
      onSave={onManualSave}
      isSaving={isSaving}
      candidatesScore={candidatesScore}
      onScoreChange={setCandidatesScore}
      includeDefaultFilter={includeDefaultFilter}
      setIncludeDefaultFilter={setIncludeDefaultFilter}
      filters={filters}
      setFilters={setFilters}
      locales={locales}
      bridgeEnabled={bridgeEnabled}
      canBridge={canBridge}
      isCoreUser={isCoreUser}
      requestLimits={requestLimits}
      canSelectAIModel={canSelectAIModel}
      canSetAIOutputLocale={canSetAIOutputLocale}
      canScispacy={canScispacy}
      projectOwners={projectOwners}
      canUseOrgProjects={canUseOrgProjects}
      isOwnerPending={isOwnerPending}
      canUseCustomAlgorithms={mapperPreview.hasCustomAlgorithms}
      scispacyEnabled={scispacyEnabled}
      setAIAssistantColumns={setAIAssistantColumns}
      AIAssistantColumns={AIAssistantColumns}
      inAIAssistantGroup={inAIAssistantGroup}
      lookupConfig={lookupConfig}
      setLookupConfig={setLookupConfig}
      encoderModel={encoderModel}
      setEncoderModel={setEncoderModel}
      promptTemplates={promptTemplates}
      promptTemplate={promptTemplate}
      onPromptTemplateChange={onPromptTemplateChange}
      AIModels={AIModels}
      AIModel={AIModel}
      setAIModel={setAIModel}
      promptOutputLocale={promptOutputLocale}
      setPromptOutputLocale={setPromptOutputLocale}
      inputLocale={inputLocale}
      setInputLocale={setInputLocale}
      oclLocales={oclLocales}
      namespace={namespace}
      setNamespace={setNamespace}
      useLexicalVariants={useLexicalVariants}
      setUseLexicalVariants={setUseLexicalVariants}
    />
  )


  const copyBlockPendingRef = React.useRef(false)
  const onCopyClick = event => {
    event.preventDefault()
    event.stopPropagation()
    // until the API's answer is in, the new project's page decides
    const blockReason = projectOwners === undefined ? null : getNewProjectBlockReason(getMapperPreview(), projectOwners)
    if(blockReason) {
      // one at a time: a later answer would reopen a dialog already closed
      if(copyBlockPendingRef.current)
        return
      copyBlockPendingRef.current = true
      fetchNewProjectNotice(blockReason, i18n.language).then(notice => {
        copyBlockPendingRef.current = false
        // a refusal shown meanwhile stays
        setPreviewLimit(shown => shown || {errorCode: NEW_PROJECT_BLOCK_ERROR_CODES[blockReason], notice})
      })
      return
    }
    if(project?.url) {
      window.open(`/map-projects/new?templateFrom=${encodeURIComponent(project.url)}`, '_blank', 'noopener,noreferrer')
    }
  }

  const getGridHeightFactor = () => {
    let minFactor = 253
    if(project?.id)
      minFactor += 10
    if(selectedRowIds?.length)
      minFactor += 52
    return minFactor
  }

  return permissionDenied ? <Error403/> : newProjectBlockReason ? <Redirect to={{pathname: '/', state: {newProjectBlock: newProjectBlockReason}}} /> : (
    <EditLockContext.Provider value={editLock}>
    <div className='col-xs-12 padding-0' style={{borderRadius: '10px', width: 'calc(100vw - 32px)'}}>
      {
        (() => {
          const bridgeUrl = bridgeProbeAlgo?.target_repo_url
          const mappedSrcs = bridgeMappedSources[bridgeUrl] || []
          return Boolean(repoVersion?.url) && Boolean(bridgeUrl) && mappedSrcs.length > 0 &&
            <BridgeMatch
              service={getBridgeMatchService()}
              repo={repoVersion}
              bridgeRepoURL={bridgeUrl}
              bridgeRepoVersion={bridgeProbeAlgo?.target_repo_version}
              limit={CANDIDATES_LIMIT}
              user={user}
              ref={setBridgeMatch}
              mappedRepoURLs={mappedSrcs.map(source => source.url)}
            />
        })()
      }
      {
        (loadingProject || (isOwnerPending && (params.projectId || data))) &&
          <LoaderDialog open message={t('map_project.loading_project')}/>
      }
      <Snackbar
        open={Boolean(alert?.message)}
        autoHideDuration={alertDuration}
        onClose={onAlertClose}
        anchorOrigin={{vertical: 'top', horizontal: 'center'}}
      >
        <Alert
          severity={alert?.severity || 'error'}
          onClose={onAlertClose}
          action={
            <IconButton
              aria-label="close"
              color="inherit"
              size="small"
              onClick={() => setAlert(false)}
            >
              <CloseIcon fontSize="inherit" />
            </IconButton>
          }
          sx={{ width: '100%' }}
        >
          {alert?.message}
        </Alert>
      </Snackbar>
      <Split
        sizes={getSplitWidths()}
        minSize={isSplitView ? 200 : 1000}
        expandToMin={false}
        gutterSize={isSplitView ? 6 : 0}
        snapOffset={0}
        direction="horizontal"
        cursor="col-resize"
        style={{ display: 'flex', height: 'calc(var(--app-height) - 100px)' }}
        gutter={() => {
        const gutter = document.createElement('div');
        gutter.className = 'gutter';
        return gutter;
      }}
      >
        <Paper component="div" className={isSplitView ? 'col-xs-6 split padding-0' : 'col-xs-12 split padding-0'} sx={{boxShadow: 'none', p: 0, backgroundColor: 'white', borderRadius: '10px', border: 'solid 0.3px', borderColor: 'surface.nv80', minHeight: 'calc(var(--app-height) - 100px) !important', overflow: 'auto'}}>
          <Paper component="div" className='col-xs-12' sx={{backgroundColor: isConfigFormInline ? WHITE : 'surface.main', boxShadow: 'none', padding: '4px 16px 8px 16px', borderRadius: '10px 10px 0 0', minWidth: '665px', ...((isConfigureInSplitView || !configure) ? {} : {height: 'calc(var(--app-height) - 125px) !important', overflow: 'auto'})}}>
            {
              isConfigFormInline &&
                <div className='col-xs-8 padding-0'>
                  {getConfigurationForm()}
                </div>
          }
            <div className='col-xs-12 padding-0' style={{backgroundColor: isConfigFormInline ? WHITE : SURFACE_COLORS.main, marginLeft: '-5px', paddingBottom: '0px', paddingLeft: '0px', paddingTop: '0px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
            {
              !isConfigFormInline &&
                <span style={{display: 'flex', alignItems: 'center', flex: '1 1 0', minWidth: 0}}>
                  <MapProjectBreadcrumb ownerType={params.ownerType} owner={params.owner} />
                  {
                    name &&
                      <span title={name} data-shrinkable='true' style={{fontWeight: 'bold', fontSize: '18px', flex: '0 1 auto', minWidth: '40px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', marginRight: '8px'}}>
                        {name}
                      </span>
                  }
                  <span style={{marginRight: '8px'}}>
                    <MapperQuotaChip projectId={params.projectId} user={user} />
                  </span>
                  {
                    scispacyCandidatesStartedAt &&
                      <Button
                        variant='outlined'
                        size='small'
                        sx={{textTransform: 'none', margin: '5px', pointerEvents: 'none', display: 'none'}}
                        endIcon={isRunningBulkScispacyCandidates ? <PendingIcon color='warning' /> : <DoneIcon color='primary' />}
                        loading={isRunningBulkScispacyCandidates || isRunningBulkAnalysis}
                        loadingPosition="start"
                      >
                        {getBulkScispacyCandidatesButtonLabel()}
                      </Button>
                  }
                  {
                    bridgeCandidatesStartedAt &&
                      <Button
                        variant='outlined'
                        size='small'
                        sx={{textTransform: 'none', margin: '5px', pointerEvents: 'none', display: 'none'}}
                        endIcon={isRunningBulkBridgeCandidates ? <PendingIcon color='warning' /> : <DoneIcon color='primary' />}
                        loading={isRunningBulkBridgeCandidates || isRunningBulkAnalysis}
                        loadingPosition="start"
                      >
                        {getBulkBridgeCandidatesButtonLabel()}
                      </Button>
                  }
                  {
                    bulkAIAnalysisStartedAt &&
                      <Button
                        variant='outlined'
                        size='small'
                        sx={{textTransform: 'none', margin: '5px', pointerEvents: 'none', display: 'none'}}
                        startIcon={<AssistantIcon />}
                        endIcon={isRunningBulkAnalysis ? <PendingIcon color='warning' /> : <DoneIcon color='primary' />}
                        loading={isRunningBulkAnalysis}
                        loadingPosition="start"
                      >
                        {getBulkAIAnalysisButtonLabel()}
                      </Button>
                  }
                  {
                    (loadingMatches || isRunningBulkAnalysis || isRunningBulkBridgeCandidates || isRunningBulkScispacyCandidates) &&
                      <Button
                        variant='text'
                        size='small'
                        color='error'
                        sx={{textTransform: 'none', margin: '5px'}}
                        onClick={() => {
                          abortRef.current = true
                          setRandom(random + 1)
                          projectLog({action: 'auto_match_stopped_by_user'})
                        }}
                        disabled={abortRef.current}
                      >
                        {abortRef.current ? t('map_project.stopping_gracefully') : t('map_project.stop_processing')}
                      </Button>
                  }
                  {
                    // A request is waiting out a busy server: the run is
                    // slower, not stuck (ocl_issues#2849).
                    // Short in the split view, where the full notice would be cut off.
                    capacityWaits &&
                      <Tooltip title={getCapacityWaitLabel(capacityWaits.wait, {t})}>
                        <Chip
                          icon={<PendingIcon fontSize='small' />}
                          color='warning'
                          variant='outlined'
                          size='small'
                          label={getCapacityWaitLabel(capacityWaits.wait, {t, short: isSplitView})}
                          sx={{margin: '5px'}}
                        />
                      </Tooltip>
                  }
                </span>
            }
              {
                (file?.name || !isConfigFormInline) &&
                  <Controls
                    autoMatch={isConfigFormInline ? undefined : {label: getCandidatesButtonLabel(), onClick: onGetCandidates, disabled: !file, loading: Boolean(loadingMatches)}}
                    isCoreUser={isCoreUser}
                    project={project}
                    onDownload={onDownloadClick}
                    onSave={onManualSave}
                    onDelete={() => setDeleteProject(true)}
                    owner={owner}
                    file={file}
                    loadingMatches={loadingMatches}
                    isSaving={isSaving}
                    onImport={isEmpty(mapSelected) ? false : () => setOpenImportToCollection(true)}
                    importResponse={imports[0]}
                    onDownloadImportReport={downloadImportReport}
                    onProjectLogsClick={() => {
                      const newValue = !showProjectLogs
                      if(newValue) {
                        closeConfiguration()
                        onCloseDecisions()
                      }
                      setShowProjectLogs(newValue)
                    }}
                    isProjectsLogOpen={showProjectLogs}
                    configure={configure}
                    setConfigure={setConfigureWithAutosave}
                    onCopyClick={onCopyClick}
                  />
              }
          </div>
        </Paper>
        {
          (projectNotice || aiNotice) && !isConfigFormInline &&
            // As wide as what's visible, not as the rows, which scroll sideways on
            // a narrow screen
            <div ref={projectNoticeRef} className='col-xs-12 padding-0' style={{position: 'sticky', left: 0, zIndex: 1}}>
              {projectNotice && <LimitNotice size='strip' notice={projectNotice.notice} detail={projectNotice.detail} onDismiss={() => setProjectNotice(null)} />}
              {aiNotice && <LimitNotice size='strip' notice={aiNotice} onDismiss={() => setAINotice(null)} />}
            </div>
        }
        {
          (Boolean(rows?.length) || ROW_STATES.includes(selectedRowStatus) || searchText) &&
            <div className='col-xs-12' style={{padding: '0', width: '100%', height: `calc(var(--app-height) - ${170 + projectNoticeHeight}px)`, minWidth: '665px'}}>
              <div className='col-xs-12' style={{padding: '0 12px', display: 'flex', backgroundColor: SURFACE_COLORS.main, overflowX: 'auto'}}>
                {
                  map(VIEWS, (state, view) => {
                    const count = view === 'all' ? data.length : rowStatuses[view].length
                    const isLast = view === 'reviewed'
                    const getDividerBgColor = () => {
                      if(!selectedRowStatus || selectedRowStatus === 'all')
                        return undefined
                      if(selectedRowStatus === 'unmapped' && ['all'].includes(view))
                        return 'primary.main'
                      if(selectedRowStatus === 'readyForReview' && ['all', 'unmapped'].includes(view))
                        return 'primary.main'
                      if(selectedRowStatus === 'reviewed')
                        return 'primary.main'
                    }
                    return (
                      <MatchSummaryCard
                        size='large'
                        key={view}
                        id={view}
                        count={count.toLocaleString()}
                        loading={loadingMatches}
                        selected={selectedRowStatus}
                        onClick={() => onStateTabChange(view)}
                        {...VIEWS[view]}
                        isLast={isLast}
                        dividerBgColor={getDividerBgColor()}
                      />
                    )
                  })
                }
              </div>
              <DataGridControls
                selectedRowStatus={selectedRowStatus}
                selectedCandidatesScoreBucket={selectedCandidatesScoreBucket}
                scoreBucketSortBy={scoreBucketSortBy}
                onScoreBucketSort={() => setScoreBucketSortBy(scoreBucketSortBy === 'desc' ? 'asc' : 'desc')}
                onScoreBucketClick={bucket => setSelectedCandidatesScoreBucket(selectedCandidatesScoreBucket === bucket ? false : bucket)}
                recommendedCount={recommendedCount}
                availableCount={availableCount}
                lowRankedCount={lowRankedCount}
                decisions={decisions}
                decisionFilters={decisionFilters}
                setDecisionFilters={setDecisionFilters}
                rowStatuses={rowStatuses}
                selectedRowsCount={selectedRowsCount}
                bulkDecisionAction={bulkDecisionAction}
                onBulkDecisionChange={onBulkDecisionChange}
                bulkConfirm={bulkConfirm}
                bulkMapType={bulkMapType}
                onBulkMapTypeChange={onBulkMapTypeChange}
                allMapTypes={allMapTypes}
                onSearchTextChange={setSearchText}
                searchValue={headerRowSearch}
              />
              <div
                style={{ width: '100%', height: `calc(var(--app-height) - ${getGridHeightFactor()}px)` }}
                onPointerDownCapture={handleGridPointerDownCapture}
              >
                <DataGrid
                  onFilterModelChange={(model) => setFilterModel(model)}
                  filterModel={filterModel}
                  resizeThrottleMs={100}
                  onCellClick={onDataGridCellClick}
                  rowSelection
                  checkboxSelection
                  disableRowSelectionExcludeModel
                  disableRowSelectionOnClick
                  indeterminateCheckboxAction="select"
                  slotProps={{
                    panel: {
                      target: filterPanelAnchorEl,
                    },
                    filterPanel: {
                      filterFormProps: {
                        deleteIconProps: {
                          sx: { display: 'none' },
                        },
                      },
                    },
                  }}
                  rowSelectionModel={rowSelectionModel}
                  onRowSelectionModelChange={handleRowSelectionModelChange}
                  sx={{
                    borderRadius: '0 0 10px 10px',
                    borderBottom: 'none',
                    '.MuiDataGrid-columnHeader': {
                      borderRadius: 0,
                      borderTopLeftRadius: '0 !important',
                      '.MuiButtonBase-root': {
                        color: 'rgba(0, 0, 0, 0.5)',
                        '.MuiSvgIcon-root': {opacity: '1 !important'},
                      }
                    },
                    '.MuiDataGrid-row .MuiDataGrid-cell': {
                      whiteSpace: 'pre-line',
                      padding: '4px 10px'
                    },
                    '.MuiDataGrid-columnHeaderCheckbox, .MuiDataGrid-cellCheckbox': {
                      padding: '0 !important',
                      width: '40px !important',
                      minWidth: '40px !important',
                      maxWidth: '40px !important',
                      justifyContent: 'center',
                      alignItems: 'flex-start',
                      '.MuiCheckbox-root': {
                        padding: '4px 0 0 0'
                      }
                    },
                    '.MuiDataGrid-row .MuiDataGrid-cell.row-number-cell': {
                      backgroundColor: 'surface.n96',
                      color: 'surface.nv60',
                      fontSize: '11px',
                      fontVariantNumeric: 'tabular-nums',
                      justifyContent: 'center',
                      textAlign: 'center',
                      padding: '8px 2px 4px 6px',
                      userSelect: 'none'
                    },
                    // Matches the rows' 8px match-quality border so header and cells line up
                    '.MuiDataGrid-columnHeaders [role="row"]': {
                      borderLeft: '8px solid transparent'
                    },
                    '.MuiDataGrid-columnHeader.row-number-header': {
                      padding: '0 2px 0 6px'
                    },
                    '.MuiDataGrid-columnHeaderCheckbox .MuiDataGrid-columnHeaderTitleContainer': {
                      justifyContent: 'center'
                    },
                    '.MuiDataGrid-columnHeaderCheckbox .MuiCheckbox-root': {
                      marginLeft: 0
                    },
                    '.MuiDataGrid-columnHeaderCheckbox .MuiCheckbox-root .MuiSvgIcon-root, .MuiDataGrid-cellCheckbox .MuiCheckbox-root .MuiSvgIcon-root': {
                      fontSize: '20px'
                    },
                    [`.MuiDataGrid-row[data-id="${rowIndex}"]`]: {
                      backgroundColor: 'primary.90'
                    },
                    '.MuiDataGrid-footerContainer': {
                      minHeight: '40px',
                      '.MuiToolbar-root': {
                        height: '40px',
                        minHeight: '40px'
                      }
                    },
                    '.MuiDataGrid-filterFormDeleteIcon': {
                      display: 'none'
                    },
                    '.MuiDataGrid-row.preview-disabled-row': {
                      opacity: 0.48,
                      backgroundColor: 'rgba(0, 0, 0, 0.04)',
                      cursor: 'not-allowed'
                    },
                    '.MuiDataGrid-row.preview-disabled-row .MuiDataGrid-cell': {
                      color: 'text.disabled'
                    }
                  }}
                  columnHeaderHeight={64}
                  onColumnWidthChange={(params) => params?.colDef?.field ? setColumnWidth({...columnWidth, [params?.colDef?.field]: params.width}) : null}
                  getRowHeight={() => 'auto'}
                  getRowId={row => row.__index}
                  isRowSelectable={params => isRowPreviewEligible(params?.id)}
                  rows={rows}
                  columns={columnsForTable}
                  pageSizeOptions={[100]}
                  initialState={{
                    pagination: {
                      paginationModel: {
                        pageSize: 100,
                      },
                    },
                  }}
                  localeText={{
                    MuiTablePagination: {
                      labelDisplayedRows,
                    },
                  }}
                  columnVisibilityModel={columnVisibilityModel}
                  onColumnVisibilityModelChange={setColumnVisibilityModel}
                  getRowClassName={params => {
                    const index = params?.row?.__index
                    const targetConcept = mapSelected[index]
                    const disabledClass = isRowPreviewEligible(index) ? '' : ' preview-disabled-row'
                    if(targetConcept) {
                      const score = targetConcept?.search_meta?.search_normalized_score
                      return getCandidateBucket(score) + '-row' + disabledClass
                    } else
                      return 'unmatched-row' + disabledClass
                  }}
                />
              </div>
            </div>
        }
          <Dialog open={Boolean(bulkConfirm)} onClose={closeBulkConfirm} maxWidth='xs' fullWidth>
            <DialogTitle>{t('map_project.bulk_confirm_title')}</DialogTitle>
            <DialogContent>
              <Typography component='p' sx={{fontSize: '14px', color: 'surface.dark'}}>
                {t('map_project.bulk_confirm_body', {action: getBulkActionLabel(bulkConfirm?.action), count: bulkConfirm?.count || 0})}
              </Typography>
              {
                bulkConfirm?.action === 'map_type' &&
                  <Typography component='p' sx={{fontSize: '13px', color: 'surface.nv60', marginTop: '8px'}}>
                    {t('map_project.bulk_confirm_map_type', {mapType: bulkConfirm?.mapType || bulkMapType, count: bulkConfirm?.count || 0})}
                  </Typography>
              }
            </DialogContent>
            <DialogActions>
              <Button onClick={closeBulkConfirm} color='secondary' sx={{textTransform: 'none'}}>
                {t('common.cancel')}
              </Button>
              <Button onClick={onBulkActionConfirm} color='primary' variant='contained' sx={{textTransform: 'none'}}>
                {t('map_project.bulk_apply')}
              </Button>
            </DialogActions>
          </Dialog>
          <AutoMatchDialog
            open={matchDialog}
            onClose={() => setMatchDialog(false)}
            onSubmit={onGetCandidatesSubmit}
            {...{
              rowStatuses,
              autoMatchScope,
              setAutoMatchScope,
              selectedRowCount: selectedRowsCount,
              autoRunAIAnalysis,
              setAutoRunAIAnalysis: onAutoRunAIAnalysisChange,
              AIModels,
              AIModel,
              setAIModel,
              promptTemplates,
              promptTemplate,
              setPromptTemplate: onPromptTemplateChange,
              repoVersion,
              targetRepoState: getTargetRepoState(repoVersion, repoStatus, versionsStatus),
              onRetryTargetReads: retryTargetReads,
              retryTargetReadsWaiting: targetReadsRetryAt > 0,
              inAIAssistantGroup,
              aiAssistant,
              user,
              algosSelected,
              runnableAlgos,
              retrieveCandidates: autoRetrieveCandidates,
              setRetrieveCandidates: setAutoRetrieveCandidates,
              canSelectAIModel,
              eligibleRowIndexes: previewEligibleRowIndexes,
              matchAlgorithmIds,
              aiOnlyRowCounts,
              lookupTokenNeeded: needsSessionLookupToken(lookupConfig, getAPIURL()),
              onConfigure: onAutoMatchConfigure
            }}
          />
          {
            // A refusal's notice, or a read-only refusal's own sentence, in
            // place of the limit dialog's (OpenConceptLab/ocl_online#702).
            (previewLimit?.notice || previewLimit?.readOnly) ?
              <LimitNotice
                open
                onClose={() => setPreviewLimit(null)}
                notice={previewLimit.notice}
                detail={previewLimit.detail}
                errorCode={previewLimit.errorCode}
                capability={previewLimit.capability}
              /> :
            previewLimitQuota ?
              <QuotaDialog
                open
                onClose={() => setPreviewLimit(null)}
                errorCode={previewLimitQuota.errorCode}
                capability={previewLimit.capability}
                owner={previewLimit.owner}
                meter={previewLimitQuota.meter}
                surface={MAPPER_QUOTA_SURFACE[previewLimitQuota.meter]}
              /> :
              <PreviewLimitDialog
                open={Boolean(previewLimit)}
                onClose={() => setPreviewLimit(null)}
                errorCode={previewLimit?.errorCode}
                capability={previewLimit?.capability}
                owner={previewLimit?.owner}
                phase={previewLimit?.phase}
              />
          }
      </Paper>
      <Paper component="div" className={isSplitView ? 'col-xs-6 split padding-0 split-appear' : 'col-xs-6 padding-0'} sx={{boxShadow: 'none', p: 0, backgroundColor: WHITE, borderRadius: '10px', border: 'solid 0.3px', borderColor: 'surface.nv80', opacity: isSplitView ? 1 : 0, height: 'calc(var(--app-height) - 100px) !important', overflow: 'auto'}}>
        {
          isConfigureInSplitView ?
            <div className='col-xs-12'>
              {getConfigurationForm()}
            </div> :
          (
            rowIndex !== undefined ?
            <>
              <div className='col-xs-12' style={{padding: '8px 16px', minWidth: '500px'}}>
                <div className='col-xs-12 padding-0' style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                  <Typography component='span' sx={{fontSize: '20px', color: 'surface.dark', fontWeight: 600}}>
                    {t('map_project.mapping_decisions')}
                    <Chip sx={{padding: '0 6px', marginLeft: '12px'}} size='small' variant='outlined' {...VIEWS[getStateFromIndex(rowIndex)]} label={t('map_project.view_' + getStateFromIndex(rowIndex).toLowerCase())} />
                  </Typography>
                  <CloseIconButton color='secondary' onClick={onCloseDecisions} />
                </div>
                <MappingDecisionResult
                  conceptCache={conceptCache}
                  candidatesScore={candidatesScore}
                  targetConcept={targetConcept}
                  repoVersion={repoVersion}
                  inputLocale={inputLocale}
                  locales={filters.locale || ''}
                  row={row}
                  rowIndex={rowIndex}
                  repo={repo}
                  mapTypes={mapTypes}
                  allMapTypes={allMapTypes}
                  onMap={onMap}
                  proposed={proposed[rowIndex]}
                  columns={columns}
                  openConceptPanel={openConceptPanel}
                />
                <Divider sx={{width: '100%'}} />
                <DecisionSelector
                  selected={decisions[rowIndex]}
                  onChange={onDecisionChange}
                  disabledMap={!mapSelected[rowIndex]}
                  disabledPropsed={!proposed[rowIndex]?.id}
                />
                <Divider sx={{width: '100%'}} />
                <ReviewNote
                  value={notes[rowIndex]}
                  onChange={event => {
                    setNotes({...notes, [rowIndex]: event.target.value || ''})
                    scheduleAutoSave('note_change')
                  }}
                />
                <div className='col-xs-12' style={{padding: '0 0 8px 78px'}}>
                  <LockTooltip title={editLock}>
                  <Button size='small' disabled={Boolean(editLock) || rowStatuses.reviewed.includes(rowIndex) || decisions[rowIndex] === 'none' || !decisions[rowIndex]} startIcon={editLock ? <LockMark /> : undefined} color='primary' onClick={() => onReviewDone(true)} variant='contained' sx={{textTransform: 'none'}}>
                    {t('map_project.approve_and_next')}
                  </Button>
                  </LockTooltip>
                  <LockTooltip title={editLock}>
                  <Button size='small' disabled={Boolean(editLock) || rowStatuses.reviewed.includes(rowIndex) || decisions[rowIndex] === 'none' || !decisions[rowIndex]} startIcon={editLock ? <LockMark /> : undefined} color='primary' onClick={() => onReviewDone(false)} variant='outlined' sx={{textTransform: 'none', marginLeft: '8px'}}>
                    {t('map_project.approve')}
                  </Button>
                  </LockTooltip>
                  <LockTooltip title={editLock}>
                  <Button size='small' disabled={Boolean(editLock) || decisions[rowIndex] === 'none' || !decisions[rowIndex]} startIcon={editLock ? <LockMark /> : undefined} color='error' onClick={(event) => onDecisionChange(event, 'rejected')} variant='outlined' sx={{textTransform: 'none', marginLeft: '8px'}}>
                    {t('map_project.reject')}
                  </Button>
                  </LockTooltip>
                </div>
                <Divider sx={{width: '100%'}} />
                <div className='col-xs-12 padding-0'>
                  <Tabs
                    variant='fullWidth'
                    value={decisionTab}
                    onChange={onDecisionTabChange}
                  >
                    {
                      DECISION_TABS.map(_tab => {
                        return (
                          <Tab
                            sx={{padding: '2px 6px !important', textTransform: 'none', fontWeight: 'bold'}}
                            value={_tab}
                            key={_tab}
                            label={t('map_project.decision_tab_' + _tab)}
                          />
                        )
                      })
                    }
                  </Tabs>
                </div>
                {
                  decisionTab === 'propose' && isSplitView &&
                    <Propose
                      onChange={onProposedUpdate}
                      proposed={proposed[rowIndex]}
                      onSubmit={(event, state) => {
                        if(readOnlyRef.current)
                          return
                        if(state)
                          setProposed(prev => ({...prev, [rowIndex]: {...state}}))
                        onDecisionChange(event, 'propose')
                      }}
                      repo={repoVersion || repo}
                      row={row}
                      columns={columns}
                    />
                }
                {
                  decisionTab === 'candidates' && isSplitView && aiRowNotices[rowIndex] &&
                    <LimitNotice size='strip' notice={aiRowNotices[rowIndex]} onDismiss={() => closeAIRowNotice(rowIndex)} sx={{clear: 'both'}} />
                }
                {
                  decisionTab === 'candidates' && isSplitView &&
                    <Candidates
                      candidatesScore={candidatesScore}
                      rowIndex={rowIndex}
                      rowStage={rowStageRef.current[rowIndex]}
                      capacityWait={capacityWaits?.rows?.[rowIndex] || false}
                      throttle={rowThrottlesRef.current[rowIndex]}
                      rowState={rowMatchStateRef.current[rowIndex]}
                      conceptCache={conceptCache}
                      targetCanonical={buildProjectContext()?.target_repo?.canonical_url}
                      targetRelativeUrl={buildProjectContext()?.target_repo?.relative_url}
                      openConceptPanel={openConceptPanel}
                      showItem={showItem}
                      isSelectedForMap={isSelectedForMap}
                      onMap={onMap}
                      isLoading={isLoadingInDecisionView}
                      onFetchMore={onFetchMoreCandidates}
                      repoVersion={repoVersion}
                      onFetchRecommendation={fetchRecommendation}
                      analysis={analysis[rowIndex]}
                      columns={getValidColumns()}
                      facets={getFacetsForRow(rowIndex)}
                      appliedFacets={appliedFacets[rowIndex]}
                      defaultFilters={getAppliedFacetFromQueryParam(getFilters())}
                      filters={getFilters(rowIndex)}
                      setAppliedFacets={(filters) => {
                        setAppliedFacets(() => ({...appliedFacets, [rowIndex]: filters}))
                        fetchAllCandidatesForRow(null, 0, false, false, filters, true)
                      }}
                      inputLocale={inputLocale}
                      locales={filters.locale || ''}
                      models={AIModels}
                      selectedModel={AIModel}
                      onModelChange={setAIModel}
                      promptTemplates={promptTemplates}
                      promptTemplate={promptTemplate}
                      onPromptTemplateChange={onPromptTemplateChange}
                      onRefreshClick={onRefreshClick}
                      inAIAssistantGroup={inAIAssistantGroup}
                      algosSelected={algosSelected}
                      canSelectAIModel={canSelectAIModel}
                    />
                }
                {
                  decisionTab === 'search' && isSplitView &&
                    <Search
                      rowIndex={rowIndex}
                      onSearch={search}
                      repo={repo}
                      repoVersion={repoVersion}
                      concepts={searchedConcepts[rowIndex]}
                      response={searchResponse}
                      openConceptPanel={openConceptPanel}
                      showItem={showItem}
                      isSelectedForMap={isSelectedForMap}
                      onMap={onMap}
                      searchStr={searchStr}
                      setSearchStr={setSearchStr}
                      isLoading={isLoadingInDecisionView}
                      columns={getValidColumns()}
                      facets={getFacetsForRow(rowIndex)}
                      appliedFacets={appliedFacets[rowIndex]}
                      defaultFilters={getAppliedFacetFromQueryParam(getFilters())}
                      filters={getFilters()}
                      setAppliedFacets={(filters) => {
                        GAService.recordActionEvent('MapProject Search', 'search_filter_change')
                        setAppliedFacets({...appliedFacets, [rowIndex]: filters})
                        search(null, null, null, null, filters)
                      }}
                      inputLocale={inputLocale}
                      locales={filters.locale || ''}
                    />
                }
                {
                  decisionTab === 'discuss' && isSplitView &&
                    <Discuss logs={logs[rowIndex]} onAdd={comment => comment ? onComment(comment) : null} />
                }
              </div>
            </> :
              <ProjectLogs open={showProjectLogs} onClose={() => setShowProjectLogs(false) } logs={projectLogs} project={project} />
          )
        }
    </Paper>
    </Split>
      <Dialog open={Boolean(leaveTarget) && !leaveTarget.readOnlyEdits && isUnsavedNew && !isRunActive} onClose={() => !isSavingToLeave && setLeaveTarget(null)} maxWidth='xs' fullWidth>
        <DialogTitle>{t('map_project.leave_unsaved_title')}</DialogTitle>
        <DialogContent>
          <Typography component='p' sx={{fontSize: '14px', color: 'surface.dark'}}>
            {t('map_project.leave_unsaved_body')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLeaveTarget(null)} disabled={isSavingToLeave} color='secondary' sx={{textTransform: 'none'}}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onLeaveUnsaved} disabled={isSavingToLeave} color='error' sx={{textTransform: 'none'}}>
            {t('map_project.leave')}
          </Button>
          <Button onClick={onSaveAndLeave} disabled={isSavingToLeave} variant='contained' sx={{textTransform: 'none'}}>
            {t('map_project.save_and_leave')}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(leaveTarget?.readOnlyEdits)} onClose={() => setLeaveTarget(null)} maxWidth='xs' fullWidth>
        <DialogTitle>{t('map_project.leave_read_only_title')}</DialogTitle>
        <DialogContent>
          <Typography component='p' sx={{fontSize: '14px', color: 'surface.dark'}}>
            {t('map_project.leave_read_only_body')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLeaveTarget(null)} color='secondary' sx={{textTransform: 'none'}}>
            {t('map_project.stay')}
          </Button>
          <Button onClick={onLeaveUnsaved} color='error' variant='contained' sx={{textTransform: 'none'}}>
            {t('map_project.leave')}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(leaveTarget) && !leaveTarget.readOnlyEdits && (isRunActive || !isUnsavedNew)} onClose={() => setLeaveTarget(null)} maxWidth='xs' fullWidth>
        <DialogTitle>{t('map_project.leave_while_running_title')}</DialogTitle>
        <DialogContent>
          <Typography component='p' sx={{fontSize: '14px', color: 'surface.dark'}}>
            {t(getRunLeaveMessageKey({projectId: project?.id, readOnly: isReadOnly}))}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLeaveTarget(null)} color='secondary' sx={{textTransform: 'none'}}>
            {t('map_project.stay')}
          </Button>
          <Button onClick={onStopRunAndLeave} color='error' variant='contained' sx={{textTransform: 'none'}}>
            {t('map_project.stop_and_leave')}
          </Button>
        </DialogActions>
      </Dialog>
      {
        // Once the project is deleted, the dialog's own redirect leaves without asking.
        deleteProject && project?.id &&
          <MapProjectDeleteConfirmDialog open={deleteProject} onClose={() => setDeleteProject(false)} onDeleted={() => { autosaveSchedulerRef.current.cancel(); ownNavigationRef.current = true; refreshMapperQuotaCache() }} project={project} />
      }
      <ConceptDetailsPanel
        payload={showItem}
        onClose={() => setShowItem(false)}
        onMap={onMap}
        isSelectedForMap={isSelectedForMap}
        candidatesScore={candidatesScore}
        repoVersion={repoVersion}
        effectiveLocales={[
          ...(inputLocale ? [inputLocale] : []),
          ...((filters?.locale || '').split(',').map(s => s.trim()).filter(Boolean))
        ]}
      />

      <ImportToCollection
        onImport={onImport}
        rowStatuses={rowStatuses}
        open={openImportToCollection}
        onClose={() => setOpenImportToCollection(false)}
      />
    </div>
    </EditLockContext.Provider>
  )
}

export default MapProject;
