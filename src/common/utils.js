/*eslint no-process-env: 0*/
import 'core-js/features/url-search-params';
import React from 'react';
import Mark from 'mark.js';
import moment from 'moment';
import { Tooltip } from '@mui/material';
import {
  filter, difference, compact, find, reject, intersectionBy, size, keys, omitBy, isEmpty,
  get, includes, map, isArray, values, pick, sortBy, zipObject, orderBy, isObject, merge,
  uniqBy, cloneDeep, isEqual, without, capitalize, last, nth, uniq, flatten, pickBy, upperFirst
} from 'lodash';
import {
  DATE_FORMAT, TIME_FORMAT, DATETIME_FORMAT, OCL_SERVERS_GROUP, OCL_FHIR_SERVERS_GROUP, HAPI_FHIR_SERVERS_GROUP,
  OPENMRS_URL, DEFAULT_FHIR_SERVER_FOR_LOCAL_ID, OPERATIONS_PANEL_GROUP
} from './constants';
import axios from 'axios';
import APIService from '../services/APIService';
import GAService from '../services/GAService';
import { requestWithCapacityRetry } from '../services/capacity'
import { ensureIdToken, prepareSignOut, settleForcedSignOut, renewSessionSilently, silentSignIn } from './ssoSession';
import { createSignInWait } from './signInWait';
import { SERVER_CONFIGS } from './serverConfigs';
import { legacyHashRoute, isSameSitePath } from './history';
import { resolveV3URL, resolveIntegratedV3URL } from './appUrls';
import { getAIAssistantUsage, keepAIAssistantUsage, refreshAIAssistantUsage } from './aiAssistantUsage';

export const currentPath = () => window.location.pathname;

export const isAtGlobalSearch = () => currentPath().startsWith('/search') || isAtRoot();

export const isAtRoot = () => currentPath() === '/';

export const formatDate = date => moment(date).format(DATE_FORMAT);
export const formatTime = date => moment(date).format(TIME_FORMAT);
export const formatDateTime = date => moment(date).format(DATETIME_FORMAT);

export const formatWebsiteLinkTruncated = (value, style, text) => {
  if(value && value.trim()) {
    let href = value.trim();
    if(!href.startsWith('http://') && !href.startsWith('https://'))
      href = 'https://' + href;

    const label = text || value.trim()

    return (
      <Tooltip title={label}>
        <a
          target='_blank'
          rel="noopener noreferrer"
          href={href}
          className="ellipsis-text"
          style={merge({width: 'auto', display: 'inline-block'}, (style || {}))}>
          {label}
        </a>
      </Tooltip>
    );
  }
  return '';
}

export const getIndirectMappings = (mappings, concept_url) => filter(mappings, {to_concept_url: concept_url});

export const getDirectMappings = (mappings, concept_url) => filter(mappings, {from_concept_url: concept_url});

export const getDirectExternalMappings = (mappings, concept_url) => filter(mappings, mapping => Boolean(mapping.from_concept_url === concept_url && mapping.external_id));

export const getLinkedQuestions = (mappings, concept_url) => filter(mappings, {to_concept_url: concept_url, map_type: 'Q-AND-A'});

export const getLinkedAnswers = (mappings, concept_url) => filter(mappings, {from_concept_url: concept_url, map_type: 'Q-AND-A'});

export const getSetParents = (mappings, concept_url) => filter(mappings, {to_concept_url: concept_url, map_type: 'CONCEPT-SET'});

export const getSetMembers = (mappings, concept_url) => filter(mappings, {from_concept_url: concept_url, map_type: 'CONCEPT-SET'});

export const getMappingsDistributionByMapType = (mappings, concept_url) => {
  const linkedQuestions = getLinkedQuestions(mappings, concept_url);
  const linkedAnswers = getLinkedAnswers(mappings, concept_url);
  const setParents = getSetParents(mappings, concept_url);
  const setMembers = getSetMembers(mappings, concept_url);
  const directExternalMappings = getDirectExternalMappings(
    difference(mappings, [...linkedAnswers, ...linkedQuestions, ...setParents, ...setMembers]),
    concept_url
  );
  const directInternalMappings = getDirectMappings(
    difference(mappings, [...linkedAnswers, ...linkedQuestions, ...setParents, ...setMembers, ...directExternalMappings]),
    concept_url
  );
  const indirectMappings = getIndirectMappings(
    difference(mappings, [...linkedAnswers, ...linkedQuestions, ...setParents, ...setMembers, ...directExternalMappings, ...directInternalMappings]),
    concept_url
  );

  return {
    'Linked Question': linkedQuestions,
    'Linked Answers': linkedAnswers,
    'Set Parent': setParents,
    'Set Members': setMembers,
    'Direct External Mapping': directExternalMappings,
    'Direct Internal Mapping': directInternalMappings,
    'Inverse Mapping': indirectMappings,
  }
}

export const getAPIURL = () => {
  const savedConfigs = getSelectedServerConfig();
  /*eslint no-undef: 0*/
  return get(savedConfigs, 'url') || window.API_URL || process.env.API_URL;
}

export const toFullAPIURL = uri => getAPIURL() + uri;

export const toRelativeURL = url => url.replace(getAPIURL(), '');

export const copyToClipboard = copyText => {
  if(copyText)
    navigator.clipboard.writeText(copyText);
}

export const copyURL = url => copyToClipboard(url, 'Copied URL to clipboard!');

export const toParentURI = uri => uri.split('/').splice(0, 5).join('/') + '/';
export const toParentVersionURI = uri => uri.split('/').splice(0, 6).join('/') + '/';

export const toOwnerURI = uri => uri && uri.split('/').splice(0, 3).join('/') + '/';

export const headFirst = versions => compact([find(versions, version => (version.version || version.id) === 'HEAD'), ...reject(versions, version => (version.version || version.id) === 'HEAD')]);

// A page that waits for a sign-in is still its person's (getCurrentUser), but the
// browser's token can be dead, or someone else's: nothing may use it.
export const currentUserToken = () => signInWait.isWaiting() ? undefined : localStorage.token;

