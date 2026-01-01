/**
 * Property panel with sliders for editing slot properties
 */
export function PropertyPanel({ slots, onSlotChange, onRemoveSlot, onAddSlot }) {
  if (!slots) return null;

  const slotNames = Object.keys(slots);

  return (
    <div className="property-panel">
      {slotNames.map((slotName, index) => (
        <SlotProperties
          key={slotName}
          slotNumber={index + 1}
          slotName={slotName}
          config={slots[slotName]}
          onChange={(prop, val) => onSlotChange(slotName, prop, val)}
          onRemove={() => onRemoveSlot(slotName)}
          canRemove={slotNames.length > 1}
        />
      ))}
      
      <button className="add-slot-btn" onClick={onAddSlot}>
        + Add Slot
      </button>
    </div>
  );
}

function SlotProperties({ slotNumber, slotName, config, onChange, onRemove, canRemove }) {
  const posX = config.position?.x ?? 0.5;
  const posY = config.position?.y ?? 0.5;

  return (
    <div className="slot-card">
      <div className="slot-header">
        <h3 className="slot-title">Slot {slotNumber}</h3>
        {canRemove && (
          <button className="remove-slot-btn" onClick={onRemove} title="Remove slot">
            ×
          </button>
        )}
      </div>

      <div className="property-row">
        <label>Role</label>
        <select
          value={config.role || 'speaker'}
          onChange={(e) => onChange('role', e.target.value)}
        >
          <option value="speaker">speaker</option>
          <option value="listener">listener</option>
          <option value="first">first</option>
          <option value="second">second</option>
        </select>
      </div>
      
      <div className="property-row">
        <label>X Position</label>
        <input
          type="range"
          min="-0.5"
          max="1.5"
          step="0.01"
          value={posX}
          onChange={(e) => onChange('x', parseFloat(e.target.value))}
        />
        <span className="property-value">{posX.toFixed(2)}</span>
      </div>

      <div className="property-row">
        <label>Y Position</label>
        <input
          type="range"
          min="0"
          max="3"
          step="0.01"
          value={posY}
          onChange={(e) => onChange('y', parseFloat(e.target.value))}
        />
        <span className="property-value">{posY.toFixed(2)}</span>
      </div>

      <div className="property-row">
        <label>Scale</label>
        <input
          type="range"
          min="0.2"
          max="4"
          step="0.05"
          value={config.scale || 1}
          onChange={(e) => onChange('scale', parseFloat(e.target.value))}
        />
        <span className="property-value">{(config.scale || 1).toFixed(2)}</span>
      </div>

      <div className="property-row">
        <label>Blur</label>
        <input
          type="range"
          min="0"
          max="40"
          step="1"
          value={config.blur || 0}
          onChange={(e) => onChange('blur', parseFloat(e.target.value))}
        />
        <span className="property-value">{config.blur || 0}px</span>
      </div>

      <div className="property-row">
        <label>Layer</label>
        <select
          value={config.layer || 0}
          onChange={(e) => onChange('layer', parseInt(e.target.value))}
        >
          <option value={0}>0 (Back)</option>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
          <option value={4}>4 (Front)</option>
        </select>
      </div>

      <div className="property-row">
        <label>Angle</label>
        <select
          value={config.angle || 'front-34'}
          onChange={(e) => onChange('angle', e.target.value)}
        >
          <option value="front-34">front-34</option>
          <option value="back-34">back-34</option>
        </select>
      </div>

      <div className="property-row checkbox-row">
        <label>
          <input
            type="checkbox"
            checked={config.flipX || false}
            onChange={(e) => onChange('flipX', e.target.checked)}
          />
          Flip Horizontal
        </label>
      </div>
    </div>
  );
}
