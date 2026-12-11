# WorldForge — Interactive Frontend Playground

The frontend application for **WorldForge**, an Action-Conditioned Generative World Model Simulator exploring the intersection of Generative AI, interactive environments and Embodied AI.

## Project Overview

WorldForge aims to create an interactive virtual environment in which user actions influence the behaviour and state of a simulated world.

This frontend serves as the user-facing playground, providing the foundation for browser-based interaction with a virtual warehouse environment and future communication with an AI-powered Python backend.

## Current Implementation

The initial frontend setup includes:

- **React Application:** Component-based structure for the WorldForge interface.
- **Interactive Playground Layout:** A dedicated interface for the simulation environment.
- **Environment Placeholder:** An initial display area reserved for the virtual warehouse.
- **System Status Section:** Basic frontend, backend and WebRTC connection indicators.
- **Responsive Foundation:** Initial CSS styling and application layout.

## Technology Stack

| Technology | Purpose                              |
| ---------- | ------------------------------------ |
| React.js   | Frontend component development       |
| JavaScript | Application logic                    |
| Vite       | Development server and build tooling |
| HTML5      | Application structure                |
| CSS3       | Interface styling                    |
| npm        | Dependency management                |

## Project Structure

```text
frontend/
├── public/
├── src/
│   ├── assets/
│   ├── App.jsx
│   ├── App.css
│   ├── index.css
│   └── main.jsx
├── index.html
├── package.json
├── package-lock.json
├── eslint.config.js
└── vite.config.js
```

## Getting Started

### Prerequisites

- Node.js
- npm

### 1. Install dependencies

```bash
npm install
```

### 2. Start the development server

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the application.

### 3. Build the application

```bash
npm run build
```

### 4. Run code quality checks

```bash
npm run lint
```

## Development Roadmap

The frontend will be developed incrementally through the following stages:

1. Establish the React application and playground interface.
2. Develop the warehouse environment using Canvas.
3. Implement keyboard-based user interaction.
4. Map keyboard inputs to predefined environment actions.
5. Establish communication with the Python backend.
6. Explore real-time video streaming through WebRTC.
7. Test and refine the interactive simulation experience.

## Project Objective

To establish a browser-based interactive environment that can serve as the foundation for experimenting with action-conditioned generative world models and embodied AI systems.

---

**Project:** WorldForge
**Component:** Interactive WebRTC Playground
**Development:** Ongoing
