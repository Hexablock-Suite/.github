// The code of the rule that a progress breaks.
// A client sees the codes of CODES. The other codes of ProgressProblem stay inside.
const CODES = [
  // A field of the progress.
  'invalid-score',
  'invalid-key',
  // No user owns the key.
  'unknown-user',
] as const;

// The client codes as one union. The alias stays local to the module.
type ClientCode = (typeof CODES)[number];

export type ProgressProblem = ClientCode | 'invalid-stamp' | 'invalid-total';
