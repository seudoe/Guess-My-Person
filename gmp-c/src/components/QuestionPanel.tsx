import { useRef, useEffect } from 'react';
import type { Question, GameState } from '../types';
import './QuestionPanel.css';

interface Props {
  questions: Question[];
  myUsername: string;
  isMyTurn: boolean;
  /** True while a question window is open — sending is blocked during this time */
  questionWindowOpen: boolean;
  phase: GameState['phase'];
  draftQuestion: string;
  onDraftChange: (val: string) => void;
  onSendQuestion: () => void;
  onTogglePhase: () => void;
}

/** Renders ✓ / ✗ chips for each answer */
function AnswerChips({ answers }: { answers: Question['answers'] }) {
  return (
    <div className="answer-chips">
      {answers.map(a => (
        <span
          key={a.userId}
          className={`answer-chip ${
            a.answer === 'Yes' ? 'yes' : a.answer === 'No' ? 'no' : 'pending'
          }`}
          title={`${a.username}: ${a.answer ?? '…'}`}
        >
          {a.answer === 'Yes' ? '✓' : a.answer === 'No' ? '✗' : '?'}
        </span>
      ))}
    </div>
  );
}

export default function QuestionPanel({
  questions,
  myUsername,
  isMyTurn,
  questionWindowOpen,
  phase,
  draftQuestion,
  onDraftChange,
  onSendQuestion,
  onTogglePhase,
}: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  // scroll to bottom when new questions arrive
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [questions.length]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && isMyTurn && phase === 'asking' && !questionWindowOpen) {
      onSendQuestion();
    }
  };

  // Can only send a question when: it's your turn AND no window is currently open
  const canSend = isMyTurn && !questionWindowOpen;

  const myQuestions = questions.filter(q => q.askedBy === myUsername);

  return (
    <div className="question-panel">
      {/* Header with toggle */}
      <div className="qp-header">
        <span className="qp-title">Your Questions</span>
        <button
          className={`phase-toggle ${phase === 'guessing' ? 'guessing' : ''}`}
          onClick={onTogglePhase}
          title="Toggle between asking a question and typing your guess"
        >
          {phase === 'asking' ? '🔍 Switch to Guess' : '❓ Switch to Question'}
        </button>
      </div>

      {/* Questions list — only my questions with answer chips */}
      <div className="questions-list" ref={listRef}>
        {myQuestions.length === 0 && (
          <p className="no-questions">No questions yet. Ask one!</p>
        )}
        {myQuestions.map(q => (
          <div key={q.id} className="question-item">
            <div className="question-text">{q.text}</div>
            <AnswerChips answers={q.answers} />
          </div>
        ))}
      </div>

      {/* Input area */}
      <div className="qp-input-area">
        {phase === 'asking' ? (
          <>
            <div className="qp-hint">
              {questionWindowOpen
                ? '⏳ Wait for the answer window to close…'
                : canSend
                  ? 'Your turn — press Enter or ▶ to send'
                  : 'Type your question now, send when your turn comes'}
            </div>
            <div className="qp-input-row">
              <input
                type="text"
                className="qp-input"
                placeholder="Type your question…"
                value={draftQuestion}
                onChange={e => onDraftChange(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              <button
                className={`qp-send-btn ${!canSend ? 'disabled' : ''}`}
                onClick={onSendQuestion}
                disabled={!canSend || !draftQuestion.trim()}
                title={questionWindowOpen ? 'Wait for the answer window to close' : !isMyTurn ? 'Wait for your turn' : 'Send question'}
              >
                ▶
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="qp-hint guess-hint">🔍 Guessing mode — type your answer below</div>
            <div className="qp-input-row">
              <input
                type="text"
                className="qp-input guess-input"
                placeholder="Type your guess…"
                value={draftQuestion}
                onChange={e => onDraftChange(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && draftQuestion.trim()) onSendQuestion();
                }}
              />
              <button
                className="qp-send-btn guess-send"
                onClick={onSendQuestion}
                disabled={!draftQuestion.trim()}
              >
                ✓
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
