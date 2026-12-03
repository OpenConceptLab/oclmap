import React from 'react'
import { useTranslation } from 'react-i18next'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import { signInWait } from '../../common/utils'
import { navigate } from '../../common/history'

export const SIGNED_IN_PATH = '/signed-in'
const SIGN_IN_TAB = 'ocl-sign-in'

// Where the tab that signs the person in ends up: its work is done. If the
// browser won't close it, it goes on as any signed-in tab.
export const SignedIn = () => {
  React.useEffect(() => {
    window.close()
    navigate('/', true)
  }, [])
  return null
}

// Covers a page that waits for a sign-in (OpenConceptLab/ocl_issues#3086). The
// person may have signed out to leave the computer, so nothing of the project
// shows, in the tab's title either, and it lies over every other dialog and alert.
const SignInAgainDialog = () => {
  const { t } = useTranslation()
  const { asking, person, otherPerson } = React.useSyncExternalStore(signInWait.subscribe, signInWait.getState)

  React.useEffect(() => {
    if(!asking)
      return undefined
    const title = document.title
    document.title = 'OCL Mapper'
    return () => { document.title = title }
  }, [asking])

  const onSignIn = () => {
    // The new tab must not start with a sign-in that doesn't work, or isn't this person's.
    localStorage.removeItem('token')
    window.open(`/signin?returnTo=${SIGNED_IN_PATH}${otherPerson ? '&switch=true' : ''}`, SIGN_IN_TAB)?.focus()
  }

  return (
    <Dialog open={asking} maxWidth='xs' fullWidth sx={{zIndex: 'tooltip'}} slotProps={{backdrop: {sx: {backgroundColor: 'surface.main'}}}}>
      <DialogTitle>{t('auth.sign_in_again_title')}</DialogTitle>
      <DialogContent>
        <Typography component='p' sx={{fontSize: '14px', color: 'surface.dark'}}>
          {otherPerson ? t('auth.sign_in_again_other_person', {otherPerson, person}) : t('auth.sign_in_again_body')}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button variant='contained' sx={{textTransform: 'none'}} onClick={onSignIn}>{t('auth.sign_in')}</Button>
      </DialogActions>
    </Dialog>
  )
}

export default SignInAgainDialog
