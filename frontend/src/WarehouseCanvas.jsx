import { useEffect, useRef, useState } from 'react'

const MAP = [
  '1111111111111111',
  '1000000000000001',
  '1000110001100001',
  '1000110001100001',
  '1000000000000001',
  '1001100000011001',
  '1001100000011001',
  '1000000000000001',
  '1011001100110001',
  '1011001100110001',
  '1000000000000001',
  '1111111111111111',
]

// Internal low-res render buffer, scaled up for a crisp "game" look
const BW = 320
const BH = 192
const PLANE = 0.66 // camera plane length (~66 degree FOV)
const MOVE_SPEED = 0.05
const SPRINT_MULT = 1.6
const ROTATION_SPEED = 0.04
const PLAYER_RADIUS = 0.18

// Palette (maroon warehouse)
const FOG = [20, 5, 12]
const TMP = [0, 0, 0]

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

// Fixed simulation rate. All movement happens per tick, so speed and replays
// are identical on 60 Hz, 120 Hz and 144 Hz displays.
const TICK_MS = 1000 / 60
const MAX_FRAME_MS = 250

const ACTION_NAMES = {
  MOVE_FORWARD_LEFT: 'FORWARD-LEFT',
  MOVE_FORWARD_RIGHT: 'FORWARD-RIGHT',
  MOVE_BACKWARD_LEFT: 'BACKWARD-LEFT',
  MOVE_BACKWARD_RIGHT: 'BACKWARD-RIGHT',
  MOVE_FORWARD: 'FORWARD',
  MOVE_BACKWARD: 'BACKWARD',
  STRAFE_LEFT: 'STRAFE-LEFT',
  STRAFE_RIGHT: 'STRAFE-RIGHT',
}

const prettyAction = (label) =>
  label
    .split('+')
    .map((part) => ACTION_NAMES[part] || part)
    .join(' + ')

// Held keys -> normalised input {turn, forward, strafe, sprint}
const inputFromKeys = (keys) => {
  const turn =
    (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0)
  const forward =
    keys.w || keys.arrowup ? 1 : keys.s || keys.arrowdown ? -1 : 0
  const strafe = keys.q ? -1 : keys.e ? 1 : 0
  const sprint = Boolean(keys.shift && (forward !== 0 || strafe !== 0))

  return { turn, forward, strafe, sprint }
}

// Normalised input -> keys (used by replay)
const keysFromInput = ({ turn, forward, strafe, sprint }) => ({
  a: turn < 0,
  d: turn > 0,
  w: forward > 0,
  s: forward < 0,
  q: strafe < 0,
  e: strafe > 0,
  shift: sprint,
})

const describeInput = ({ turn, forward, strafe }) => {
  let move = null

  if (forward > 0 && strafe < 0) move = 'MOVE_FORWARD_LEFT'
  else if (forward > 0 && strafe > 0) move = 'MOVE_FORWARD_RIGHT'
  else if (forward < 0 && strafe < 0) move = 'MOVE_BACKWARD_LEFT'
  else if (forward < 0 && strafe > 0) move = 'MOVE_BACKWARD_RIGHT'
  else if (forward > 0) move = 'MOVE_FORWARD'
  else if (forward < 0) move = 'MOVE_BACKWARD'
  else if (strafe < 0) move = 'STRAFE_LEFT'
  else if (strafe > 0) move = 'STRAFE_RIGHT'

  const turning = turn < 0 ? 'TURN_LEFT' : turn > 0 ? 'TURN_RIGHT' : null

  if (move && turning) return `${move}+${turning}`
  return move || turning || 'IDLE'
}

