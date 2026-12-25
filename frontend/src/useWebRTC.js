
import { useCallback, useEffect, useRef, useState } from 'react'

const RTC_CONFIGURATION = {
  iceServers: [
    {
      urls: 'stun:stun.l.google.com:19302',
    },
  ],
}

export default function useWebRTC() {
  const peerRef = useRef(null)
  const channelRef = useRef(null)
  const streamRef = useRef(null)

  const [status, setStatus] = useState('inactive')
  const [channelStatus, setChannelStatus] = useState('closed')
  const [offer, setOffer] = useState(null)
  const [error, setError] = useState(null)

  const closeConnection = useCallback(() => {
    channelRef.current?.close()

    streamRef.current?.getTracks().forEach((track) => {
      track.stop()
    })

    peerRef.current?.close()

    channelRef.current = null
    streamRef.current = null
    peerRef.current = null

    setStatus('inactive')
    setChannelStatus('closed')
    setOffer(null)
    setError(null)
  }, [])

  const prepareConnection = useCallback(async () => {
    if (!window.RTCPeerConnection) {
      setError('WebRTC is not supported by this browser.')
      setStatus('error')
      return null
    }

    try {
      closeConnection()

      setStatus('preparing')
      setError(null)

      const canvas = document.querySelector('.warehouse-canvas')

      if (!canvas) {
        throw new Error('Simulator canvas not found.')
      }

      if (typeof canvas.captureStream !== 'function') {
        throw new Error('Canvas video capture is not supported.')
      }

      const peer = new RTCPeerConnection(RTC_CONFIGURATION)
      peerRef.current = peer

      // Capture the warehouse simulation at 30 FPS.
      const stream = canvas.captureStream(30)
      streamRef.current = stream

      // Add the simulator video track to WebRTC.
      stream.getTracks().forEach((track) => {
        peer.addTrack(track, stream)
      })

      // Create the robot action DataChannel.
      const channel = peer.createDataChannel('actions')
      channelRef.current = channel

      channel.onopen = () => {
        setChannelStatus('open')
      }

      channel.onclose = () => {
        setChannelStatus('closed')
      }

      channel.onerror = () => {
        setError('WebRTC DataChannel encountered an error.')
      }

      peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'connected') {
          setStatus('connected')
        } else if (
          peer.connectionState === 'failed' ||
          peer.connectionState === 'closed'
        ) {
          setStatus('disconnected')
        } else if (
          peer.connectionState === 'connecting'
        ) {
          setStatus('connecting')
        }
      }

      // Create the local offer.
      const localOffer = await peer.createOffer()
      await peer.setLocalDescription(localOffer)

      setOffer(peer.localDescription?.sdp || '')
      setStatus('prepared')

      return peer.localDescription
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })

      peerRef.current?.close()

      streamRef.current = null
      peerRef.current = null
      channelRef.current = null

      setError(err.message || 'Unable to prepare WebRTC.')
      setStatus('error')
      setChannelStatus('closed')

      return null
    }
  }, [closeConnection])

  useEffect(() => {
    return () => {
      channelRef.current?.close()

      streamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })

      peerRef.current?.close()
    }
  }, [])

  return {
    status,
    channelStatus,
    offer,
    error,
    prepareConnection,
    closeConnection,
  }
}
