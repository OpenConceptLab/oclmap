import axios from 'axios'

import { currentUserToken, getAPIURL, getCurrentUser } from '../../common/utils'
import { fetchCapabilityNotice } from '../common/capabilityNote'

// The API's notice for a new project stopped here, before the API is asked to
// create it (getNewProjectBlockReason): only the limit on projects has one.
export const fetchNewProjectNotice = (reason, lang) => reason === 'projects' ?
  fetchCapabilityNotice(axios.get, {baseURL: getAPIURL(), token: currentUserToken(), capability: 'mapper.projects', owner: getCurrentUser()?.url, lang}) :
  Promise.resolve(null)
