/**
 * App.tsx
 *
 * Two views:
 *   'landing'  — simple Play button, not connected yet
 *   'game'     — full game UI, driven entirely by socket events
 *
 * Socket event wiring (mirrors gmp-s/app.js contract):
 *
 *   SERVER → CLIENT
 *   ───────────────
 *   assigned    → store private assignment, show game view
 *   room:state  → applyRoomState → re-render everything
 *   error       → show error banner
 *
 *   CLIENT → SERVER  (emitted from handlers below)
 *   ───────────────
 *   set:username      after assignment
 *   chat:send         when player sends a chat message
 *   question:ask      when player submits a question on their turn
 *   question:answer   when player clicks Yes/No in the banner
 */

import { useState, useEffect, useRef } from 'react';
import type { GameState } from './types';
import { TURN_SECONDS } from './types';
import { socket } from './socket';
import { makeBlankState, applyRoomState } from './store';
import type { Assignment, RoomStatePayload } from './store';

import PersonGrid    from './components/PersonGrid';
import TurnTimer     from './components/TurnTimer';
import QuestionBanner from './components/QuestionBanner';
import QuestionPanel from './components/QuestionPanel';
import ChatPanel     from './components/ChatPanel';

import './App.css';

type View = 'landing' | 'connecting' | 'game';

export default function App() {
  const [view, setView]           = useState<View>('landing');
  const [gs, setGs]               = useState<GameState>(makeBlankState);
  const [serverError, setError]   = useState<string | null>(null);

  // Store the private assignment (received once, needed for every room:state update)
  const assignmentRef = useRef<Assignment | null>(null);

  // ── Socket event listeners ────────────────────────────────────────────────
  useEffect(() => {
    // assigned — private, sent only to this socket
    socket.on('assigned', (data: Assignment) => {
      assignmentRef.current = data;
      setView('game');
      setError(null);
    });

    // room:state — broadcast to all sockets in the room after every change
    socket.on('room:state', (payload: RoomStatePayload) => {
      const assignment = assignmentRef.current;
      if (!assignment) return;
      setGs(prev => applyRoomState(payload, assignment, prev));
    });

    // error — server rejected something (e.g. not your turn)
    socket.on('error', ({ message }: { message: string }) => {
      setError(message);
      setTimeout(() => setError(null), 3000);
    });

    // connect_error — couldn't reach the server
    socket.on('connect_error', (err) => {
      setError(`Cannot connect to server: ${err.message}`);
      setView('landing');
    });

    return () => {
      socket.off('assigned');
      socket.off('room:state');
      socket.off('error');
      socket.off('connect_error');
    };
  }, []);

  // ── Landing: click Play ───────────────────────────────────────────────────
  const handlePlay = () => {
    setView('connecting');
    setError(null);
    socket.connect();
  };

  // ── Game handlers — all just emit to server ───────────────────────────────

  const handleSendQuestion = () => {
    if (gs.phase === 'asking') {
      const text = gs.myDraftQuestion.trim();
      if (!text) return;
      socket.emit('question:ask', { text });
      setGs(prev => ({ ...prev, myDraftQuestion: '' }));
    } else {
      // guessing mode — send as a chat message
      const text = gs.myDraftQuestion.trim();
      if (!text) return;
      socket.emit('chat:send', { msg: `🔍 My guess: ${text}` });
      setGs(prev => ({ ...prev, myDraftQuestion: '' }));
    }
  };

  const handleAnswer = (answer: 'Yes' | 'No') => {
    const activeQ = gs.questions.find(q => q.id === gs.activeQuestionId);
    if (!activeQ) return;
    socket.emit('question:answer', { questionId: activeQ.id, answer });
  };

  const handleSendChat = () => {
    const text = gs.myChatDraft.trim();
    if (!text) return;
    socket.emit('chat:send', { msg: text });
    setGs(prev => ({ ...prev, myChatDraft: '' }));
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const currentTurnPlayer = gs.players[gs.currentTurnIndex];
  const isMyTurn          = currentTurnPlayer?.username === gs.myUsername;
  const activeQuestion    = gs.questions.find(q => q.id === gs.activeQuestionId) ?? null;

  const timerSecondsLeft  = activeQuestion
    ? gs.questionWindowSecondsLeft
    : gs.turnSecondsLeft;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="gmp-shell">

      {/* ── LANDING ──────────────────────────────────────────────────────── */}
      {(view === 'landing' || view === 'connecting') && (
        <div className="landing">
          <div className="landing-card">
            <h1 className="landing-title">🕵️ Guess My Person</h1>
            <p className="landing-sub">
              Can you figure out which famous person you've been assigned?
            </p>
            {serverError && (
              <div className="landing-error">{serverError}</div>
            )}
            <button
              className="play-btn"
              onClick={handlePlay}
              disabled={view === 'connecting'}
            >
              {view === 'connecting' ? 'Connecting…' : 'Play'}
            </button>
          </div>
        </div>
      )}

      {/* ── GAME ─────────────────────────────────────────────────────────── */}
      {view === 'game' && (
        <div className="gmp-root">

          {/* header */}
          <header className="gmp-header">
            <span className="gmp-logo">🕵️ Guess My Person</span>
            <span className="gmp-room">
              Room: <code>{gs.roomId}</code>
              &nbsp;·&nbsp;
              <span className="gmp-you">You: {gs.myUsername}</span>
            </span>
          </header>

          {/* error banner */}
          {serverError && (
            <div className="gmp-error-bar">{serverError}</div>
          )}

          {/* person grid */}
          <section className="gmp-persons">
            <PersonGrid
              persons={gs.persons}
              players={gs.players}
              mySlotIndex={assignmentRef.current?.slotIndex ?? -1}
              currentTurnUsername={currentTurnPlayer?.username ?? ''}
            />
          </section>

          {/* turn timer */}
          <div className="gmp-timer">
            <TurnTimer
              secondsLeft={timerSecondsLeft}
              totalSeconds={TURN_SECONDS}
              currentTurnUsername={currentTurnPlayer?.username ?? ''}
              myUsername={gs.myUsername}
              questionWindowOpen={activeQuestion !== null}
            />
          </div>

          {/* question banner — shown while a window is open */}
          {activeQuestion && (
            <div className="gmp-banner">
              <QuestionBanner
                question={activeQuestion}
                secondsLeft={gs.questionWindowSecondsLeft}
                myUsername={gs.myUsername}
                onAnswer={handleAnswer}
              />
            </div>
          )}

          {/* main panels */}
          <main className="gmp-panels">
            <QuestionPanel
              questions={gs.questions}
              myUsername={gs.myUsername}
              isMyTurn={isMyTurn}
              questionWindowOpen={activeQuestion !== null}
              phase={gs.phase}
              draftQuestion={gs.myDraftQuestion}
              onDraftChange={val => setGs(prev => ({ ...prev, myDraftQuestion: val }))}
              onSendQuestion={handleSendQuestion}
              onTogglePhase={() =>
                setGs(prev => ({
                  ...prev,
                  phase: prev.phase === 'asking' ? 'guessing' : 'asking',
                }))
              }
            />
            <ChatPanel
              messages={gs.chat}
              myUsername={gs.myUsername}
              draft={gs.myChatDraft}
              onDraftChange={val => setGs(prev => ({ ...prev, myChatDraft: val }))}
              onSend={handleSendChat}
              activeAsker={activeQuestion?.askedBy ?? null}
            />
          </main>

        </div>
      )}
    </div>
  );
}
