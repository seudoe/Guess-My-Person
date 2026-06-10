// ─── Core game types ──────────────────────────────────────────────────────────

/**
 * System event types — each gets its own background colour in chat.
 *
 * | value           | colour                         |
 * |-----------------|-------------------------------|
 * | 'join'          | light green bg, dark green txt |
 * | 'left'          | light red bg, red txt          |
 * | 'guessed'       | dark green bg, white txt       |
 * | 'question-result' | indigo bg, white txt         |
 * | 'info'          | grey bg, muted txt             |
 *
 * null  → regular chat message (no event styling)
 */
export type SystemEvent =
  | 'join'
  | 'left'
  | 'guessed'
  | 'question-result'
  | 'info'
  | null;

/** One message in the shared chat */
export interface ChatMessage {
  id: string;
  sender: string;         // username (or 'system' for pure system msgs)
  msg: string;
  systemEvent: SystemEvent;
  /**
   * If set, this message is hidden from the named user's chat view.
   * Used during a question window: side-conversations between other players
   * are hidden from the asker while the window is open.
   */
  hideFrom?: string;
}

/** A single Yes / No answer from one player for a question */
export interface QuestionAnswer {
  userId: string;
  username: string;
  answer: 'Yes' | 'No' | null; // null = not yet answered / window still open
}

/** One question asked by a player, with every player's answer */
export interface Question {
  id: string;
  askedBy: string;           // username of asker
  text: string;
  answers: QuestionAnswer[]; // one per player (excl. asker)
  windowOpen: boolean;       // true while the 45-second answer window is live
}

/** A person card shown in the grid */
export interface PersonCard {
  id: string;
  name: string;
  imageUrl: string;          // placeholder until server sends real images
  assignedTo: string;        // username of the player who must guess this person
  hasGuessed: boolean;
}

/** One player in the room */
export interface Player {
  id: string;
  username: string;
  isYou: boolean;
  hasGuessed: boolean;
}

/** The full client-side game state */
export interface GameState {
  roomId: string;
  myUsername: string;
  players: Player[];
  persons: PersonCard[];
  questions: Question[];
  chat: ChatMessage[];

  // ── Turn state ─────────────────────────────────────────────────────────────
  currentTurnIndex: number;     // index into players[] whose turn it is to ask
  turnSecondsLeft: number;      // counts down from TURN_SECONDS (45)

  // ── Active question window ─────────────────────────────────────────────────
  /**
   * While a question is live (window open) this holds its id.
   * null = no question window currently open.
   */
  activeQuestionId: string | null;
  /**
   * Seconds remaining in the current answer window.
   * Resets to QUESTION_WINDOW_SECONDS (45) when a question is asked.
   * Counts down to 0, then the window closes and a summary message is posted.
   */
  questionWindowSecondsLeft: number;

  // ── Input state ────────────────────────────────────────────────────────────
  phase: 'asking' | 'guessing'; // toggle the input mode
  myDraftQuestion: string;      // pre-typed question (can type while others ask)
  myChatDraft: string;
}

// ── Constants ──────────────────────────────────────────────────────────────────
/** Each player's turn is exactly 45 seconds. */
export const TURN_SECONDS = 45;

/** The answer window after a question is asked also lasts 45 seconds. */
export const QUESTION_WINDOW_SECONDS = 45;
