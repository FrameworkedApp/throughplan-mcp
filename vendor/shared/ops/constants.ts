export const PLAN_LOCK_TIMEOUT_MS = 5000;
export const STATEMENT_TIMEOUT_MS = 10_000;
export const OPS_BODY_MAX_BYTES = 64 * 1024;
export const CAPACITY_RANGE_MAX_DAYS = 92;
export const CALENDAR_RANGE_MAX_DAYS = 42;
export const MARK_LOST_MAX_DAYS = 62;
export const STEP_WINDOW_MONTHS = 12;
export const HOURS_MAX = 10_000;
export const OPS_DATE_MIN = '2000-01-01';
export const OPS_DATE_MAX = '2100-12-31';
export const OVERRIDE_LAYERS = ['week_tweak', 'day_adjustment'] as const;
export type OverrideLayer = (typeof OVERRIDE_LAYERS)[number];
// Append-only vocabularies: stored operation responses replay through these values.
export const PIN_ROLES = ['placed', 'one_thing'] as const;
export type PinRole = (typeof PIN_ROLES)[number];
export const PIN_FLAGS = [
  'dependency_slipped',
  'deadline_before_day',
  'does_not_fit',
  'day_overcommitted',
] as const;
export type PinFlag = (typeof PIN_FLAGS)[number];
export const ETA_STATES = [
  'done',
  'on_track',
  'at_risk',
  'past_date',
  'overdue',
  'beyond_cap',
  'beyond_window',
  'blocked',
  'needs_breakdown',
] as const;
export type EtaState = (typeof ETA_STATES)[number];
export const PLACED_PINS_PER_DAY_MAX = 4;
export const PIN_OPERATIONS_PER_BATCH_MAX = 3;
export const SCHEDULER_BATCH_DEADLINE_MS = 3500;
export const READOUT_DAYS = 14;
export const READOUT_ONE_THING_DAYS = 2;
export const READOUT_LIST_MAX = 50;
export const IMPORT_BODY_MAX_BYTES = 2 * 1024 * 1024;
export const DOOR_BODY_MAX_BYTES = 65_536;
export const IMPORT_YAML_LIMITS = {
  tokens: 1_000_000,
  indentColumns: 48,
  depth: 12,
  nodes: 200_000,
  itemsPerCollection: 2_500,
  scalarChars: 2_000,
  keyChars: 64,
} as const;
export const IMPORT_LIST_MAX = 500;
export const IMPORT_ISSUES_MAX = 100;
export const STEP_SIZE_WARNING_MINUTES = 720;
export const SNAPSHOTS_KEPT = 3;
export const API_TOKEN_SCOPES = ['import', 'export', 'read', 'propose'] as const;
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];
export const SLUG_KINDS = [
  'venture',
  'product',
  'goal_line',
  'milestone',
  'step',
  'capacity_period',
  'capacity_exception',
] as const;

export const OPERATION_NAMES = [
  'report_block',
  'mark_days_lost',
  'adjust_day',
  'add_exception',
  'remove_exception',
  'set_week_plan',
  'quick_capture',
  'reestimate_step',
  'move_milestone_date',
  'mark_milestone_done',
  'set_goal_line',
  'set_planning_rate',
  'upsert_venture',
  'upsert_product',
  'upsert_goal_line',
  'upsert_milestone',
  'upsert_step',
  'delete_object',
  'undo_last_batch',
  'set_one_thing',
  'move_block',
  'remove_pin',
  'replan_today',
  'import',
  'restore',
  'set_usual_hours',
  'set_sleep',
  'set_block_start',
] as const;

export type OperationName = (typeof OPERATION_NAMES)[number];

export function routeName(operation: OperationName): string {
  return operation.replaceAll('_', '-');
}

export const HTTP_BATCH_MAX_OPERATIONS = 40;
export const HTTP_BATCH_OPERATIONS = [
  'report_block',
  'set_one_thing',
  'remove_pin',
  'set_week_plan',
  'add_exception',
  'quick_capture',
] as const;
export const BATCH_WEEK_PLANS_MAX = 3;
export const REVIEW_ROWS_PER_CYCLE_MAX = 20;
export const REVIEW_LOOKBACK_DAYS = 13;
export const REVIEW_LIST_MAX = 50;
export const REVIEW_STEPS = ['close', 'hours', 'replan'] as const;
export const TWEAK_HORIZON_DAYS = 14;
export const NUDGE_POINTS = 10;
export const NUDGE_HALF_MIN_MINUTES = 120;
export const CANDIDATES_MAX = 50;
export const RITUAL_OPENS_PER_DAY_MAX = 100;
export const RITUAL_OPEN_COALESCE_SECONDS = 60;
export const READOUT_LEADS = [
  'reported',
  'marked_lost',
  'hours_changed',
  'one_thing_chosen',
  'choice_cleared',
  'moved',
  'pin_removed',
  'replanned',
  'undone',
  'updated',
  'captured',
  'exception_added',
  'exception_removed',
  'week_set',
  'reestimated',
  'milestone_moved',
  'milestone_done',
  'rate_set',
  'restored',
  'usual_hours_set',
  'sleep_set',
  'block_start_set',
] as const;
