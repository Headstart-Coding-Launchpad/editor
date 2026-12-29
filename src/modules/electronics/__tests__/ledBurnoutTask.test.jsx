// The `ledBurnout` task field: what the validator says about it, and the Builder's tick box.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BuilderWorkspace from '../BuilderWorkspace.jsx'
import electronics from '../definition.js'
import { launchPad } from './helpers/launchPad.jsx'

const loopCheck = {
  type: 'circuit_same_loop',
  component: { type: 'led' },
  with: { type: 'resistor' },
}
const lit = { type: 'circuit_component_powered', component: { type: 'led' } }

function validate(task) {
  const errors = []
  const warnings = []
  electronics.validateTask(
    { id: 1, title: 'Pop', starterCircuit: launchPad(), ...task },
    { n: 1, errors, warnings }
  )
  return { errors, burnout: warnings.filter((text) => /ledBurnout/.test(text)) }
}

describe('ledBurnout validation', () => {
  it('must be true or false', () => {
    expect(validate({ ledBurnout: 'yes' }).errors).toEqual([
      'Task 1 ledBurnout must be true or false',
    ])
    expect(validate({ ledBurnout: true, check: [loopCheck] })).toEqual({ errors: [], burnout: [] })
    expect(validate({ ledBurnout: false, check: [lit] })).toEqual({ errors: [], burnout: [] })
  })

  it('warns when a popped LED would still pass the check', () => {
    expect(validate({ ledBurnout: true, check: [lit] }).burnout).toHaveLength(1)
    expect(validate({ ledBurnout: true, check: [lit, loopCheck] }).burnout).toEqual([])
    const path = {
      type: 'circuit_path_includes',
      from: { type: 'battery', pin: 'positive' },
      to: { type: 'led', pin: 'anode' },
      includes: { type: 'resistor' },
    }
    expect(validate({ ledBurnout: true, check: [path] }).burnout).toEqual([])
    expect(validate({ ledBurnout: true }).burnout).toEqual([]) // no check, nothing to pass
  })
})

describe('ledBurnout in the Builder', () => {
  const box = () => screen.getByRole('checkbox', { name: /LEDs pop without a resistor/ })
  function show(task) {
    const onUpdate = vi.fn()
    render(
      <BuilderWorkspace
        task={{ id: 1, starterCircuit: launchPad(), codeStages: [], ...task }}
        onUpdate={onUpdate}
        codeTab="starter"
        codeStages={[]}
        handleCodeTabChange={vi.fn()}
        handleAddStage={vi.fn()}
        handleRemoveStage={vi.fn()}
      />
    )
    return onUpdate
  }

  it('is off by default; ticking it sets the field and unticking removes it', () => {
    const onUpdate = show({})
    expect(box()).not.toBeChecked()
    fireEvent.click(box())
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ ledBurnout: true }))
  })

  it('unticking removes the field', () => {
    const onUpdate = show({ ledBurnout: true })
    expect(box()).toBeChecked()
    fireEvent.click(box())
    expect(onUpdate.mock.calls[0][0]).not.toHaveProperty('ledBurnout')
  })
})
