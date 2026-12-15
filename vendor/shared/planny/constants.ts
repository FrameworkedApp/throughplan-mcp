export const PLANNY_BATCH_MAX_OPERATIONS = 10;
export const PLANNY_MESSAGE_MAX = 2000;
export const PLANNY_SUMMARY_MAX = 200;
export const PLANNY_BATCH_TTL_HOURS = 24;
export const PLANNY_OPEN_BATCHES_MAX = 20;
export const PLANNY_TEXT_DELTA_MAX = 4000;
export const PLANNY_WRITE_OPERATIONS = [
  'report_block',
  'set_one_thing',
  'move_block',
  'remove_pin',
  'adjust_day',
  'replan_today',
  'add_exception',
  'remove_exception',
  'set_week_plan',
  'quick_capture',
  'reestimate_step',
  'move_milestone_date',
  'set_goal_line',
  'upsert_venture',
  'upsert_product',
  'upsert_milestone',
  'upsert_step',
  'delete_object',
] as const;
export const PLANNY_UPSERTS = [
  'upsert_venture',
  'upsert_product',
  'upsert_milestone',
  'upsert_step',
] as const;
export const PLANNY_MARKUP_PERCENT = 20;
export const PLANNY_CREDIT_MAX = 200_000_000;
// 'invitation': a standard instance in production, where Planny is open by invitation only.
export const PLANNY_CLOSED = ['none', 'credit', 'paused', 'unavailable', 'invitation'] as const;
export const PLANNY_ACTIVITIES = ['thinking', 'reading', 'proposing'] as const;
export const PLANNY_STOPS = [
  'complete',
  'turn_cap',
  'tool_cap',
  'token_cap',
  'daily_cap',
  'credit',
] as const;
export const PLANNY_STREAM_ERRORS = [
  'overloaded',
  'upstream',
  'timeout',
  'restarting',
  'ended',
  'refused',
  'truncated',
] as const;
export const SUBJECT_KINDS = [
  'venture',
  'product',
  'goal_line',
  'milestone',
  'step',
  'block',
  'pin',
  'day',
  'week',
  'exception',
] as const;
export const PLANNY_FIELDS = [
  'name',
  'line',
  'done_when',
  'date',
  'quarter',
  'estimate',
  'due',
  'depends_on',
  'serves',
  'product',
  'venture',
  'windows',
  'mode',
  'range',
  'outcome',
  'remaining',
  'day',
  'for_today',
  'level',
  'period',
  'item',
] as const;
export type PlannyWriteOperation = (typeof PLANNY_WRITE_OPERATIONS)[number];
export type PlannyClosed = (typeof PLANNY_CLOSED)[number];
export type PlannyActivity = (typeof PLANNY_ACTIVITIES)[number];
export type PlannyStop = (typeof PLANNY_STOPS)[number];
export type PlannyStreamError = (typeof PLANNY_STREAM_ERRORS)[number];
