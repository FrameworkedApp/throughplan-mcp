import { z } from 'zod';
import { slugSchema } from '../slug/index.ts';

export { ZodError } from 'zod';

export const errorCodeSchema = z.enum([
  'malformed',
  'unauthenticated',
  'not_found',
  'revision_conflict',
  'body_too_large',
  'validation_failed',
  'rate_limited',
  'internal',
  'unknown_key',
  'bad_slug',
  'duplicate_slug',
  'dependency_cycle',
  'missing_estimate',
  'text_over_cap',
  'unknown_reference',
  'plan_lock_timeout',
  'csrf_rejected',
  'operation_refused',
  'operation_timeout',
  'insufficient_scope',
  'step_up_required',
  'passkey_rejected',
  'code_rejected',
  'access_refused',
  'planny_unavailable',
  'planny_busy',
  'conversation_ended',
  'proposal_waiting',
  'email_unavailable',
]);
export const accessRefusalSchema = z.enum([
  'last_passkey',
  'passkey_limit',
  'endpoint_not_allowed',
  'push_unavailable',
  'push_failed',
  'demo_closed',
  'waitlist_codes',
  'demo_messages',
  'signups_closed',
]);
export type AccessRefusal = z.infer<typeof accessRefusalSchema>;
export const refusalReasonSchema = z.enum(['lived_state']);
const pinRefusalReasons = [
  'one_thing_taken',
  'pin_dependency',
  'day_passed',
  'day_beyond_cap',
  'no_window',
  'nothing_to_place',
  'already_pinned',
  'step_closed',
  'milestone_done',
  'block_started',
] as const;
const pinRefusals: ReadonlySet<string> = new Set(pinRefusalReasons);
const pinRefusalDetailSchema = z.enum([
  'finishes_after_day',
  'not_done',
  'newly_flags_pin',
  'tonight_over',
  'pin_operations_per_batch',
]);
export const operationRefusalSchema = z.enum([
  'lived_state',
  'has_children',
  'has_dependents',
  'unknown_reference',
  'slug_tombstoned',
  'slug_kind_mismatch',
  'not_editable_in_app',
  'date_not_future',
  'date_not_past',
  'not_week_start',
  'outside_week',
  'window_outside_day',
  'overlapping_windows',
  'block_not_started',
  'already_reported',
  'item_not_in_block',
  'remaining_would_be_zero',
  'missing_estimate',
  'already_done',
  'product_venture_mismatch',
  'dependency_cycle',
  'duplicate_goal_line',
  'cap_reached',
  'actor_not_allowed',
  'batch_id_reused',
  'nothing_to_undo',
  'use_restore',
  'undo_conflict',
  'undo_in_batch',
  ...pinRefusalReasons,
  'nothing_to_restore',
  'lived_state_changed',
  'restore_conflict',
  'confirmation_missing',
  'slug_exists',
  'report_day_not_allowed',
  'nothing_to_change',
  'no_plan',
  'no_hours',
  'zone_locked',
  'zone_conflict',
  'sleep_length',
  'sleep_conflict',
  'day_locked',
  'start_outside_hours',
  'start_taken',
  'one_thing_place',
  'cards_full',
  'serves_unavailable',
  'card_gone',
  'no_timer',
  'step_unavailable',
]);
export const retryHintSchema = z.enum(['hour', 'day', 'quarter_hour', 'busy']);
export type RetryHint = z.infer<typeof retryHintSchema>;
export const apiErrorSchema = z.object({
  error: errorCodeSchema,
  message: z.string(),
  details: z
    .object({
      issues: z.array(z.object({ path: z.string(), code: z.string() })).optional(),
      refused: z
        .array(
          z
            .object({
              slug: slugSchema.optional(),
              id: z.uuid().optional(),
              reason: operationRefusalSchema,
              detail: z.string().optional(),
            })
            .superRefine(({ reason, detail }, ctx) => {
              if (
                pinRefusals.has(reason) &&
                detail !== undefined &&
                !pinRefusalDetailSchema.safeParse(detail).success
              )
                ctx.addIssue({ code: 'custom', path: ['detail'], message: 'Invalid detail code.' });
            }),
        )
        .optional(),
      index: z.number().int().nonnegative().optional(),
      kind: z
        .enum([
          'lock',
          'limit',
          'daily',
          'cap',
          'signups_full',
          'plan_day',
          'credit',
          'paused',
          'crowded',
        ])
        .optional(),
      reason: accessRefusalSchema.optional(),
      retry_hint: retryHintSchema.optional(),
    })
    .optional(),
});
export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type RefusalReason = z.infer<typeof refusalReasonSchema>;
export type OperationRefusal = z.infer<typeof operationRefusalSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

export function toApiError(code: ErrorCode, zodError: z.ZodError): ApiError {
  return {
    error: code,
    message: 'Validation failed.',
    details: {
      issues: zodError.issues.map((issue) => ({
        path: issue.path.join('.'),
        code:
          issue.code === 'custom' && typeof issue.params?.validationCode === 'string'
            ? issue.params.validationCode
            : issue.code,
      })),
    },
  };
}

export function validationError(issues: { path: string; code: string }[]): z.ZodError {
  return new z.ZodError(
    issues.map(({ path, code }) => ({
      code: 'custom',
      path: path === '' ? [] : path.split('.'),
      message: 'Validation failed.',
      params: { validationCode: code },
    })),
  );
}
