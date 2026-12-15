import { z } from 'zod';
import { instantSchema } from '../document/schema.ts';
import { slugSchema } from '../slug/index.ts';
import { writerSchema } from '../writer/index.ts';
import { IMPORT_ISSUES_MAX, IMPORT_LIST_MAX, SLUG_KINDS } from './constants.ts';
import { EMPTY_MOVED, emptyDiff, opsResponseSchema } from './response.ts';

// Append-only vocabularies: stored import responses replay through these values.
export const PARSE_ISSUE_CODES = [
  'content_type',
  'not_utf8',
  'empty_document',
  'yaml_syntax',
  'multiple_documents',
  'directive_not_allowed',
  'alias_not_allowed',
  'tag_not_allowed',
  'too_deep',
  'too_many_nodes',
  'too_many_items',
  'scalar_too_long',
  'duplicate_key',
  'non_string_key',
  'reserved_key',
] as const;
export const IMPORT_ISSUE_CODES = [
  'unknown_key',
  'bad_slug',
  'missing_field',
  'missing_estimate',
  'text_over_cap',
  'invalid_text',
  'invalid_value',
  'duplicate_slug',
  'misaligned_period_start',
  'date_out_of_range',
  'hours_out_of_range',
  'window_outside_day',
  'overlapping_windows',
  'empty_add_exception',
  'duplicate_period_start',
  'dependency_cycle',
  'duplicate_dependency',
  'unknown_reference',
  'deleted_reference',
  'slug_kind_mismatch',
  'product_venture_mismatch',
  'duplicate_goal_line',
  'goal_line_swap',
  'cap_reached',
  'remaining_would_be_zero',
  'has_children',
  'has_dependents',
  'document_changed',
] as const;
export const IMPORT_WARNING_CODES = [
  'step_over_size',
  'override_cleared',
  'step_reopened',
] as const;
export type ParseIssueCode = (typeof PARSE_ISSUE_CODES)[number];
export type ImportIssueCode = (typeof IMPORT_ISSUE_CODES)[number];
export type ImportWarningCode = (typeof IMPORT_WARNING_CODES)[number];
export const IMPORT_ISSUE_MESSAGES: Record<ImportIssueCode | ImportWarningCode, string> = {
  unknown_key: 'Unknown field.',
  bad_slug: 'Invalid slug.',
  missing_field: 'Required field is missing.',
  missing_estimate: 'An estimate is required.',
  text_over_cap: 'Text exceeds its length limit.',
  invalid_text: 'Text contains an invalid character.',
  invalid_value: 'Invalid field value.',
  duplicate_slug: 'Slug appears more than once.',
  misaligned_period_start: 'Period start does not align with its level.',
  date_out_of_range: 'Date is outside the supported range.',
  hours_out_of_range: 'Hours exceed the supported range.',
  window_outside_day: 'Window extends outside the planning day.',
  overlapping_windows: 'Windows overlap.',
  empty_add_exception: 'An add exception needs a window.',
  duplicate_period_start: 'A capacity period already starts on this date.',
  dependency_cycle: 'Dependencies form a cycle.',
  duplicate_dependency: 'Dependency appears more than once.',
  unknown_reference: 'Reference does not name a known object.',
  deleted_reference: 'Reference names a deleted object.',
  slug_kind_mismatch: 'Slug belongs to another object kind.',
  product_venture_mismatch: 'Product belongs to another venture.',
  duplicate_goal_line: 'A goal line already occupies this period.',
  goal_line_swap: 'Move these goal lines in two imports.',
  cap_reached: 'Object limit reached.',
  remaining_would_be_zero: 'Estimate would leave no remaining work.',
  has_children: 'Object still has live children.',
  has_dependents: 'Step still has live dependents.',
  document_changed: 'Document differs from the proposed document.',
  step_over_size: 'Step exceeds the recommended size.',
  override_cleared: 'Estimate change clears the remaining override.',
  step_reopened: 'Estimate change reopens the completed step.',
};

export const parseIssueSchema = z
  .object({
    path: z.string().max(200),
    code: z.enum(PARSE_ISSUE_CODES),
    line: z.number().int().positive().optional(),
    col: z.number().int().positive().optional(),
  })
  .strict();
export const importIssueSchema = z
  .object({
    code: z.enum(IMPORT_ISSUE_CODES),
    path: z.string().max(200),
    slug: slugSchema.optional(),
    message: z.string(),
    detail: z.string().max(200).optional(),
  })
  .strict();
