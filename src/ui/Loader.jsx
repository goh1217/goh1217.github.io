import React from 'react';
import { useProgress } from '@react-three/drei';

export default function Loader() {
  const { active, progress } = useProgress();
  if (!active && progress >= 100) return null;
  if (progress === 0 && !active) return null;
  return (
    <div className="loader">
      <div className="loader-bar">
        <div className="loader-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="loader-text">Loading world… {Math.round(progress)}%</div>
    </div>
  );
}
