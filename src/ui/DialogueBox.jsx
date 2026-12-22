import React, { useEffect, useRef, useState } from 'react';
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

  // The hub drives this from any device: 'dialogue' events carry 'advance', 'up' or 'down'. Number keys pick directly.
  const [sel, setSel] = useState(0);
  const act = useRef(null);
  useEffect(() => setSel(0), [nodeId, activeNpcId]);
  useEffect(() => {
    const onAct = (e) => act.current?.(e.detail);
    const onKey = (e) => { const n = e.code.match(/^Digit([1-9])$/); if (n && !useGame.getState().panel) act.current?.(+n[1] - 1); };
    window.addEventListener('dialogue', onAct);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('dialogue', onAct); window.removeEventListener('keydown', onKey); };
  }, []);

  const paused = useGame((s) => s.hub?.paused);
  act.current = null;
  if (!npc || !node || paused) return null;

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

  act.current = (what) => {
    const n = showChoices ? node.choices.length : 0;
    if (typeof what === 'number') { if (what < n) choose(node.choices[what].next); } else if (what === 'advance') n ? choose(node.choices[sel].next) : onBoxClick();
    else if (n) setSel((sel + (what === 'down' ? 1 : n - 1)) % n);
  };

  return (
    <div className="dialogue-wrap">
      <div className="dialogue-box" onClick={onBoxClick}>
        <div className="dialogue-name" style={{ color: `color-mix(in srgb, ${npc.accent} 55%, #fff)` }}>
          {npc.name}
        </div>
        <div className="dialogue-text">{typed}</div>

        {showChoices ? (
          <div className="dialogue-choices">
            {node.choices.map((c, i) => (
              <button
                key={i}
                className={`choice-btn ${i === sel ? 'sel' : ''}`}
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
          <div className="dialogue-hint">{done ? 'Continue: E, click or tap' : '…'}</div>
        )}
      </div>
    </div>
  );
}
