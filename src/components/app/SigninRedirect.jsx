import React, { useEffect } from 'react'
import { getLoginURL, logoutUser } from '../../common/utils'
import { takePersonSwitch } from '../../common/ssoSession'
import { SIGN_IN_TAB } from './SignInAgainDialog'

const SigninRedirect = props => {
  useEffect(() => {
    const queryParams = new URLSearchParams(props.location?.search)
    const returnTo = queryParams.get('returnTo')
    if(window.name === SIGN_IN_TAB && takePersonSwitch()) {
      // Someone else is signed in, and Keycloak would sign them in again: sign
      // them out first. The sign-in after it comes back to this tab's address.
      window.history.replaceState(null, '', returnTo)
      logoutUser(true, true)
    } else
      getLoginURL(returnTo).then(url => { window.location.href = url })
  }, [])

  return <h4>Redirecting...</h4>
}

export default SigninRedirect
