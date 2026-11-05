import React from 'react';
import { useGame } from '../store.js';

// A quick black flash that re-triggers whenever we change scenes (fadeKey bumps).
export default function Fade() {
  const fadeKey = useGame((s) => s.fadeKey);
  if (!fadeKey) return null;
  return <div key={fadeKey} className="fade-flash" />;
}
