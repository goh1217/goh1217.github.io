import React, { useEffect, useState } from 'react';
import { useGame } from '../store.js';
import { npcById, nodeOf } from '../store.js';

export default function DialogueBox() {
  const activeNpcId = useGame((s) => s.activeNpcId);
  const nodeId = useGame((s) => s.nodeId);
  const lineIndex = useGame((s) => s.lineIndex);
  const advance = useGame((s) => s.advance);
  const choose = useGame((s) => s.choose);

  const [typed, setTyped] = useState('');
  const [done, setDone] = useState(false);

  const npc = activeNpcId ? npcById[activeNpcId] : null;
  const node = activeNpcId ? nodeOf(activeNpcId, nodeId) : null;
  const fullLine = node?.lines?.[lineIndex] ?? '';
  const atLastLine = node && lineIndex >= node.lines.length - 1;
  const showChoices = atLastLine && done && node?.choices?.length;

  // typewriter
  useEffect(() => {
    if (!node) return;
    setTyped('');
    setDone(false);
    let i = 0;
    const id = setInterval(() => {
      i++;
      setTyped(fullLine.slice(0, i));
      if (i >= fullLine.length) {
        clearInterval(id);
        setDone(true);
      }
    }, 18);
    return () => clearInterval(id);
  }, [activeNpcId, nodeId, lineIndex, fullLine, node]);

  if (!npc || !node) return null;

  const onBoxClick = () => {
    if (!done) {
      // skip typewriter
      setTyped(fullLine);
      setDone(true);
      return;
    }
    if (showChoices) return; // must pick a choice
    advance();
  };

  return (
    <div className="dialogue-wrap">
      <div className="dialogue-box" onClick={onBoxClick}>
        <div className="dialogue-name" style={{ color: npc.accent }}>
          {npc.name}
        </div>
        <div className="dialogue-text">{typed}</div>

        {showChoices ? (
          <div className="dialogue-choices">
            {node.choices.map((c, i) => (
              <button
                key={i}
                className="choice-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  choose(c.next);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="dialogue-hint">{done ? '▶ Click / press E' : '…'}</div>
        )}
      </div>
    </div>
  );
}
