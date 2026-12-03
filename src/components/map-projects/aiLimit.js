// What a limit does to one Auto Match run's AI step: the rows it leaves
// without a result, and the refusal to tell the user about, once, when the
// step ends. A refusal scoped to its request skips its row, and another may
// still go through. Any other stops the step, and the rest aren't asked.
export const createAILimit = () => {
  const rows = new Set()
  let refusal = null
  let stopped = false
  return {
    refuse: (body, rowIndex) => {
      // The latest one has the latest count. The one that stopped the step is
      // the last.
      refusal = body
      rows.add(rowIndex)
      stopped = stopped || body?.scope !== 'request'
    },
    skip: rowIndex => rows.add(rowIndex),
    isStopped: () => stopped,
    getRefusal: () => refusal,
    getRows: () => [...rows].sort((a, b) => a - b),
  }
}

// A notice for the end of a run waits for the one that's open, so neither
// takes the other's place unread.
export const openAfter = (open, next) => open ? {...open, next: openAfter(open.next, next)} : next

export const getNextAfter = open => open?.next || null
