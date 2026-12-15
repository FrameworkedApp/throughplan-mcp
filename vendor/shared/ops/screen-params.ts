import { z } from 'zod';
import {
  estimateHoursSchema,
  planningRatePercentSchema,
  settingsSchema,
  timezoneSchema,
  weekdaySchema,
  windowSchema,
  windowsSchema,
} from '../document/schema.ts';
import { slugSchema } from '../slug/index.ts';
import { cappedText, TEXT_CAPS } from '../text/index.ts';
import { HOURS_MAX, MARK_LOST_MAX_DAYS } from './constants.ts';
import { dateRangeWithin, opsDateSchema, opsRemainingSchema } from './dates.ts';

export const opsEstimateSchema = estimateHoursSchema.max(HOURS_MAX);
// The hours form's window: quarter hours, start and end different (the plain window's rule). An
// end not after its start runs past midnight; the handler's check of the planning day sets how far
// (12b).
export const usualWindowSchema = windowSchema.refine((value) => {
  const minutes = [value.slice(3, 5), value.slice(9, 11)];
  return minutes.every((part) => part === '00' || part === '15' || part === '30' || part === '45');
}, 'quarter_hour');
// A sleep time: a quarter hour of the clock, HH:MM (13d).
export const sleepTimeSchema = settingsSchema.shape.day_boundary.refine(
  (value) => ['00', '15', '30', '45'].includes(value.slice(3, 5)),
  'quarter_hour',
);
// A block's start a person sets: the same quarter hour of the clock, HH:MM (13l). Written here, as
// sleep's is, so the pinned closure's list of files does not change.
export const blockStartSchema = sleepTimeSchema;
// Up to four blocks of hours a day (13k).
export const USUAL_WINDOWS_PER_DAY = 4;
export const usualHoursWindowsSchema = z
  .partialRecord(weekdaySchema, z.array(usualWindowSchema).max(USUAL_WINDOWS_PER_DAY))
  .refine((windows) => Object.values(windows).some((day) => (day?.length ?? 0) > 0), 'no_windows');

// The capture object without the day: the screens' capture extends it (9d).
export const quickCaptureBase = z
  .object({
    name: cappedText(TEXT_CAPS.name),
    serves: slugSchema,
    estimate_hours: opsEstimateSchema,
    due: opsDateSchema.optional(),
    for_today: z.boolean().default(false),
  })
  .strict();
export const screenParamsSchemas = {
  report_block: z
    .object({
      block_id: z.uuid(),
      item_step: slugSchema.optional(),
      outcome: z.enum(['done', 'partly', 'missed', 'step_finished']),
      remaining_hours: opsRemainingSchema.optional(),
    })
    .strict()
    .refine((value) => (value.outcome === 'partly') === (value.remaining_hours !== undefined), {
      path: ['remaining_hours'],
      message: 'Required only for a partly report',
    }),
  mark_days_lost: z
    .object({ from: opsDateSchema, to: opsDateSchema })
    .strict()
    .refine((value) => dateRangeWithin(value.from, value.to, MARK_LOST_MAX_DAYS), {
      path: ['to'],
      message: `Range must be ordered and span at most ${MARK_LOST_MAX_DAYS} days`,
    }),
  adjust_day: z.object({ windows: windowsSchema }).strict(),
  set_one_thing: z.object({ day: opsDateSchema, step: slugSchema }).strict(),
  move_block: z
    .object({ block_id: z.uuid(), item_step: slugSchema.optional(), day: opsDateSchema })
    .strict(),
  set_block_start: z
    .object({
      block_id: z.uuid(),
      item_step: slugSchema.optional(),
      day: opsDateSchema,
      start: blockStartSchema,
    })
    .strict(),
  remove_pin: z.object({ pin_id: z.uuid() }).strict(),
  replan_today: z.object({}).strict(),
  undo_last_batch: z.object({}).strict(),
  restore: z.object({}).strict(),
  add_exception: z
    .object({
      from: opsDateSchema,
      to: opsDateSchema.optional(),
      mode: z.enum(['replace', 'add']).default('replace'),
      windows: windowsSchema,
    })
    .strict()
    .refine((value) => value.to === undefined || value.to >= value.from, {
      path: ['to'],
      message: 'Exception end must be on or after its start',
    })
    .refine((value) => value.mode !== 'add' || value.windows.length > 0, {
      path: ['windows'],
      message: 'An add exception needs at least one window',
    }),
  remove_exception: z.object({ slug: slugSchema }).strict(),
  set_week_plan: z
    .object({
      week_start_date: opsDateSchema,
      days: z.record(opsDateSchema, windowsSchema.nullable()).refine((days) => {
        const count = Object.keys(days).length;
        return count >= 1 && count <= 7;
      }, 'Expected one to seven days'),
    })
    .strict(),
  // The screens' capture: the base with an optional day to put the step on (9d). for_today with a
  // day is refused; a day equal to the plan's today is the same request as for_today.
  quick_capture: quickCaptureBase
    .extend({
      day: opsDateSchema
        .optional()
        .describe(
          'The day to put the new step on (what fits goes on that day). Use due for the day it should be finished by.',
        ),
    })
    .refine((value) => !(value.for_today && value.day !== undefined), {
      path: ['day'],
      message: 'Send for_today or a day, not both',
    }),
  reestimate_step: z.object({ slug: slugSchema, estimate_hours: opsEstimateSchema }).strict(),
  move_milestone_date: z.object({ slug: slugSchema, date: opsDateSchema }).strict(),
  mark_milestone_done: z.object({ slug: slugSchema, done_on: opsDateSchema }).strict(),
  set_planning_rate: z.object({ planning_rate_percent: planningRatePercentSchema }).strict(),
  set_usual_hours: z
    .object({ windows: usualHoursWindowsSchema, time_zone: timezoneSchema.optional() })
    .strict(),
  set_sleep: z.object({ asleep: sleepTimeSchema, awake: sleepTimeSchema }).strict(),
  // Settings' ventures (13k): the full list holds these same objects.
  upsert_venture: z
    .object({ slug: slugSchema, name: cappedText(TEXT_CAPS.name).optional() })
    .strict(),
  delete_object: z.object({ slug: slugSchema }).strict(),
} as const;

export const SCREEN_OPERATIONS = Object.keys(
  screenParamsSchemas,
) as (keyof typeof screenParamsSchemas)[];
export type ScreenOperation = keyof typeof screenParamsSchemas;
