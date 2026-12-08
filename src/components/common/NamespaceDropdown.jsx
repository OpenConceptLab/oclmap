import React from 'react';
import { useTranslation } from 'react-i18next'
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import ListItem from '@mui/material/ListItem'
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import InputAdornment from '@mui/material/InputAdornment';
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { visuallyHidden } from '@mui/utils'
import GlobalIcon from '@mui/icons-material/Language';
import filter from 'lodash/filter';
import { getCurrentUser, getCurrentUserOrgs } from '../../common/utils';
import UserIcon from '../users/UserIcon';
import OrgIcon from '../orgs/OrgIcon';
import { LockMark } from './NoticeLock'
import { withProjectOwners } from './capabilityNote'


// An owner that can't be chosen is listed, locked, with why on hover, on tap and
// when the arrow keys reach it (`isReached`: the focus stays in the field). MUI
// turns a disabled option's pointer events off, which would stop the tooltip, so
// they're back on here and the option takes no click.
const OwnerOption = ({ option, selected, isReached, onClick, sx, ...rest }) => {
  const { unavailable } = option
  const { reason, link } = unavailable || {}
  const isNarrow = useMediaQuery(theme => theme.breakpoints.down('md'))
  const [isPointedAt, setIsPointedAt] = React.useState(false)
  const item = (
    <ListItem
      id={option.id}
      selected={selected}
      {...rest}
      onClick={unavailable ? undefined : onClick}
      sx={unavailable ? {...sx, '&.MuiAutocomplete-option[aria-disabled="true"]': {opacity: 1, pointerEvents: 'auto', cursor: 'default'}} : sx}
    >
      <ListItemIcon sx={{minWidth: 'auto', marginRight: '16px', opacity: unavailable ? 0.38 : 1}}>
        {option.icon}
      </ListItemIcon>
      <ListItemText primary={option.id} secondary={option.name} sx={unavailable ? {opacity: 0.38, flex: '0 1 auto'} : undefined} />
      {
        unavailable &&
          <Box component='span' sx={{display: 'inline-flex', fontSize: '16px', marginLeft: '8px'}}><LockMark /></Box>
      }
      {reason && <span style={visuallyHidden}>{reason}</span>}
    </ListItem>
  )
  return reason ? (
    <Tooltip
      describeChild
      open={isPointedAt || isReached}
      onOpen={() => setIsPointedAt(true)}
      onClose={() => setIsPointedAt(false)}
      placement={isNarrow ? 'top-start' : 'right'}
      enterTouchDelay={0}
      leaveTouchDelay={6000}
      title={
        <React.Fragment>
          {reason}
          {
            link &&
              <Box component='span' sx={{display: 'block', marginTop: '4px'}}>
                <Link href={link.url} target='_blank' rel='noopener noreferrer' color='inherit'>{link.label}</Link>
              </Box>
          }
        </React.Fragment>
      }
    >
      {item}
    </Tooltip>
  ) : item
}


// `orgAvailability` ({organization url: {available, reason, link}}): which of the
// person's organizations can be chosen. Each is listed, whatever
// `personalOnly` says; without it, `personalOnly` leaves them out.
const NamespaceDropdown = ({onChange, label, id, owner, backgroundColor, asOwner, personalOnly, orgAvailability, size, disabled, sx, helperText}) => {
  const { t } = useTranslation()
  const user = getCurrentUser()
  const [ownerOptions, setOwnerOptions] = React.useState([])
  const [reachedURL, setReachedURL] = React.useState(null)
  const prepareOwnerOptions = () => {
      const global = {url: '/', id: t('url_registry.global_registry'), type: '', name: t('url_registry.global_registry'), icon: <GlobalIcon />, group: '' }
    let options = [
      {url: user?.url, id: user?.username, type: user?.type, name: user?.username, icon: <UserIcon authenticated user={user} logoClassName='user-img-xsmall' />, group: ''},
    ]
    if(!asOwner)
      options = [global, ...options]
    if(orgAvailability || !personalOnly) {
      withProjectOwners(getCurrentUserOrgs(), orgAvailability).forEach(org => {
        const unavailable = orgAvailability && !orgAvailability[org.url]?.available ? (orgAvailability[org.url] || {}) : null
        options.push({url: org.url, id: org.id, type: org.type, name: org.name, icon: <OrgIcon noLink strict logoClassName='user-img-xsmall' org={org} />, group: t('org.my'), unavailable})
      })
    }
    setOwnerOptions(options)
  }

  React.useEffect(() => {
    prepareOwnerOptions()
  }, [personalOnly, orgAvailability, asOwner])

  const filterOptions = (options, { inputValue }) => inputValue ? filter(options, option => option.id.toLowerCase().includes(inputValue.toLowerCase()) || option.name.toLowerCase().includes(inputValue.toLowerCase())) : options;
  const selectedOption = ownerOptions.find(value => value?.url === owner) || ''

  return (
    <Autocomplete
      disabled={disabled}
      size={size || 'medium'}
      filterOptions={filterOptions}
      fullWidth
      disableClearable
      blurOnSelect
      id={id}
      options={ownerOptions}
      getOptionDisabled={option => Boolean(option.unavailable)}
      disabledItemsFocusable
      onHighlightChange={(event, option, reason) => setReachedURL(reason === 'keyboard' && option ? option.url : null)}
      value={selectedOption}
      groupBy={option => option.group}
      getOptionLabel={option => option.id || ''}
      renderOption={(props, option, { selected }) => <OwnerOption key={option.id} option={option} dense={size === 'small'} {...props} selected={selected} isReached={Boolean(option.url) && option.url === reachedURL} />}
      onChange={onChange}
      renderInput={
        params => {
          const slotProps = selectedOption?.icon ? {
            ...params.slotProps,
            input: {
              ...params.slotProps?.input,
              startAdornment: (
                <InputAdornment position="start">
                  {selectedOption.icon}
                </InputAdornment>
              )
            }
          } : params.slotProps
          return (
            <TextField
              {...params}
              label={label}
              size={size || 'medium'}
              sx={{backgroundColor: backgroundColor || 'primary.contrastText'}}
              // the field's description (aria-describedby)
              helperText={helperText}
              slotProps={slotProps}
            />
          )
        }
      }
      sx={sx}
    />
  )
}

export default NamespaceDropdown