export const isLoggedIn = () => signInWait.isWaiting() || Boolean(localStorage.token);

export const getCurrentUser = () => {
  const waitingPerson = signInWait.getWaitingPerson()
  if(waitingPerson)
    return waitingPerson

  const data = localStorage.user;
  if(data)
    return JSON.parse(data);

  return null;
};

export const getCurrentUserOrgs = () => {
  const user = getCurrentUser()
  return sortOrgs(user?.subscribed_orgs)
};

export const sortOrgs = orgs => {
  return [
    ...orderBy(filter(orgs, 'logo_url'), [org => org?.id?.toLowerCase()], 'asc'),
    ...orderBy(reject(orgs, 'logo_url'), [org => org?.id?.toLowerCase()], 'asc')
  ]
}

export const getCurrentUserUsername = () => get(getCurrentUser(), 'username');

export const nonEmptyCount = (object, attributes) => size(intersectionBy(keys(omitBy(object, val => (isEmpty(val) || includes(['none', 'None'], val)))), attributes));

export const isCurrentUserMemberOf = orgId => Boolean(orgId && includes(map(getCurrentUserOrgs(), 'id'), orgId));

export const canAccessUser = username => {
  const currentUser = getCurrentUser()
  return currentUser?.is_staff || currentUser?.username === username
}

export const canEditUser = username => getCurrentUser()?.username === username

export const defaultDeletePin = (service, callback) => {
  if(service) {
    service.delete().then(response => {
      if(callback && get(response, 'status') === 204)
        callback();
    });
  }
}

export const isAdminUser = () => {
  const currentUser = getCurrentUser();
  return get(currentUser, 'is_staff') || get(currentUser, 'is_superuser');
}

export const isSuperuser = () => get(getCurrentUser(), 'is_superuser');

export const toObjectArray = obj => isEmpty(obj) ? [] : map(keys(obj), k => pick(obj, k));

export const sortObjectBy = (obj, comparator) => {
  const _keys = sortBy(keys(obj), key => comparator ? comparator(obj[key], key) : key);
  return zipObject(_keys, map(_keys, key => obj[key]));
}

export const arrayToObject = arr => {
  if(isEmpty(arr))
    return {};

  return arr.reduce((prev, curr) => {
    if(curr.key)
      prev[curr.key] = curr.value;
    return prev;
  }, {});
}

export const currentUserHasAccess = () => hasAccessToURL(window.location.pathname)

export const hasAccessToURL = url => {
  if(!isLoggedIn())
    return false;
  if(isAdminUser())
    return true;

  if(!url)
    return false;

  const url_parts = compact(url.split('/'));

  const ownerType = url_parts[0];
  const owner = url_parts[1];
  if(!owner || !ownerType)
    return false;

  const currentUser = getCurrentUser();
  if(ownerType === 'users')
    return currentUser?.username === owner;
  if(ownerType === 'orgs')
    return isSubscribedTo(owner);

  return false;
}

export const isSubscribedTo = org => Boolean(org && includes(map(get(getCurrentUser(), 'subscribed_orgs'), 'id'), org));

export const getCurrentURL = () => window.location.href.replace(new RegExp('/$'), '');

export const downloadObject = (obj, format, filename) => {
  const data = new Blob([obj], {type: format});
  downloadFromURL(window.URL.createObjectURL(data), filename);
}

export const downloadFromURL = (url, filename) => {
  const tempLink = document.createElement('a');
  tempLink.href = url;
  tempLink.setAttribute('download', filename);
  tempLink.click();
}

export const arrayToCSV = objArray => {
  const array = typeof objArray !== 'object' ? JSON.parse(objArray) : objArray;
  let str = `${Object.keys(array[0]).map(value => `"${value}"`).join(",")}` + '\r\n';

  return array.reduce((str, next) => {
    str += `${Object.values(next).map(value => isObject(value) ? `"${JSON.stringify(value)}"` : `"${value}"`).join(",")}` + '\r\n';
    return str;
  }, str);
}

export const refreshCurrentUserCache = (callback, onFailure) => {
  APIService.user().get(null, null, USER_CACHE_QUERY).then(response => {
    if(response?.status === 200) {
      localStorage.setItem('user', JSON.stringify(response.data));
      if(callback) callback(response);
    } else if(onFailure)
      onFailure(response);
  });
}

export const refreshCurrentUserCapabilitiesCache = callback => {
  APIService.user().get(null, null, {includeCapabilities: true}).then(response => {
    if(response.status === 200) {
      const currentUser = getCurrentUser()
      if(currentUser) {
        const updates = {};
        ['capabilities', 'permissions'].forEach(key => {
          if(response.data && Object.prototype.hasOwnProperty.call(response.data, key))
            updates[key] = response.data[key]
        })
        localStorage.setItem('user', JSON.stringify({...currentUser, ...updates}));
      }
      if(callback) callback(response);
    }
  });
}

// Asks the OCL AI Assistant what it has counted for this person
// (OpenConceptLab/ocl_online#641).
// Refreshes the capabilities and, beside them, the OCL AI Assistant's usage
// report, which is asked for only with the OCL AI Assistant permission: if the
// cached permissions lacked it, it's asked for again once fresh ones arrive.
// `usage: false` skips the report, which is the one for map project `project`
// (none for a project not saved yet). Each callback runs when its part changed.
export const refreshCapabilitiesAndAIAssistantUsage = ({onCapabilities, onUsage, usage = true, project}) => {
  const hadAIAssistant = hasCapability(getCurrentUser(), 'users.mapper_ai_assistant')
  refreshCurrentUserCapabilitiesCache(() => {
    onCapabilities()
    if(usage && !hadAIAssistant)
      refreshAIAssistantUsageCache(onUsage, project)
  })
  if(usage)
    refreshAIAssistantUsageCache(onUsage, project)
}

