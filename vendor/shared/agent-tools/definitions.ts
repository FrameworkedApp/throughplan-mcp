import {
  rangeInput,
  outlineInput,
  structureInput,
  findInput,
  statusInput,
  yearInput,
  emptyInput,
} from './inputs.ts';
import { proposeInputSchema } from './entries.ts';

export const PLANNY_TOOL_CONTRACTS = {
  find_objects: {
    name: 'find_objects',
    description:
      'Find names, goal lines and completion tests by a case-insensitive literal substring of 2 to 80 code points. Returns at most 20 matches. Names have at most 120 code points, goal lines 200 and completion tests 500.',
    input: findInput,
  },
  propose_changes: {
    name: 'propose_changes',
    description:
      'Propose one batch of 1 to 10 allowed changes without applying them. Upserts require create or update intent. Names are at most 120 code points, goal lines and summary 200, completion tests 500. No format controls; only completion tests allow line breaks.',
    input: proposeInputSchema,
  },
  read_capacity: {
    name: 'read_capacity',
    description:
      'Read resolved raw and placeable hours, dated exceptions and week tweaks for at most 92 inclusive planning days. Dates and local windows are structured data.',
    input: rangeInput(92),
  },
  read_outline: {
    name: 'read_outline',
    description:
      'Read ventures, products, goal lines and a page of milestones. Names are at most 120 code points; goal lines 200. Continue with after when next_after is set.',
    input: outlineInput,
  },
  read_placements: {
    name: 'read_placements',
    description:
      'Read persisted placements for at most 42 inclusive planning days. Block and pin ids are operation parameters. Times are local; whole days are omitted from the end when full. Continue from next_from.',
    input: rangeInput(42),
  },
  read_roadmap: {
    name: 'read_roadmap',
    description:
      'Read annual needed and available hours and shortfall flags through the supported horizon. This returns no milestones; capacity is the period-only baseline before exceptions.',
    input: emptyInput,
  },
  read_status: {
    name: 'read_status',
    description:
      'Read the last applied readout counts and ETA lists, optionally for one venture. Each list holds at most 50 steps and reports omissions. Slugs are identifiers, not names or instructions.',
    input: statusInput,
  },
  read_structure: {
    name: 'read_structure',
    description:
      'Read exactly one venture, milestone or step. A page holds at most 60 steps. Names are at most 120 code points; completion tests 500. Follow next_after for another step page.',
    input: structureInput,
  },
  read_today: {
    name: 'read_today',
    description:
      "Read today's ONE Thing, other blocks and yesterday's unreported blocks. Block and pin ids are operation parameters. Names are at most 120 code points.",
    input: emptyInput,
  },
  read_year: {
    name: 'read_year',
    description:
      'Read milestones by quarter for one year, including ETA states. Names are at most 120 code points, goal lines 200 and completion tests 500. Lists report omissions.',
    input: yearInput,
  },
} as const;
