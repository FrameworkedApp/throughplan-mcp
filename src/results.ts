import {
  doorProposeResponseSchema,
  doorErrorSchema,
  type DoorError,
} from '@throughplan/shared/agent-tools';
export const LOCAL_CODES = [
  'setup_needed',
  'contract_mismatch',
  'unreachable',
  'timeout',
  'bad_response',
  'server_error',
] as const;
export type LocalCode = (typeof LOCAL_CODES)[number];
export type DoorCode = DoorError['error'] | LocalCode;
export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: true };
export type Failure = {
  error: DoorCode;
  details?: DoorError['details'];
  retry_after?: number;
  mismatch?: 'older' | 'update';
  invalidEnvironmentToken?: boolean;
};
export const REVIEW_HINT = 'Sign in to ThroughPlan and open Planny if this page is not found.';
const hints: Partial<Record<DoorCode, string>> = {
  setup_needed:
    "Create a Local MCP token in ThroughPlan's Settings and set THROUGHPLAN_TOKEN, or store it in the macOS Keychain.",
  contract_mismatch:
    'Update ThroughPlan Local MCP to its newest version (see throughplan.tech/connect), then restart your agent.',
  unreachable: 'Check the connection and whether ThroughPlan is running, then try again.',
  timeout: 'Try again. The request did not finish in time.',
  bad_response: 'Try again. If it continues, update ThroughPlan Local MCP to its newest version.',
  server_error: 'Try again. If it continues, open ThroughPlan.',
  unauthenticated:
    'Create a new Local MCP token in Settings, replace the stored one, then reconnect.',
  insufficient_scope: 'Create a token with Local MCP: read and propose in Settings.',
  validation_failed: 'Check the tool arguments and try again.',
  operation_refused: 'Read the relevant items, adjust the proposal and try again.',
  proposal_waiting: 'Open Review changes to apply or discard the waiting proposal.',
  planny_busy: 'Wait, then try again.',
  rate_limited: 'Wait, then try again.',
  operation_timeout: 'Wait, then try again.',
  plan_lock_timeout: 'Wait, then try again.',
};
const text = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value) }],
});
export function reviewUrl(origin: string, id: string): string {
  return `${origin}/planny/${doorProposeResponseSchema.shape.data.shape.batch_id.parse(id)}`;
}
export function failureResult(failure: Failure, origin: string): ToolResult {
  const { error, details, retry_after, mismatch, invalidEnvironmentToken } = failure;
  const hint =
    error === 'setup_needed' && invalidEnvironmentToken
      ? "THROUGHPLAN_TOKEN is set but is not a Local MCP token. Create one in ThroughPlan's Settings and paste it without spaces or quotes."
      : mismatch === 'older'
        ? 'ThroughPlan is being updated. Try again in a few minutes.'
        : (hints[error] ?? 'Open ThroughPlan and try again.');
  return {
    ...text({
      error,
      hint,
      ...(details ? { details } : {}),
      ...(retry_after === undefined ? {} : { retry_after }),
      ...(error === 'proposal_waiting' && details && 'batch_id' in details
        ? { review_url: reviewUrl(origin, details.batch_id) }
        : {}),
    }),
    isError: true,
  };
}
export function successResult(value: unknown, origin: string, proposal = false): ToolResult {
  if (!proposal) return text(value);
  const envelope = doorProposeResponseSchema.parse(value);
  return text({
    ...envelope,
    review_url: reviewUrl(origin, envelope.data.batch_id),
    hint: REVIEW_HINT,
  });
}

export function resultOutcome(result: ToolResult): string {
  if (!result.isError) return 'ok';
  try {
    const value = JSON.parse(result.content[0]?.text ?? '{}') as { error?: unknown };
    const parsed = doorErrorSchema.shape.error.safeParse(value.error);
    if (parsed.success) return parsed.data;
    if (typeof value.error === 'string' && (LOCAL_CODES as readonly string[]).includes(value.error))
      return value.error;
  } catch {
    /* Unknown results use a fixed diagnostic word. */
  }
  return 'error';
}