export const refreshAIAssistantUsageCache = (callback, project) => {
  const user = getCurrentUser()
  if(!hasCapability(user, 'users.mapper_ai_assistant'))
    return
  refreshAIAssistantUsage({
    get: axios.get,
    storage: localStorage,
    baseURL: window.AI_ASSISTANT_API_URL || process.env.AI_ASSISTANT_API_URL,
    token: currentUserToken(),
    username: user?.username,
    project,
  }).then(changed => changed && callback && callback())
}

// Keeps the usage an OCL AI Assistant reply carries for `username`, the person
// signed in when the request was sent, and `project`, the map project it named.
// Returns whether it kept one.
export const keepAIAssistantUsageFromReply = (reply, username, project) => keepAIAssistantUsage(localStorage, username, reply, project)

export const replaceCurrentUserCacheWith = data => localStorage.setItem('user', JSON.stringify(data));

export const formatByteSize = bytes => {
  if(bytes < 1024) return bytes + " bytes";
  else if(bytes < 1048576) return(bytes / 1024).toFixed(3) + " KB";
  else if(bytes < 1073741824) return(bytes / 1048576).toFixed(3) + " MB";
  else return(bytes / 1073741824).toFixed(3) + " GB";
};


export const memorySizeOf = (obj, format=true) => {
  var bytes = 0;

  const sizeOf = obj => {
    if(obj !== null && obj !== undefined) {
      switch(typeof obj) {
        case 'number':
          bytes += 8;
          break;
        case 'string':
          bytes += obj.length * 2;
          break;
        case 'boolean':
          bytes += 4;
          break;
        case 'object':
          var objClass = Object.prototype.toString.call(obj).slice(8, -1);
          if(objClass === 'Object' || objClass === 'Array') {
            for(var key in obj) {
              if(!Object.prototype.hasOwnProperty.call(obj, key)) continue;
              sizeOf(obj[key]);
            }
          } else bytes += obj.toString().length * 2;
          break;
      }
    }
    return bytes;
  };


  const byteSize = sizeOf(obj);

  if(format)
    return formatByteSize(byteSize);

  return byteSize;
};

export const getCurrentUserCollections = callback => {
  const username = getCurrentUserUsername();
  if(username) {
    APIService
      .users(username)
      .collections()
      .get(null, null, {limit: 1000, includeSummary: true})
      .then(response => isArray(response.data) ? callback(response.data) : false);
    APIService
      .users(username)
      .orgs()
      .appendToUrl('collections/')
      .get(null, null, {limit: 1000, includeSummary: true})
      .then(response => isArray(response.data) ? callback(response.data) : false);
  }
}

export const getCurrentUserSources = callback => {
  const username = getCurrentUserUsername();
  if(username) {
    APIService
      .users(username)
      .sources()
      .get(null, null, {limit: 1000, includeSummary: true})
      .then(response => isArray(response.data) ? callback(response.data) : false);
    APIService
      .users(username)
      .orgs()
      .appendToUrl('sources/')
      .get(null, null, {limit: 1000, includeSummary: true})
      .then(response => isArray(response.data) ? callback(response.data) : false);
  }
}

export const isValidPassword = (password, strength, minStrength = 3) => {
  return Boolean(
    password &&
    strength >= minStrength &&
    password.length >= 8 &&
    password.match(new RegExp(/(?=.*[0-9])(?=.*[a-zA-Z])(?=\S+$)./g))
  );
}

export const getUserInitials = user => {
  user = user || getCurrentUser();
  if(!user)
    return '';

  let result = '';
  const first_name = get(user, 'first_name', '').trim();
  const last_name = get(user, 'last_name', '').trim();
  const username = user.username;
  const hasValidFirstName = first_name && first_name !== '-';
  const hasValidLastName = last_name && last_name !== '-';
  if(!hasValidFirstName && !hasValidLastName && username)
    result = username.slice(0, 2);
  if(hasValidFirstName)
    result = first_name[0];
  if(hasValidLastName)
    result += last_name[0];
  if(result.length == 1 && hasValidFirstName)
    result += first_name[1];

  return result.toUpperCase();
}

export const jsonifySafe = data => {
  if(!data)
    return data;

  try {
    return JSON.parse(data);
  } catch (err) {
    return data;
  }
}

export const getSelectedServerConfig = () => {
  const serverConfig = localStorage.getItem('server');
  if(serverConfig)
    return JSON.parse(serverConfig);
}

export const getAppliedServerConfig = () => {
  const selectedConfig = getSelectedServerConfig();

  if(selectedConfig)
    return selectedConfig;

  const APIURL = window.API_URL || process.env.API_URL;
  return find(SERVER_CONFIGS, {url: APIURL});
}

export const isServerSwitched = () => {
  const selectedServer = getSelectedServerConfig()
  return selectedServer && selectedServer.id !== getDefaultServerConfig()?.id;
};

export const getDefaultServerConfig = () => {
  const APIURL = window.API_URL || process.env.API_URL;
  return find(SERVER_CONFIGS, {url: APIURL});
}

export const getLocalFHIRServerConfig = () => find(SERVER_CONFIGS, {type: 'fhir', local: true});
export const getDefaultFHIRServerConfig = () => find(SERVER_CONFIGS, {id: DEFAULT_FHIR_SERVER_FOR_LOCAL_ID});

export const getFHIRServerConfigFromCurrentContext = () => {
  const server = getAppliedServerConfig();
  if(server.type === 'fhir')
    return server;
  if(server.fhirServerId)
    return find(SERVER_CONFIGS, {type: 'fhir', id: server.fhirServerId});
  if(server.local)
    return getLocalFHIRServerConfig() || getDefaultFHIRServerConfig();
}

// Matches the group's exact name, never a group whose name contains it
// (OpenConceptLab/ocl_online#517).
export const hasAuthGroup = (user, groupName) => Boolean(user?.auth_groups?.includes(groupName))