export const importWarningSchema = importIssueSchema.extend({ code: z.enum(IMPORT_WARNING_CODES) });
export const overwriteSchema = z
  .object({
    slug: slugSchema.nullable(),
    field: z.string().max(64),
    in_app: z.json(),
    document: z.json(),
    changed_by: writerSchema,
    changed_at: instantSchema,
  })
  .strict();
export const importRefusalSchema = z
  .object({
    slug: slugSchema,
    reason: z.literal('lived_state'),
    detail: z.string().max(200),
  })
  .strict();
export const untouchedSchema = z.object({ slug: slugSchema, kind: z.enum(SLUG_KINDS) }).strict();
const nonneg = z.number().int().nonnegative();
const importOmitted = z
  .object({
    errors: nonneg,
    warnings: nonneg,
    overwrites: nonneg,
    untouched: nonneg,
  })
  .strict();
const importBase = opsResponseSchema.omit({ ok: true }).extend({
  ok: z.boolean(),
  document_hash: z.string().regex(/^[0-9a-f]{64}$/),
  errors: z.array(importIssueSchema).max(IMPORT_ISSUES_MAX),
  warnings: z.array(importWarningSchema).max(IMPORT_LIST_MAX),
  overwrites: z.array(overwriteSchema).max(IMPORT_LIST_MAX),
  refused: z.array(importRefusalSchema).max(IMPORT_LIST_MAX),
  untouched: z.array(untouchedSchema).max(IMPORT_LIST_MAX),
  import_omitted: importOmitted,
});
const okRule = (response: { ok: boolean; errors: unknown[]; refused: unknown[] }) =>
  response.ok === (response.errors.length === 0 && response.refused.length === 0);
export const importResponseSchema = importBase.refine(okRule);
export const applyImportResponseSchema = importBase
  .extend({
    ok: z.literal(true),
    mode: z.literal('apply'),
    batch_id: z.uuid(),
  })
  .refine(okRule);

export type ParseIssue = z.infer<typeof parseIssueSchema>;
export type ImportIssue = z.infer<typeof importIssueSchema>;
export type ImportWarning = z.infer<typeof importWarningSchema>;
export type Overwrite = z.infer<typeof overwriteSchema>;
export type ImportRefusal = z.infer<typeof importRefusalSchema>;
export type Untouched = z.infer<typeof untouchedSchema>;
export type ImportOmitted = z.infer<typeof importOmitted>;
export type ImportResponse = z.infer<typeof importResponseSchema>;
export type ApplyImportResponse = z.infer<typeof applyImportResponseSchema>;
export type ImportLists = {
  errors: ImportIssue[];
  refused: ImportRefusal[];
  warnings: ImportWarning[];
  overwrites: Overwrite[];
  untouched: Untouched[];
  omitted?: ImportOmitted;
};

export function rejectedImportResponse(input: {
  mode: 'propose' | 'apply';
  revision: number;
  asOf: string;
  replanFrom: string;
  documentHash: string;
  lists: ImportLists;
}): ImportResponse {
  const { lists } = input;
  const omitted = lists.omitted ?? { errors: 0, warnings: 0, overwrites: 0, untouched: 0 };
  return importResponseSchema.parse({
    ok: false,
    mode: input.mode,
    revision: input.revision,
    as_of: input.asOf,
    replan_from: input.replanFrom,
    document_hash: input.documentHash,
    diff: emptyDiff(),
    moved: EMPTY_MOVED,
    errors: lists.errors.slice(0, IMPORT_ISSUES_MAX),
    warnings: lists.warnings.slice(0, IMPORT_LIST_MAX),
    overwrites: lists.overwrites.slice(0, IMPORT_LIST_MAX),
    refused: lists.refused.slice(0, IMPORT_LIST_MAX),
    untouched: lists.untouched.slice(0, IMPORT_LIST_MAX),
    import_omitted: {
      errors: omitted.errors + Math.max(0, lists.errors.length - IMPORT_ISSUES_MAX),
      warnings: omitted.warnings + Math.max(0, lists.warnings.length - IMPORT_LIST_MAX),
      overwrites: omitted.overwrites + Math.max(0, lists.overwrites.length - IMPORT_LIST_MAX),
      untouched: omitted.untouched + Math.max(0, lists.untouched.length - IMPORT_LIST_MAX),
    },
  });
}
