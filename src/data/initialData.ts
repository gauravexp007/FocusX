import {
  AcademicTask,
  BookHighlight,
  BookItem,
  FocusSessionLog,
  GameScores,
  HandwritingArtifact,
  StudyNote,
  UserPreferences,
} from '../types';

export const INITIAL_PREFERENCES: UserPreferences = {
  studentName: '',
  username: '',
  handle: '',
  phoneNumber: '',
  showPhonePublicly: false,
  bio: '',
  institution: '',
  major: '',
  location: '',
  website: '',
  studyInterests: '',
  termLabel: '',
  termWeek: 1,
  termTotalWeeks: 12,
  dailyGoalHours: 4.0,
  defaultFocusMinutes: 25,
  defaultBreakMinutes: 5,
  readingGoalBooks: 12,
  autoSyncOcr: true,
  weeklyDigest: true,
  publicDossier: true,
};

export const INITIAL_TASKS: AcademicTask[] = [];

export const LEGACY_DEMO_TASK_IDS = new Set([
  'task-1',
  'task-2',
  'task-3',
  'task-4',
  'task-5',
  'task-6',
  'task-7',
]);

export const INITIAL_BOOKS: BookItem[] = [];

export const LEGACY_DEMO_BOOK_IDS = new Set([
  'book-1',
  'book-2',
  'book-3',
  'book-4',
  'book-5',
  'book-6',
  'book-7',
  'book-8',
]);

export const INITIAL_HIGHLIGHTS: BookHighlight[] = [];

export const LEGACY_DEMO_HIGHLIGHT_IDS = new Set(['hl-1', 'hl-2', 'hl-3']);

export const INITIAL_NOTES: StudyNote[] = [];

export const LEGACY_DEMO_NOTE_IDS = new Set([
  'note-1',
  'note-2',
  'note-3',
  'note-4',
  'note-5',
  'note-6',
]);

export const INITIAL_FOCUS_LOGS: FocusSessionLog[] = [];

export const LEGACY_DEMO_FOCUS_LOG_IDS = new Set([
  'f-1',
  'f-2',
  'f-3',
  'f-4',
  'f-5',
  'f-6',
  'f-7',
  'f-8',
  'f-9',
]);

export const DEFAULT_HANDWRITING_TEXT = '';

export const INITIAL_ARTIFACTS: HandwritingArtifact[] = [];

export const LEGACY_DEMO_ARTIFACT_IDS = new Set(['art-1', 'art-2', 'art-3']);

export const INITIAL_GAME_SCORES: GameScores = {
  math24: 0,
  math24Streak: 0,
  stroopBestMs: 0,
  stroopHigh: 0,
  memoryBestLevel: 0,
  logicSolved: 0,
  totalPulse: 0,
};

export function isUntouchedLegacyDemoGameScores(scores: GameScores | null | undefined): boolean {
  if (!scores) return false;
  return (
    scores.math24 === 480 &&
    scores.math24Streak === 3 &&
    scores.stroopBestMs === 390 &&
    scores.stroopHigh === 14 &&
    scores.memoryBestLevel === 6 &&
    scores.logicSolved === 12 &&
    scores.totalPulse === 1480 &&
    !scores.mathSprintBest &&
    !scores.syllogismSolved &&
    !scores.reactionBestMs &&
    !scores.sequenceSolved
  );
}

export function sanitizeLegacyDemoPreferences(prefs: UserPreferences): UserPreferences {
  const next = { ...prefs };
  if (next.studentName === 'Alex Vance') next.studentName = '';
  if (next.handle === '@alex_scholar') next.handle = '';
  if (next.institution === "Stanford '26") next.institution = '';
  if (next.major === 'Cognitive Science & Neurobiology') next.major = '';
  if (next.location === 'Palo Alto, CA') next.location = '';
  if (next.website === 'https://focusx.app') next.website = '';
  if (
    next.bio ===
    'Focused on deep study sessions, organized reading notes, and steady daily progress.'
  ) {
    next.bio = '';
  }
  if (
    next.studyInterests === 'Deep Focus, Cognitive Science, Reading' ||
    next.studyInterests === 'Deep Focus · Cognitive Science · Reading'
  ) {
    next.studyInterests = '';
  }
  if (next.termLabel === 'W26' || next.termLabel === 'Fall 2026') {
    next.termLabel = '';
  }
  return next;
}

export interface Puzzle24Deck {
  digits: [number, number, number, number];
  hint: string;
}