export const canViewOperationsPanel = () => {
  const user = getCurrentUser()

  return Boolean(
    get(user, 'is_staff') ||
    hasAuthGroup(user, OPERATIONS_PANEL_GROUP)
  )
}

export const isFHIRServer = () => get(getAppliedServerConfig(), 'type') === 'fhir';

export const isConcept = uri => Boolean(uri.match('/concepts/'));
export const isMapping = uri => Boolean(uri.match('/mappings/'));


// https://stackoverflow.com/questions/10420352/converting-file-size-in-bytes-to-human-readable-string
/**
 * Format bytes as human-readable text.
 *
 * @param bytes Number of bytes.
 * @param si True to use metric (SI) units, aka powers of 1000. False to use
 *           binary (IEC), aka powers of 1024.
 * @param dp Number of decimal places to display.
 *
 * @return Formatted string.
 */
export const humanFileSize = (bytes, si=false, dp=1) => {
  const thresh = si ? 1000 : 1024;

  if (Math.abs(bytes) < thresh) {
    return bytes + ' B';
  }

  const units = si
              ? ['KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
              : ['KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB', 'ZiB', 'YiB'];
  let u = -1;
  const r = 10**dp;

  do {
    bytes /= thresh;
    ++u;
  } while (Math.round(Math.abs(bytes) * r) / r >= thresh && u < units.length - 1);


  return bytes.toFixed(dp) + ' ' + units[u];
}

export const getServerConfigsForCurrentUser = () => {
  if(isAdminUser())
    return SERVER_CONFIGS;

  const defaultConfig = getDefaultServerConfig();
  const appliedConfig = getAppliedServerConfig();

  let eligible = [];
  if(isLoggedIn()) {
    const { auth_groups } = getCurrentUser();
    if(includes(auth_groups, OCL_SERVERS_GROUP))
      eligible = [...eligible, ...filter(SERVER_CONFIGS, {type: 'ocl'})];
    if(includes(auth_groups, OCL_FHIR_SERVERS_GROUP))
      eligible = [...eligible, ...filter(SERVER_CONFIGS, {type: 'fhir', hapi: false})];
    if(includes(auth_groups, HAPI_FHIR_SERVERS_GROUP))
      eligible = [...eligible, ...filter(SERVER_CONFIGS, {type: 'fhir', hapi: true})];
  } else {
    eligible = JSON.parse(localStorage.getItem('server_configs')) || [];
  }

  eligible = compact([defaultConfig, appliedConfig, ...eligible]);
  return uniqBy(eligible, 'id');
}

export const arrayToSentence = (arr, separator, lastSeparator=' and ') => {
  if(arr.length <= 2)
    return arr.join(lastSeparator);

  const newArr = cloneDeep(arr);
  newArr.push( `${lastSeparator}${newArr.pop()}`);
  return newArr.join(separator);
}

export const generateRandomString = () => Math.random().toString(36).substring(7);

export const getEnv = forURL => {
  const fqdn = window.location.origin;

  if(fqdn.match('app.staging.openconceptlab'))
    return 'staging';
  if(fqdn.match('app.qa.openconceptlab'))
    return 'qa';
  if(fqdn.match('app.demo.openconceptlab'))
    return 'demo';
  if(fqdn.match('app.dev.openconceptlab'))
    return 'dev';
  if(fqdn.match('app.staging.who.openconceptlab'))
    return forURL ? 'staging.who' : 'staging-who';
  if(fqdn.match('app.openconceptlab'))
    return forURL ? '' : 'production';

  return 'development';
}

export const getOpenMRSURL = () => {
  let env = getEnv(true);

  if(env === 'development')
    env = 'qa';

  if(env) env += '.';

  return OPENMRS_URL.replace('openmrs.', `openmrs.${env}`);
}

export const setUpRecentHistory = history => {
  history.listen(location => {
    GAService.recordPageView()
    let visits = JSON.parse(get(localStorage, 'visits', '[]'));
    let urlParts = compact(location.pathname.split('/'));
    let type = '';
    let category = '';
    let format = false;
    if(location.pathname.match('/login') || location.pathname === '/')
      return;
    if(location.pathname.match('/imports')) {
      type = category = 'import';
      format = true;
    } else if(location.pathname.match('/search/')) {
      category = 'search';
      const queryParams = new URLSearchParams(location.search);
      type = queryParams.get('type');
      format = true;
    } else if(location.pathname.match('/compare')) {
      category = 'compare';
      type = 'concepts';
      format = true;
    } else {
      if(urlParts.length <= 3) {
        type = category = urlParts[0];
        urlParts = without(urlParts, 'orgs', 'users');
      }
      if(urlParts.length == 4) {
        type = category = urlParts[2];
        urlParts = without(urlParts, 'orgs', 'users', 'sources', 'collections');
      }
      if(urlParts.length == 5) {
        if(includes(['mappings', 'concepts', 'versions', 'references'], last(urlParts))) {
          type = category = last(urlParts);
        }
        urlParts = without(urlParts, 'orgs', 'users', 'sources', 'collections');
      }
      if(urlParts.length >= 6) {
        if(location.pathname.match('/concepts/')) {
          type = category = 'concept';
        }
        if(location.pathname.match('/mappings/')) {
          type = category = 'mapping';
        }
        if(location.pathname.match('/references')) {
          type = category = 'reference';
        }
        if(location.pathname.match('/expansions')) {
          type = category = 'expansion';
        }
        urlParts = without(urlParts, 'orgs', 'users', 'sources', 'collections');
      }
    }
    if(!includes(['concepts', 'mappings'], last(urlParts)))
      urlParts = without(urlParts, 'concepts', 'mappings');
    let name = format ? map(urlParts, capitalize).join(' / ') : urlParts.join(' / ');
    if(category !== type && type)
      name += ' / ' + type;
    const lastVisit =  visits[0];
    if(isEqual(get(lastVisit, 'name'), name))
      visits.shift();
    visits.push({name: name, location: location, type: type || '', category: category || '', at: new Date().getTime()});
    visits = orderBy(visits, 'at', 'desc').slice(0, 10);
    localStorage.setItem('visits', JSON.stringify(visits));
  });
}

export const getSiteTitle = () => get(getAppliedServerConfig(), 'info.site.title', 'OCL');

export const getRandomColor = () => `#${Math.floor(Math.random()*16777215).toString(16)}`;

const exchangeSilentCode = body => APIService.users().appendToUrl('oidc/code-exchange/').post(body, false).then(res => res.data);

// Several requests can be turned down at once; the first one decides, so later ones can't undo its sign-out.
let signingOut = null
// staysInstead is an automatic sign-out's: called last, it returns true when the page must stay after all. One the
// person asked for has none, and goes ahead even if an automatic one is under way.
let askedSignOut = null
export const logoutUser = (redirectToLogin, forced, staysInstead) => {
  if(!staysInstead)
    askedSignOut = () => signOutUser(redirectToLogin, forced)
  signingOut = signingOut || ensureIdToken(exchangeSilentCode).then(() => {
    if(askedSignOut)
      return askedSignOut()
    if(!staysInstead())
      return signOutUser(redirectToLogin, forced)
    signingOut = null
    return undefined
  }).catch(error => {
    signingOut = null
    askedSignOut = null
    throw error
  })
  return signingOut
}

const USER_CACHE_QUERY = {includeAuthGroups: true, includeSubscribedOrgs: true, includeFollowing: true, includeCapabilities: true}

const storeTokens = tokens => {
  localStorage.setItem('token', tokens.access_token)
  localStorage.setItem('id_token', tokens.id_token)
  settleForcedSignOut()
}

// With work to lose, the page waits for the sign-in here instead (OpenConceptLab/ocl_issues#3086).
// Its own two requests go straight out, as every other one waits for them, and
// within a time limit.
const sendNow = request => axios({...request, timeout: 15000})
export const signInWait = createSignInWait({
  getToken: () => localStorage.token,
  getUser: getCurrentUser,
  // Tried once more after a network or gateway error: nobody may be there to sign in again.
  readUser: token => requestWithCapacityRetry(
    () => sendNow(APIService.user().getRequest('GET', null, token, {}, USER_CACHE_QUERY)), {maxRetries: 1, maxWaitMs: 15000}
  ).then(({ ok, response, error }) => ok ? response.data : Promise.reject(error)),
  renew: () => silentSignIn(
    body => sendNow(APIService.users().appendToUrl('oidc/code-exchange/').getRequest('POST', body, false, {})).then(response => response.data)
  ).then(tokens => tokens?.id_token ? tokens : null),
  keepOtherSession: tokens => localStorage.setItem('id_token', tokens.id_token),
  keepSignIn: (tokens, user) => {
    if(tokens)
      storeTokens(tokens)
    localStorage.setItem('user', JSON.stringify(user))
  },
})

// The API turned the token down: renew it silently while the Keycloak session lives on, and sign out only if
// that fails. The reload sends every request again with the new token.
let renewing = null
// Something was started since: the page stays, and waits for the sign-in.
const stayForNewWork = () => {
  if(!signInWait.keepsPage())
    return false
  renewing = null
  signInWait.checkSignIn()
  return true
}
export const renewOrSignOut = () => {
  renewing = renewing || renewSessionSilently(exchangeSilentCode).then(tokens => {
    if(stayForNewWork())
      return undefined
    if(!tokens?.id_token)
      return logoutUser(true, true, stayForNewWork)
    localStorage.removeItem('server_configs')
    storeTokens(tokens)
    const reload = () => stayForNewWork() || window.location.reload()
    return refreshCurrentUserCache(reload, reload)
  })
  return renewing
}

const signOutUser = (redirectToLogin, forced) => {
  const clearTokens = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('id_token');
    localStorage.removeItem('user');
    localStorage.removeItem('visits');
  }

  const returnTo = window.location.origin + window.location.pathname + window.location.search
  const { logoutURL, signInAgain } = prepareSignOut({
    forced,
    returnTo,
    apiURL: getAPIURL(),
    idToken: localStorage.id_token,
    loginRedirectURL: window.LOGIN_REDIRECT_URL || process.env.LOGIN_REDIRECT_URL,
  })

  clearTokens()
  if(logoutURL)
    window.location = logoutURL
  else if(forced && !signInAgain)
    return // turned down again right after signing back in: stay signed out here rather than reload in a loop
  else if(redirectToLogin)
    getLoginURL(forced ? returnTo : undefined).then(url => { window.location.href = url })
  else
    window.location.assign('/');
}


