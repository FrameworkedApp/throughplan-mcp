import { z } from 'zod';
import { RESOLVED_WINDOWS_PER_DAY_MAX } from '../capacity/constants.ts';
import { dateSchema, instantSchema, settingsSchema } from '../document/schema.ts';
import { slugSchema } from '../slug/index.ts';
import { CAPACITY_RANGE_MAX_DAYS } from './constants.ts';
import { dateRangeWithin, opsDateSchema } from './dates.ts';

export const planReadSchema = z
  .object({
    plan_id: z.uuid(),
    revision: z.number().int().nonnegative(),
    settings: settingsSchema.extend({
      // 13d: when the person sleeps, absent until they have been asked.
      sleep: z
        .object({
          asleep: settingsSchema.shape.day_boundary,
          awake: settingsSchema.shape.day_boundary,
        })
        .strict()
        .optional(),
    }),
    today: dateSchema,
  })
  .strict();
const minutesSchema = z.number().int().nonnegative();
export const capacityDaySchema = z
  .object({
    day: dateSchema,
    bounds: z.object({ start: instantSchema, end: instantSchema }).strict(),
    windows: z
      .array(
        z
          .object({
            start: instantSchema,
            end: instantSchema,
            // Resolved instants can have equal wall times across a DST fold or a full day.
            local: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/),
            minutes: minutesSchema,
            placeable_minutes: minutesSchema,
          })
          .strict(),
      )
      .max(RESOLVED_WINDOWS_PER_DAY_MAX),
    minutes: minutesSchema,
    placeable_minutes: minutesSchema,
    decided_by: z
      .object({
        layer: z.enum(['day_adjustment', 'week_tweak', 'exception', 'period', 'none']),
        slug: slugSchema.optional(),
      })
      .strict(),
    holidays: z.array(
      z.object({ name: z.string(), date: dateSchema, observed: dateSchema }).strict(),
    ),
  })
  .strict();
export const capacityResponseSchema = z.object({ days: z.array(capacityDaySchema) }).strict();
export const capacityQuerySchema = z
  .object({ from: opsDateSchema, to: opsDateSchema })
  .strict()
  .refine((value) => dateRangeWithin(value.from, value.to, CAPACITY_RANGE_MAX_DAYS), {
    path: ['to'],
    message: `Range must be ordered and span at most ${CAPACITY_RANGE_MAX_DAYS} days`,
  });
