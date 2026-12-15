import { dateSchema, livedHoursSchema } from '../document/schema.ts';
import { HOURS_MAX, OPS_DATE_MAX, OPS_DATE_MIN } from './constants.ts';

export { dateSchema, instantSchema, windowSchema } from '../document/schema.ts';
export const opsRemainingSchema = livedHoursSchema.max(HOURS_MAX);

export const opsDateSchema = dateSchema.refine(
  (date) => date >= OPS_DATE_MIN && date <= OPS_DATE_MAX,
  `Date must be between ${OPS_DATE_MIN} and ${OPS_DATE_MAX}`,
);
export function dateRangeWithin(from: string, to: string, maxDays: number): boolean {
  if (!opsDateSchema.safeParse(from).success || !opsDateSchema.safeParse(to).success) return false;
  return from <= to && Temporal.PlainDate.from(from).until(to).days < maxDays;
}
