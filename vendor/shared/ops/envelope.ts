import { z } from 'zod';
import { HTTP_BATCH_MAX_OPERATIONS, BATCH_WEEK_PLANS_MAX } from './constants.ts';
import { screenParamsSchemas } from './screen-params.ts';
export { apiErrorSchema } from '../errors/index.ts';

export const modeFieldsSchema = z.object({
  apply: z.boolean(),
  revision: z.number().int().nonnegative().optional(),
  batch_id: z.uuid().optional(),
});

export function withModeRules<S extends z.ZodObject>(schema: S): S {
  return schema
    .refine((value) => !value.apply || value.revision !== undefined, {
      path: ['revision'],
      message: 'required when apply is true',
    })
    .refine((value) => value.apply || value.batch_id === undefined, {
      path: ['batch_id'],
      message: 'only with apply',
    });
}
export function singleOperationRequestSchema(params: z.ZodObject) {
  return withModeRules(params.extend(modeFieldsSchema.shape));
}
export type ModeFields = z.infer<typeof modeFieldsSchema>;

export const batchEntrySchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('report_block'), params: screenParamsSchemas.report_block }),
  z.strictObject({ op: z.literal('set_one_thing'), params: screenParamsSchemas.set_one_thing }),
  z.strictObject({ op: z.literal('remove_pin'), params: screenParamsSchemas.remove_pin }),
  z.strictObject({ op: z.literal('set_week_plan'), params: screenParamsSchemas.set_week_plan }),
  z.strictObject({ op: z.literal('add_exception'), params: screenParamsSchemas.add_exception }),
  z.strictObject({ op: z.literal('quick_capture'), params: screenParamsSchemas.quick_capture }),
]);
export const batchRequestSchema = withModeRules(
  z.strictObject({
    ...modeFieldsSchema.shape,
    operations: z
      .array(batchEntrySchema)
      .min(1)
      .max(HTTP_BATCH_MAX_OPERATIONS)
      .refine(
        (entries) =>
          entries.filter((entry) => entry.op === 'set_week_plan').length <= BATCH_WEEK_PLANS_MAX,
        'Too many week plans',
      )
      .refine(
        (entries) => entries.filter((entry) => entry.op === 'add_exception').length <= 1,
        'Too many exceptions',
      ),
  }),
);
export type BatchEntry = z.infer<typeof batchEntrySchema>;
export type BatchRequest = z.infer<typeof batchRequestSchema>;

export function splitRequest(body: Record<string, unknown>): {
  mode: ModeFields;
  params: Record<string, unknown>;
} {
  const { apply, revision, batch_id, ...params } = body;
  return { mode: modeFieldsSchema.parse({ apply, revision, batch_id }), params };
}
