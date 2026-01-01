import { useState } from 'react';
import { EditorCanvas } from './EditorCanvas.jsx';
import { PropertyPanel } from './PropertyPanel.jsx';
import { ConfigOutput } from './ConfigOutput.jsx';

/**
 * Full shot editor with canvas, property panel, and config output
 */
export function ShotEditor({ shot, slots, onSlotsChange, onBack }) {
  // For previewing mirroring
  const [previewMirrored, setPreviewMirrored] = useState(false);
  
  function handleSlotChange(slotName, property, value) {
    const newSlots = JSON.parse(JSON.stringify(slots));
    
    // Handle nested properties like position.x
    if (property === 'x' || property === 'y') {
      if (!newSlots[slotName].position) {
        newSlots[slotName].position = { x: 0.5, y: 0.5 };
      }
      newSlots[slotName].position[property] = value;
    } else {
      newSlots[slotName][property] = value;
    }
    
    onSlotsChange(newSlots);
  }

  function handleRemoveSlot(slotName) {
    const newSlots = JSON.parse(JSON.stringify(slots));
    delete newSlots[slotName];
    onSlotsChange(newSlots);
  }

  function handleAddSlot() {
    const newSlots = JSON.parse(JSON.stringify(slots));
    // Find next available slot number
    let slotNum = 1;
    while (newSlots[`slot${slotNum}`]) {
      slotNum++;
    }
    
    newSlots[`slot${slotNum}`] = {
      role: 'speaker',
      angle: 'front-34',
      position: { x: 0.5, y: 0.8 },
      scale: 1.0,
      blur: 0,
      flipX: false,
      layer: Object.keys(newSlots).length,
    };
    onSlotsChange(newSlots);
  }

  return (
    <div className="shot-editor">
      <div className="shot-editor-body">
        <div className="shot-editor-canvas-area">
          <div className="shot-editor-canvas-header">
            <button className="back-btn" onClick={onBack}>← Back</button>
            <span className="shot-editor-title">{shot.name}</span>
          </div>
          
          <EditorCanvas 
            slots={slots} 
            mirrored={previewMirrored}
          />
        </div>
        
        <div className="shot-editor-sidebar">
          {shot.mirrorWhenSpeakerOnRight && (
            <label className="mirror-toggle-panel">
              <input
                type="checkbox"
                checked={previewMirrored}
                onChange={(e) => setPreviewMirrored(e.target.checked)}
              />
              Preview mirrored (speaker on right)
            </label>
          )}
          
          <PropertyPanel
            slots={slots}
            onSlotChange={handleSlotChange}
            onRemoveSlot={handleRemoveSlot}
            onAddSlot={handleAddSlot}
          />
        </div>
      </div>

      <div className="shot-editor-output">
        <ConfigOutput shot={shot} slots={slots} />
      </div>
    </div>
  );
}
