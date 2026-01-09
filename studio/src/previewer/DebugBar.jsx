import './DebugBar.css';

export function DebugBar({ location, character, state }) {
  return (
    <div className="debug-bar">
      <span><span className="label">LOC:</span> <span className="value">{location || '—'}</span></span>
      <span><span className="label">CHAR:</span> <span className="value">{character || '—'}</span></span>
      <span><span className="label">STATE:</span> <span className="value">{state || '—'}</span></span>
    </div>
  );
}