export const paramsToParentURI = (params, versioned=false) => {
  let uri = '';
  if(params.org)
    uri += `/orgs/${params.org}`;
  else if (params.user)
    uri += `/users/${params.user}`;
  if(params.source)
    uri += `/sources/${params.source}`;
  else if(params.collection)
    uri += `/collections/${params.collection}`;
  if(params.version && !versioned && params.version !== 'summary')
    uri += `/${params.version}`;

  return uri + '/';
}

export const paramsToURI = (params, versioned=false, expansion=false) => {
  let uri = '';
  if(params.org)
    uri += `/orgs/${params.org}`;
  else if (params.user)
    uri += `/users/${params.user}`;
  if(params.source)
    uri += `/sources/${params.source}`;
  else if(params.collection)
    uri += `/collections/${params.collection}`;
  if(params.version && !versioned)
    uri += `/${params.version}`;
  if(params.expansion && !expansion)
    uri += `/expansions/${params.expansion}`;
  if(params.concept)
    uri += `/concepts/${params.concept}`;
  else if(params.mapping)
    uri += `/mappings/${params.mapping}`;
  if(params.conceptVersion && !versioned)
    uri += `/${params.conceptVersion}`;
  if(params.mappingVersion && !versioned)
    uri += `/${params.mappingVersion}`;

  return uri + '/';
}

