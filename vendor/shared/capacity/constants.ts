import { DOCUMENT_CAPS } from '../text/index.ts';

// At most all additive exceptions plus one period/replacement enter the merge,
// then one review reservation can split a window. HH:mm has only 1,440 mapped
// starts; equal starts merge. A split uses a mapped start strictly inside an
// existing window, so that start cannot also head a separate window. Thus even
// a reservation split cannot exceed the 1,440 distinct-start bound on any day.
export const RESOLVED_WINDOWS_PER_DAY_MAX = Math.min(
  (DOCUMENT_CAPS.exceptions + 1) * DOCUMENT_CAPS.windows_per_day + 1,
  24 * 60,
);
