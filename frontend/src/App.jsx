
import { useState } from 'react'
import './App.css'
import WarehouseCanvas from './WarehouseCanvas'
import useBackendStatus from './usebackendstatus'
import useWebRTC from './useWebRTC'

function App() {
  const [activeView, setActiveView] = useState('demo')
  const [isPaused, setIsPaused] = useState(false)
  const [latestAction, setLatestAction] = useState('IDLE')

  const backend = useBackendStatus()
  const webrtc = useWebRTC()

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

      {/* Keep the simulator mounted for WebRTC canvas capture. */}
      <main
        className="main-content"
        style={{ display: activeView === 'demo' ? 'block' : 'none' }}
      >
        <div className="main-content">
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
        </div>
      </main>

      <main
        className="main-content backend-live"
        style={{ display: activeView === 'backend' ? 'block' : 'none' }}
      >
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
          <section className={`backend-panel ${webrtc.status}`}>
            <div className="backend-panel-indicator">
              <span className="status-dot"></span>
              <span>WEBRTC CONNECTION</span>
            </div>

            <h2>
              {webrtc.status === 'inactive' && 'WebRTC Inactive'}
              {webrtc.status === 'preparing' && 'Preparing WebRTC'}
              {webrtc.status === 'prepared' && 'WebRTC Offer Prepared'}
              {webrtc.status === 'connecting' && 'WebRTC Connecting'}
              {webrtc.status === 'connected' && 'WebRTC Connected'}
              {webrtc.status === 'disconnected' && 'WebRTC Disconnected'}
              {webrtc.status === 'error' && 'WebRTC Error'}
            </h2>

            <p>
              {webrtc.status === 'inactive' &&
                'The peer connection has not been prepared yet.'}
              {webrtc.status === 'preparing' &&
                'Creating the peer connection and action DataChannel.'}
              {webrtc.status === 'prepared' &&
                'Local offer created. Waiting for backend integration.'}
              {webrtc.status === 'connecting' &&
                'Waiting for the remote peer to establish a connection.'}
              {webrtc.status === 'connected' &&
                'Peer connection established.'}
              {webrtc.status === 'disconnected' &&
                'The peer connection is no longer active.'}
              {webrtc.status === 'error' &&
                'Unable to prepare the WebRTC connection.'}
            </p>

            <p>
              Action DataChannel: {webrtc.channelStatus.toUpperCase()}
            </p>

            {webrtc.offer && (
              <p>Local SDP offer generated successfully.</p>
            )}

            {webrtc.error && (
              <p className="backend-error">
                Details: {webrtc.error}
              </p>
            )}

            <button
              onClick={webrtc.prepareConnection}
              disabled={
                webrtc.status === 'preparing' ||
                webrtc.status === 'connecting' ||
                webrtc.status === 'connected'
              }
            >
              Prepare WebRTC
            </button>

            <button
              onClick={webrtc.closeConnection}
              disabled={webrtc.status === 'inactive'}
            >
              Close WebRTC
            </button>
          </section>
        </main>
    </div>
  )
}

export default App
