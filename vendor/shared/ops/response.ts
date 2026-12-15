import { z } from 'zod';
import { dateSchema, instantSchema, windowSchema } from '../document/schema.ts';
import { slugSchema } from '../slug/index.ts';
import {
  ETA_STATES,
  OVERRIDE_LAYERS,
  PIN_FLAGS,
  PIN_ROLES,
  READOUT_LIST_MAX,
} from './constants.ts';

const fieldChange = z.object({ from: z.json(), to: z.json() }).strict();
const objectDiff = z
  .object({
    created: z.array(slugSchema),
    updated: z.array(
      z.object({ slug: slugSchema, fields: z.record(z.string(), fieldChange) }).strict(),
    ),
    deleted: z.array(slugSchema),
  })
  .strict();
export const OBJECT_TYPES = [
  'ventures',
  'products',
  'goal_lines',
  'milestones',
  'steps',
  'capacity',
] as const;
const overrideEntry = z
  .object({ date: dateSchema, layer: z.enum(OVERRIDE_LAYERS), windows: z.array(windowSchema) })
  .strict();
const pinEntry = z
  .object({
    id: z.uuid(),
    step: slugSchema,
    day: dateSchema,
    role: z.enum(PIN_ROLES),
    claimed_hours: z.number().nullable(),
  })
  .strict();
export const opsDiffSchema = z
  .object({
    ventures: objectDiff,
    products: objectDiff,
    goal_lines: objectDiff,
    milestones: objectDiff,
    steps: objectDiff,
    capacity: objectDiff,
    settings: z.record(z.string(), fieldChange),
    blocks: z.array(z.object({ id: z.uuid(), fields: z.record(z.string(), fieldChange) }).strict()),
    capacity_overrides: z
      .object({ created: z.array(overrideEntry), deleted: z.array(overrideEntry) })
      .strict(),
    pins: z
      .object({ created: z.array(pinEntry), deleted: z.array(pinEntry) })
      .strict()
      .default(() => ({ created: [], deleted: [] })),
  })
  .strict();
export const etaSideSchema = z
  .object({
    state: z.enum(ETA_STATES),
    placed_finish: dateSchema.nullable(),
    latest_finish: dateSchema.nullable(),
    slack_days: z.number().int().nullable(),
    remaining_hours: z.number().nonnegative(),
  })
  .strict();
export const movedBlockSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('step'),
      step: slugSchema,
      step_id: z.uuid(),
      from_days: z.array(dateSchema),
      to_days: z.array(dateSchema),
      carried_from_day: dateSchema.nullable(),
      displaced_by: z.array(slugSchema),
    })
    .strict(),
  z
    .object({
      kind: z.literal('one_thing'),
      day: dateSchema,
      from: slugSchema.nullable(),
      to: slugSchema.nullable(),
      from_step_id: z.uuid().nullable(),
      to_step_id: z.uuid().nullable(),
      from_hours: z.number().nullable(),
      to_hours: z.number().nullable(),
    })
    .strict(),
]);
export const etaChangeSchema = z
  .object({
    step: slugSchema,
    step_id: z.uuid(),
    milestone: slugSchema.nullable(),
    from: etaSideSchema.nullable(),
    to: etaSideSchema,
  })
  .strict();
export const milestoneRiskSchema = z
  .object({
    milestone: slugSchema,
    milestone_id: z.uuid(),
    from: z.enum(ETA_STATES).nullable(),
    to: z.enum(ETA_STATES),
    steps: z.array(slugSchema),
  })
  .strict();
export const pinFlagSchema = z
  .object({
    pin: z.uuid(),
    step: slugSchema,
    step_id: z.uuid(),
    day: dateSchema,
    role: z.enum(PIN_ROLES),
    reasons: z.array(z.enum(PIN_FLAGS)).min(1),
  })
  .strict();
const counts = z
  .object({
    blocks: z.number().int().nonnegative(),
    eta_changed: z.number().int().nonnegative(),
    milestones_at_risk: z.number().int().nonnegative(),
    pins_flagged: z.number().int().nonnegative(),
  })
  .strict();
export const movedSchema = z
  .object({
    blocks: z.array(movedBlockSchema).max(READOUT_LIST_MAX),
    eta_changed: z.array(etaChangeSchema).max(READOUT_LIST_MAX),
    milestones_at_risk: z.array(milestoneRiskSchema).max(READOUT_LIST_MAX),
    pins_flagged: z.array(pinFlagSchema).max(READOUT_LIST_MAX),
    omitted: counts.default(() => ({
      blocks: 0,
      eta_changed: 0,
      milestones_at_risk: 0,
      pins_flagged: 0,
    })),
  })
  .strict();
export const EMPTY_MOVED: Moved = {
  blocks: [],
  eta_changed: [],
  milestones_at_risk: [],
  pins_flagged: [],
  omitted: { blocks: 0, eta_changed: 0, milestones_at_risk: 0, pins_flagged: 0 },
};
export const lostEntrySchema = z
  .object({
    type: z.enum(['block', 'item', 'step', 'milestone', 'capacity_override', 'pin']),
    ref: z.string(),
    what: z.string(),
  })
  .strict();
export const opsResponseSchema = z
  .object({
    ok: z.literal(true),
    mode: z.enum(['propose', 'apply']),
    revision: z.number().int().nonnegative(),
    batch_id: z.uuid().optional(),
    replayed: z.boolean().optional(),
    as_of: instantSchema,
    replan_from: dateSchema,
    diff: opsDiffSchema,
    moved: movedSchema,
    lost: z.array(lostEntrySchema).optional(),
  })
  .strict();
export const applyOpsResponseSchema = opsResponseSchema.extend({
  mode: z.literal('apply'),
  batch_id: z.uuid(),
});
export type OpsDiff = z.infer<typeof opsDiffSchema>;
export type Moved = z.infer<typeof movedSchema>;
export type LostEntry = z.infer<typeof lostEntrySchema>;
export type OpsResponse = z.infer<typeof opsResponseSchema>;
export type ApplyOpsResponse = z.infer<typeof applyOpsResponseSchema>;

export function emptyDiff(): OpsDiff {
  const emptyObject = () => ({ created: [], updated: [], deleted: [] });
  return {
    ventures: emptyObject(),
    products: emptyObject(),
    goal_lines: emptyObject(),
    milestones: emptyObject(),
    steps: emptyObject(),
    capacity: emptyObject(),
    settings: {},
    blocks: [],
    capacity_overrides: { created: [], deleted: [] },
    pins: { created: [], deleted: [] },
  };
}
