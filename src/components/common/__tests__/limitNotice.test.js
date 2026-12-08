// The notice slot's pure rules (OpenConceptLab/ocl_online#702), as in TBv3:
// known fields only, http(s) links only, the way out first (rightmost in a
// dialog), a clamped bar, and the API's detail when no notice comes. Then the
// Mapper's part: a refusal's owner and read-only, and the notices route.
import test from 'node:test'
import assert from 'node:assert/strict'

const {
  READ_ONLY_ERROR_CODE, getNotice, getNoticeDetail, getNoticeIcon, getNoticeTone, getNotices,
  fitsStrip, forRows, getResourceNoticeEffect, getResourceNoticesRequest, isReadOnlyRefusal, locksEditing, normalizeNotice, orderActions, safeURL, supersedesRefusal, toLimitRefusal,
  watchReturns,
} = await import('../limitNotice.js')

const NOTICE = {
  kind: 'read_only',
  tone: 'info',
  scope_type: 'account',
  title: 'Example notice',
  scope: 'Example scope',
  meter: {label: 'Example meter', fraction: 0.5, tone: 'info'},
  reset: 'Example reset.',
  restricted: 'Example restriction.',
  still_works: 'Example of what still works.',
  managed_by: 'Example managers.',
  actions: [
    {label: 'Example secondary', url: 'https://example.org/secondary', kind: 'secondary'},
    {label: 'Example way out', url: 'https://example.org/way-out', kind: 'primary'},
    {label: 'Example text', url: 'https://example.org/text', kind: 'text'},
  ],
  help: {label: 'Example help', url: 'https://example.org/help'},
  tooltip: 'Example tooltip.',
  locks: ['edit', 'delete'],
}

test('a full notice is kept as sent', () => {
  assert.deepEqual(normalizeNotice(NOTICE), NOTICE)
})

test('fields the slot does not know are dropped, and empty ones too', () => {
  const notice = normalizeNotice({...NOTICE, html: '<b>x</b>', note: 'Example note.', scope: '  ', reset: 7, restricted: {text: 'x'}, still_works: null})
  for(const field of ['html', 'note', 'scope', 'reset', 'restricted', 'still_works'])
    assert.equal(field in notice, false, field)
  assert.equal(notice.title, 'Example notice')
})

test('no usable notice without a title', () => {
  for(const payload of [null, undefined, 'Example notice', [], {}, {...NOTICE, title: ''}, {...NOTICE, title: undefined}])
    assert.equal(normalizeNotice(payload), null, JSON.stringify(payload))
})

test('only http(s) links are kept, and an action or help link needs one', () => {
  for(const url of ['javascript:alert(1)', 'data:text/html,x', 'ftp://example.org/', '/relative', '', null, 42])
    assert.equal(safeURL(url), null, String(url))
  assert.equal(safeURL('http://example.org/x'), 'http://example.org/x')
  const notice = normalizeNotice({...NOTICE, actions: [
    {label: 'Bad link', url: 'javascript:alert(1)', kind: 'primary'},
    {label: '', url: 'https://example.org/', kind: 'primary'},
    {url: 'https://example.org/'},
    {label: 'Unknown kind', url: 'https://example.org/unknown', kind: 'shiny'},
    'not an action',
  ], help: {label: 'Example help', url: 'javascript:void(0)'}})
  assert.deepEqual(notice.actions, [{label: 'Unknown kind', url: 'https://example.org/unknown', kind: 'secondary'}])
  assert.equal('help' in notice, false)
  assert.equal('actions' in normalizeNotice({...NOTICE, actions: [{label: 'x', url: 'javascript:x'}]}), false)
})

test('the meter fraction is clamped, and drives no bar unless it is a number', () => {
  assert.equal(normalizeNotice({...NOTICE, meter: {label: 'm', fraction: 1.7}}).meter.fraction, 1)
  assert.equal(normalizeNotice({...NOTICE, meter: {label: 'm', fraction: -0.2}}).meter.fraction, 0)
  for(const fraction of ['0.5', null, undefined, NaN, Infinity])
    assert.deepEqual(normalizeNotice({...NOTICE, meter: {label: 'm', fraction}}).meter, {label: 'm'}, String(fraction))
  assert.equal('meter' in normalizeNotice({...NOTICE, meter: {tone: 'info'}}), false)
})

test('unknown kinds, tones and scope types are dropped, and locks keep oclapi2 write actions once each', () => {
  const notice = normalizeNotice({...NOTICE, tone: 'loud', kind: 'other', scope_type: 'planet', locks: ['edit', 'fly', 3, 'edit']})
  for(const field of ['tone', 'kind', 'scope_type'])
    assert.equal(field in notice, false, field)
  assert.deepEqual(notice.locks, ['edit'])
})

test('a read-only notice is never dismissible', () => {
  assert.equal(normalizeNotice({...NOTICE, dismissible: true}).dismissible, undefined)
  assert.equal(normalizeNotice({...NOTICE, kind: 'quota', dismissible: true}).dismissible, true)
})

