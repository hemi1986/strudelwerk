import { A2uiSurface, createComponentImplementation } from '@a2ui/react'
import { MessageProcessor } from '@a2ui/web_core'
import { Catalog, CommonSchemas } from '@a2ui/web_core/v1_0'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { EFFECTS, PAD_BOOK, type EffectId } from '../engine/effects'
import { knobs } from '../engine/compile'
import type { GenreId } from '../engine/types'
import { Pad } from '../ui/Pad'

export const CATALOG_ID = 'https://strudelwerk.local/catalogs/booth/v1'

const effectIds = Object.keys(EFFECTS) as [EffectId, ...EffectId[]]

const Board = createComponentImplementation(
  { name: 'Board', schema: z.object({ children: CommonSchemas.ChildList }) },
  ({ props, buildChild }) => (
    <div className="board">
      {(props.children as unknown as (string | { id: string })[] | undefined)?.map((c) => {
        const id = typeof c === 'string' ? c : c.id
        return <div key={id}>{buildChild(id)}</div>
      })}
    </div>
  ),
)

const PadComponent = createComponentImplementation(
  {
    name: 'Pad',
    schema: z.object({
      sectors: z.array(z.object({ effect: z.enum(effectIds), label: z.string().max(12) })).min(3).max(8),
    }),
  },
  ({ props }) => <Pad sectors={props.sectors as { effect: EffectId; label: string }[]} />,
)

const Knob = createComponentImplementation(
  { name: 'Knob', schema: z.object({ label: CommonSchemas.DynamicString, value: CommonSchemas.DynamicNumber }) },
  ({ props, accessibilityRef }) => {
    const value = Number(props.value ?? 0)
    return (
      <label className="knob" style={{ '--v': value } as React.CSSProperties}>
        <input
          ref={accessibilityRef}
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={value}
          onChange={(e) => props.setValue(Number(e.target.value))}
        />
        <span>{String(props.label ?? '')}</span>
      </label>
    )
  },
)

const Offer = createComponentImplementation(
  {
    name: 'Offer',
    schema: z.object({
      text: CommonSchemas.DynamicString,
      yes: z.string().optional(),
      no: z.string().optional(),
      onYes: CommonSchemas.Action,
      onNo: CommonSchemas.Action,
    }),
  },
  ({ props }) => {
    const [answered, setAnswered] = useState<string>()
    useEffect(() => setAnswered(undefined), [props.text])
    const pick = (label: string, act?: () => void) => (
      <button disabled={Boolean(answered)} className={answered === label ? 'here' : ''} onClick={() => { setAnswered(label); act?.() }}>
        {label}
      </button>
    )
    return (
      <div className="offer">
        <p>{String(props.text ?? '')}</p>
        {pick(props.yes ?? 'Do it', props.onYes)}
        {pick(props.no ?? 'Leave it', props.onNo)}
      </div>
    )
  },
)

const parts = [Board, PadComponent, Knob, Offer]
const COMPONENTS = parts.map((c) => c.name)
const catalog = new Catalog(CATALOG_ID, '1.0', parts, [])
export const processor = new MessageProcessor([catalog])

const v = '1.0' as const
processor.processMessages([
  { version: v, createSurface: { surfaceId: 'pad', catalogId: CATALOG_ID } },
  { version: v, createSurface: { surfaceId: 'deck', catalogId: CATALOG_ID } },
  { version: v, updateDataModel: { surfaceId: 'deck', path: '/', value: { knobs: {} } } },
])
showGenrePad('techno')

/** Default pad for a genre. The agent rearranges it with the same message. */
export function showGenrePad(genre: GenreId) {
  processor.processMessages([
    { version: v, updateComponents: { surfaceId: 'pad', components: [{ id: 'root', component: 'Pad', sectors: PAD_BOOK[genre] }] } },
  ])
}

const deck = processor.getSurface('deck')!
deck.dataModel.subscribe<Record<string, unknown>>('/knobs', (values) => {
  for (const [name, value] of Object.entries(values ?? {})) if (typeof value === 'number') knobs[name] = value
})

/** Messages from the agent. Returns readable errors instead of throwing. */
export function receive(messages: unknown): string[] {
  const list = (Array.isArray(messages) ? messages : [messages]) as { [key: string]: { surfaceId?: string } }[]
  const foreign = list.some((m) => Object.values(m).some((b) => b?.surfaceId && !['pad', 'deck'].includes(b.surfaceId)))
  if (foreign) return ['Only the surfaces "pad" and "deck" exist.']
  if (list.some((m) => 'createSurface' in m || 'deleteSurface' in m)) return ['Surfaces "pad" and "deck" already exist, only update them.']
  // The renderer silently shows nothing for unknown types, the agent should hear about it.
  for (const m of list as { updateComponents?: { components?: { component?: string }[] } }[]) {
    const wrong = m.updateComponents?.components?.find((c) => c.component && !COMPONENTS.includes(c.component))
    if (wrong) return [`Unknown component "${wrong.component}". Available: ${COMPONENTS.join(', ')}`]
  }
  return processor.processMessagesWithErrors(list).map((e) => JSON.stringify(e).slice(0, 400))
}

export function onUserAction(handler: (name: string, context: Record<string, unknown>) => void) {
  const sub = deck.onAction.subscribe((a) => handler(a.name, a.context))
  return () => sub.unsubscribe()
}

export const Surface = ({ id }: { id: 'pad' | 'deck' }) => <A2uiSurface surface={processor.getSurface(id) as never} />
