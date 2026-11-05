import React, { useEffect, useRef, useState } from 'react';
import { setTouchMove, addTouchLook } from '../input.js';

// Shown only on touch devices: left joystick = move, right side drag = look.
export default function TouchControls() {
  const [isTouch, setIsTouch] = useState(false);
  const baseRef = useRef(null);
  const knobRef = useRef(null);
  const active = useRef({ move: null, look: null });

  useEffect(() => {
    setIsTouch('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  useEffect(() => {
    if (!isTouch) return;
    const onStart = (e) => {
      if (e.target.closest('button, a, .panel-card, .journal-menu, .dialogue-box')) return;
      for (const t of e.changedTouches) {
        if (t.clientX < window.innerWidth / 2 && active.current.move === null) {
          active.current.move = { id: t.identifier, ox: t.clientX, oy: t.clientY };
        } else if (active.current.look === null) {
          active.current.look = { id: t.identifier, x: t.clientX, y: t.clientY };
        }
      }
    };
    const onMove = (e) => {
      for (const t of e.changedTouches) {
        const m = active.current.move;
        const l = active.current.look;
        if (m && t.identifier === m.id) {
          const dx = t.clientX - m.ox;
          const dy = t.clientY - m.oy;
          const max = 50;
          const cx = Math.max(-max, Math.min(max, dx));
          const cy = Math.max(-max, Math.min(max, dy));
          setTouchMove(-cy / max, cx / max);
          if (knobRef.current) knobRef.current.style.transform = `translate(${cx}px, ${cy}px)`;
        } else if (l && t.identifier === l.id) {
          addTouchLook(t.clientX - l.x, t.clientY - l.y);
          l.x = t.clientX;
          l.y = t.clientY;
        }
      }
    };
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (active.current.move && t.identifier === active.current.move.id) {
          active.current.move = null;
          setTouchMove(0, 0);
          if (knobRef.current) knobRef.current.style.transform = 'translate(0,0)';
        }
        if (active.current.look && t.identifier === active.current.look.id) {
          active.current.look = null;
        }
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [isTouch]);

  if (!isTouch) return null;
  return (
    <div className="joystick" ref={baseRef}>
      <div className="joystick-knob" ref={knobRef} />
    </div>
  );
}