// Wall textures: write rgb into TMP for texture coords u, v in 0..1
const shadeWall = (u, v, border) => {
  let r, g, b

  if (border) {
    // Corrugated maroon steel panels with seams and hazard skirting
    const rib = 0.82 + 0.18 * Math.sin(u * Math.PI * 2 * 10)
    r = 118 * rib
    g = 26 * rib
    b = 48 * rib

    // Horizontal seam
    if (Math.abs(v - 0.5) < 0.012) {
      r *= 0.45
      g *= 0.45
      b *= 0.45
    }
    // Panel vertical seam
    if (u < 0.02 || u > 0.98) {
      r *= 0.55
      g *= 0.55
      b *= 0.55
    }
    // Top trim
    if (v < 0.07) {
      r = 60
      g = 14
      b = 28
    }
    // Hazard stripe skirting
    if (v > 0.9) {
      const stripe = Math.floor((u + v) * 14) % 2 === 0
      if (stripe) {
        r = 224
        g = 168
        b = 44
      } else {
        r = 34
        g = 12
        b = 20
      }
    }
    // Soft vertical gloss on the metal
    const gloss = Math.max(0, 1 - Math.abs(u - 0.3) * 6) * 28
    r += gloss
    g += gloss * 0.5
    b += gloss * 0.6
  } else {
    // Industrial pallet rack background
    r = 105
    g = 30
    b = 48

    // Vertical steel supports
    if (u < 0.09 || u > 0.91) {
      r = 65
      g = 20
      b = 34
    }

    // Orange horizontal shelf beams
    if (v > 0.24 && v < 0.31) {
      r = 185
      g = 105
      b = 42
    }

    if (v > 0.64 && v < 0.71) {
      r = 185
      g = 105
      b = 42
    }

    // Dark beam edges
    if (
      (v > 0.20 && v < 0.24) ||
      (v > 0.31 && v < 0.34) ||
      (v > 0.60 && v < 0.64) ||
      (v > 0.71 && v < 0.74)
    ) {
      r = 35
      g = 12
      b = 22
    }
  }

  TMP[0] = r
  TMP[1] = g
  TMP[2] = b
}

