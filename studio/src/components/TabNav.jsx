/**
 * Tab navigation for switching between Studio tools
 */
export function TabNav({ activeTab, onTabChange }) {
  const tabs = [
    { id: 'previewer', label: 'Previewer' },
    { id: 'composer', label: 'Shot Composer' },
  ];

  return (
    <nav className="tab-nav">
      <span className="app-title">FOREIGNERS STUDIO</span>
      <div className="tab-buttons">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

