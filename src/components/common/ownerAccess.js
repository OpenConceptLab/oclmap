// What the API may say about who owns a map project (OpenConceptLab/ocl_online#654,
// #716): what the signed-in person can use on an organization's content, and
// which of their organizations can own a new map project. Open code uses only
// what it's sent. An API without these routes sends nothing, and the person's
// own limits and permissions then apply everywhere.
const ORG_URL = /^\/orgs\/[^/]+\/$/

const toRequest = (baseURL, token, path, params) => baseURL && token ? {
  url: `${baseURL.replace(/\/+$/, '')}/capabilities${path}`,
  params,
  headers: {Authorization: `Token ${token}`},
} : null

// A person's own content goes by their own user detail, so only an
// organization's is asked about.
export const isAskedAbout = owner => ORG_URL.test(owner || '')

export const getOwnerAccessRequest = ({baseURL, token, owner}) =>
  isAskedAbout(owner) ? toRequest(baseURL, token, owner) : null

// `capabilities` and `permissions` as the user detail gives a person's own.
// Only a whole answer counts.
export const toOwnerAccess = data =>
  Array.isArray(data?.capabilities) && Array.isArray(data?.permissions) ? data : null

// What a request uses counts as the person's own until the project is saved:
// before that, no request can name it.
const COUNTED_BY_REQUEST = ['mapper.match_operations', 'ai_assistant.calls']
const getCounted = capabilities => (capabilities || []).filter(({ name }) => COUNTED_BY_REQUEST.includes(name))
const getUncounted = capabilities => capabilities.filter(({ name }) => !COUNTED_BY_REQUEST.includes(name))

// The person as they are on that content. `ownerAccess` is the API's whole
// answer, for the checkpoints (autoMatchCheck.js).
export const withOwnerAccess = (user, ownerAccess, isSaved) => user && ownerAccess ? {
  ...user,
  capabilities: isSaved ?
    ownerAccess.capabilities :
    [...getUncounted(ownerAccess.capabilities), ...getCounted(user.capabilities)],
  permissions: ownerAccess.permissions,
  ownerAccess
} : user

export const getProjectOwnersRequest = ({baseURL, token, lang}) =>
  toRequest(baseURL, token, '/mapper.projects/owners/', {lang})

const toText = value => typeof value === 'string' && value.trim() ? value.trim() : null

// Only an http(s) link with a label is shown.
const toLink = link => {
  const label = toText(link?.label)
  return label && /^https?:\/\//.test(link.url) ? {label, url: link.url} : null
}

// {organization url: {available, reason, link}}. `reason` and `link` say why one
// that isn't available can't be chosen, and where to read more.
export const toProjectOwners = data => {
  const owners = data?.owners
  if(!owners || typeof owners !== 'object' || Array.isArray(owners))
    return null
  return Object.fromEntries(Object.entries(owners).filter(([url]) => isAskedAbout(url)).map(([url, owner]) => {
    const available = owner?.available === true
    return [url, {available, reason: available ? null : toText(owner?.reason), link: available ? null : toLink(owner?.link)}]
  }))
}

// The signed-in person's organizations, as they were when they signed in, and
// any the answer has that they joined since.
export const withProjectOwners = (orgs, owners) => {
  const known = new Set(orgs.map(({ url }) => url))
  return [
    ...orgs,
    ...Object.keys(owners || {}).filter(url => !known.has(url)).map(url => {
      const id = url.split('/')[2]
      return {url, id, name: id, type: 'Organization'}
    })
  ]
}

export const getAvailableOwner = owners =>
  Object.keys(owners || {}).find(url => owners[url].available) || null
