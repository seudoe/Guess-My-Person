import './TurnTimer.css';

interface Props {
  secondsLeft: number;
  totalSeconds: number;
  currentTurnUsername: string;
  myUsername: string;
  questionWindowOpen?: boolean;
}

export default function TurnTimer({
  secondsLeft,
  totalSeconds,
  currentTurnUsername,
  myUsername,
  questionWindowOpen = false,
}: Props) {
  const pct = Math.max(0, (secondsLeft / totalSeconds) * 100);
  const isMyTurn = currentTurnUsername === myUsername;

  const barColor = pct > 50 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';

  let label: string;
  if (questionWindowOpen) {
    label = `⏳ Answer window — ${currentTurnUsername}'s question`;
  } else if (isMyTurn) {
    label = '⭐ Your turn to ask!';
  } else {
    label = `${currentTurnUsername}'s turn to ask`;
  }

  return (
    <div className="turn-timer">
      <div className="turn-info">
        <span className={`turn-label ${isMyTurn && !questionWindowOpen ? 'your-turn' : ''} ${questionWindowOpen ? 'window-open' : ''}`}>
          {label}
        </span>
        <span className="time-left" style={{ color: barColor }}>
          {secondsLeft}s
        </span>
      </div>
      <div className="timer-track">
        <div
          className="timer-fill"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>
    </div>
  );
}
