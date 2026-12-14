
import { useEffect, useRef, useState } from 'react'

function WarehouseCanvas() {
  const canvasRef = useRef(null)

  const [agent, setAgent] = useState({
    x: 400,
    y: 300,
  })

  // Draw the warehouse and AI agent
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    const width = canvas.width
    const height = canvas.height

    // Background
    ctx.fillStyle = '#202b3a'
    ctx.fillRect(0, 0, width, height)

    // Warehouse floor grid
    ctx.strokeStyle = '#354458'
    ctx.lineWidth = 1

    for (let x = 0; x <= width; x += 40) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }

    for (let y = 0; y <= height; y += 40) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    // Warehouse shelves
    const shelves = [
      { x: 80, y: 70 },
      { x: 300, y: 70 },
      { x: 520, y: 70 },
    ]

    shelves.forEach((shelf) => {
      ctx.fillStyle = '#64748b'
      ctx.fillRect(shelf.x, shelf.y, 150, 25)

      ctx.fillStyle = '#94a3b8'
      ctx.fillRect(shelf.x, shelf.y + 25, 150, 8)
    })

    // Storage boxes
    const boxes = [
      { x: 105, y: 110 },
      { x: 155, y: 110 },
      { x: 325, y: 110 },
      { x: 545, y: 110 },
      { x: 595, y: 110 },
    ]

    boxes.forEach((box) => {
      ctx.fillStyle = '#d69e45'
      ctx.fillRect(box.x, box.y, 35, 35)

      ctx.strokeStyle = '#f5c875'
      ctx.strokeRect(box.x, box.y, 35, 35)
    })

    // AI Agent shadow
    ctx.beginPath()
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
    ctx.ellipse(agent.x, agent.y + 5, 20, 8, 0, 0, Math.PI * 2)
    ctx.fill()

    // AI Agent body
    ctx.beginPath()
    ctx.fillStyle = '#38bdf8'
    ctx.arc(agent.x, agent.y, 16, 0, Math.PI * 2)
    ctx.fill()

    // Agent outline
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.stroke()

    // Direction indicator
    ctx.beginPath()
    ctx.fillStyle = '#ffffff'
    ctx.arc(agent.x, agent.y - 5, 4, 0, Math.PI * 2)
    ctx.fill()

    // Warehouse title
    ctx.fillStyle = '#ffffff'
    ctx.font = '18px Arial'
    ctx.fillText('WAREHOUSE SIMULATION', 25, 35)

    // Keyboard instructions
    ctx.fillStyle = '#cbd5e1'
    ctx.font = '13px Arial'
    ctx.fillText('Use W A S D or Arrow Keys to move the agent', 25, 380)

  }, [agent])

  // Handle keyboard movement
  useEffect(() => {
    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase()

      const movements = {
        arrowup: { x: 0, y: -10 },
        w: { x: 0, y: -10 },
        arrowdown: { x: 0, y: 10 },
        s: { x: 0, y: 10 },
        arrowleft: { x: -10, y: 0 },
        a: { x: -10, y: 0 },
        arrowright: { x: 10, y: 0 },
        d: { x: 10, y: 0 },
      }

      const movement = movements[key]

      if (!movement) return

      event.preventDefault()

      setAgent((previous) => ({
        x: Math.max(16, Math.min(784, previous.x + movement.x)),
        y: Math.max(16, Math.min(384, previous.y + movement.y)),
      }))
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={400}
      className="warehouse-canvas"
    />
  )
}

export default WarehouseCanvas
