import type { PersonCard, Player } from '../types';
import './PersonGrid.css';

interface Props {
  persons: PersonCard[];
  players: Player[];
  /** The slot index assigned to this client — their card shows a hidden silhouette */
  mySlotIndex: number;
  currentTurnUsername: string;
}

/** Generic silhouette shown for all OTHER players */
function PersonSilhouette({ tint }: { tint: string }) {
  return (
    <svg viewBox="0 0 80 90" xmlns="http://www.w3.org/2000/svg" className="silhouette">
      <circle cx="40" cy="22" r="16" fill={tint} opacity="0.7" />
      <path d="M10 80 Q10 52 40 52 Q70 52 70 80" fill={tint} opacity="0.5" />
    </svg>
  );
}

/** Question-mark card shown for YOUR own assigned person (hidden) */
function HiddenCard() {
  return (
    <div className="hidden-person">
      <span className="hidden-qmark">?</span>
    </div>
  );
}

export default function PersonGrid({ persons, players, mySlotIndex, currentTurnUsername }: Props) {
  const count = persons.length;
  const cols  = Math.min(count, 4);

  return (
    <div
      className="person-grid"
      style={{ '--pg-cols': cols } as React.CSSProperties}
    >
      {persons.map((person, idx) => {
        const player      = players.find(p => p.username === person.assignedTo);
        const isYou       = player?.isYou ?? false;
        const isTurn      = person.assignedTo === currentTurnUsername;
        const isFirstInRow = idx % cols === 0;

        // The card whose assignedTo matches this client's own slot
        // (store.ts already blanks out name/imageUrl for it, but we also
        //  render it as the hidden question-mark card here)
        const isMyCard = isYou;

        return (
          <div
            key={person.id}
            className={[
              'person-card',
              isYou        ? 'you'         : '',
              isTurn       ? 'active-turn' : '',
              isFirstInRow ? 'row-start'   : '',
              isMyCard     ? 'my-card'     : '',
            ].filter(Boolean).join(' ')}
          >
            <div className="person-image-wrap">
              {isMyCard ? (
                <HiddenCard />
              ) : person.imageUrl ? (
                <img src={person.imageUrl} alt={person.name} className="person-img" />
              ) : (
                <PersonSilhouette tint={isYou ? '#4ade80' : '#93c5fd'} />
              )}
            </div>

            <div className="person-name">
              {isMyCard ? '???' : person.name}
            </div>

            <div className={`player-label ${isYou ? 'you-label' : ''}`}>
              {isYou ? `${person.assignedTo} (You)` : person.assignedTo}
            </div>
          </div>
        );
      })}
    </div>
  );
}
