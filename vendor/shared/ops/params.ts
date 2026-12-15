import { z } from 'zod';
import { documentSchema, goalLevelSchema, quarterSchema } from '../document/schema.ts';
import { slugSchema } from '../slug/index.ts';
import { cappedText, DOCUMENT_CAPS, TEXT_CAPS } from '../text/index.ts';
import { OPERATION_NAMES, routeName, type OperationName } from './constants.ts';
import { opsEstimateSchema, screenParamsSchemas } from './screen-params.ts';
export { opsEstimateSchema } from './screen-params.ts';
export {
  screenParamsSchemas,
  quickCaptureBase,
  SCREEN_OPERATIONS,
  type ScreenOperation,
} from './screen-params.ts';
export { OPERATION_NAMES, routeName, type OperationName } from './constants.ts';
import { opsDateSchema } from './dates.ts';
export { dateRangeWithin, opsDateSchema, opsRemainingSchema } from './dates.ts';

export function isAlignedPeriodStart(
  level: z.infer<typeof goalLevelSchema>,
  date: string,
): boolean {
  return date.slice(8) === '01' && (level === 'month' || date.slice(5, 7) === '01');
}

const opsQuarterSchema = quarterSchema.refine(
  (quarter) => quarter.split('/').every((date) => opsDateSchema.safeParse(date).success),
  'Quarter dates must be within the operation date range',
);
const goalPeriodAligned = (value: {
  level?: z.infer<typeof goalLevelSchema> | undefined;
  period_start?: string | undefined;
}) =>
  value.level === undefined ||
  value.period_start === undefined ||
  isAlignedPeriodStart(value.level, value.period_start);
const goalPeriodIssue = {
  path: ['period_start'],
  message: 'Period start must align with its level',
};

export const operationParamsSchemas = {
  import: z.object({ document: documentSchema }).strict(),
  ...screenParamsSchemas,
  set_goal_line: z
    .object({
      level: goalLevelSchema,
      period_start: opsDateSchema,
      line: cappedText(TEXT_CAPS.line),
    })
    .strict()
    .refine(goalPeriodAligned, goalPeriodIssue),
  upsert_product: z
    .object({
      slug: slugSchema,
      venture: slugSchema.optional(),
      name: cappedText(TEXT_CAPS.name).optional(),
    })
    .strict(),
  upsert_goal_line: z
    .object({
      slug: slugSchema,
      level: goalLevelSchema.optional(),
      period_start: opsDateSchema.optional(),
      line: cappedText(TEXT_CAPS.line).optional(),
    })
    .strict()
    .refine(goalPeriodAligned, goalPeriodIssue),
  upsert_milestone: z
    .object({
      slug: slugSchema,
      venture: slugSchema.optional(),
      name: cappedText(TEXT_CAPS.name).optional(),
      date: opsDateSchema.optional(),
      done_when: cappedText(TEXT_CAPS.done_when).optional(),
      product: slugSchema.nullable().optional(),
      quarter: opsQuarterSchema.nullable().optional(),
      estimate_hours: opsEstimateSchema.nullable().optional(),
    })
    .strict(),
  upsert_step: z
    .object({
      slug: slugSchema,
      name: cappedText(TEXT_CAPS.name).optional(),
      serves: slugSchema.optional(),
      estimate_hours: opsEstimateSchema.optional(),
      depends_on: z
        .array(slugSchema)
        .max(DOCUMENT_CAPS.depends_on)
        .refine((slugs) => new Set(slugs).size === slugs.length, 'Dependencies must be unique')
        .optional(),
      due: opsDateSchema.nullable().optional(),
    })
    .strict(),
} as const;

export type OperationParams<N extends OperationName> = z.infer<(typeof operationParamsSchemas)[N]>;

export const COOKIE_OPERATIONS = OPERATION_NAMES.filter((name) => name !== 'import');
export const OPERATION_BY_ROUTE = new Map(COOKIE_OPERATIONS.map((name) => [routeName(name), name]));

const decimal = z
  .string()
  .regex(/^\d{1,9}$/)
  .transform(Number);
export const importQuerySchema = z
  .object({
    apply: z.literal('true').optional(),
    revision: decimal.optional(),
    batch_id: z.uuid().optional(),
    document_hash: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
  })
  .strict()
  .refine((query) => (query.apply === undefined) === (query.revision === undefined), {
    path: ['revision'],
  })
  .refine((query) => (query.apply === undefined) === (query.document_hash === undefined), {
    path: ['document_hash'],
  })
  .refine((query) => query.apply !== undefined || query.batch_id === undefined, {
    path: ['batch_id'],
  });
