import { useEffect, useRef, useState } from "react"
import type { SceneItem } from "./Canvas"
import "./MediaRenderer.css"

interface MediaRendererProps {
  item: SceneItem
}

/**
 * MediaRenderer handles rendering of different scene item types
 * Supports: text, shape, image, video, camera, screen, overlay
 */
export function MediaRenderer({ item }: MediaRendererProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  // Handle camera stream
  useEffect(() => {
    if (item.type !== "camera") return

    const startCamera = async () => {
      setIsLoading(true)
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          setError(null)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Camera access denied")
      } finally {
        setIsLoading(false)
      }
    }

    startCamera()

    return () => {
      if (videoRef.current?.srcObject instanceof MediaStream) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop())
      }
    }
  }, [item.type])

  // Handle screen capture
  useEffect(() => {
    if (item.type !== "screen") return

    const startScreenShare = async () => {
      setIsLoading(true)
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } } as MediaTrackConstraints,
          audio: false,
        })

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          setError(null)
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setError("Screen sharing cancelled")
        } else {
          setError(err instanceof Error ? err.message : "Screen capture failed")
        }
      } finally {
        setIsLoading(false)
      }
    }

    startScreenShare()

    return () => {
      if (videoRef.current?.srcObject instanceof MediaStream) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop())
      }
    }
  }, [item.type])

  // Render based on type
  if (item.type === "text") {
    return (
      <div className="media-renderer media-text">
        <span
          style={{
            fontSize: `${item.fontSize || 24}px`,
            fontFamily: item.fontFamily || "Inter, sans-serif",
            color: item.color || "#ffffff",
            fontWeight: "500",
            textAlign: "center",
            wordWrap: "break-word",
          }}
        >
          {item.text}
        </span>
      </div>
    )
  }

  if (item.type === "shape") {
    return (
      <div
        className="media-renderer media-shape"
        style={{
          backgroundColor: item.color || "#666666",
        }}
      />
    )
  }

  if (item.type === "image") {
    return (
      <div className="media-renderer media-image">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            onError={() => setError("Image failed to load")}
          />
        ) : (
          <div className="media-placeholder">No image URL</div>
        )}
      </div>
    )
  }

  if (item.type === "video" || item.type === "camera" || item.type === "screen") {
    return (
      <div className="media-renderer media-video">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="media-video-element"
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
        {isLoading && <div className="media-loading">Loading...</div>}
        {error && <div className="media-error">{error}</div>}
      </div>
    )
  }

  if (item.type === "widget") {
    return (
      <div className="media-renderer media-widget">
        <div className="media-widget-content">
          <div className="media-widget-label">{item.widgetKind}</div>
          <div className="media-widget-description">{item.name}</div>
        </div>
      </div>
    )
  }

  if (item.type === "overlay") {
    return (
      <div className="media-renderer media-overlay">
        <div className="media-overlay-content">{item.name}</div>
      </div>
    )
  }

  return (
    <div className="media-renderer media-unknown">
      <div className="media-placeholder">Unknown type: {item.type}</div>
    </div>
  )
}

export default MediaRenderer
