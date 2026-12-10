// A project's owner as the Mapper holds and names it.

// The owner's fields from its URL, as /orgs/<id>/ or /users/<username>/.
export const getOwnerFromURL = url => {
  const match = /^\/(orgs|users)\/([^/]+)\/?$/.exec(url || '')
  if(!match)
    return {}
  return {
    owner: match[2],
    owner_type: match[1] === 'orgs' ? 'Organization' : 'User',
    owner_url: `/${match[1]}/${match[2]}/`
  }
}

// The project a save answered with, with the owner it was saved under. The
// API's answer to a create or an update has no owner fields, so without them
// the project shown until a reload has no owner (ocl_online#942). An owner the
// answer does give is kept.
export const withSavedOwner = (savedProject, ownerURL) => {
  if(!savedProject)
    return savedProject
  const fromURL = getOwnerFromURL(ownerURL)
  const result = {...savedProject}
  Object.keys(fromURL).forEach(key => {
    if(!result[key])
      result[key] = fromURL[key]
  })
  return result
}

// The owner as a person reads it: an organization's name when it's one of
// the given organizations, otherwise its id or the username.
export const getOwnerDisplayName = (project, orgs) => {
  if(!project?.owner)
    return ''
  if(project.owner_type === 'Organization') {
    const org = (orgs || []).find(org => org && (org.id === project.owner || (project.owner_url && org.url === project.owner_url)))
    return org?.name || project.owner
  }
  return project.owner
}
