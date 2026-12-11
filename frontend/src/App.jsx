import './App.css'

function App() {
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
          <div className="environment-placeholder">
            <p>Warehouse environment will appear here.</p>
          </div>
        </section>

        <section className="status-section">
          <h2>System Status</h2>
          <p>Frontend: Initialised</p>
          <p>Backend: Not Connected</p>
          <p>WebRTC: Not Connected</p>
        </section>
      </main>
    </div>
  )
}

export default App