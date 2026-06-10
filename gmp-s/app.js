/**
 * gmp-s — Guess My Person  ·  Socket.io server
 *
 * ── Single source of truth ────────────────────────────────────────────────────
 *
 *  Every state change ends with one call:
 *    broadcastState(room)
 *  which emits 'room:state' to EVERY socket in the room carrying the full
 *  current state (chat, questions, turnIndex, secondsLeft, slots …).
 *  Clients never have to merge partial updates — they just replace their
 *  local state with whatever arrives in 'room:state'.
 *
 * ── Event contract ────────────────────────────────────────────────────────────
 *
 *  SERVER → CLIENT
 *  ───────────────
 *  assigned      { roomId, slotIndex, myPerson }        (to new socket only)
 *  room:state    { roomId, turnIndex, secondsLeft,
 *                  slots[], questions[], chat[] }        (broadcast to whole room)
 *  error         { message }                            (to one socket)
 *
 *  CLIENT → SERVER
 *  ───────────────
 *  set:username      { username: string }
 *  chat:send         { msg: string }
 *  question:ask      { text: string }
 *  question:answer   { questionId: string, answer: 'Yes'|'No' }
 */

import { createServer } from 'http'
import { Server }       from 'socket.io'
import {
  assignSocket,
  releaseSocket,
  setUsername,
  addChat,
  addQuestion,
  recordAnswer,
  closeQuestionWindow,
  advanceTurn,
  startTurnTimer,
  clearTurnTimer,
  getRoomPublicState,
} from './room.js'

const PORT               = process.env.PORT ?? 3001
const QUESTION_WINDOW_MS = 45_000   // ms — how long the answer window stays open

const httpServer = createServer()
const io = new Server(httpServer, {
  cors: {
    origin:  ['http://localhost:5173', 'http://localhost:3000'],
    methods: ['GET', 'POST'],
  },
})

// ── Core broadcast ────────────────────────────────────────────────────────────

/**
 * Send the full room state to EVERY connected socket in the room.
 * This is called after every single state mutation so all clients
 * stay in sync: new chat message, turn change, answer submitted, etc.
 */
function broadcastState(room) {
  io.to(room.id).emit('room:state', getRoomPublicState(room))
}

// ── Turn-end callback (wired once per room) ───────────────────────────────────

/**
 * Called by room.js when the 45-second turn timer fires with no question asked.
 * Posts an info message, advances the turn, restarts the timer, broadcasts.
 */
function onTurnEnd(room) {
  const skipped = room.slots[room.turnIndex]
  const name    = skipped?.username ?? `Player ${room.turnIndex}`

  addChat(room, {
    sender:      'system',
    msg:         `${name} ran out of time — turn skipped.`,
    systemEvent: 'info',
  })

  advanceTurn(room)
  startTurnTimer(room)
  broadcastState(room)   // ← every client now sees new turnIndex + secondsLeft
}

