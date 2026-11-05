import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { useGame } from './store.js';
import './styles.css';

class GameBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Game({ onReady }) {
  React.useEffect(onReady, [onReady]);
  return <App />;
}

export function mountGame(onReady, onError) {
  const root = createRoot(document.getElementById('root'));
  useGame.getState().start();
  root.render(<GameBoundary onError={onError}><Game onReady={onReady} /></GameBoundary>);
  return () => root.unmount();
}
