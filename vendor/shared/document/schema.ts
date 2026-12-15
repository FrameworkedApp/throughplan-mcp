import { z } from 'zod';
import { slugSchema } from '../slug/index.ts';
import { cappedText, DOCUMENT_CAPS, TEXT_CAPS } from '../text/index.ts';
import { ETA_STATES } from '../ops/constants.ts';

export const weekdaySchema = z.enum([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]);
export type Weekday = z.infer<typeof weekdaySchema>;
export const dateSchema = z.iso.date();
export const instantSchema = z.iso.datetime();
export const estimateHoursSchema = z.number().multipleOf(0.25).positive();
export const livedHoursSchema = z.number().multipleOf(0.25).nonnegative();
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export const windowSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/)
  .refine(
    (value) => value.slice(0, 5) !== value.slice(6),
    'a window needs different start and end times',
  );
export const windowsSchema = z.array(windowSchema).max(DOCUMENT_CAPS.windows_per_day);
export const goalLevelSchema = z.enum(['someday', 'five_years', 'year', 'month']);
export const planningRatePercentSchema = z.number().int().min(10).max(100);
const deletedSchema = z.literal(true).optional();

export const timezoneSchema = z.string().refine((value) => {
  try {
    new Temporal.ZonedDateTime(0n, value);
    return true;
  } catch {
    return false;
  }
}, 'Unknown timezone');

export const quarterSchema = z.string().refine((value) => {
  const parts = value.split('/');
  if (parts.length !== 2) return false;
  const [start, end] = parts;
  return dateSchema.safeParse(start).success && dateSchema.safeParse(end).success && start! <= end!;
}, 'Expected YYYY-MM-DD/YYYY-MM-DD with the end on or after the start');

export const settingsSchema = z
  .object({
    planning_rate_percent: planningRatePercentSchema,
    timezone: timezoneSchema,
    day_boundary: z.string().regex(timePattern),
    week_start: weekdaySchema,
  })
  .strict();

export const productSchema = z
  .object({
    slug: slugSchema,
    name: cappedText(TEXT_CAPS.name),
    deleted: deletedSchema,
  })
  .strict();
export const ventureSchema = z
  .object({
    slug: slugSchema,
    name: cappedText(TEXT_CAPS.name),
    products: z.array(productSchema).max(DOCUMENT_CAPS.products_per_venture).optional(),
    deleted: deletedSchema,
  })
  .strict();
export const goalLineSchema = z
  .object({
    slug: slugSchema,
    line: cappedText(TEXT_CAPS.line),
    level: goalLevelSchema,
    period_start: dateSchema,
    deleted: deletedSchema,
  })
  .strict();
export const milestoneSchema = z
  .object({
    slug: slugSchema,
    venture: slugSchema,
    product: slugSchema.optional(),
    name: cappedText(TEXT_CAPS.name),
    date: dateSchema,
    done_when: cappedText(TEXT_CAPS.done_when),
    quarter: quarterSchema.optional(),
    estimate_hours: estimateHoursSchema.optional(),
    lived: z
      .object({
        done_on: dateSchema.nullable(),
        eta: z.enum(ETA_STATES).optional(),
        placed_finish: dateSchema.nullable().optional(),
        latest_finish: dateSchema.nullable().optional(),
      })
      .strict()
      .optional(),
    deleted: deletedSchema,
  })
  .strict();

export const stepLivedSchema = z
  .object({
    logged_hours: livedHoursSchema,
    remaining_override_hours: livedHoursSchema.nullable(),
    override_at: instantSchema.nullable(),
    closed_as: z.enum(['done', 'abandoned']).nullable(),
    closed_on: dateSchema.nullable(),
    eta: z.enum(ETA_STATES).optional(),
    placed_finish: dateSchema.nullable().optional(),
    latest_finish: dateSchema.nullable().optional(),
    first_day: dateSchema.nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.closed_as === null) !== (value.closed_on === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['closed_on'],
        message: 'Closure kind and date must both be null or both be set',
      });
    }
    if ((value.remaining_override_hours === null) !== (value.override_at === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['override_at'],
        message: 'Remaining override and its instant must both be null or both be set',
      });
    }
  });
export const stepSchema = z
  .object({
    slug: slugSchema,
    name: cappedText(TEXT_CAPS.name),
    serves: slugSchema,
    estimate_hours: estimateHoursSchema,
    depends_on: z.array(slugSchema).max(DOCUMENT_CAPS.depends_on).optional(),
    due: dateSchema.optional(),
    lived: stepLivedSchema.optional(),
    deleted: deletedSchema,
  })
  .strict();

export const capacityPeriodSchema = z
  .object({
    slug: slugSchema,
    valid_from: dateSchema,
    windows: z.partialRecord(weekdaySchema, windowsSchema),
    deleted: deletedSchema,
  })
  .strict();
export const capacityExceptionSchema = z
  .object({
    slug: slugSchema,
    from: dateSchema,
    to: dateSchema.optional(),
    mode: z.enum(['replace', 'add']).default('replace'),
    windows: windowsSchema,
    deleted: deletedSchema,
  })
  .strict()
  .refine((value) => value.to === undefined || value.to >= value.from, {
    path: ['to'],
    message: 'Exception end must be on or after its start',
  });
export const capacitySchema = z
  .object({
    periods: z.array(capacityPeriodSchema).max(DOCUMENT_CAPS.periods),
    exceptions: z.array(capacityExceptionSchema).max(DOCUMENT_CAPS.exceptions),
  })
  .strict();

export const forecastSchema = z
  .object({
    as_of: instantSchema,
    years: z
      .array(
        z
          .object({
            year: z.number().int().min(2000).max(2100),
            needed_hours: z.number().nonnegative(),
            available_hours: z.number().nonnegative(),
            shortfall_hours: z.number().nonnegative(),
            flagged: z.boolean(),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();

// Duplicate slugs, unknown references and dependency cycles are checked when importing.
export const documentSchema = z
  .object({
    version: z.literal(1),
    settings: settingsSchema,
    ventures: z.array(ventureSchema).max(DOCUMENT_CAPS.ventures),
    goal_lines: z.array(goalLineSchema).max(DOCUMENT_CAPS.goal_lines),
    milestones: z.array(milestoneSchema).max(DOCUMENT_CAPS.milestones),
    steps: z.array(stepSchema).max(DOCUMENT_CAPS.steps),
    capacity: capacitySchema,
    forecast: forecastSchema.optional(),
  })
  .strict();
export type Document = z.infer<typeof documentSchema>;
