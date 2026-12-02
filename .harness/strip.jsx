import React from 'react'
import { createRoot } from 'react-dom/client'
import CanSeeStrip from '../src/app/components/student-modal/CanSeeStrip.jsx'
const m = (t, f = {}, i = {}, n) => ({ type: t, fields: f, inputs: i, ...(n ? { next: { block: n } } : {}) })
const chain = (list) => list.reduceRight((n, b) => ({ ...b, ...(n ? { next: { block: n } } : {}) }), null)
const num = (v) => ({ shadow: { type: 'math_number', fields: { NUM: String(v) } } })
const inner = chain([
  m('motion_movesteps', {}, { STEPS: num(10) }), m('motion_turnright', {}, { DEGREES: num(15) }),
  m('looks_sayforsecs', {}, { MESSAGE: { shadow: { type: 'text', fields: { TEXT: 'Hi!' } } }, SECS: num(1) }),
  m('control_wait', {}, { DURATION: num(1) }), m('looks_nextcostume'), m('motion_ifonedgebounce'),
  m('motion_changeyby', {}, { DY: num(5) }), m('looks_show'),
])
const script = { ...m('event_whenflagclicked'), x: 24, y: 24, next: { block: { ...m('control_forever', {}, { SUBSTACK: { block: inner } }) } } }
const task = { id: 1, title: 'T', codeStages: [{ role: 'starter', blocks: { sprite1: { blocks: { languageVersion: 0, blocks: [] } } } }, { role: 'complete', blocks: { sprite1: { blocks: { languageVersion: 0, blocks: [script] } } } }] }
function App() {
  const [k, setK] = React.useState(null)
  return <CanSeeStrip items={[{ key: 'complete', on: true, stage: task.codeStages[1], stageIndex: 1, by: 'tutor', at: Date.now() }]} studentName="Sam R." task={task} lessonType="scratch" lessonTasks={[task]} openKey={k} onOpenChange={setK} />
}
createRoot(document.getElementById('r')).render(<App />)
