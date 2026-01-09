import './LoadingOverlay.css';

export function LoadingOverlay({ asset, progress, count }) {
  return (
    <div className="loading-overlay">
      <div className="loading-text">Loading assets...</div>
      <div className="loading-asset">{asset || '—'}</div>
      <div className="loading-progress-container">
        <div className="loading-progress-bar">
          <div className="loading-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="loading-count">{count || '0 / 0'}</div>
      </div>
    </div>
  );
}




