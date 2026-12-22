// What the row's AI Assistant button offers. A locked project (`lock`, its
// tooltip: read-only, or its access still being checked;
// OpenConceptLab/ocl_online#424, #992) runs no new analysis, since that
// changes the project, while an analysis already there stays viewable.
// - offerExistingAnalysis: the button opens a menu (or panel) with "View
//   existing analysis" first;
// - canRun: a new analysis may be run from it;
// - isDisabled: the button itself can't be pressed;
// - isLocked: it's disabled for the lock alone, so it says why on hover.
export const getAIAssistantButtonState = ({lock, disabled, isInProgress, hasExistingAnalysis, isAnalysisOpen, inPanel = false}) => {
  const offerExistingAnalysis = Boolean(hasExistingAnalysis) && !isAnalysisOpen
  const isLocked = Boolean(lock) && !offerExistingAnalysis
  // the panel opens while an analysis runs, to show its progress; the split
  // button doesn't
  const isBusy = !inPanel && Boolean(isInProgress)
  return {
    offerExistingAnalysis,
    canRun: !lock,
    isDisabled: Boolean(disabled) || isBusy || isLocked,
    isLocked,
  }
}
