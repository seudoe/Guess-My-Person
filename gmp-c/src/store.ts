/**
 * store.ts
 *
 * Pure functions that build / update GameState from server payloads.
 * No mock data — everything comes from socket events.
 *
 * Server → client event shapes (from gmp-s/app.js):
 *
 *  assigned   { roomId, slotIndex, myPerson: { name, image, … } }
 *  room:state { roomId, turnIndex, secondsLeft, slots[], questions[], chat[] }
 *
 * slots[]  → { slotIndex, username, personName, personImage, isConnected, hasGuessed }
 * questions[] → flat array of Question (same shape as client types.ts)
 * chat[]   → ChatMessage[]  (same shape as client types.ts)
 */

import type { GameState, PersonCard, Player, Question, ChatMessage } from './types';
import { TURN_SECONDS } from './types';

// ── Blank state shown while connecting ────────────────────────────────────────

export function makeBlankState(): GameState {
  return {
    roomId: '',
    myUsername: '',
    players: [],
    persons: [],
    questions: [],
    chat: [],
    currentTurnIndex: 0,
    turnSecondsLeft: TURN_SECONDS,
    activeQuestionId: null,
    questionWindowSecondsLeft: 0,
    phase: 'asking',
    myDraftQuestion: '',
    myChatDraft: '',
  };
}

// ── Private assignment ────────────────────────────────────────────────────────

/**
 * Called once when the server sends 'assigned'.
 * We store mySlotIndex and myPerson separately; the full GameState is
 * built on the first 'room:state' broadcast.
 */
export interface Assignment {
  roomId: string;
  slotIndex: number;
  myPerson: { name: string; image: string; country: string; gender: string; born: number; knownFor: string };
}

// ── room:state → GameState ────────────────────────────────────────────────────

/**
 * The server's room:state payload shape.
 */
export interface RoomStatePayload {
  roomId: string;
  turnIndex: number;
  secondsLeft: number;
  slots: {
    slotIndex: number;
    username: string | null;
    personName: string;
    personImage: string;
    isConnected: boolean;
    hasGuessed: boolean;
  }[];
  questions: Question[];
  chat: ChatMessage[];
}

/**
 * Build a fresh GameState from a room:state payload + the private assignment.
 * Called every time 'room:state' arrives.
 *
 * @param payload   - the broadcast payload from the server
 * @param assignment - the private 'assigned' data this socket received
 * @param prev       - previous GameState (to preserve draft text)
 */
export function applyRoomState(
  payload: RoomStatePayload,
  assignment: Assignment,
  prev: GameState,
): GameState {
  // Build player list from connected slots only
  const players: Player[] = payload.slots
    .filter(s => s.isConnected)
    .map(s => ({
      id:         String(s.slotIndex),
      username:   s.username ?? `Player ${s.slotIndex}`,
      isYou:      s.slotIndex === assignment.slotIndex,
      hasGuessed: s.hasGuessed,
    }));

  // Build person cards from connected slots only.
  // The card assigned to ME uses a blank imageUrl — I should not see my own person.
  const persons: PersonCard[] = payload.slots
    .filter(s => s.isConnected)
    .map(s => ({
      id:         `card-${s.slotIndex}`,
      name:       s.slotIndex === assignment.slotIndex
                    ? '???'            // hide my own person's name
                    : s.personName,
      imageUrl:   s.slotIndex === assignment.slotIndex
                    ? ''               // hide my own person's image
                    : s.personImage,
      assignedTo: s.username ?? `Player ${s.slotIndex}`,
      hasGuessed: s.hasGuessed,
    }));

  // Derive myUsername from this slot
  const mySlot = payload.slots.find(s => s.slotIndex === assignment.slotIndex);
  const myUsername = mySlot?.username ?? prev.myUsername || `Player ${assignment.slotIndex}`;

  // Active question = any question with windowOpen: true
  const activeQuestion = payload.questions.find(q => q.windowOpen) ?? null;

  return {
    roomId:     payload.roomId,
    myUsername,
    players,
    persons,
    questions:  payload.questions,
    chat:       payload.chat,

    currentTurnIndex:         payload.turnIndex,
    turnSecondsLeft:          payload.secondsLeft,

    activeQuestionId:         activeQuestion?.id ?? null,
    questionWindowSecondsLeft: activeQuestion ? payload.secondsLeft : 0,

    // preserve draft text across state updates
    phase:           prev.phase,
    myDraftQuestion: prev.myDraftQuestion,
    myChatDraft:     prev.myChatDraft,
  };
}
