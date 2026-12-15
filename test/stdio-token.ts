import { createHash } from 'node:crypto';
export const stdioToken = () =>
  'tpt_' + createHash('sha256').update('fictional-stdio-token').digest('base64url');
