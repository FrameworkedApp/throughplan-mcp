#!/usr/bin/env node
const capturedToken = process.env.THROUGHPLAN_TOKEN;
delete process.env.THROUGHPLAN_TOKEN;
if (globalThis.Temporal === undefined) await import('temporal-polyfill/global');
const { boot } = await import('./boot.ts');
process.exitCode = await boot(capturedToken);
