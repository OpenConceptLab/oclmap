export const projectCount = (...responses) => responses.reduce(
  (total, response) => total + (parseInt(response?.headers?.num_found) || 0),
  0
)

// The new-project gate decides once per new project (`key`). Once it has let
// the person in (`admitted` is then that key), a later count or answer doesn't
// send them away from a draft: the API still refuses a save it doesn't allow,
// with its notice. Returns the reason to block, if any, and the key let in.
export const decideNewProjectGate = ({checked, key, admitted, getReason}) => {
  if(!checked || admitted === key)
    return {reason: null, admitted}
  const reason = getReason()
  return {reason, admitted: reason ? admitted : key}
}

// The token the owners were last asked with: one briefly empty during a
// sign-in asks nothing new.
export const getOwnersToken = (last, token) => token || last
