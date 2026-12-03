/*eslint no-process-env: 0*/
import React from 'react';
import { Route, Switch, withRouter } from 'react-router-dom';
import {
  isLoggedIn, refreshCurrentUserCache, getLoginURL, isOtherOCLClientURL, isRedirectingToLoginViaReferrer,
  getEnv, signInWait
} from '../../common/utils';
import GAService from '../../services/GAService';
import { silentSignIn, isSSOSessionEnabled, settleForcedSignOut } from '../../common/ssoSession';
import Error404 from '../errors/Error404';
import Error403 from '../errors/Error403';
import Error401 from '../errors/Error401';
import WaitListing from '../errors/WaitListing'
import NetworkError from '../errors/NetworkError'
import ThrottlingError from '../errors/ThrottlingError'
import ErrorBoundary from '../errors/ErrorBoundary';
import CheckAuth from './CheckAuth'
import Footer from './Footer';
import DocumentTitle from "./DocumentTitle"
import SigninRedirect from './SigninRedirect'
import SignInAgainDialog, { SignedIn, SIGNED_IN_PATH } from './SignInAgainDialog'
import './App.scss';
import { hotjar } from 'react-hotjar';
import APIService from '../../services/APIService'
import Header from './Header';
import OIDLoginCallback from '../users/OIDLoginCallback';
import { OperationsContext } from './LayoutContext';
import Alert from '../common/Alert';
import MapProjectRoute from '../map-projects/MapProjectRoute'
import MapProjectsRedirect from '../map-projects/MapProjectsRedirect'
import { useTranslation } from 'react-i18next';

const AuthenticationRequiredRoute = ({component: Component, ...rest}) => {
  const { toggles } = React.useContext(OperationsContext);
  const env = getEnv()
  return (
    <Route
      {...rest}
      render={
        props =>
        // A page with work to lose stays while it waits for a sign-in.
        (isLoggedIn() || signInWait.keepsPage()) ?
          <Component {...props} /> :
          isRedirectingToLoginViaReferrer(props.location) ?
          <CheckAuth /> :
          ((toggles?.MAPPER_WAITLIST_TOGGLE === true || ['staging', 'production', 'development'].includes(env)) ? <WaitListing /> : <Error401 />)
      }
    />
  )
}

const App = props => {
  const { t } = useTranslation();
  const [startupError, setStartupError] = React.useState(null)
  const [throttlingError, setThrottlingError] = React.useState(null)
  const { alert, setAlert, setToggles } = React.useContext(OperationsContext);
  const [authVersion, setAuthVersion] = React.useState(0)
  const silentCheckRunning = React.useRef(false)
  const setupHotJar = () => {
    /*eslint no-undef: 0*/
    const HID = window.HOTJAR_ID || process.env.HOTJAR_ID
    if(HID)
      hotjar.initialize(HID, 6);
  }

  const fetchToggles = async () => {
    return new Promise(resolve => {
      APIService.toggles().get().then(response => {
        if(response === 'Network Error')
          setStartupError({ type: 'network' })
        else if(response?.status !== 429) {
          setToggles(response.data)
          resolve();
        }
      });
    });
  }

  const addLogoutListenerForAllTabs = () => window.addEventListener(
    "storage",
    event => {
      if(event.key === 'token' && event.newValue)
        signInWait.signedInElsewhere()
      else if(event.key === 'token' && signInWait.keepsPage())
        signInWait.signedOutElsewhere()
      else if(event.key === 'token') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if(!localStorage?.server)
          window.location = '/';
      }
    });

  const forceLoginUser = () => {
    const { search, hash, pathname } = props.location
    const queryParams = new URLSearchParams(search)
    const referrer = queryParams.get('referrer')
    if(isLoggedIn()) {
      if(hash?.startsWith('#/') && !pathname.startsWith('/oidc/login'))
        props.history.replace(pathname + search)
    } else if(isOtherOCLClientURL(referrer) && !isLoggedIn()) {
      const parts = hash ? hash.split('?') : referrer.split('?')
      let params = new URLSearchParams(parts[1])
      if(params.get('auth') === 'true') {
        getLoginURL(window.location.origin + pathname).then(url => { window.location.href = url })
      }
    }
  }

  const trySilentSignIn = () => {
    if(silentCheckRunning.current || isLoggedIn() || !isSSOSessionEnabled() || signInWait.keepsPage())
      return
    if(/^\/(oidc\/login|signin|signup|signed-in)(\/|$)/i.test(window.location.pathname))
      return
    silentCheckRunning.current = true
    silentSignIn(body => APIService.users().appendToUrl('oidc/code-exchange/').post(body).then(res => res.data)).then(tokens => {
      if(!tokens || isLoggedIn())
        return
      localStorage.removeItem('server_configs')
      localStorage.setItem('token', tokens.access_token)
      localStorage.setItem('id_token', tokens.id_token)
      settleForcedSignOut()
      refreshCurrentUserCache(() => setAuthVersion(version => version + 1))
    }).finally(() => { silentCheckRunning.current = false })
  }

  React.useEffect(() => {
    trySilentSignIn()
    const onVisible = () => {
      if(document.visibilityState === 'visible')
        trySilentSignIn()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  React.useEffect(() => {
    const unsubscribe = APIService.onThrottle(details => {
      setThrottlingError(details)
    })

    forceLoginUser()
    fetchToggles()
    addLogoutListenerForAllTabs()
    GAService.recordPageView()
    setupHotJar()

    return () => unsubscribe()
  }, [])

  const clearThrottlingError = React.useCallback(() => {
    setThrottlingError(null)
    setAlert({
      severity: 'success',
      message: t('errors.throttled.ended'),
      duration: 4000,
    })
  }, [setAlert, t])

  return (
    <div key={authVersion}>
      <DocumentTitle/>
      <Header>
        <ErrorBoundary>
          <main className='content'>
            {startupError?.type === 'network' ? (
              <NetworkError />
            ) : (
              <React.Fragment>
                <Switch>
                  <Route exact path="/signin" component={SigninRedirect} />
                  <Route exact path="/oidc/login" component={OIDLoginCallback} />
                  <Route exact path={SIGNED_IN_PATH} component={SignedIn} />
                  <AuthenticationRequiredRoute exact path='/' component={MapProjectsRedirect} />
                  <AuthenticationRequiredRoute exact path='/map-projects' component={MapProjectsRedirect} />
                  <AuthenticationRequiredRoute exact path='/map-projects/new' component={MapProjectRoute} />
                  <AuthenticationRequiredRoute exact path='/:ownerType/:owner/map-projects/:projectId' component={MapProjectRoute} />
                  <Route exact path='/403' component={Error403} />
                  <Route component={Error404} />
                </Switch>
                {throttlingError && (
                  <ThrottlingError
                    retryAfter={throttlingError.retryAfter}
                    limitType={throttlingError.limitType}
                    onExpire={clearThrottlingError}
                  />
                )}
              </React.Fragment>
            )}
            <Alert message={alert?.message} onClose={() => setAlert(false)} severity={alert?.severity} duration={alert?.duration} action={alert?.action} />
          </main>
        </ErrorBoundary>
        <Footer {...props} />
      </Header>
      <SignInAgainDialog />
    </div>
  );
}

export default withRouter(App);