// ── Connection handler ────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[io] connect  ${socket.id}`)

  // ── 1. Assign this socket to a room slot ──────────────────────────────────
  let assignment
  try {
    assignment = assignSocket(socket.id)
  } catch (err) {
    console.error('[io] assign failed:', err.message)
    socket.emit('error', { message: err.message })
    socket.disconnect(true)
    return
  }

  const { room, slot } = assignment

  // ── 2. Join the socket.io room channel ────────────────────────────────────
  socket.join(room.id)

  // ── 3. Wire turn-end callback + start timer on first player ──────────────
  const connectedCount = room.slots.filter(s => s.socketId !== null).length
  if (connectedCount === 1) {
    room.onTurnEnd = onTurnEnd   // set the callback room.js will call
    startTurnTimer(room)
  }

  // ── 4. Tell THIS socket their private assignment ──────────────────────────
  socket.emit('assigned', {
    roomId:    room.id,
    slotIndex: slot.index,
    myPerson:  slot.person,   // the celebrity they must guess — private!
  })

  // ── 5. Post join message then broadcast full state to the room ────────────
  addChat(room, {
    sender:      `Player ${slot.index}`,   // username not set yet at join time
    msg:         'joined the room!',
    systemEvent: 'join',
  })
  broadcastState(room)   // all existing players see new slot + new chat msg

  // ── Events from this socket ───────────────────────────────────────────────

  // ── set:username ──────────────────────────────────────────────────────────
  socket.on('set:username', ({ username }) => {
    if (typeof username !== 'string' || !username.trim()) return
    setUsername(socket.id, username.trim())
    // Every client sees the updated name in the slots array
    broadcastState(room)
  })

  // ── chat:send ─────────────────────────────────────────────────────────────
  // Any player can send a chat message at any time.
  // During an open question window, messages from OTHER players are marked
  // hideFrom: <askerName> so the client filters them out of their own view.
  socket.on('chat:send', ({ msg }) => {
    if (typeof msg !== 'string' || !msg.trim()) return

    const senderName = slot.username ?? `Player ${slot.index}`

    // Is there an open question window right now?
    const openQ     = room.questions.flat().find(q => q.windowOpen)
    const askerName = openQ?.askedBy ?? null

    // Hide this message from the asker if someone ELSE sent it during their window
    const hideFrom = (askerName && askerName !== senderName) ? askerName : undefined

    addChat(room, {
      sender:      senderName,
      msg:         msg.trim(),
      systemEvent: null,
      ...(hideFrom ? { hideFrom } : {}),
    })

    // Broadcast full state — all clients get the updated chat array
    broadcastState(room)
  })

  // ── question:ask ──────────────────────────────────────────────────────────
  // Only valid when it is this player's turn and no window is open.
  socket.on('question:ask', ({ text }) => {
    if (typeof text !== 'string' || !text.trim()) return

    // Guard: must be this player's turn
    if (room.turnIndex !== slot.index) {
      socket.emit('error', { message: 'Not your turn.' })
      return
    }

    // Guard: no answer window already open
    const alreadyOpen = room.questions.flat().some(q => q.windowOpen)
    if (alreadyOpen) {
      socket.emit('error', { message: 'A question window is already open.' })
      return
    }

    // Pause the 45-s turn timer — the window timer takes over
    clearTurnTimer(room)

    // Record the question (windowOpen: true)
    const q = addQuestion(room, slot.index, text.trim())

    // Broadcast — all clients see the new question + banner appears
    broadcastState(room)

    // After 45 s, close the window, post summary, advance turn, broadcast
    setTimeout(() => {
      const result = closeQuestionWindow(room, q.id)
      if (!result) return   // already closed somehow

      advanceTurn(room)
      startTurnTimer(room)

      // Broadcast — all clients see: window closed, summary in chat,
      // new turnIndex, new secondsLeft
      broadcastState(room)
    }, QUESTION_WINDOW_MS)
  })

  // ── question:answer ───────────────────────────────────────────────────────
  // Any player (except the asker) can answer an open question.
  socket.on('question:answer', ({ questionId, answer }) => {
    if (answer !== 'Yes' && answer !== 'No') return

    // Find the open question
    const openQ = room.questions.flat().find(q => q.id === questionId && q.windowOpen)
    if (!openQ) return   // window already closed or bad id

    // The asker cannot answer their own question
    const myName = slot.username ?? `Player ${slot.index}`
    if (openQ.askedBy === myName) return

    recordAnswer(room, questionId, socket.id, answer)

    // Broadcast — all clients see updated Yes/No counts in the banner
    broadcastState(room)
  })

  // ── disconnect ────────────────────────────────────────────────────────────
  socket.on('disconnect', (reason) => {
    console.log(`[io] disconnect ${socket.id} (${reason})`)

    // Read name BEFORE releasing (releasing nulls slot.username)
    const leavingName = slot.username ?? `Player ${slot.index}`
    const wasTheirTurn = room.turnIndex === slot.index

    // Release the slot
    const released = releaseSocket(socket.id)
    if (!released) return

    // If it was their turn, advance to the next player
    if (wasTheirTurn) {
      clearTurnTimer(room)
      advanceTurn(room)
      startTurnTimer(room)
    }

    // Post leave message
    addChat(room, {
      sender:      leavingName,
      msg:         'left the room!',
      systemEvent: 'left',
    })

    // Broadcast — all clients: updated slots, new chat msg, possibly new turn
    broadcastState(room)
  })
})

// ── Start ─────────────────────────────────────────────────────────────────────

httpServer.listen(PORT, () => {
  console.log(`[gmp-s] listening on http://localhost:${PORT}`)
})
