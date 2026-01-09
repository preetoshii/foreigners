import { ShotThumbnail } from './ShotThumbnail.jsx';

/**
 * Grid view showing all available shots as thumbnails
 */
export function ShotGrid({ shots, onSelectShot }) {
  return (
    <div className="shot-grid-container">
      <div className="shot-grid">
        {shots.map(shot => (
          <ShotThumbnail
            key={shot.id}
            shot={shot}
            onClick={() => onSelectShot(shot)}
          />
        ))}
        
        {/* Placeholder for "New Shot" - not in MVP but shows intent */}
        <div className="shot-thumbnail shot-thumbnail-placeholder">
          <div className="shot-thumbnail-preview">
            <span className="plus-icon">+</span>
          </div>
          <div className="shot-thumbnail-label">New Shot</div>
        </div>
      </div>
    </div>
  );
}