export const PUZZLE_24_DECKS: Puzzle24Deck[] = [
  { digits: [8, 3, 4, 1], hint: 'Try 4 × (8 - 3 + 1) = 24' },
  { digits: [6, 6, 2, 3], hint: 'Try 6 × (3 + 2) - 6 = 24' },
  { digits: [7, 5, 3, 1], hint: 'Try (7 + 5) × (3 - 1) = 24' },
  { digits: [9, 3, 2, 2], hint: 'Try (9 + 3) × 2 × (2 ÷ 2)? Better: 9 × 2 + 3 × 2 = 24' },
  { digits: [8, 6, 2, 1], hint: 'Try 6 × (8 ÷ 2) × 1 = 24' },
  { digits: [9, 4, 3, 1], hint: 'Try 4 × (9 - 3) × 1 = 24' },
  { digits: [5, 5, 5, 1], hint: 'Try 5 × (5 - 1 ÷ 5) = 24' },
  { digits: [4, 4, 7, 7], hint: 'Try (4 - 4 ÷ 7) × 7 = 24' },
];

export interface LogicPuzzle {
  id: string;
  title: string;
  scenario: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const LOGIC_PUZZLES: LogicPuzzle[] = [
  {
    id: 'logic-1',
    title: 'The Library Gatekeepers',
    scenario:
      'On the Island of Knights (always tell the truth) and Knaves (always lie), you meet Maya and Leo. Maya says: "At least one of us is a Knave." Leo says nothing.',
    question: 'What are Maya and Leo?',
    options: [
      'Maya is a Knight, Leo is a Knave',
      'Maya is a Knave, Leo is a Knight',
      'Both Maya and Leo are Knights',
      'Both Maya and Leo are Knaves',
    ],
    correctIndex: 0,
    explanation:
      'If Maya were a Knave, her statement ("at least one is a Knave") would be true — a contradiction. So Maya must be a Knight, making her statement true, which forces Leo to be a Knave.',
  },
  {
    id: 'logic-2',
    title: 'The Three Study Rooms',
    scenario:
      'Room A says: "The quietest desk is in Room B." Room B says: "The quietest desk is NOT here." Room C says: "The quietest desk is not in Room A." Only ONE sign tells the truth.',
    question: 'Which room has the quietest desk?',
    options: ['Room A', 'Room B', 'Room C', 'Cannot be determined'],
    correctIndex: 0,
    explanation:
      'If the desk is in Room A, then A is false, C is false, and B ("not in B") is true — giving exactly one true sign. Placing it in B makes A and C both true; placing it in C makes B and C both true.',
  },
  {
    id: 'logic-3',
    title: 'The Twin Archivists',
    scenario:
      'Two archivists, Nora and Felix, stand by the rare books vault. Nora says: "We are both Knaves." Felix remains silent.',
    question: 'What are Nora and Felix?',
    options: [
      'Nora is a Knave, Felix is a Knight',
      'Nora is a Knight, Felix is a Knave',
      'Both are Knaves',
      'Both are Knights',
    ],
    correctIndex: 0,
    explanation:
      'No Knight can claim to be a Knave, so Nora must be a Knave. Because a Knave always lies, "we are both Knaves" must be false — which forces Felix to be a Knight.',
  },
  {
    id: 'logic-4',
    title: 'The Timed Proof Podium',
    scenario:
      'Three scholars—Priya, Sam, and Owen—finished a proof sprint in 1st, 2nd, and 3rd place (no ties). Priya says: "I was not 1st." Sam says: "I was 3rd." Owen says: "I was not 3rd." Exactly ONE scholar lied.',
    question: 'Who finished in 1st place?',
    options: ['Priya', 'Sam', 'Owen', 'Not enough information'],
    correctIndex: 0,
    explanation:
      'If Priya lied, then Priya finished 1st, Sam tells the truth (3rd), and Owen tells the truth (2nd, not 3rd) — exactly one liar. If Sam lied, Owen cannot be 3rd either, forcing Priya to be 3rd, which makes both Sam and Owen conflict.',
  },
  {
    id: 'logic-5',
    title: 'The Exam Key Box',
    scenario:
      'Two locked boxes sit on a desk, and exactly ONE box contains the exam key. Gold Box says: "The key is in the Silver Box." Silver Box says: "Exactly one of these two labels is true."',
    question: 'Which box contains the key?',
    options: [
      'The Gold Box',
      'The Silver Box',
      'Both boxes contain a key',
      'Cannot be determined',
    ],
    correctIndex: 0,
    explanation:
      'Case 1: Silver is TRUE → exactly one label is true, so Gold must be FALSE → key is not in Silver → key is in the Gold Box. Case 2: Silver is FALSE → either 0 or 2 labels are true; since Silver is false, Gold must also be FALSE → key is not in Silver → key is in the Gold Box. Both cases uniquely place the key in the Gold Box.',
  },
  {
    id: 'logic-6',
    title: 'The Honest Witness',
    scenario:
      'Three students — Kai, Tess, and Omar — are Knights or Knaves. Kai says: "Tess is a Knave." Tess says: "Kai and Omar are of the same type."',
    question: 'What is Omar?',
    options: [
      'Omar is definitely a Knave',
      'Omar is definitely a Knight',
      'Omar is the same type as Kai',
      'Cannot be determined',
    ],
    correctIndex: 0,
    explanation:
      'Case 1: Kai is a Knight → Tess is a Knave → Tess lies, so Kai & Omar are DIFFERENT → Omar is a Knave. Case 2: Kai is a Knave → Tess is a Knight → Tess tells the truth, so Kai & Omar are the SAME → Omar is a Knave. In every valid case, Omar is a Knave!',
  },
];

export interface SyllogismPuzzle {
  id: string;
  topic: string;
  premise1: string;
  premise2: string;
  conclusion: string;
  verdict: 'valid' | 'invalid' | 'undetermined';
  proof: string;
}

export const SYLLOGISM_PUZZLES: SyllogismPuzzle[] = [
  {
    id: 'syl-1',
    topic: 'Categorical Transitivity',
    premise1: 'All honors fellows attend the Friday research colloquium.',
    premise2: 'No one who attends the Friday research colloquium skips the lab briefing.',
    conclusion: 'Therefore, no honors fellow skips the lab briefing.',
    verdict: 'valid',
    proof:
      'Honors Fellows ⊆ Colloquium Attendees, and Colloquium Attendees ∩ Briefing Skippers = ∅. Thus Honors Fellows ∩ Briefing Skippers = ∅ (strictly valid Celarent syllogism).',
  },
  {
    id: 'syl-2',
    topic: 'Undistributed Middle Fallacy',
    premise1: 'All quantum mechanics textbooks require multivariable calculus.',
    premise2: 'All fluid dynamics textbooks require multivariable calculus.',
    conclusion: 'Therefore, some quantum mechanics textbooks are fluid dynamics textbooks.',
    verdict: 'invalid',
    proof:
      'Sharing a superset (requiring calculus) never forces two subsets to overlap. This is the classic Fallacy of the Undistributed Middle.',
  },
  {
    id: 'syl-3',
    topic: 'Existential Quantifier Scope',
    premise1: 'Some cognitive science majors play competitive chess.',
    premise2: 'All competitive chess players train pattern recognition weekly.',
    conclusion: 'Therefore, some cognitive science majors train pattern recognition weekly.',
    verdict: 'valid',
    proof:
      'At least one cognitive science major belongs to the set of chess players, and every member of that set trains pattern recognition weekly (valid Darii syllogism).',
  },
  {
    id: 'syl-4',
    topic: 'Affirming the Consequent',
    premise1: 'If a proof uses induction, it establishes a base case.',
    premise2: 'Elena’s proof establishes a base case.',
    conclusion: 'Therefore, Elena’s proof uses induction.',
    verdict: 'invalid',
    proof:
      'From P → Q and Q, you cannot infer P. Other proof techniques (like recursive definitions or well-ordering checks) can also establish a base case.',
  },
  {
    id: 'syl-5',
    topic: 'Modus Tollens Contrapositive',
    premise1: 'If an algorithm runs in O(1) space, it cannot allocate an N-element auxiliary array.',
    premise2: 'Merge Sort allocates an N-element auxiliary array.',
    conclusion: 'Therefore, Merge Sort does not run in O(1) space.',
    verdict: 'valid',
    proof:
      'From P → ¬Q and Q, Modus Tollens rigorously deduces ¬P. Standard top-down Merge Sort uses O(N) auxiliary space.',
  },
  {
    id: 'syl-6',
    topic: 'Partial Overlap Ambiguity',
    premise1: 'Some graduate seminars are held in the East Wing.',
    premise2: 'Some rooms in the East Wing have chalkboard walls.',
    conclusion: 'Therefore, at least one graduate seminar is held in a room with chalkboard walls.',
    verdict: 'undetermined',
    proof:
      'The seminars in the East Wing could occupy rooms WITHOUT chalkboard walls while other East Wing rooms have chalkboards. The premises neither guarantee nor rule out overlap.',
  },
  {
    id: 'syl-7',
    topic: 'Universal Negative Conversion',
    premise1: 'No prime number greater than 2 is even.',
    premise2: 'Every multiple of 6 is even.',
    conclusion: 'Therefore, no multiple of 6 is a prime number greater than 2.',
    verdict: 'valid',
    proof:
      'Multiples of 6 ⊆ Even numbers, and Even numbers are disjoint from Primes > 2. Thus Multiples of 6 and Primes > 2 are completely disjoint (valid Camestres syllogism).',
  },
  {
    id: 'syl-8',
    topic: 'Denying the Antecedent',
    premise1: 'All students who finish the mock exam early review their error log.',
    premise2: 'Marcus did not finish the mock exam early.',
    conclusion: 'Therefore, Marcus did not review his error log.',
    verdict: 'invalid',
    proof:
      'Finishing early is sufficient to review the error log, not necessary. Marcus could still review his error log afterward — this is Denying the Antecedent.',
  },
];
