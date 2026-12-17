import { useState } from 'react'
import './App.css'
import WarehouseCanvas from './WarehouseCanvas'

function App() {
  const [isPaused, setIsPaused] = useState(false)
  return (
    <div className="app">
      <header className="header">
        <h1>WorldForge</h1>
        <p>Action-Conditioned Generative World Model Simulator</p>
      </header>

      <main className="main-content">
        <section className="welcome-section">
          <h2>Interactive World Playground</h2>
          <p>
            Explore a virtual warehouse environment powered by
            generative world models and embodied AI.
          </p>
        </section>

        <section className="environment-section">
          <h2>Simulation Environment</h2>
          <WarehouseCanvas isPaused={isPaused} />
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
      <h3>Disconnected</h3>
      <p>Awaiting backend integration</p>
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
<p>{isPaused ? 'Simulation temporarily paused' : 'Warehouse environment active'}</p>
    </div>
  </div>
</section>
      </main>
    </div>
  )
}

export default App
