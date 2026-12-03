import React, { useEffect } from 'react'
import { getLoginURL, logoutUser } from '../../common/utils'

const SigninRedirect = props => {
  useEffect(() => {
    const queryParams = new URLSearchParams(props.location?.search)
    const returnTo = queryParams.get('returnTo')
    if(queryParams.get('switch') === 'true') {
      // Someone else is signed in, and Keycloak would sign them in again: sign
      // them out first. The kept id_token can be the last person's, so a new one
      // is asked for, and the sign-in after it comes back to this tab's address.
      localStorage.removeItem('id_token')
      window.history.replaceState(null, '', returnTo)
      logoutUser(true, true)
    } else
      getLoginURL(returnTo).then(url => { window.location.href = url })
  }, [])

  return <h4>Redirecting...</h4>
}

export default SigninRedirect
