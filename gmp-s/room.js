/**
 * room.js — in-memory room registry + game state
 *
 * Each Room holds:
 *
 *  slots        Slot[8]     — player positions, each pre-assigned a famous person
 *  persons      Person[8]   — the 8 famous people assigned to this room (parallel to slots)
 *  chat         ChatMsg[]   — shared chat log for the whole room
 *  questions    Question[][] — questions[slotIndex] = list of questions asked by that slot
 *  turnIndex    number      — which slot index is currently asking (0-based, cycles)
 *  turnEndsAt   number      — Date.now() ms when the current turn expires
 *  turnTimer    Timeout     — node timer handle so we can clear/reset it
 *
 * Question shape mirrors the client types.ts:
 *   { id, askedBy, text, answers: [{ userId, username, answer }], windowOpen }
 *
 * ChatMsg shape mirrors the client types.ts:
 *   { id, sender, msg, systemEvent, hideFrom? }
 *
 * SystemEvent values: 'join' | 'left' | 'guessed' | 'question-result' | 'info' | null
 */

import { pickRandom } from './db/database.js'

// ── Constants ─────────────────────────────────────────────────────────────────

const MAX_PLAYERS      = 8
const TURN_SECONDS     = 45        // seconds per turn
const TURN_MS          = TURN_SECONDS * 1000

// ── Room registry ─────────────────────────────────────────────────────────────

/** @type {Map<string, object>} roomId → Room */
const rooms = new Map()

let _roomCounter = 1
let _msgCounter  = 1
let _qCounter    = 1

// ── ID helpers ────────────────────────────────────────────────────────────────

const msgId = () => `m${_msgCounter++}`
const qId   = () => `q${_qCounter++}`

// ── Room factory ──────────────────────────────────────────────────────────────

/**
 * Build a fresh Room object.
 * turnTimer and the io instance are injected later by app.js
 * (we keep room.js free of io imports).
 */
function createRoom() {
  const id      = `room-${_roomCounter++}`
  const persons = pickRandom(MAX_PLAYERS)

  /** @type {Slot[]} */
  const slots = persons.map((person, index) => ({
    index,
    person,       // { name, country, gender, born, knownFor, image }
    socketId: null,
    username: null,
    hasGuessed: false,
  }))

  /**
   * questions[i] is the array of Question objects asked by slot i.
   * Starts as 8 empty arrays.
   */
  const questions = Array.from({ length: MAX_PLAYERS }, () => [])

  /** @type {ChatMsg[]} */
  const chat = []

  const room = {
    id,
    slots,
    persons,   // the 8 FamousPerson objects — same order as slots
    chat,
    questions,
    turnIndex: 0,          // slot 0 goes first
    turnEndsAt: 0,         // set when game starts / turn advances
    turnTimer: null,       // node Timeout handle
    // callback set by app.js so room.js can trigger broadcasts
    onTurnEnd: null,
  }

  rooms.set(id, room)
  console.log(`[room] Created ${id}`)
  return room
}

// ── Timer helpers (called by app.js via room.onTurnEnd) ───────────────────────

/**
 * Start the 45-second turn timer for the given room.
 * When it fires it calls room.onTurnEnd(room) which app.js wires up.
 */
export function startTurnTimer(room) {
  clearTurnTimer(room)
  room.turnEndsAt = Date.now() + TURN_MS
  room.turnTimer  = setTimeout(() => {
    if (typeof room.onTurnEnd === 'function') room.onTurnEnd(room)
  }, TURN_MS)
}

export function clearTurnTimer(room) {
  if (room.turnTimer) {
    clearTimeout(room.turnTimer)
    room.turnTimer = null
  }
}

/**
 * How many seconds are left in the current turn (floored, min 0).
 */
export function turnSecondsLeft(room) {
  return Math.max(0, Math.floor((room.turnEndsAt - Date.now()) / 1000))
}

// ── Socket assignment ─────────────────────────────────────────────────────────

function getOpenRoom() {
  for (const room of rooms.values()) {
    if (room.slots.some(s => s.socketId === null)) return room
  }
  return createRoom()
}

/**
 * Assign a connecting socket to the next free slot.
 * @param {string} socketId
 * @returns {{ room, slot }}
 */
export function assignSocket(socketId) {
  const room = getOpenRoom()
  const slot = room.slots.find(s => s.socketId === null)
  slot.socketId = socketId
  console.log(`[room] ${socketId} → ${room.id} slot ${slot.index} (${slot.person.name})`)
  return { room, slot }
}

/**
 * Free a slot on disconnect.
 * @param {string} socketId
 * @returns {{ roomId, slotIndex } | null}
 */
export function releaseSocket(socketId) {
  for (const room of rooms.values()) {
    const slot = room.slots.find(s => s.socketId === socketId)
    if (!slot) continue

    slot.socketId  = null
    slot.username  = null
    slot.hasGuessed = false
    console.log(`[room] ${socketId} released slot ${slot.index} in ${room.id}`)

    const isEmpty = room.slots.every(s => s.socketId === null)
    if (isEmpty) {
      clearTurnTimer(room)
      rooms.delete(room.id)
      console.log(`[room] ${room.id} empty — removed`)
    }

    return { roomId: room.id, slotIndex: slot.index }
  }
  return null
}

