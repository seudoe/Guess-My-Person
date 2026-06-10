import { useRef, useEffect } from 'react';
import type { ChatMessage, SystemEvent } from '../types';
import './ChatPanel.css';

interface Props {
  messages: ChatMessage[];
  myUsername: string;
  draft: string;
  onDraftChange: (val: string) => void;
  onSend: () => void;
  /** When a question window is open: username of the asker. */
  activeAsker?: string | null;
}

/** Map a SystemEvent value to a CSS modifier class */
function eventClass(event: SystemEvent): string {
  if (!event) return '';
  return `sys-${event}`;
}

/** Render a system message body — handles multi-line question-result messages */
function SystemBody({ msg }: { msg: string }) {
  const lines = msg.split('\n');
  return (
    <span className="sys-text">
      {lines.map((line, i) => (
        <span key={i} className="sys-line">
          {line}
        </span>
      ))}
    </span>
  );
}

export default function ChatPanel({
  messages,
  myUsername,
  draft,
  onDraftChange,
  onSend,
  activeAsker,
}: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') onSend();
  };

  // Filter messages hidden from this user
  const visible = messages.filter(m => {
    if (!m.hideFrom) return true;
    return m.hideFrom !== myUsername;
  });

  const isAsker = activeAsker === myUsername;

  return (
    <div className="chat-panel">
      <div className="chat-header">
        Chat
        {activeAsker && !isAsker && (
          <span className="chat-asker-notice" title="The asker can't see these messages">
            🔒 hidden from {activeAsker}
          </span>
        )}
        {isAsker && activeAsker && (
          <span className="chat-asker-notice asker">
            👁 others may be discussing
          </span>
        )}
      </div>

      <div className="chat-messages" ref={listRef}>
        {visible.map(m => {
          const isSystem = m.systemEvent !== null;
          const cls = [
            'chat-msg',
            isSystem ? `system ${eventClass(m.systemEvent)}` : '',
            !isSystem && m.sender === myUsername ? 'mine' : '',
            m.hideFrom ? 'hidden-msg' : '',
          ].filter(Boolean).join(' ');

          return (
            <div key={m.id} className={cls}>
              {isSystem ? (
                <SystemBody msg={m.sender === 'system' ? m.msg : `${m.sender} ${m.msg}`} />
              ) : (
                <>
                  <span className="chat-sender">{m.sender}:</span>
                  <span className="chat-text"> {m.msg}</span>
                  {m.hideFrom && (
                    <span className="hidden-badge" title={`Hidden from ${m.hideFrom}`}>🔒</span>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="chat-input-row">
        <input
          type="text"
          className="chat-input"
          placeholder="Type your message…"
          value={draft}
          onChange={e => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button
          className="chat-send-btn"
          onClick={onSend}
          disabled={!draft.trim()}
        >
          ▶
        </button>
      </div>
    </div>
  );
}