export const URIToOwnerParams = uri => {
  const ownerURI = toOwnerURI(uri)
  let owner = {ownerType: undefined, owner: undefined, uri: ownerURI}
  if(ownerURI?.includes('/orgs/')) {
    owner.ownerType = 'Organization'
    owner.owner = ownerURI.split('/orgs/')[1].replaceAll('/', '')
  } else {
    owner.ownerType = 'User'
    owner.owner = ownerURI?.split('/users/')[1]?.replaceAll('/', '')
  }
  return owner
}

export const URIToParentParams = (uri, includeVersion=false) => {
  if(!uri)
    return {}
  const parentURI = includeVersion ? toParentVersionURI(uri) : toParentURI(uri)
  let parent = {ownerType: undefined, owner: undefined, url: parentURI, repo: undefined, repoType: undefined}
  const parts = parentURI.split('/')
  if(parts[1] === 'orgs') {
    parent.ownerType = 'Organization'
  } else {
    parent.ownerType = 'User'
  }
  parent.owner = parts[2]
  parent.repoType = upperFirst(parts[3]?.slice(0, -1))
  parent.repo = parts[4]
  if(includeVersion)
    parent.repoVersion = parts[5]
  return parent
}

export const getWidthOfText = (txt, fontname, fontsize) => {
  if(getWidthOfText.c === undefined){
    getWidthOfText.c=document.createElement('canvas');
    getWidthOfText.ctx=getWidthOfText.c.getContext('2d');
  }
  var fontspec = fontsize + ' ' + fontname;
  if(getWidthOfText.ctx.font !== fontspec)
    getWidthOfText.ctx.font = fontspec;
  return getWidthOfText.ctx.measureText(txt).width + 60;
}

export const getParamsFromObject = item => {
  let params = {};
  if(item.owner_type === 'Organization')
    params.org = item.owner;
  else if(item.owner_type === 'User')
    params.user = item.owner;
  if(item.source)
    params.source = item.source;
  if(item.map_type)
    params.mapping = item.id;
  else if (item.concept_class)
    params.concept = item.id;

  return params;
}

export const dropVersion = uri => {
  if(!uri)
    return uri

  const parts = uri.split('/')

  if (parts.length <= 4)
    return uri

  const resource = nth(parts, -4)
  const name = nth(parts, -3)
  const version = nth(parts, -2)
  if (['concepts', 'mappings', 'sources', 'collections'].includes(resource) && name && version)
    return parts.splice(0, parts.indexOf(nth(parts, -2))).join('/') + '/'

  return uri

}

// Internet Explorer 6-11
export const isIE = () => /*@cc_on!@*/false || !!document.documentMode;

// Chrome 1 - 71
export const isChrome = () => !!window.chrome && (!!window.chrome.webstore || !!window.chrome.runtime);

// Opera 8.0+
export const isOpera = () => (!!window.opr && !!opr.addons) || !!window.opera || navigator.userAgent.indexOf(' OPR/') >= 0;

export const isDeprecatedBrowser = () => isIE() || isOpera();

const PKCE_CODE_VERIFIER_KEY = 'pkce_code_verifier'
const OAUTH_STATE_KEY = 'oauth_state'
const OAUTH_RETURN_TO_KEY = 'oauth_return_to'

