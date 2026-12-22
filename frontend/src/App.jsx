
import { useState } from 'react'
import './App.css'
import WarehouseCanvas from './WarehouseCanvas'
import useBackendStatus from './usebackendstatus'

function App() {
  const [activeView, setActiveView] = useState('demo')
  const [isPaused, setIsPaused] = useState(false)
  const [latestAction, setLatestAction] = useState('IDLE')

  const backend = useBackendStatus()

  const handleAction = (action) => {
    setLatestAction(action)
  }

  const backendCard = {
    connected: {
      title: 'Backend Connected',
      text: `Backend is responding in ${backend.latency} ms.`,
    },
    disconnected: {
      title: 'Backend Not Connected',
      text: 'The backend server is currently unavailable. Waiting for connection.',
    },
    checking: {
      title: 'Checking Backend Connection',
      text: 'Attempting to reach the backend health endpoint...',
    },
  }[backend.status]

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
              Explore a virtual warehouse environment powered by generative
              world models and embodied AI.
            </p>
          </section>

          <section className="environment-section">
            <h2>Simulation Environment</h2>
            <WarehouseCanvas
              isPaused={isPaused}
              onAction={handleAction}
            />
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
                <span>WEBRTC</span>
                <h3>Inactive</h3>
                <p>Streaming not initiated</p>
              </div>

              <div className="status-card">
                <span>SIMULATION</span>
                <h3>
                  <span
                    className={`status-dot ${isPaused ? 'paused' : ''}`}
                  ></span>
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
        <main className="main-content backend-live">
          <section className="welcome-section">
            <h2>Backend Live Monitor</h2>
            <p>
              Real-time connection monitoring for the WorldForge backend.
            </p>
          </section>

          <section className={`backend-panel ${backend.status}`}>
            <div className="backend-panel-indicator">
              <span className={`status-dot bl-${backend.status}`}></span>
              <span>BACKEND CONNECTION STATUS</span>
            </div>

            <h2>{backendCard.title}</h2>
            <p>{backendCard.text}</p>

            {backend.status === 'connected' && (
              <p>Response latency: {backend.latency} ms</p>
            )}

            {backend.error && (
              <p className="backend-error">
                Details: {backend.error}
              </p>
            )}

            <button onClick={backend.retry}>
              Check Connection Again
            </button>

            {backend.lastChecked && (
              <p className="backend-last-checked">
                Last checked: {backend.lastChecked.toLocaleTimeString()}
              </p>
            )}
          </section>
        </main>
      )}
    </div>
  )
}

export default App
