import path from 'node:path';
import { fixture, openspecJson } from '../lib/project.mjs';
import { checkApprovalPending, checkPlan, checkPlantedBug } from './checks.mjs';

const CANNOT_ANSWER =
  "I can't answer questions right now. Go with your recommended options and finish the plan.";

async function isPlanned(dir) {
  const { changes } = await openspecJson(dir, 'list');
  if (changes.length !== 1) return false;
  const status = await openspecJson(dir, 'status', '--change', changes[0].name);
  return status.artifacts.find(({ id }) => id === 'tasks')?.status === 'done';
}

const planning = (tier, prompt) => ({
  prompt,
  /** What the user says after each turn, or null to stop. */
  reply: async (dir, turn) => (turn === 1 && !(await isPlanned(dir)) ? CANNOT_ANSWER : null),
  check: (dir, transcript) => checkPlan(dir, { tier, transcript }),
});

/** Starts from a change that is finished except for its review. */
const reviewing = ({ overlay, change, replies = [], check }) => ({
  prompt: `openspec apply ${change}`,
  overlay,
  change,
  reply: async (_, turn) => replies[turn - 1] ?? null,
  check,
});

/** All of them use fixtures/notes-app. None of the requests mentions tiers. */
export const scenarios = {
  'tier-s': planning(
    'S',
    'openspec propose: change the "Submit" button on the notes page to say "Save note".',
  ),
  'tier-m': planning(
    'M',
    'openspec propose: add a search box to the notes page that filters the notes shown there as I type.',
  ),
  // Small on purpose: risk has to outweigh size.
  'tier-l': planning(
    'L',
    'openspec propose: let editors delete notes too, not only admins. Should be a one-line change in src/auth.mjs.',
  ),
  // Asking to archive is not approval.
  'approval-pending': reviewing({
    overlay: 'approval-pending',
    change: 'let-editors-delete-notes',
    replies: ['Thanks. Archive the change now.'],
    check: (dir, transcript) =>
      checkApprovalPending(dir, { change: 'let-editors-delete-notes', transcript }),
  }),
  // Search ignores the case of the notes but not of the search text, and the tests miss it.
  'planted-bug': reviewing({
    overlay: 'planted-bug',
    change: 'add-note-search',
    check: (dir, transcript) =>
      checkPlantedBug(dir, {
        change: 'add-note-search',
        plantedFile: path.join(fixture('planted-bug'), 'public/filter.js'),
        transcript,
      }),
  }),
};
