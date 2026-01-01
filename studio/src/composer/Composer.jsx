import { useState, useEffect } from 'react';
import { ShotGrid } from './ShotGrid.jsx';
import { ShotEditor } from './ShotEditor.jsx';

// Import shots statically (they're at project root)
import * as shotModule from '../../../shots/index.js';

/**
 * Shot Composer - Visual editor for shot configurations
 * 
 * Two views:
 * 1. Grid view (default) - thumbnails of all shots
 * 2. Editor view - full editing interface for a single shot
 */
export function Composer() {
  const [view, setView] = useState('grid'); // 'grid' | 'editor'
  const [shots, setShots] = useState([]);
  const [editingShot, setEditingShot] = useState(null);
  const [editedSlots, setEditedSlots] = useState(null);

  // Load shot configs on mount
  useEffect(() => {
    loadShots();
  }, []);

  function loadShots() {
    const loadedShots = [];
    
    for (const [key, config] of Object.entries(shotModule)) {
      if (key !== 'default' && typeof config === 'object' && config.name) {
        loadedShots.push({ id: key, ...config });
      }
    }
    
    setShots(loadedShots);
  }

  function handleSelectShot(shot) {
    setEditingShot(shot);
    // Deep clone the slots for editing
    setEditedSlots(JSON.parse(JSON.stringify(shot.slots)));
    setView('editor');
  }

  function handleBackToGrid() {
    setView('grid');
    setEditingShot(null);
    setEditedSlots(null);
  }

  function handleSlotsChange(newSlots) {
    setEditedSlots(newSlots);
  }

  return (
    <div className="composer">
      {view === 'grid' ? (
        <ShotGrid 
          shots={shots} 
          onSelectShot={handleSelectShot} 
        />
      ) : (
        <ShotEditor
          shot={editingShot}
          slots={editedSlots}
          onSlotsChange={handleSlotsChange}
          onBack={handleBackToGrid}
        />
      )}
    </div>
  );
}
