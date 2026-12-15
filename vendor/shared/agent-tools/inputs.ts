import { z } from 'zod';
import { opsDateSchema, dateRangeWithin } from '../ops/index.ts';
import { slugSchema } from '../slug/index.ts';
import { cappedText } from '../text/index.ts';

export const rangeInput = (max: number) =>
  z
    .strictObject({ from: opsDateSchema, to: opsDateSchema })
    .refine((input) => dateRangeWithin(input.from, input.to, max), { path: ['to'] });
export const outlineInput = z.strictObject({
  venture: slugSchema.optional(),
  after: slugSchema.optional(),
});
export const structureInput = z
  .strictObject({
    venture: slugSchema.optional(),
    milestone: slugSchema.optional(),
    step: slugSchema.optional(),
    after: slugSchema.optional(),
  })
  .refine(
    (input) =>
      [input.venture, input.milestone, input.step].filter((value) => value !== undefined).length ===
      1,
  );
export const findInput = z.strictObject({
  text: cappedText(80).refine((text) => [...text].length >= 2),
  kinds: z
    .array(z.enum(['venture', 'product', 'goal_line', 'milestone', 'step']))
    .max(5)
    .optional(),
});
export const statusInput = z.strictObject({ venture: slugSchema.optional() });
export const yearInput = z.strictObject({ year: z.number().int().min(2000).max(2100) });
export const emptyInput = z.strictObject({});