/**
 * @param {string} socketId
 * @returns {{ room, slot } | null}
 */
export function findSocket(socketId) {
  for (const room of rooms.values()) {
    const slot = room.slots.find(s => s.socketId === socketId)
    if (slot) return { room, slot }
  }
  return null
}

export function setUsername(socketId, username) {
  const found = findSocket(socketId)
  if (found) found.slot.username = username
}

// ── Chat ──────────────────────────────────────────────────────────────────────

/**
 * Append a chat message to the room's log and return it.
 *
 * @param {object} room
 * @param {object} msg  — partial ChatMsg (id auto-assigned if missing)
 * @returns {ChatMsg}   — the stored message object
 */
export function addChat(room, msg) {
  const full = { id: msgId(), ...msg }
  room.chat.push(full)
  return full
}

// ── Questions ─────────────────────────────────────────────────────────────────

/**
 * Record a new question asked by the player in slotIndex.
 * Builds the answers array from all OTHER connected slots.
 *
 * @param {object} room
 * @param {number} slotIndex   — the asker's slot
 * @param {string} text        — question text
 * @returns {Question}
 */
export function addQuestion(room, slotIndex, text) {
  const askerSlot = room.slots[slotIndex]

  const answers = room.slots
    .filter(s => s.index !== slotIndex && s.socketId !== null)
    .map(s => ({
      userId:   s.socketId,
      username: s.username ?? `Player ${s.index}`,
      answer:   null,             // null = not yet answered
    }))

  const q = {
    id:         qId(),
    askedBy:    askerSlot.username ?? `Player ${slotIndex}`,
    text,
    answers,
    windowOpen: true,
  }

  room.questions[slotIndex].push(q)
  return q
}

/**
 * Record a Yes/No answer for a question.
 *
 * @param {object} room
 * @param {string} questionId
 * @param {string} answererSocketId
 * @param {'Yes'|'No'} answer
 * @returns {Question | null}  the updated question, or null if not found
 */
export function recordAnswer(room, questionId, answererSocketId, answer) {
  for (const qList of room.questions) {
    const q = qList.find(q => q.id === questionId)
    if (!q) continue
    const entry = q.answers.find(a => a.userId === answererSocketId)
    if (entry) entry.answer = answer
    return q
  }
  return null
}

/**
 * Close the answer window for a question and build the summary chat message.
 * Returns the new ChatMsg so app.js can broadcast it.
 *
 * @param {object} room
 * @param {string} questionId
 * @returns {{ question: Question, chatMsg: ChatMsg } | null}
 */
export function closeQuestionWindow(room, questionId) {
  for (const qList of room.questions) {
    const q = qList.find(q => q.id === questionId)
    if (!q) continue

    q.windowOpen = false

    const yesList     = q.answers.filter(a => a.answer === 'Yes').map(a => a.username)
    const noList      = q.answers.filter(a => a.answer === 'No' ).map(a => a.username)
    const pendingList = q.answers.filter(a => a.answer === null ).map(a => a.username)

    const lines = [
      `${q.askedBy} asked: ${q.text}`,
      yesList.length     ? `Yes: ${yesList.join(', ')}`             : '',
      noList.length      ? `No: ${noList.join(', ')}`               : '',
      pendingList.length ? `No answer: ${pendingList.join(', ')}` : '',
    ].filter(Boolean).join('\n')

    const chatMsg = addChat(room, {
      sender:      'system',
      msg:         lines,
      systemEvent: 'question-result',
    })

    return { question: q, chatMsg }
  }
  return null
}

// ── Turn management ───────────────────────────────────────────────────────────

/**
 * Advance to the next connected slot (skip empty slots).
 * Returns the new slot index.
 *
 * @param {object} room
 * @returns {number} new turnIndex
 */
export function advanceTurn(room) {
  const n = room.slots.length
  let next = (room.turnIndex + 1) % n
  // skip slots with no connected socket (up to a full lap)
  for (let i = 0; i < n; i++) {
    if (room.slots[next].socketId !== null) break
    next = (next + 1) % n
  }
  room.turnIndex = next
  return next
}

// ── Public broadcast payload ──────────────────────────────────────────────────

/**
 * The shared room state sent to ALL clients on any change.
 * Mirrors what the client's GameState needs.
 *
 * @param {object} room
 * @returns {object}
 */
export function getRoomPublicState(room) {
  return {
    roomId:      room.id,
    turnIndex:   room.turnIndex,
    secondsLeft: turnSecondsLeft(room),
    // one entry per slot — safe for everyone to see
    slots: room.slots.map(s => ({
      slotIndex:   s.index,
      username:    s.username,
      personName:  s.person.name,
      personImage: s.person.image,
      isConnected: s.socketId !== null,
      hasGuessed:  s.hasGuessed,
    })),
    // flat list of all questions across all slots
    questions: room.questions.flat(),
    // full chat log
    chat: room.chat,
  }
}
