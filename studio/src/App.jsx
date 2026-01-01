import { useState } from 'react';
import { TabNav } from './components/TabNav.jsx';
import { Previewer } from './previewer/Previewer.jsx';
import { Composer } from './composer/Composer.jsx';

function App() {
  const [activeTab, setActiveTab] = useState('previewer');

  return (
    <div className="app">
      <TabNav activeTab={activeTab} onTabChange={setActiveTab} />
      
      <div className="tab-content">
        {activeTab === 'previewer' && <Previewer />}
        {activeTab === 'composer' && <Composer />}
      </div>
    </div>
  );
}

export default App;
