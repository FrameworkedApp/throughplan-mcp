import { z } from 'zod';
import { operationParamsSchemas } from '../ops/index.ts';
import {
  PLANNY_BATCH_MAX_OPERATIONS,
  PLANNY_SUMMARY_MAX,
  type PlannyWriteOperation,
} from '../planny/constants.ts';
import { cappedText } from '../text/index.ts';

export function plannyText(text: string, multiline = false): boolean {
  return !/\p{Cf}/u.test(text) && (multiline || !/[\r\n\u2028\u2029]/u.test(text));
}
function params<N extends PlannyWriteOperation>(op: N): (typeof operationParamsSchemas)[N] {
  const schema = operationParamsSchemas[op];
  return schema.superRefine((value, ctx) => {
    for (const [key, text] of Object.entries(value))
      if (
        ['name', 'line', 'done_when'].includes(key) &&
        typeof text === 'string' &&
        !plannyText(text, key === 'done_when')
      )
        ctx.addIssue({ code: 'custom', path: [key], message: 'Invalid model text' });
  }) as typeof schema;
}
const entry = <N extends PlannyWriteOperation>(op: N) =>
  z.strictObject({ op: z.literal(op), params: params(op) });
const upsert = <N extends PlannyWriteOperation>(op: N) =>
  z.strictObject({ op: z.literal(op), params: params(op), intent: z.enum(['create', 'update']) });
export const plannyEntrySchema = z.discriminatedUnion('op', [
  entry('report_block'),
  entry('set_one_thing'),
  entry('move_block'),
  entry('remove_pin'),
  entry('adjust_day'),
  entry('replan_today'),
  entry('add_exception'),
  entry('remove_exception'),
  entry('set_week_plan'),
  entry('quick_capture'),
  entry('reestimate_step'),
  entry('move_milestone_date'),
  entry('set_goal_line'),
  upsert('upsert_venture'),
  upsert('upsert_product'),
  upsert('upsert_milestone'),
  upsert('upsert_step'),
  entry('delete_object'),
]);
export const proposeInputSchema = z.strictObject({
  summary: cappedText(PLANNY_SUMMARY_MAX)
    .refine((text) => plannyText(text))
    .optional(),
  operations: z.array(plannyEntrySchema).min(1).max(PLANNY_BATCH_MAX_OPERATIONS),
});
export type PlannyEntry = z.infer<typeof plannyEntrySchema>;
export type ProposeInput = z.infer<typeof proposeInputSchema>;
