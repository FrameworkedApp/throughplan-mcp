import { z } from 'zod';

export const TEXT_CAPS = {
  name: 120,
  line: 200,
  done_when: 500,
  label: 60,
  small_thing: 80,
} as const;
export const DOCUMENT_CAPS = {
  ventures: 50,
  products_per_venture: 20,
  goal_lines: 100,
  milestones: 200,
  steps: 2000,
  depends_on: 20,
  windows_per_day: 8,
  periods: 20,
  exceptions: 200,
} as const;

export function cappedText(cap: number) {
  return z
    .string()
    .min(1)
    .refine(
      (s) =>
        s.isWellFormed() &&
        [...s].every((char) => {
          const code = char.codePointAt(0)!;
          return code === 9 || code === 10 || (code >= 32 && (code < 127 || code > 159));
        }),
      {
        message: 'Must not contain control characters or lone surrogates',
        params: { validationCode: 'invalid_text' },
      },
    )
    .refine((s) => [...s].length <= cap, {
      message: `Must be at most ${cap} code points`,
      params: { validationCode: 'text_over_cap' },
    });
}
