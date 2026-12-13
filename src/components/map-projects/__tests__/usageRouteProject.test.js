/**
 * A project's first save asks for no OCL AI Assistant report itself: its route
 * has no project id yet, and the report is kept per project. The new project's
 * report is asked for once the route has its id, and again when a reply lands
 * for another project than the open one (OpenConceptLab/ocl_online#641).
 *
 * MapProject can't be mounted here (these tests run without a JSX transform),
 * so this reads its source.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import babel from '@babel/core'

const source = readFileSync(new URL('../MapProject.jsx', import.meta.url), 'utf8')
const ast = babel.parseSync(source, {babelrc: false, configFile: false, parserOpts: {plugins: ['jsx']}})
const code = node => source.slice(node.start, node.end)

test('the first save refreshes the capabilities without asking for a usage report', () => {
  const refreshes = []
  babel.traverse(ast, {
    IfStatement(path) {
      if(code(path.node.test) !== '!isUpdate')
        return
      path.traverse({
        CallExpression({node}) {
          if(node.callee.name === 'refreshMapperQuotaCache')
            refreshes.push(node.arguments.map(code))
        }
      })
    }
  })
  assert.deepEqual(refreshes, [['{usage: false}']])
})

test('the route gaining a project id refreshes the capabilities and that project\'s usage report', () => {
  const effects = []
  babel.traverse(ast, {
    CallExpression(path) {
      const [effect, deps] = path.node.arguments
      if(code(path.node.callee) !== 'React.useEffect' || !deps || code(deps) !== '[params.projectId]')
        return
      const refreshes = []
      path.traverse({
        CallExpression({node}) {
          if(node.callee.name === 'refreshMapperQuotaCache')
            refreshes.push(node.arguments.map(code))
        }
      })
      if(refreshes.length)
        effects.push({refreshes, body: code(effect)})
    }
  })
  assert.equal(effects.length, 1)
  // No argument: the usage too, asked again if the fresh capabilities grant it.
  assert.deepEqual(effects[0].refreshes, [[]])
  // Only on a change: the mount's own load asks for the opened project's report.
  assert.match(effects[0].body, /usageRouteProjectIdRef\.current === params\.projectId\)\s*return/)
})

test('a reply kept for another project than the open one asks for the open one\'s report', () => {
  const refreshes = []
  babel.traverse(ast, {
    CallExpression({node}) {
      if(node.callee.name === 'refreshMapperQuotaCache' && node.arguments.length && code(node.arguments[0]).includes('usageKept'))
        refreshes.push(code(node.arguments[0]))
    }
  })
  assert.deepEqual(refreshes, ['{usage: !usageKept || lastOfOverlapping || !keptForOpenProject}'])
  assert.match(source, /const keptForOpenProject = invokeProjectId === usageProjectIdRef\.current/)
  // An AutoMatch reply too, which otherwise leaves the usage to the run's end:
  // the report only, as a run's own refresh did the capabilities.
  assert.match(source, /else if\(usageKept && !keptForOpenProject\)\s*\/\/[^\n]*\n\s*refreshAIAssistantUsageCache\([^\n]*, usageProjectIdRef\.current\)/)
})

test('the usage read names the route\'s project, as the calls on it do', () => {
  // The read's project is the ref each render sets from the route...
  assert.match(source, /usageProjectIdRef\.current = params\.projectId\n/)
  assert.match(source, /usage,\s*project: usageProjectIdRef\.current,\s*\}\)/)
  // ...the same id the calls' attribution and their kept reports name.
  assert.match(source, /projectId: params\.projectId,\s*rowIndex/)
  assert.match(source, /const invokeProjectId = params\.projectId\n/)
})

test('the organizations that can own a new project are asked again when a sign-in renews the token', () => {
  // only then: asking again with each new count would ask twice on every page load, and a token briefly empty during
  // the sign-in asks nothing (getOwnersToken)
  assert.match(source, /ownersTokenRef\.current = getOwnersToken\(ownersTokenRef\.current, currentUserToken\(\)\)/)
  assert.match(source, /const projectOwners = useProjectOwners\(ownersTokenRef\.current\)/)
})

test('the new-project gate decides once per new project', () => {
  // a later count or owners answer doesn't redirect away from a draft (decideNewProjectGate)
  assert.match(source, /const newProjectGate = decideNewProjectGate\(\{\s*checked: isCheckedNewProject,/)
  assert.match(source, /admittedNewProjectRef\.current = newProjectGate\.admitted/)
  assert.match(source, /const newProjectBlockReason = newProjectGate\.reason/)
})
