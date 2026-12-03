// What a limit does to one Auto Match run's AI step: the rows it leaves
// without a result, and the refusal to tell the user about, once, when the
// step ends. A refusal scoped to its request skips its row, and another may
// still go through. Any other stops the step, and the rest aren't asked.
export const createAILimit = () => {
  const rows = new Set()
  let refusal = null
  let refusedRow = null
  let stopped = false
  let answeredSince = false
  return {
    refuse: (body, rowIndex) => {
      refusal = body
      refusedRow = rowIndex
      rows.add(rowIndex)
      stopped = stopped || body?.scope !== 'request'
      answeredSince = false
    },
    skip: rowIndex => rows.add(rowIndex),
    answer: rowIndex => {
      rows.delete(rowIndex)
      answeredSince = true
    },
    // The refused row to ask for again before telling the user, or null: a row
    // that went through since used some of what the refusal says is left.
    // Another refusal costs nothing and has the current count.
    getRowToAskAgain: () => answeredSince ? refusedRow : null,
    isStopped: () => stopped,
    getRefusal: () => rows.size ? refusal : null,
    getRows: () => [...rows].sort((a, b) => a - b),
  }
}
