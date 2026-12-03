import React from 'react'

// Keeps a box off while what it turns on is unavailable, and puts it back as
// the user left it once that's available again. Before paint, so it never
// shows ticked while it's unavailable.
const useOffWhileUnavailable = ({open, unavailable, checked, setChecked}) => {
  const wasCheckedRef = React.useRef(false)
  React.useLayoutEffect(() => {
    if(!open)
      return
    if(unavailable && checked) {
      wasCheckedRef.current = true
      setChecked(false)
    } else if(!unavailable && wasCheckedRef.current) {
      wasCheckedRef.current = false
      setChecked(true)
    }
  }, [open, unavailable, checked])
}

export default useOffWhileUnavailable
