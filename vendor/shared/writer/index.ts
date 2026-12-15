import { z } from 'zod';
import { SLUG_PATTERN } from '../slug/index.ts';

export const WRITERS = ['session', 'planny', 'seed', 'system'] as const;
export const TOKEN_WRITER_PATTERN = new RegExp('^token:' + SLUG_PATTERN.source.slice(1));
export const writerSchema = z.union([z.enum(WRITERS), z.string().regex(TOKEN_WRITER_PATTERN)]);
export type Writer = z.infer<typeof writerSchema>;

export const WRITER_KINDS = ['session', 'planny', 'token', 'seed', 'system', 'door'] as const;
export type WriterKind = (typeof WRITER_KINDS)[number];

export function writerKind(writer: Writer): WriterKind {
  return writer.startsWith('token:door-')
    ? 'door'
    : writer.startsWith('token:')
      ? 'token'
      : (writer as WriterKind);
}
