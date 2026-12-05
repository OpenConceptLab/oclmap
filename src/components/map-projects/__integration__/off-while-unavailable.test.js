import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'

import useOffWhileUnavailable from '../useOffWhileUnavailable.js'

afterEach(cleanup)

const renderBox = (initial, props) => renderHook(({open, unavailable}) => {
  const [checked, setChecked] = React.useState(initial)
  const isTurnedOff = useOffWhileUnavailable({open, unavailable, checked, setChecked})
  return {checked, setChecked, isTurnedOff}
}, {initialProps: props})

test('a ticked box goes off while unavailable, and comes back once available', () => {
  const { result, rerender } = renderBox(true, {open: true, unavailable: false})
  assert.equal(result.current.checked, true)
  assert.equal(result.current.isTurnedOff(), false)
  rerender({open: true, unavailable: true})
  assert.equal(result.current.checked, false)
  assert.equal(result.current.isTurnedOff(), true)
  // closed and opened again, and available since
  rerender({open: false, unavailable: true})
  rerender({open: false, unavailable: false})
  assert.equal(result.current.checked, false)
  rerender({open: true, unavailable: false})
  assert.equal(result.current.checked, true)
})

test('a box ticked while unavailable goes off again', () => {
  const { result } = renderBox(false, {open: true, unavailable: true})
  act(() => result.current.setChecked(true))
  assert.equal(result.current.checked, false)
})

test('a box the user left off stays off', () => {
  const { result, rerender } = renderBox(false, {open: true, unavailable: true})
  assert.equal(result.current.isTurnedOff(), false)
  rerender({open: true, unavailable: false})
  assert.equal(result.current.checked, false)
})

test('a box the user unticks after it came back stays off', () => {
  const { result, rerender } = renderBox(true, {open: true, unavailable: true})
  rerender({open: true, unavailable: false})
  assert.equal(result.current.checked, true)
  act(() => result.current.setChecked(false))
  rerender({open: false, unavailable: false})
  rerender({open: true, unavailable: false})
  assert.equal(result.current.checked, false)
})
