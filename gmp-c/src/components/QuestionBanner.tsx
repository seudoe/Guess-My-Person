import type { Question } from '../types';
import './QuestionBanner.css';

interface Props {
  question: Question;
  secondsLeft: number;
  myUsername: string;
  /** Called when this player clicks Yes or No */
  onAnswer: (answer: 'Yes' | 'No') => void;
}

export default function QuestionBanner({ question, secondsLeft, myUsername, onAnswer }: Props) {
  const isAsker = question.askedBy === myUsername;

  // Has this player already answered?
  const myAnswer = question.answers.find(a => a.username === myUsername)?.answer ?? null;
  const alreadyAnswered = myAnswer !== null;

  // Progress bar — 45 s window
  const pct = Math.max(0, (secondsLeft / 45) * 100);
  const barColor = pct > 50 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';

  return (
    <div className="qbanner" role="status" aria-live="polite">
      {/* Timer strip at the very top */}
      <div className="qbanner-timer-track">
        <div
          className="qbanner-timer-fill"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>

      <div className="qbanner-body">
        <div className="qbanner-left">
          <span className="qbanner-label">
            {isAsker ? '❓ You asked' : `❓ ${question.askedBy} is asking`}
          </span>
          <p className="qbanner-text">"{question.text}"</p>
        </div>

        <div className="qbanner-right">
          {isAsker ? (
            /* Asker sees live tally */
            <div className="qbanner-tally">
              <span className="tally-yes">
                ✓ Yes × {question.answers.filter(a => a.answer === 'Yes').length}
              </span>
              <span className="tally-no">
                ✗ No × {question.answers.filter(a => a.answer === 'No').length}
              </span>
              <span className="tally-pending">
                ? × {question.answers.filter(a => a.answer === null).length}
              </span>
            </div>
          ) : alreadyAnswered ? (
            /* Already answered — show what they picked */
            <div className={`qbanner-answered ${myAnswer === 'Yes' ? 'yes' : 'no'}`}>
              {myAnswer === 'Yes' ? '✓ Answered Yes' : '✗ Answered No'}
            </div>
          ) : (
            /* Answer buttons */
            <div className="qbanner-btns">
              <button className="qbtn yes" onClick={() => onAnswer('Yes')}>✓ Yes</button>
              <button className="qbtn no"  onClick={() => onAnswer('No')}>✗ No</button>
            </div>
          )}

          <span className="qbanner-countdown" style={{ color: barColor }}>
            {secondsLeft}s
          </span>
        </div>
      </div>
    </div>
  );
}
