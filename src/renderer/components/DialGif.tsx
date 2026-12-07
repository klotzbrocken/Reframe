import { useEffect, useRef, useState } from 'react'

/**
 * A GIF player that holds back its final frame until "connected".
 *
 * The dial-up "struggle" GIF ends on a triumphant last frame — we don't want to
 * spoil it while the modem is negotiating. Decode one frame when its turn
 * arrives and release it as soon as the canvas owns the pixels.
 */
export function DialGif({
  src,
  connected,
  width,
  height
}: {
  src: string
  connected: boolean
  width: number
  height: number
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const connectedRef = useRef(connected)
  connectedRef.current = connected

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof ImageDecoder === 'undefined') {
      setFailedSrc(src)
      return
    }

    const controller = new AbortController()
    let decoder: ImageDecoder | undefined
    let timer: number | undefined

    const play = async (): Promise<void> => {
      const response = await fetch(src, { signal: controller.signal })
      if (!response.ok) throw new Error('Modem animation unavailable')
      const data = await response.arrayBuffer()
      if (controller.signal.aborted) return
      decoder = new ImageDecoder({ data, type: 'image/gif' })
      await decoder.tracks.ready
      const count = decoder.tracks.selectedTrack?.frameCount ?? 0
      if (!count) throw new Error('Modem animation is empty')
      const last = count - 1

      const draw = async (index: number): Promise<void> => {
        if (controller.signal.aborted || !decoder) return
        const { image } = await decoder.decode({ frameIndex: index })
        let duration = 80
        try {
          if (controller.signal.aborted) return
          duration = Math.max(10, (image.duration ?? 80000) / 1000)
          ctx.clearRect(0, 0, canvas.width, canvas.height)
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        } finally {
          image.close()
        }
        if (index === last) {
          decoder.close()
          decoder = undefined
          return
        }
        timer = window.setTimeout(() => {
          const next = index + 1
          void draw(next === last && !connectedRef.current ? 0 : next).catch(fallback)
        }, duration)
      }
      await draw(0)
    }

    const fallback = (): void => {
      decoder?.close()
      decoder = undefined
      if (!controller.signal.aborted) setFailedSrc(src)
    }
    void play().catch(fallback)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      decoder?.close()
      decoder = undefined
    }
  }, [src])

  if (failedSrc === src) return <img src={src} width={width} height={height} alt="" className="ow-modem-gif" />
  return <canvas ref={canvasRef} width={width} height={height} className="ow-modem-gif" />
}
