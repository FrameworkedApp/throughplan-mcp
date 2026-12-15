import { z } from 'zod';

export const SLUG_PATTERN = /^[a-z][a-z0-9-]{2,63}$/;
export const slugSchema = z
  .string()
  .regex(
    SLUG_PATTERN,
    'lowercase letters, digits and hyphens, starting with a letter, 3 to 64 characters',
  );
export type Slug = z.infer<typeof slugSchema>;
