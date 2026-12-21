import { useState } from 'react'
import './App.css'
import WarehouseCanvas from './WarehouseCanvas'
import useBackendStatus from './usebackendstatus'


function App() {
  const [activeView, setActiveView] = useState('demo')
  const [isPaused, setIsPaused] = useState(false)
  const [latestAction, setLatestAction] = useState('IDLE')
  const backend = useBackendStatus()

const backendCard = {
  connected: {
    title: 'Connected',
    text: `Responding in ${backend.latency} ms`,
  },
  disconnected: {
    title: 'Disconnected',
    text: 'Awaiting backend connection',
  },
  checking: {
    title: 'Checking...',
    text: 'Contacting backend',
  },
}[backend.status]
  

  const handleAction = (action) => {
    setLatestAction(action)

    
  }

  return (
    <div className="app">
      <header className="header">
        <h1>WorldForge</h1>
        <p>Action-Conditioned Generative World Model Simulator</p>
      </header>

      <nav className="view-navigation">
        <button
          className={activeView === 'demo' ? 'active' : ''}
          onClick={() => setActiveView('demo')}
        >
          Demo Screen
        </button>

        <button
          className={activeView === 'backend' ? 'active' : ''}
          onClick={() => setActiveView('backend')}
        >
          Backend Live
        </button>
      </nav>

      {activeView === 'demo' ? (
        <main className="main-content">
          <section className="welcome-section">
            <h2>Interactive World Playground</h2>
            <p>
              Explore a virtual warehouse environment powered by generative world
              models and embodied AI.
            </p>
          </section>

          <section className="environment-section">
            <h2>Simulation Environment</h2>
            <WarehouseCanvas isPaused={isPaused} onAction={handleAction} />
          </section>

          <div className="simulation-controls">
            <button onClick={() => setIsPaused(!isPaused)}>
              {isPaused ? 'Resume Simulation' : 'Pause Simulation'}
            </button>
          </div>

          <section className="status-section">
            <h2>System Overview</h2>

            <div className="status-grid">
              <div className="status-card">
                <span>FRONTEND</span>
                <h3>Operational</h3>
                <p>React interface ready</p>
              </div>

              <div className="status-card">
  <span>BACKEND</span>
  <h3>
    <span className={`status-dot bl-${backend.status}`}></span>
    {backendCard.title}
  </h3>
  <p>{backendCard.text}</p>
</div>

              <div className="status-card">
                <span>WEBRTC</span>
                <h3>Inactive</h3>
                <p>Streaming not initiated</p>
              </div>

              <div className="status-card">
                <span>SIMULATION</span>
                <h3>
                  <span className={`status-dot ${isPaused ? 'paused' : ''}`}></span>
                  {isPaused ? 'Paused' : 'Running Locally'}
                </h3>
                <p>
                  {isPaused
                    ? 'Simulation temporarily paused'
                    : 'Warehouse environment active'}
                </p>
              </div>

              <div className="status-card">
                <span>LAST USER ACTION</span>
                <h3>{latestAction}</h3>
                <p>Latest action detected by frontend</p>
              </div>
            </div>
          </section>
        </main>
      ) : (
        <main className="main-content"></main>
      )}
    </div>
  )
}

export default App