test('the notice and the detail are read from an axios error, a response or the body', () => {
  const body = {detail: 'Example detail.', error_code: 'example_limit_reached', notice: NOTICE}
  for(const value of [{response: {data: body}}, {data: body}, body]) {
    assert.equal(getNotice(value).title, 'Example notice')
    assert.equal(getNoticeDetail(value), 'Example detail.')
  }
  assert.equal(getNotice({detail: 'Example detail.'}), null)
  assert.equal(getNoticeDetail({error: 'Example error.'}), 'Example error.')
  assert.equal(getNoticeDetail({}), null)
})

test('the notices route answer keeps usable notices only', () => {
  assert.deepEqual(getNotices({notices: [{}, NOTICE, {tone: 'info'}]}).map(notice => notice.title), ['Example notice'])
  for(const data of [{notices: []}, {}, null, {notices: 'x'}])
    assert.deepEqual(getNotices(data), [], JSON.stringify(data))
})

test('the way out leads: first in strips, rightmost in dialogs', () => {
  const actions = normalizeNotice(NOTICE).actions
  assert.deepEqual(orderActions(actions, 'strip').map(action => action.kind), ['primary', 'secondary', 'text'])
  assert.deepEqual(orderActions(actions, 'dialog').map(action => action.kind), ['text', 'secondary', 'primary'])
  assert.deepEqual(orderActions(undefined, 'dialog'), [])
})

test('tone and icon come from the payload', () => {
  assert.equal(getNoticeTone({tone: 'error'}), 'error')
  assert.equal(getNoticeTone({meter: {tone: 'warning'}}), 'warning')
  assert.equal(getNoticeTone({}), 'info')
  assert.equal(getNoticeIcon({kind: 'read_only', tone: 'error'}), 'lock')
  assert.equal(getNoticeIcon({kind: 'not_included', tone: 'error'}), 'info')
  assert.equal(getNoticeIcon({kind: 'quota', tone: 'warning'}), 'warning')
  assert.equal(getNoticeIcon(null), 'info')
})

test('a project is read-only while its notice locks edit', () => {
  assert.equal(locksEditing(normalizeNotice(NOTICE)), true)
  assert.equal(locksEditing(normalizeNotice({...NOTICE, locks: ['delete']})), false)
  assert.equal(locksEditing(normalizeNotice({...NOTICE, locks: undefined})), false)
  assert.equal(locksEditing(null), false)
})

test('a refusal shows its notice, else its detail, and says whose limit it was', () => {
  const body = {
    detail: 'Example detail.', error_code: 'example_limit_reached', capability: 'example.capability',
    quota: {kind: 'quota', unit: 'calls', owner: '/orgs/Example/', resets_at: null}, notice: NOTICE,
  }
  const refusal = toLimitRefusal({response: {data: body}})
  assert.equal(refusal.errorCode, 'example_limit_reached')
  assert.equal(refusal.capability, 'example.capability')
  assert.equal(refusal.owner, '/orgs/Example/')
  assert.equal(refusal.notice.title, 'Example notice')
  assert.equal(refusal.detail, 'Example detail.')
  assert.equal(refusal.readOnly, false)

  const bare = toLimitRefusal({detail: 'Example detail.', error_code: READ_ONLY_ERROR_CODE, capability: 'example.capability'})
  assert.equal(bare.notice, null)
  assert.equal(bare.owner, null)
  assert.equal(bare.detail, 'Example detail.')
  assert.equal(bare.readOnly, true)
  assert.deepEqual(toLimitRefusal(undefined), {errorCode: null, capability: null, owner: null, notice: null, detail: null, readOnly: false})
})

test('a read-only refusal is known by its code', () => {
  assert.equal(isReadOnlyRefusal({error_code: 'content_read_only'}), true)
  assert.equal(isReadOnlyRefusal({response: {data: {error_code: 'content_read_only'}}}), true)
  assert.equal(isReadOnlyRefusal({error_code: 'example_limit_reached'}), false)
  assert.equal(isReadOnlyRefusal(null), false)
})

test('the notices route is asked about one resource, signed in, in the UI language', () => {
  assert.deepEqual(
    getResourceNoticesRequest({baseURL: 'https://api.example.org/', token: 'personal-token', resource: '/users/someone/map-projects/7/', lang: 'pt-BR'}),
    {
      url: 'https://api.example.org/capabilities/notices/',
      params: {resource: '/users/someone/map-projects/7/', lang: 'pt-BR'},
      headers: {Authorization: 'Token personal-token'},
    }
  )
  assert.equal(getResourceNoticesRequest({baseURL: 'https://api.example.org', token: undefined, resource: '/users/someone/map-projects/7/'}), null)
  assert.equal(getResourceNoticesRequest({baseURL: '', token: 'personal-token', resource: '/users/someone/map-projects/7/'}), null)
  assert.equal(getResourceNoticesRequest({baseURL: 'https://api.example.org', token: 'personal-token', resource: null}), null)
})

