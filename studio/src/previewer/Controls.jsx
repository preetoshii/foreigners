import './Controls.css';

const PLAY_ICON = <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>;
const PAUSE_ICON = <svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>;
const PREV_ICON = <svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>;
const NEXT_ICON = <svg viewBox="0 0 24 24"><path d="M16 18h2V6h-2zm-10 0 8.5-6L6 6z"/></svg>;

export function Controls({
  isPlaying,
  onPlayPause,
  onPrev,
  onNext,
  disabled,
  progressPercent,
  onProgressClick,
  timeDisplay,
  eventDisplay,
  events,
  totalDuration,
  currentEventIndex,
  onEventDotClick,
}) {
  return (
    <div className="controls">
      <div className="transport">
        <button onClick={onPrev} disabled={disabled} title="Previous">
          {PREV_ICON}
        </button>
        <button className="play-btn" onClick={onPlayPause} disabled={disabled} title={isPlaying ? 'Pause' : 'Play'}>
          {isPlaying ? PAUSE_ICON : PLAY_ICON}
        </button>
        <button onClick={onNext} disabled={disabled} title="Next">
          {NEXT_ICON}
        </button>
      </div>

      <span className="time-display">{timeDisplay}</span>
      <span className="event-display">{eventDisplay}</span>

      <div className="progress-container">
        <div className="progress-track" onClick={onProgressClick}>
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
          <div className="progress-dots">
            {events.map((event, index) => {
              if (event.type !== 'text' && event.type !== 'pause') return null;
              const position = (event.startTime / totalDuration) * 100;
              return (
                <div
                  key={index}
                  className={`progress-dot ${event.type === 'text' ? 'text-event' : ''} ${index === currentEventIndex ? 'active' : ''}`}
                  style={{ left: `${position}%` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEventDotClick(index);
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}




