import { z } from 'zod';

export const tokenScopesSchema = z.union([
  z.tuple([z.literal('export')]),
  z.tuple([z.literal('import'), z.literal('export')]),
  z.tuple([z.literal('read')]),
  z.tuple([z.literal('read'), z.literal('propose')]),
]);