test('the notices route\'s answer: a pending one changes nothing, an empty one takes back what it showed', () => {
  const locking = normalizeNotice(NOTICE)
  const showing = normalizeNotice({...NOTICE, locks: ['delete']})
  for(const shown of [true, false])
    assert.equal(getResourceNoticeEffect({loaded: false, notice: null}, shown), null, 'pending')
  assert.equal(getResourceNoticeEffect({loaded: true, notice: locking}, false), 'lock')
  assert.equal(getResourceNoticeEffect({loaded: true, notice: showing}, true), 'show')
  assert.equal(getResourceNoticeEffect({loaded: true, notice: null}, true), 'clear')
  assert.equal(getResourceNoticeEffect({loaded: true, notice: null}, false), null, 'nothing from the route to take back')
})

test('the notices route\'s answer asked for after a read-only refusal, locking nothing, ends that read-only state', () => {
  const locking = normalizeNotice(NOTICE)
  const showing = normalizeNotice({...NOTICE, locks: ['delete']})
  const refusedAt = 100
  assert.equal(supersedesRefusal({loaded: true, notice: null, requestedAt: 150}, refusedAt), true, 'an empty answer asked for later')
  assert.equal(supersedesRefusal({loaded: true, notice: showing, requestedAt: 150}, refusedAt), true, 'a strip that locks nothing')
  assert.equal(supersedesRefusal({loaded: true, notice: locking, requestedAt: 150}, refusedAt), false, 'a later answer that still locks editing')
  assert.equal(supersedesRefusal({loaded: true, notice: null, requestedAt: 50}, refusedAt), false, 'an answer asked for before the refusal is older news')
  assert.equal(supersedesRefusal({loaded: true, notice: null, requestedAt: 100}, refusedAt), false, 'nor at the same moment')
  assert.equal(supersedesRefusal({loaded: false, notice: null}, refusedAt), false, 'pending, failed or no such route')
  assert.equal(supersedesRefusal({loaded: true, notice: null, requestedAt: 150}, null), false, 'no refusal to end')
})

// A window and document that can be left and returned to, as the browser does
// it: leaving hides the page or blurs the window, coming back shows it and
// focuses it
const makePage = ({hidden = false, focused = true} = {}) => {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), {visibilityState: hidden ? 'hidden' : 'visible', hasFocus: () => focused})
  const setVisibility = state => {
    doc.visibilityState = state
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  const blur = () => {
    focused = false
    win.dispatchEvent(new Event('blur'))
  }
  const focus = () => {
    focused = true
    win.dispatchEvent(new Event('focus'))
  }
  return {
    win,
    doc,
    leaveTab: () => {
      setVisibility('hidden')
      blur()
    },
    showUnfocused: () => setVisibility('visible'),
    returnToTab: () => {
      setVisibility('visible')
      focus()
    },
    leaveWindow: blur,
    returnToWindow: focus,
  }
}

test('a return to the page, from another tab or window, is told once; nothing else is', () => {
  const page = makePage()
  let returns = 0
  const stop = watchReturns(page.win, page.doc, () => returns++)
  page.returnToWindow()
  assert.equal(returns, 0)
  page.leaveTab()
  page.returnToTab()
  assert.equal(returns, 1)
  page.leaveWindow()
  page.returnToWindow()
  assert.equal(returns, 2)
  stop()
  page.leaveTab()
  page.returnToTab()
  assert.equal(returns, 2)
})

test('watching starts while the user is away: their return is told', () => {
  const hidden = makePage({hidden: true, focused: false})
  const blurred = makePage({focused: false})
  let returns = 0
  watchReturns(hidden.win, hidden.doc, () => returns++)
  watchReturns(blurred.win, blurred.doc, () => returns++)
  hidden.returnToTab()
  blurred.returnToWindow()
  assert.equal(returns, 2)
})

test('a page shown in a window that is not focused yet waits for the focus: that is the return', () => {
  const page = makePage()
  let returns = 0
  watchReturns(page.win, page.doc, () => returns++)
  page.leaveTab()
  page.showUnfocused()
  assert.equal(returns, 0)
  page.returnToWindow()
  assert.equal(returns, 1)
})

test('a notice fits a strip when it has a statement, a line and the way out, and nothing more', () => {
  const brief = normalizeNotice({kind: 'quota', tone: 'warning', title: 'Example title', reset: 'Example line', managed_by: 'Example admins', actions: [{label: 'Example', url: 'https://example.org'}]})
  assert.equal(fitsStrip(brief), true)
  for(const more of [{meter: {label: '1 of 2'}}, {restricted: 'Example'}, {still_works: 'Example'}])
    assert.equal(fitsStrip({...brief, ...more}), false)
  assert.equal(fitsStrip(null), false)
})

test('a run has the service\'s title for its rows, with their count, and one row\'s title when it sent none', () => {
  const notice = normalizeNotice({title: 'Example title', title_rows: {one: 'Example of {count} row', other: 'Example of {count} rows'}})
  assert.equal(forRows(notice, 1).title, 'Example of 1 row')
  assert.equal(forRows(notice, 22).title, 'Example of 22 rows')
  assert.equal(notice.title, 'Example title')
  for(const title_rows of [undefined, 'Example', {one: 'Example of {count} row'}, {one: 1, other: 2}])
    assert.equal(forRows(normalizeNotice({title: 'Example title', title_rows}), 22).title, 'Example title')
})