function WarehouseCanvas({ isPaused, onAction }) {
  const canvasRef = useRef(null)
  const onActionRef = useRef(onAction)
  onActionRef.current = onAction

  const playerRef = useRef({ x: 2.5, y: 1.5, angle: 0, bob: 0 })
  const keysRef = useRef({})
  const actionRef = useRef('IDLE')
  const isPausedRef = useRef(isPaused)

  const [currentAction, setCurrentAction] = useState('IDLE')
  const [direction, setDirection] = useState('EAST')
  const [isRecording, setIsRecording] = useState(false)
  const [recordedActions, setRecordedActions] = useState([])
  const [isReplaying, setIsReplaying] = useState(false)
  const [cameraMode, setCameraMode] = useState('first-person')
  const cameraModeRef = useRef(cameraMode)

useEffect(() => {
  cameraModeRef.current = cameraMode
}, [cameraMode])

  // Replay state (measured in simulation ticks, not milliseconds)
  const replayRef = useRef(false)
  const replayIndexRef = useRef(0)
  const replayTicksRef = useRef(0)
  const replaySegmentsRef = useRef([])

  // Recording state
  const recordingRef = useRef(false)
  const recordingSegmentsRef = useRef([])
  const segmentInputRef = useRef(null)
  const segmentSigRef = useRef(null)
  const segmentTicksRef = useRef(0)
  const startPoseRef = useRef({ x: 2.5, y: 1.5, angle: 0, bob: 0 })

  const flushSegment = () => {
    const ticks = segmentTicksRef.current
    const input = segmentInputRef.current

    if (input && ticks > 0) {
      recordingSegmentsRef.current.push({ input, ticks })
    }
    segmentTicksRef.current = 0
  }

  useEffect(() => {
    isPausedRef.current = isPaused

    if (isPaused) {
      keysRef.current = {}
      actionRef.current = 'IDLE'
      setCurrentAction('IDLE')
    }
  }, [isPaused])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    // Offscreen low-res buffer
    const buffer = document.createElement('canvas')
    buffer.width = BW
    buffer.height = BH
    const bctx = buffer.getContext('2d')
    const image = bctx.createImageData(BW, BH)
    const pixels = new Uint32Array(image.data.buffer)

    let animationFrame

    const mapHeight = MAP.length
    const mapWidth = MAP[0].length

    const isWall = (x, y) => {
      const mapX = Math.floor(x)
      const mapY = Math.floor(y)

      if (mapX < 0 || mapX >= mapWidth || mapY < 0 || mapY >= mapHeight) {
        return true
      }

      return MAP[mapY][mapX] === '1'
    }

    const blocked = (x, y) =>
      isWall(x - PLAYER_RADIUS, y - PLAYER_RADIUS) ||
      isWall(x + PLAYER_RADIUS, y - PLAYER_RADIUS) ||
      isWall(x - PLAYER_RADIUS, y + PLAYER_RADIUS) ||
      isWall(x + PLAYER_RADIUS, y + PLAYER_RADIUS)

    const getDirection = (angle) => {
      const directions = ['EAST', 'SOUTH', 'WEST', 'NORTH']
      const index =
        Math.round(
          (((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) /
            (Math.PI / 2)
        ) % 4

      return directions[index]
    }

    const handleKeyDown = (event) => {
      if (replayRef.current) return
      const key = event.key.toLowerCase()

      if (
        [
          'w', 'a', 's', 'd', 'q', 'e', 'p', 'shift',
          'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
        ].includes(key)
      ) {
        event.preventDefault()
        keysRef.current[key] = true
      }
    }

    const handleKeyUp = (event) => {
      if (replayRef.current) return
      keysRef.current[event.key.toLowerCase()] = false
    }

    const handleBlur = () => {
      keysRef.current = {}
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)

    
    // Replay is tick based, so it reproduces the recording exactly
    const updateReplay = () => {
      if (!replayRef.current) return

      const segments = replaySegmentsRef.current

      while (
        segments[replayIndexRef.current] &&
        replayTicksRef.current >= segments[replayIndexRef.current].ticks
      ) {
        replayTicksRef.current -= segments[replayIndexRef.current].ticks
        replayIndexRef.current += 1
      }

      const segment = segments[replayIndexRef.current]

      if (!segment) {
        replayRef.current = false
        keysRef.current = {}
        setIsReplaying(false)
        return
      }

      keysRef.current = keysFromInput(segment.input)
      replayTicksRef.current += 1
    }

    const updatePlayer = () => {
      const player = playerRef.current
      const input = inputFromKeys(keysRef.current)
      const { turn, forward, strafe, sprint } = input

      // Record the full input (turn + move + sprint) once per tick
      if (recordingRef.current) {
        const signature = `${turn}|${forward}|${strafe}|${sprint}`

        if (signature !== segmentSigRef.current) {
          flushSegment()
          segmentSigRef.current = signature
          segmentInputRef.current = input
        }
        segmentTicksRef.current += 1
      }

      player.angle += turn * ROTATION_SPEED

      if (forward !== 0 || strafe !== 0) {
        let moveX =
          Math.cos(player.angle) * forward +
          Math.cos(player.angle + Math.PI / 2) * strafe
        let moveY =
          Math.sin(player.angle) * forward +
          Math.sin(player.angle + Math.PI / 2) * strafe

        const len = Math.hypot(moveX, moveY) || 1
        const speed = MOVE_SPEED * (sprint ? SPRINT_MULT : 1)
        moveX = (moveX / len) * speed
        moveY = (moveY / len) * speed

        const nextX = player.x + moveX
        const nextY = player.y + moveY

        if (!blocked(nextX, player.y)) player.x = nextX
        if (!blocked(player.x, nextY)) player.y = nextY

        player.bob += sprint ? 0.32 : 0.2
      } else {
        player.bob *= 0.9
      }

      const label = describeInput(input)

      if (label !== actionRef.current) {
        actionRef.current = label
        setCurrentAction(label)
        onActionRef.current?.(label)
      }

      const newDirection = getDirection(player.angle)
      setDirection((previous) =>
        previous === newDirection ? previous : newDirection
      )
    }

    const pack = (r, g, b) => {
      return (
        (255 << 24) |
        ((Math.max(0, Math.min(255, b | 0))) << 16) |
        ((Math.max(0, Math.min(255, g | 0))) << 8) |
        Math.max(0, Math.min(255, r | 0))
      )
    }

    // Floor + ceiling casting
    const drawFloorAndCeiling = () => {
      const p = playerRef.current
      const dirX = Math.cos(p.angle)
      const dirY = Math.sin(p.angle)
      const rightX = -dirY
      const rightY = dirX

      const leftRayX = dirX - rightX * PLANE
      const leftRayY = dirY - rightY * PLANE
      const half = BH / 2

      for (let y = Math.floor(half) + 1; y < BH; y++) {
        const rowDist = half / (y - half)

        const stepX = (rowDist * 2 * PLANE * rightX) / BW
        const stepY = (rowDist * 2 * PLANE * rightY) / BW

        let wx = p.x + rowDist * leftRayX
        let wy = p.y + rowDist * leftRayY

        const fog = clamp(1 - rowDist / 15, 0, 1)
        const floorLight = clamp(1.12 - rowDist / 24, 0.72, 1.12)
        const ceilIndex = (BH - 1 - y) * BW
        const floorIndex = y * BW

        for (let x = 0; x < BW; x++) {
          const cx = Math.floor(wx)
          const cy = Math.floor(wy)
          const fx = wx - cx
          const fy = wy - cy

          // ---------- Floor: polished dark concrete ----------
          let r, g, b
          const checker = (cx + cy) & 1
          if (checker) {
            r = 52
            g = 30
            b = 38
          } else {
            r = 44
            g = 25
            b = 32
          }

          // Tile seams
          if (fx < 0.035 || fy < 0.035) {
            r *= 0.55
            g *= 0.55
            b *= 0.55
          }

          // Painted lane lines (maroon-pink) along the aisles
          if (cy === 1 || cy === 4 || cy === 7 || cy === 10) {
            if (fy > 0.485 && fy < 0.515) {
              r = 105
              g = 38
              b = 54
            }
          }

          // Reflection of ceiling lights on the glossy floor
          const lightCell = ((cx + cy) & 1) === 0 && ((cx >> 0) % 2 === 0)
          if (lightCell && fx > 0.22 && fx < 0.78 && fy > 0.22 && fy < 0.78) {
            r += 70
            g += 22
            b += 34
          }

          r *= floorLight
g *= floorLight
b *= floorLight

r = r * fog + FOG[0] * (1 - fog)
g = g * fog + FOG[1] * (1 - fog)
b = b * fog + FOG[2] * (1 - fog)
          pixels[floorIndex + x] = pack(r, g, b)

          // ---------- Ceiling: dark trusses with light panels ----------
          let cr = 30
          let cg = 14
          let cb = 22

          // Steel beams along cell borders
          if (fx < 0.08 || fy < 0.08) {
            cr = 58
            cg = 30
            cb = 40
          }

          const isLight = lightCell && fx > 0.22 && fx < 0.78 && fy > 0.22 && fy < 0.78
          if (isLight) {
            cr = 255
            cg = 196
            cb = 206
            // Lights glow, so they fade less with distance
            const glow = clamp(1 - rowDist / 22, 0.35, 1)
            cr = cr * glow + FOG[0] * (1 - glow)
            cg = cg * glow + FOG[1] * (1 - glow)
            cb = cb * glow + FOG[2] * (1 - glow)
          } else {
            cr = cr * fog + FOG[0] * (1 - fog)
            cg = cg * fog + FOG[1] * (1 - fog)
            cb = cb * fog + FOG[2] * (1 - fog)
          }
          pixels[ceilIndex + x] = pack(cr, cg, cb)

          wx += stepX
          wy += stepY
        }
      }

      // Horizon row
      const horizonRow = Math.floor(half) * BW
      const horizonColor = pack(FOG[0], FOG[1], FOG[2])
      for (let x = 0; x < BW; x++) pixels[horizonRow + x] = horizonColor
    }

    const zBuffer = new Float32Array(BW)

    // Wall casting (DDA)
    const drawWalls = () => {
      const p = playerRef.current
      const dirX = Math.cos(p.angle)
      const dirY = Math.sin(p.angle)
      const rightX = -dirY
      const rightY = dirX
      const half = BH / 2

      for (let x = 0; x < BW; x++) {
        const cameraX = (2 * x) / BW - 1
        const rayX = dirX + rightX * PLANE * cameraX
        const rayY = dirY + rightY * PLANE * cameraX

        let mapX = Math.floor(p.x)
        let mapY = Math.floor(p.y)

        const deltaX = Math.abs(1 / (rayX || 1e-9))
        const deltaY = Math.abs(1 / (rayY || 1e-9))

        let stepX, stepY, sideX, sideY

        if (rayX < 0) {
          stepX = -1
          sideX = (p.x - mapX) * deltaX
        } else {
          stepX = 1
          sideX = (mapX + 1 - p.x) * deltaX
        }

        if (rayY < 0) {
          stepY = -1
          sideY = (p.y - mapY) * deltaY
        } else {
          stepY = 1
          sideY = (mapY + 1 - p.y) * deltaY
        }

        let side = 0
        let guard = 0

        while (guard++ < 64) {
          if (sideX < sideY) {
            sideX += deltaX
            mapX += stepX
            side = 0
          } else {
            sideY += deltaY
            mapY += stepY
            side = 1
          }
          if (isWall(mapX, mapY)) break
        }

        const perp =
          side === 0 ? sideX - deltaX : sideY - deltaY
        const dist = Math.max(perp, 0.05)
        zBuffer[x] = dist

        let wallX = side === 0 ? p.y + dist * rayY : p.x + dist * rayX
        wallX -= Math.floor(wallX)

        const lineHeight = BH / dist
        const drawStart = half - lineHeight / 2
        const yStart = Math.max(0, Math.floor(drawStart))
        const yEnd = Math.min(BH - 1, Math.floor(drawStart + lineHeight))

        const border =
          mapX === 0 || mapY === 0 ||
          mapX === mapWidth - 1 || mapY === mapHeight - 1

        const light = clamp(1.15 - dist / 12, 0.1, 1) * (side ? 0.72 : 1)
        const fogMix = clamp((dist - 4) / 13, 0, 0.82)

        for (let y = yStart; y <= yEnd; y++) {
          const v = (y - drawStart) / lineHeight
          shadeWall(wallX, v, border)

          let r = TMP[0] * light
          let g = TMP[1] * light
          let b = TMP[2] * light

          r = r * (1 - fogMix) + FOG[0] * fogMix
          g = g * (1 - fogMix) + FOG[1] * fogMix
          b = b * (1 - fogMix) + FOG[2] * fogMix

          pixels[y * BW + x] = pack(r, g, b)
        }
      }
    }

    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + w - r, y)
      ctx.quadraticCurveTo(x + w, y, x + w, y + r)
      ctx.lineTo(x + w, y + h - r)
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
      ctx.lineTo(x + r, y + h)
      ctx.quadraticCurveTo(x, y + h, x, y + h - r)
      ctx.lineTo(x, y + r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      ctx.closePath()
    }


    const drawWorld = () => {
      const p = playerRef.current

      drawFloorAndCeiling()
      drawWalls()
      bctx.putImageData(image, 0, 0)

      const width = canvas.width
      const height = canvas.height

      ctx.imageSmoothingEnabled = false

      // Subtle head-bob while walking
      const bobY = Math.sin(p.bob) * 3
      ctx.drawImage(buffer, 0, bobY - 4, width, height + 8)
      
      

      // Maroon colour grade
      ctx.fillStyle = 'rgba(110, 10, 40, 0.10)'
      ctx.fillRect(0, 0, width, height)

      // Vignette
      const vignette = ctx.createRadialGradient(
        width / 2, height / 2, height * 0.35,
        width / 2, height / 2, height * 0.95
      )
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
      vignette.addColorStop(1, 'rgba(20, 0, 8, 0.75)')
      ctx.fillStyle = vignette
      ctx.fillRect(0, 0, width, height)

      // Scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.07)'
      for (let y = 0; y < height; y += 3) {
        ctx.fillRect(0, y, width, 1)
      }

      // Crosshair
      const cx = width / 2
      const cy = height / 2
      ctx.strokeStyle = 'rgba(255, 190, 200, 0.85)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cx - 9, cy)
      ctx.lineTo(cx - 3, cy)
      ctx.moveTo(cx + 3, cy)
      ctx.lineTo(cx + 9, cy)
      ctx.moveTo(cx, cy - 9)
      ctx.lineTo(cx, cy - 3)
      ctx.moveTo(cx, cy + 3)
      ctx.lineTo(cx, cy + 9)
      ctx.stroke()
    }
    const drawTopDown = (follow = false) => {
      const p = playerRef.current
      const width = canvas.width
      const height = canvas.height
      const tile = follow ? 65 : 38
    
      const offsetX = follow ? width / 2 - p.x * tile : 20
      const offsetY = follow ? height / 2 - p.y * tile : 20
    
      ctx.fillStyle = '#180b12'
      ctx.fillRect(0, 0, width, height)
    
      MAP.forEach((row, y) => {
        row.split('').forEach((cell, x) => {
          ctx.fillStyle = cell === '1' ? '#a02a4a' : '#38202b'
          ctx.fillRect(
            offsetX + x * tile,
            offsetY + y * tile,
            tile - 2,
            tile - 2
          )
        })
      })
    
      const px = offsetX + p.x * tile
      const py = offsetY + p.y * tile
    
      ctx.fillStyle = '#ffd1da'
      ctx.beginPath()
      ctx.arc(px, py, follow ? 9 : 7, 0, Math.PI * 2)
      ctx.fill()
    
      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(
        px + Math.cos(p.angle) * tile * 0.7,
        py + Math.sin(p.angle) * tile * 0.7
      )
      ctx.stroke()
    }

    const drawMinimap = () => {
      const p = playerRef.current
      const tile = 12
      const pad = 10
      const mapPixelWidth = mapWidth * tile
      const mapPixelHeight = mapHeight * tile

      const startX = canvas.width - mapPixelWidth - pad - 18
      const startY = 24

      // Panel
      ctx.fillStyle = 'rgba(30, 6, 16, 0.82)'
      roundRect(
        startX - pad, startY - pad,
        mapPixelWidth + pad * 2, mapPixelHeight + pad * 2, 8
      )
      ctx.fill()
      ctx.strokeStyle = 'rgba(217, 75, 104, 0.55)'
      ctx.lineWidth = 1
      ctx.stroke()

      MAP.forEach((row, y) => {
        row.split('').forEach((cell, x) => {
          ctx.fillStyle = cell === '1' ? '#a02a4a' : '#2a0f1a'
          ctx.fillRect(
            startX + x * tile,
            startY + y * tile,
            tile - 1,
            tile - 1
          )
        })
      })

      const px = startX + p.x * tile
      const py = startY + p.y * tile

      // View cone
      const coneLen = 34
      const half = Math.atan(PLANE)
      ctx.fillStyle = 'rgba(255, 190, 200, 0.18)'
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.arc(px, py, coneLen, p.angle - half, p.angle + half)
      ctx.closePath()
      ctx.fill()

      // Player
      ctx.fillStyle = '#ffd1da'
      ctx.beginPath()
      ctx.arc(px, py, 3.5, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(px + Math.cos(p.angle) * 12, py + Math.sin(p.angle) * 12)
      ctx.stroke()
    }

    const drawHUD = () => {
      // Title plate
      const grad = ctx.createLinearGradient(16, 16, 316, 116)
      grad.addColorStop(0, 'rgba(70, 10, 30, 0.92)')
      grad.addColorStop(1, 'rgba(24, 4, 12, 0.92)')
      ctx.fillStyle = grad
      roundRect(16, 16, 300, 124, 8)
      ctx.fill()

      ctx.strokeStyle = 'rgba(217, 75, 104, 0.6)'
      ctx.lineWidth = 1
      ctx.stroke()

      // Accent bar
      ctx.fillStyle = '#f59e0b'
      ctx.fillRect(16, 26, 4, 84)

      ctx.fillStyle = '#fff1f3'
      ctx.font = 'bold 17px Arial'
      ctx.fillText('WORLDFORGE', 34, 44)

      ctx.fillStyle = '#e8a3b3'
      ctx.font = '10px Arial'
      ctx.fillText('AUTONOMOUS ROBOTICS SYSTEM', 34, 59)

      ctx.fillStyle = '#fbbf24'
      ctx.font = 'bold 13px Arial'
      ctx.fillText(`ACTION: ${prettyAction(actionRef.current)}`, 34, 82)

      ctx.fillStyle = '#f5d0d8'
      ctx.font = '12px Arial'
      ctx.fillText(
        `HEADING: ${getDirection(playerRef.current.angle)}`,
        34,
        108
      )
      const held = keysRef.current
      const sprinting =
        held.shift &&
        (held.w || held.s || held.arrowup || held.arrowdown || held.q || held.e)

      ctx.fillStyle = '#fbbf24'
      ctx.font = '12px Arial'
      ctx.fillText(`SPEED: ${sprinting ? 'SPRINTING' : 'NORMAL'}`, 34, 126)

      // Control hint bar
      const barY = canvas.height - 44
      ctx.fillStyle = 'rgba(30, 6, 16, 0.85)'
      roundRect(16, barY, 470, 30, 6)
      ctx.fill()
      ctx.strokeStyle = 'rgba(217, 75, 104, 0.45)'
      ctx.stroke()

      ctx.fillStyle = '#f5d0d8'
      ctx.font = '12px Arial'
      ctx.fillText(
        'W/S  MOVE     A/D  TURN     Q/E  STRAFE     SHIFT  SPRINT',
        28,
        barY + 19
      )
    }

    let lastTime = performance.now()
    let accumulator = 0

    const render = (now = performance.now()) => {
      // Fixed-timestep simulation: same speed on any refresh rate
      accumulator += Math.min(now - lastTime, MAX_FRAME_MS)
      lastTime = now

      while (accumulator >= TICK_MS) {
        if (!isPausedRef.current) {
          updateReplay()
          updatePlayer()
        }
        accumulator -= TICK_MS
      }

      if (cameraModeRef.current === 'first-person') {
        drawWorld()
        drawMinimap()
        drawHUD()
      } else if (cameraModeRef.current === 'top-down') {
        drawTopDown(false)
      } else {
        drawTopDown(true)
      }

      animationFrame = requestAnimationFrame(render)
    }

    render()

    return () => {
      cancelAnimationFrame(animationFrame)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [])

  const startRecording = () => {
    if (recordingRef.current || replayRef.current) return

    recordingSegmentsRef.current = []
    segmentInputRef.current = null
    segmentSigRef.current = null
    segmentTicksRef.current = 0
    startPoseRef.current = { ...playerRef.current } // replay restarts from here

    recordingRef.current = true
    setRecordedActions([])
    setIsRecording(true)
  }

  const stopRecording = () => {
    if (!recordingRef.current) return

    flushSegment()
    recordingRef.current = false
    setIsRecording(false)

    const segments = [...recordingSegmentsRef.current]
    replaySegmentsRef.current = segments
    setRecordedActions(
      segments.map(({ input, ticks }) => ({
        action: describeInput(input) + (input.sprint ? ' (SPRINT)' : ''),
        duration: ticks * TICK_MS,
      }))
    )
  }

  const startReplay = () => {
    if (
      recordingRef.current ||
      replayRef.current ||
      replaySegmentsRef.current.length === 0
    ) {
      return
    }

    playerRef.current = { ...startPoseRef.current }
    keysRef.current = {}
    replayIndexRef.current = 0
    replayTicksRef.current = 0
    replayRef.current = true
    setIsReplaying(true)
  }

  return (
    <div className="worldforge-view">
      <div className="worldforge-view-header">
        <span>FIRST-PERSON SIMULATION</span>
        <span className="worldforge-live-status">● LOCAL SIMULATION</span>
      </div>
      <div className="worldforge-camera-switcher">
  <span>CAMERA MODE</span>

  <button
    className={cameraMode === 'first-person' ? 'active' : ''}
    onClick={() => setCameraMode('first-person')}
  >
    First Person
  </button>

  <button
    className={cameraMode === 'top-down' ? 'active' : ''}
    onClick={() => setCameraMode('top-down')}
  >
    Top Down
  </button>

  <button
    className={cameraMode === 'agent-follow' ? 'active' : ''}
    onClick={() => setCameraMode('agent-follow')}
  >
    Agent Follow
  </button>
</div>

      <canvas
        ref={canvasRef}
        width={1000}
        height={600}
        className="warehouse-canvas"
      />

      <div className="worldforge-recorder">
        <div>
          <strong>ACTION RECORDER</strong>
          <span>{isRecording ? '● RECORDING' : 'READY'}</span>
        </div>

        <button onClick={startRecording} disabled={isRecording || isReplaying}>
          Start Recording
        </button>

        <button onClick={stopRecording} disabled={!isRecording}>
          Stop & Save
        </button>

        <button
          onClick={startReplay}
          disabled={isRecording || isReplaying || recordedActions.length === 0}
        >
          {isReplaying ? 'Replaying...' : 'Play Replay'}
        </button>

        <span>{recordedActions.length} actions captured</span>
      </div>

      {recordedActions.length > 0 && (
        <div className="worldforge-action-timeline">
          <strong>RECORDED ACTION TIMELINE</strong>

          {recordedActions.map((item, index) => (
            <div key={index} className="worldforge-action-item">
              <span>{index + 1}. {item.action}</span>
              <span>{(item.duration / 1000).toFixed(2)}s</span>
            </div>
          ))}
        </div>
      )}

      <div className="worldforge-status">
        <div>
          <span>AI ACTION</span>
          <strong>{prettyAction(currentAction)}</strong>
        </div>

        <div>
          <span>BOT DIRECTION</span>
          <strong>{direction}</strong>
        </div>

        <div>
  <span>CAMERA</span>
  <strong>
    {cameraMode === 'first-person'
      ? 'FIRST PERSON'
      : cameraMode === 'top-down'
        ? 'TOP DOWN'
        : 'AGENT FOLLOW'}
  </strong>
</div>
      </div>
    </div>
  )
}

export default WarehouseCanvas