const base64UrlEncode = buffer => {
  const bytes = new Uint8Array(buffer)
  let str = ''
  for(let i = 0; i < bytes.byteLength; i++)
    str += String.fromCharCode(bytes[i])
  return window.btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const generateSecureRandomString = (length = 64) => {
  const array = new Uint8Array(length)
  window.crypto.getRandomValues(array)
  return base64UrlEncode(array.buffer)
}

const generateCodeChallenge = async codeVerifier => {
  const data = new TextEncoder().encode(codeVerifier)
  const digest = await window.crypto.subtle.digest('SHA-256', data)
  return base64UrlEncode(digest)
}

const preparePKCECodeChallenge = async () => {
  const codeVerifier = generateSecureRandomString(64)
  sessionStorage.setItem(PKCE_CODE_VERIFIER_KEY, codeVerifier)
  return generateCodeChallenge(codeVerifier)
}

// Marks the state getRegisterURL sends. Keycloak echoes it back after the email-verification link,
// usually in a new tab, so OIDLoginCallback can tell a finished sign-up apart from other callbacks.
const SIGNUP_STATE_PREFIX = 'signup.'

// state is only meaningful for flows that echo it back (login/register); reset-password does not.
const prepareOAuthState = (prefix = '') => {
  const state = prefix + generateSecureRandomString(32)
  sessionStorage.setItem(OAUTH_STATE_KEY, state)
  return state
}

export const isSignupOAuthState = state => Boolean(state && state.startsWith(SIGNUP_STATE_PREFIX))

export const consumeStoredPKCECodeVerifier = () => {
  const codeVerifier = sessionStorage.getItem(PKCE_CODE_VERIFIER_KEY)
  sessionStorage.removeItem(PKCE_CODE_VERIFIER_KEY)
  return codeVerifier
}

// Returns true when there's nothing to validate (flows like reset-password never sent a state).
export const consumeAndValidateOAuthState = returnedState => {
  const storedState = sessionStorage.getItem(OAUTH_STATE_KEY)
  sessionStorage.removeItem(OAUTH_STATE_KEY)
  return !returnedState || returnedState === storedState
}

// A route's path as the router sees it: decoded once, as history does, so /%73ignup is /signup. A malformed
// encoding makes the router throw, so it has no path.
const routePath = route => {
  try {
    return decodeURI(route.split(/[?#]/)[0])
  } catch {
    return null
  }
}

// Keycloak only redeems a code when the token request repeats the sign-in's redirect_uri exactly, and the
// callback can't rebuild a page's query string (e.g. ?referrer= on links from openconceptlab.org). So sign-in
// always goes through LOGIN_REDIRECT_URL, and the page to come back to (its route) waits here, in this tab.
const returnToRoute = returnTo => {
  if(!returnTo)
    return null
  try {
    const url = new URL(returnTo, window.location.origin)
    if(url.origin !== window.location.origin)
      return null
    return legacyHashRoute(url) || url.pathname + url.search + url.hash
  } catch {
    return null
  }
}

const prepareOAuthReturnTo = returnTo => {
  const route = returnToRoute(returnTo)
  const path = route && routePath(route)
  // The router matches paths case-insensitively, so /SIGNUP would start a sign-up too.
  if(isSameSitePath(path) && !/^\/(oidc\/login|signin|signup)(\/|$)/i.test(path))
    sessionStorage.setItem(OAUTH_RETURN_TO_KEY, route)
  else
    sessionStorage.removeItem(OAUTH_RETURN_TO_KEY)
}

export const consumeOAuthReturnTo = () => {
  const route = sessionStorage.getItem(OAUTH_RETURN_TO_KEY)
  sessionStorage.removeItem(OAUTH_RETURN_TO_KEY)
  return route
}

export const getLoginURL = async returnTo => {
  const oidClientID = window.OIDC_RP_CLIENT_ID || process.env.OIDC_RP_CLIENT_ID
  let redirectURL = window.LOGIN_REDIRECT_URL || process.env.LOGIN_REDIRECT_URL
  redirectURL = redirectURL.replace(/([^:]\/)\/+/g, "$1");
  prepareOAuthReturnTo(returnTo)
  const codeChallenge = await preparePKCECodeChallenge()
  const state = prepareOAuthState()
  const nonce = generateSecureRandomString(32)

  GAService.clearSignupFlow()

  return `${getAPIURL()}/users/login/?client_id=${oidClientID}&state=${state}&nonce=${nonce}&redirect_uri=${redirectURL}&code_challenge=${codeChallenge}&code_challenge_method=S256`
}

export const getResetPasswordURL = async returnTo => {
  let redirectURL = returnTo || window.LOGIN_REDIRECT_URL || process.env.LOGIN_REDIRECT_URL
  const oidClientID = window.OIDC_RP_CLIENT_ID || process.env.OIDC_RP_CLIENT_ID

  redirectURL = redirectURL.replace(/([^:]\/)\/+/g, "$1");

  prepareOAuthReturnTo()
  const codeChallenge = await preparePKCECodeChallenge()
  return `${getAPIURL()}/users/password/reset/?client_id=${oidClientID}&redirect_uri=${redirectURL}&code_challenge=${codeChallenge}&code_challenge_method=S256`
}

export const getRegisterURL = async returnTo => {
  let redirectURL = returnTo || window.LOGIN_REDIRECT_URL || process.env.LOGIN_REDIRECT_URL
  const oidClientID = window.OIDC_RP_CLIENT_ID || process.env.OIDC_RP_CLIENT_ID

  redirectURL = redirectURL.replace(/([^:]\/)\/+/g, "$1");

  prepareOAuthReturnTo()
  const codeChallenge = await preparePKCECodeChallenge()
  const state = prepareOAuthState(SIGNUP_STATE_PREFIX)
  const nonce = generateSecureRandomString(32)

  GAService.recordSignupStart()

  return `${getAPIURL()}/users/signup/?client_id=${oidClientID}&state=${state}&nonce=${nonce}&redirect_uri=${redirectURL}&code_challenge=${codeChallenge}&code_challenge_method=S256`
}


export const urlSearchParamsToObject = urlSearchParams => {
  const result = {}
  for(const [key, value] of urlSearchParams.entries()) { // each 'entry' is a [key, value] tuple
    result[key] = value;
  }
  return result;
}

export const toNumDisplay = number => number ? number.toLocaleString() : number


export const getSiblings = elem => {

	// Setup siblings array and get the first sibling
	var siblings = [];
	var sibling = elem.parentNode.firstChild;

	// Loop through each sibling and push to the array
	while (sibling) {
		if (sibling.nodeType === 1 && sibling !== elem) {
			siblings.push(sibling);
		}
		sibling = sibling.nextSibling
	}

	return siblings;

};

export const sortValuesBySourceSummary = (data, summary, summaryField, isLocale) => {
  if(isEmpty(compact(data)) || !summary)
    return data
  let _data = compact(data).map(d => {
    d.resultType = 'Ordered'
    return d
  })
  const summaryValues = get(summary, summaryField)
  let suggested = []
  if(summaryValues) {
    const usedValues = map(summaryValues, value => value[0])
    usedValues.forEach(used => {
      const _used = find(_data, _d => {
        const id = _d?.id?.toLowerCase()?.replace('-', '')?.replace('_', '')?.replace(' ', '')
        const _used = used?.toLowerCase()?.replace('-', '')?.replace('_', '')?.replace(' ', '')
        return _used === id
      })
      if(_used) {
        suggested.push({..._used, resultType: 'Suggested'})
        _data = reject(_data, {id: _used?.id})
      }
    })
  }

  let values = [...suggested, ...orderBy(_data, 'name', 'asc')]

  if(isLocale) {
    values = uniqBy(
      [
        {...find(values, {id: summary.default_locale}), resultType: 'Suggested'},
        ...filter(
            values,
            val => (summary.supported_locales || []).includes(val.id)
        ).map(val => ({...val, resultType: 'Suggested'})),
        ...values
      ],
      'id'
    )
  }

  return values
}


const extractTextBetweenEmTags = str => {
  const regex = /<em>(.*?)<\/em>/g;
  const matches = [];
  let match;
  while ((match = regex.exec(str)) !== null) {
    matches.push(match[1]);
    if(match[1] && match[1].includes('_'))
      matches.push(match[1].replace('_', '-'))
  }
  return matches;
}

const getHighlightedTexts = items => {
  return uniq(
    flatten(
      map(
        flatten(
          flatten(
            flatten(
              map(
                items,
                i => values(
                  pickBy(
                    i?.search_meta?.search_highlight,
                    (value, key) => !key.startsWith('_')
                  )
                )
              )
            )
          )
        ),
        val => extractTextBetweenEmTags(val)
      )
    )
  )
}


export const highlightTexts = (items, texts, unmark=false, additionalTexts) => {
  const containers = document.querySelectorAll('.searchable');
  if (!containers?.length) return;
  const mark = new Mark(containers)
  let terms = texts ?? getHighlightedTexts(items);
  if (additionalTexts?.length) terms = [...terms, ...additionalTexts];
  terms = [...new Set((terms || []).map(t => (t || '').trim()))].filter(Boolean);
  const options = {
    element: "span",
    className: "highlight-search-results",
    separateWordSearch: false,
    caseSensitive: false,
    ignoreJoiners: true,
    diacritics: true,
    exclude: ['.highlight-search-results']
  }

  const doMark = () => {
    if (!terms.length) return;
    mark.mark(terms, options);
  };

  if(unmark)
    mark.unmark({done: doMark})
  else
    doMark()
}

export const pluralize = (count, singular, plural) => `${count?.toLocaleString()} ${count === 1 ? singular : plural}`;

export const getV3URL = () => resolveV3URL(window.TERMBROWSER_URL || process.env.TERMBROWSER_URL, window.location.origin, window.location.host)

export const hasTermBrowser = () => Boolean(resolveIntegratedV3URL(window.TERMBROWSER_URL || process.env.TERMBROWSER_URL, window.location.origin, window.location.host))

export const toV3URL = path => {
  let referrerParams = `referrer=${window.location.href}`
  if(isLoggedIn())
    referrerParams += '?auth=true'

  return `${getV3URL()}/#${path || '/'}?${referrerParams}`
}

export const isV3URL = url => {
  if(!url)
    return false
  if(url.startsWith('http://localhost:4002'))
    return true
  if(!url.includes('.openconceptlab.org'))
    return false
  if(url.startsWith('https://app.v3.'))
    return true
  return false
}

export const isV2URL = url => {
  if(!url)
    return false
  if(url.startsWith('http://localhost:4000'))
    return true
  if(!url.includes('.openconceptlab.org'))
    return false
  if(url.startsWith('https://app.'))
    return true
  return false
}

export const isCommunitySiteURL = url => {
  if(!url)
    return false
  if(url.startsWith('https://openconceptlab.org'))
    return true
  if(url.startsWith('http://localhost:4006'))
    return true
  if(!url.includes('.openconceptlab.org'))
    return false
  if(url.startsWith('https://preview.'))
    return true
  return false
}

export const isOtherOCLClientURL = referrer => referrer && (isV3URL(referrer) || isV2URL(referrer) || isCommunitySiteURL(referrer))

export const isRedirectingToLoginViaReferrer = location => {
  const { search, hash } = location
  const queryParams = new URLSearchParams(search)
  const referrer = queryParams.get('referrer')
  const parts = hash ? hash.split('?') : referrer?.split('?')
  if(parts?.length > 0) {
    let params = new URLSearchParams(parts[1])
    return isOtherOCLClientURL(referrer) && params.get('auth') === 'true'
  }
  return false
}

export const toCamelCase = str => {
  return str
    .replace(/[-_\s]+(.)?/g, (_, c) => c ? c.toUpperCase() : '')
    .replace(/^(.)/, (m) => m.toLowerCase());
}

export const hasCapability = (user, capability) => Boolean((user || getCurrentUser())?.permissions?.includes(capability))

// `projectId`: the map project whose OCL AI Assistant report to include.
// `user`: the signed-in person as they are on a map project (capabilityNote.js),
// else on their own.
export const getMapperPreview = ({projectId, user = getCurrentUser()} = {}) => {
  const capabilities = user?.capabilities || []
  const toMeter = key => {
    const entry = capabilities.find(c => c.name === key) || {}
    const limit = entry.limit === undefined ? null : entry.limit
    const used = entry.used || 0
    const unlimited = limit === 0
    return {limit, used, unlimited, remaining: unlimited ? null : Math.max((limit || 0) - used, 0)}
  }
  // Rows per project is a cap, not a quota: `used` is a lifetime counter that
  // never drops when a project is deleted, and the server checks the project's
  // own rows. Only the cap is exposed, so nothing reads a "rows left" figure.
  const toCap = key => {
    const { limit, unlimited } = toMeter(key)
    return {limit, unlimited}
  }
  return {
    hasAccess: hasCapability(user, 'users.mapper_use'),
    hasAIAssistant: hasCapability(user, 'users.mapper_ai_assistant'),
    hasCustomAlgorithms: hasCapability(user, 'users.mapper_custom_algorithms'),
    hasOrgProjects: hasCapability(user, 'users.mapper_org_projects'),
    hasScispacy: hasCapability(user, 'users.mapper_scispacy'),
    projects: toMeter('mapper.projects'),
    rowsPerProject: toCap('mapper.rows_per_project'),
    matchOperations: toMeter('mapper.match_operations'),
    aiAssistantCalls: toMeter('ai_assistant.calls'),
    aiAssistantUsage: getAIAssistantUsage(localStorage, user?.username, projectId),
  }
}

// The first of `projectOwners` (components/common/capabilityNote.js) that can
// own a new project, else null.
export const getAvailableOwner = owners =>
  Object.keys(owners || {}).find(url => owners[url].available) || null

// `projectOwners`: which organizations can own a new project of theirs, when
// the API says (capabilityNote.js). Their own projects don't matter for those.
export const getNewProjectBlockReason = (preview = getMapperPreview(), projectOwners = null) => {
  if(isAdminUser())
    return null
  if(!preview.hasAccess) return 'access'
  if(getAvailableOwner(projectOwners)) return null
  const { projects } = preview
  if(projects.limit === null || projects.limit === undefined) return 'projects_not_entitled'
  if(!projects.unlimited && projects.remaining <= 0) return 'projects'
  return null
}


export const isNumeric = value => {
  if (value === null || value === undefined || value === '') return false;
  if (typeof value !== "string") return false;
  if (value.trim() === "") return false;
  return Number.isFinite(Number(value));
};

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
