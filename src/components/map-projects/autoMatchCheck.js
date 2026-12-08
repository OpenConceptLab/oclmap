// Checkpoints for the Mapper (OpenConceptLab/ocl_online#465, #517). The app
// imports them as '@openconceptlab/oclmap-extensions'; webpack resolves that
// name to an installed package when there is one, and to this file otherwise.
//
// useAutoMatchCheck receives what the user has selected in the dialog:
// {open, autoMatchScope, rowsToMatchCount, totalRows, retrieveCandidates,
//  matchAlgorithmCount, runAI, isAIOnly, aiRowsToAnalyse, inAIAssistantGroup,
//  aiAssistant, user}
// where user is the signed-in person with the capabilities and permissions they
// have on this project, and user.ownerAccess what the API said about its owner,
// when it did (capabilityNote.js). aiAssistant is {usage, projectId, apiURL}: what the connected OCL AI
// Assistant last reported for the open project ({meter, used}, or null), the
// project's id (none until it's saved) and the OCL API the user is signed in
// to. It returns {summary: ReactNode | null, notices: [{key, severity, text,
// confirm?, blocks?} or {key, notice}], aiUnavailable?}: a summary shown next
// to Submit; notices that can ask the user to confirm or block the run, or that
// are a service's finished notice (common/limitNotice.js); and whether the OCL
// AI Assistant can't be used now, which turns its box off. Here it adds nothing
// and never blocks.
// eslint-disable-next-line no-unused-vars
const useAutoMatchCheck = selection => ({summary: null, notices: []})

// Whether the OCL AI Assistant may start ticked when the dialog opens.
export const aiOnByDefault = () => true

// The most rows a run may include, given {matchAlgorithmCount, user}, or null for
// all of the rows in its scope. A run takes its scope's first rows.
// eslint-disable-next-line no-unused-vars
export const getMaxRunRows = run => null

// The most rows per matching request, and requests in flight per algorithm,
// that the user can set in the form: {batchSize, concurrentRequests}. A saved
// project runs within them too. `user` is as above. Here, the form's full range.
// eslint-disable-next-line no-unused-vars
export const getMapperSettings = user => ({batchSize: 1000, concurrentRequests: 50})

// The `user` above, given {user, ownerAccess, isSaved}: the signed-in person,
// what the API said about the project's owner (common/capabilityNote.js), or null
// when it said nothing, and whether the project is saved. Here, the owner's
// capabilities and permissions as the API sent them.
// eslint-disable-next-line no-unused-vars
export const getProjectUser = ({user, ownerAccess, isSaved}) => user && ownerAccess ? {
  ...user, capabilities: ownerAccess.capabilities, permissions: ownerAccess.permissions, ownerAccess
} : user

export default useAutoMatchCheck
