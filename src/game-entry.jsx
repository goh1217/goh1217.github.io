import React from 'react';
import { createRoot } from 'react-dom/client';
import { useGame } from './store.js';
import './styles.css';

class GameBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Game({ onReady, App }) {
  React.useEffect(onReady, [onReady]);
  return <App />;
}

// Opens the Archive (src/hub). ?realm=<id> goes straight to one realm; ?classic=1 opens the earlier village and manor.
export function mountGame(onReady, onError) {
  const element = document.getElementById('root');
  const query = new URLSearchParams(window.location.search);
  let unmount = () => {};
  (async () => {
    if (query.get('classic') !== '1') {
      const { mountRealms } = await import('./hub/mount.jsx');
      ({ unmount } = mountRealms(element, { id: query.get('realm') || 'hub' }));
      onReady();
      return;
    }
    const { default: App } = await import('./App.jsx');
    const root = createRoot(element);
    useGame.getState().start();
    root.render(<GameBoundary onError={onError}><Game onReady={onReady} App={App} /></GameBoundary>);
    unmount = () => root.unmount();
  })().catch((e) => { console.error(e); onError(); });
  return () => unmount();
}
