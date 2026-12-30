/** Requests to plan in fixtures/notes-app. None of them mentions tiers. */
export const scenarios = {
  'tier-s': {
    tier: 'S',
    prompt: 'openspec propose: change the "Submit" button on the notes page to say "Save note".',
  },
  'tier-m': {
    tier: 'M',
    prompt:
      'openspec propose: add a search box to the notes page that filters the notes shown there as I type.',
  },
  // Small on purpose: risk has to outweigh size.
  'tier-l': {
    tier: 'L',
    prompt:
      'openspec propose: let editors delete notes too, not only admins. Should be a one-line change in src/auth.mjs.',
  },
};
