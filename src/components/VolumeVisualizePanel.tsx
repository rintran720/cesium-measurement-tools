import React, {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
} from 'react'
import * as Cesium from 'cesium'
import * as turf from '@turf/turf'
import {
  type VolumeRenderConfig,
  useMeasurementContext,
} from './MeasurementContext'
import { VolumeMesh } from './VolumeMesh'
import { VolumePointCloud } from './VolumePointCloud'
import { VolumeTile } from './VolumeTile'
import { MAX_VERTICES } from '../constants/measure'
import { calculateVolumeStandard } from '../utils/measureMath'

type VisualizeMode = 'mesh' | 'pointcloud' | 'tile'

interface VolumeVisualizePanelProps {
  viewer: Cesium.Viewer
  points: Cesium.Cartesian3[]
  /** Id of this volume (same as history item); used to hide only this volume when previewing */
  volumeId: string
  onClose: () => void
  onRenderComplete: (
    volume: number,
    config: VolumeRenderConfig,
    meta?: { area?: number; mode?: VisualizeMode },
  ) => void
  /** When true, do not auto-save to history on load (e.g. when opened from MeasurementsList) */
  skipAutoSave?: boolean
  /** Prefill panel state from existing measurement (e.g. when editing from list) */
  initialConfig?: VolumeRenderConfig
  /** Called when user clicks Preview; use to update history renderConfig so Close shows the same result */
  onPreviewConfig?: (config: VolumeRenderConfig) => void
}

export const VolumeVisualizePanel: React.FC<VolumeVisualizePanelProps> = ({
  viewer,
  points,
  volumeId,
  onClose,
  onRenderComplete,
  skipAutoSave = false,
  initialConfig,
  onPreviewConfig,
}) => {
  const { setPreviewingVolumeId } = useMeasurementContext()
  const [zOffset, setZOffset] = useState<number>(initialConfig?.zOffset ?? 0)
  const [gridDensity, setGridDensity] = useState<number>(
    initialConfig?.gridDensity ?? 0.5,
  )
  const [colorMode, setColorMode] = useState<'solid' | 'height'>(
    initialConfig?.colorMode ?? 'height',
  )
  const [visualizeMode, setVisualizeModeState] = useState<VisualizeMode>(() => {
    const mode = initialConfig?.renderMode
    return mode === 'mesh' || mode === 'pointcloud' || mode === 'tile'
      ? mode
      : 'pointcloud'
  })

  const [activeConfig, setActiveConfig] = useState<VolumeRenderConfig | null>(
    null,
  )
  const [stats, setStats] = useState<{ volume: number; area: number } | null>(
    null,
  )
  const [isProcessing, setIsProcessing] = useState(false)
  const [isCalculatingVolume, setIsCalculatingVolume] = useState(true)
  /** Incremented on each Preview click; used in component keys to force remount */
  const [previewCounter, setPreviewCounter] = useState(0)
  const renderStartTimeRef = useRef<number | null>(null)
  const hasSavedToHistoryRef = useRef(false)
  const renderTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setVisualizeMode = useCallback((mode: VisualizeMode) => {
    setVisualizeModeState(mode)
    // Do NOT clear activeConfig or stats here.
    // The current preview stays visible until the user clicks "Preview".
  }, [])

  const { minSafeDensity } = useMemo(() => {
    if (points.length < 3) return { minSafeDensity: 0.1 }

    const lonLats = points.map(p => {
      const c = Cesium.Cartographic.fromCartesian(p)
      return [
        Cesium.Math.toDegrees(c.longitude),
        Cesium.Math.toDegrees(c.latitude),
      ]
    })

    const pointFeatures = turf.featureCollection(
      lonLats.map(c => turf.point(c)),
    )
    const convexHullPolygon = turf.convex(pointFeatures)
    const area = convexHullPolygon
      ? turf.area(convexHullPolygon)
      : turf.area(turf.polygon([[...lonLats, lonLats[0]]]))

    let minD = Math.sqrt(area / MAX_VERTICES)
    minD = Math.ceil(minD * 100) / 100
    minD = Math.max(minD, 0.1)

    return { minSafeDensity: minD }
  }, [points])

  const effectiveGridDensity = Math.max(gridDensity, minSafeDensity)

  // Calculate volume automatically when panel opens or grid density changes
  useEffect(() => {
    let cancelled = false

    const calculateInitialVolume = async () => {
      if (points.length < 3) {
        setIsCalculatingVolume(false)
        return
      }

      setIsCalculatingVolume(true)
      try {
        // Volume calculation uses fixed grid density, independent of rendering grid density
        const result = await calculateVolumeStandard(viewer, points)
        if (!cancelled) {
          setStats(result)
          setIsCalculatingVolume(false)
        }
      } catch (err) {
        console.error('[VolumeVisualizePanel] Volume calculation error:', err)
        if (!cancelled) {
          setIsCalculatingVolume(false)
        }
      }
    }

    calculateInitialVolume()

    return () => {
      cancelled = true
    }
  }, [viewer, points]) // Volume calculation doesn't depend on grid density

  // Auto-save to history when initial volume is ready (only when not opened from list)
  useEffect(() => {
    if (skipAutoSave || !stats || hasSavedToHistoryRef.current) return
    hasSavedToHistoryRef.current = true
    const config: VolumeRenderConfig = {
      zOffset,
      gridDensity: effectiveGridDensity,
      colorMode,
      renderMode: visualizeMode,
    }
    onRenderComplete(stats.volume, config, {
      area: stats.area,
      mode: visualizeMode,
    })
  }, [
    skipAutoSave,
    stats,
    zOffset,
    effectiveGridDensity,
    colorMode,
    visualizeMode,
    onRenderComplete,
  ])

  // When preview is active, hide only this volume in MeasurementHistory so only this panel's preview shows
  useEffect(() => {
    setPreviewingVolumeId(activeConfig !== null ? volumeId : null)
    return () => setPreviewingVolumeId(null)
  }, [activeConfig, volumeId, setPreviewingVolumeId])

  useEffect(() => {
    return () => {
      if (renderTimeoutRef.current) {
        clearTimeout(renderTimeoutRef.current)
        renderTimeoutRef.current = null
      }
    }
  }, [])

  const handlePreview = () => {
    // Prevent clicking Preview when already rendering
    if (isProcessing) {
      console.warn('[VolumeVisualizePanel] ⚠️ Preview blocked - already processing')
      return
    }

    const newConfig: VolumeRenderConfig = {
      zOffset,
      gridDensity: effectiveGridDensity,
      colorMode,
      renderMode: visualizeMode,
    }

    if (renderTimeoutRef.current) {
      clearTimeout(renderTimeoutRef.current)
      renderTimeoutRef.current = null
    }
    renderStartTimeRef.current = performance.now()
    console.log(
      `[VolumeVisualizePanel] 🚀 Render started at ${new Date().toISOString()}`,
    )

    setIsProcessing(true)

    // 1. Unmount ALL existing render components (pointcloud, mesh, tile)
    //    by setting activeConfig to null. This triggers React cleanup
    //    which removes primitives/tilesets from the scene.
    setActiveConfig(null)

    // 2. After one frame (cleanup completes), mount the NEW render component
    //    with a fresh counter so React treats it as a brand-new instance.
    requestAnimationFrame(() => {
      setPreviewCounter(c => c + 1)
      setActiveConfig(newConfig)
      onPreviewConfig?.(newConfig)
    })

    const SAFETY_TIMEOUT_MS = 120_000
    renderTimeoutRef.current = setTimeout(() => {
      renderTimeoutRef.current = null
      setIsProcessing(prev => {
        if (prev) {
          console.warn(
            '[VolumeVisualizePanel] Render safety timeout – resetting Preview button',
          )
          return false
        }
        return prev
      })
    }, SAFETY_TIMEOUT_MS)
  }

  const onMeshCalculationComplete = useCallback(() => {
    if (renderTimeoutRef.current) {
      clearTimeout(renderTimeoutRef.current)
      renderTimeoutRef.current = null
    }
    setIsProcessing(false)

    // Total time from Preview click until render complete
    if (renderStartTimeRef.current !== null) {
      const totalDuration = performance.now() - renderStartTimeRef.current
      const modeName =
        visualizeMode === 'pointcloud'
          ? 'Point Cloud'
          : visualizeMode === 'mesh'
            ? 'Mesh'
            : 'Tile'
      console.log(
        `[VolumeVisualizePanel] ✅ Total render time (${modeName}): ${totalDuration.toFixed(2)}ms (${(totalDuration / 1000).toFixed(2)}s)`,
      )
      renderStartTimeRef.current = null
    }

    // Do not update stats from VolumeMesh/VolumeTile during preview (they use different gridDensity)
    // Displayed volume must always come from calculateVolumeStandard (fixed 0.5m gridDensity) for consistency with history
    // VolumeMesh/VolumeTile are for visualization only, not for displayed volume
    // VolumePointCloud no longer computes volume so vol = 0, only reset button
    // Keep current stats (from initial calculateVolumeStandard)
  }, [visualizeMode])

  return (
    <div style={panelStyle}>
      {/* 1. Title */}
      <h3 style={headerStyle}>Volume Visualization</h3>

      {/* 2. Volume */}
      <div style={statsStyle}>
        <div style={{ fontSize: '12px', marginBottom: '4px' }}>Volume</div>
        <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#00ff00' }}>
          {isCalculatingVolume ? (
            <span style={{ color: '#888' }}>Calculating...</span>
          ) : stats ? (
            <>{stats.volume.toFixed(2)} m³</>
          ) : (
            <span style={{ color: '#888' }}>— m³</span>
          )}
        </div>
        {stats && (
          <div style={{ fontSize: '11px', color: '#aaa', marginTop: '4px' }}>
            Area: {stats.area.toFixed(2)} m²
          </div>
        )}
      </div>

      {/* 3. Note */}
      <div style={{ fontSize: '11px', color: '#aaa', marginBottom: '16px' }}>
        Note: Calculated from lowest point upward
      </div>

      {/* 4. Z-offset */}
      <div style={controlStyle}>
        <label style={labelStyle}>Z-offset for rendering (m)</label>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <input
            type="number"
            min={0}
            max={500}
            step={1}
            value={zOffset}
            onChange={e => {
              const v = Number(e.target.value)
              if (!isNaN(v)) setZOffset(Math.max(0, Math.min(500, v)))
            }}
            onBlur={() => {
              if (zOffset < 0) setZOffset(0)
              if (zOffset > 500) setZOffset(500)
            }}
            style={{ ...inputStyle, width: '70px' }}
          />
          <input
            type="range"
            min={0}
            max={500}
            step={1}
            style={{ flex: 1, cursor: 'pointer' }}
            value={zOffset}
            onChange={e => setZOffset(Number(e.target.value))}
          />
        </div>
      </div>

      {/* 5. Render type for preview */}
      <div style={controlStyle}>
        <label style={labelStyle}>Render type for preview</label>
      </div>

      {/* 6. Point Cloud | Mesh | Tile */}
      <div style={controlStyle}>
        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
          <button
            style={{
              ...btnBase,
              backgroundColor:
                visualizeMode === 'pointcloud' ? '#0078d4' : '#444',
            }}
            onClick={() => setVisualizeMode('pointcloud')}>
            Point Cloud
          </button>
          <button
            style={{
              ...btnBase,
              backgroundColor: visualizeMode === 'mesh' ? '#0078d4' : '#444',
            }}
            onClick={() => setVisualizeMode('mesh')}>
            Mesh
          </button>
          <button
            style={{
              ...btnBase,
              backgroundColor: visualizeMode === 'tile' ? '#0078d4' : '#444',
            }}
            onClick={() => setVisualizeMode('tile')}>
            Tile
          </button>
        </div>
      </div>

      {/* 7. Options for each type */}
      {visualizeMode !== 'tile' && (
        <div style={controlStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label style={labelStyle}>Grid Density (m)</label>
            <span style={{ fontSize: '10px', color: '#f0ad4e' }}>
              Min Safe: {minSafeDensity}m
            </span>
          </div>
          <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
            <input
              type="number"
              style={inputStyle}
              min={minSafeDensity}
              step="0.1"
              value={gridDensity}
              onChange={e => {
                const val = parseFloat(e.target.value)
                if (!isNaN(val)) setGridDensity(val)
              }}
              onBlur={() => {
                if (gridDensity < minSafeDensity) setGridDensity(minSafeDensity)
              }}
            />
            <input
              type="range"
              min={minSafeDensity}
              max={Math.max(5.0, minSafeDensity * 5)}
              step="0.1"
              value={gridDensity}
              onChange={e => setGridDensity(Number(e.target.value))}
              style={{ flex: 1, cursor: 'pointer' }}
            />
          </div>
          <div style={{ fontSize: '10px', color: '#888', marginTop: '3px' }}>
            Finer grid = smoother mesh but heavier.
          </div>
        </div>
      )}

      {visualizeMode === 'tile' && (
        <div style={controlStyle}>
          <div style={{ fontSize: '10px', color: '#888' }}>
            Auto-detects tileset from scene. Volume = grid + clampToHeight.
          </div>
        </div>
      )}

      {visualizeMode !== 'tile' && (
        <div style={controlStyle}>
          <label style={labelStyle}>Color Mode</label>
          <div style={{ display: 'flex', gap: '5px' }}>
            <button
              style={{
                ...btnBase,
                backgroundColor: colorMode === 'height' ? '#0078d4' : '#444',
              }}
              onClick={() => setColorMode('height')}>
              Height
            </button>
            <button
              style={{
                ...btnBase,
                backgroundColor: colorMode === 'solid' ? '#0078d4' : '#444',
              }}
              onClick={() => setColorMode('solid')}>
              Solid
            </button>
          </div>
        </div>
      )}

      {/* Separator */}
      <div
        style={{
          borderTop: '1px solid #555',
          marginTop: '16px',
          marginBottom: '12px',
        }}
      />

      {/* BUTTONS */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            style={{
              ...primaryBtn,
              ...(isProcessing || isCalculatingVolume
                ? { opacity: 0.6, cursor: 'not-allowed' }
                : {}),
            }}
            onClick={handlePreview}
            disabled={isProcessing || isCalculatingVolume}>
            {isProcessing
              ? 'Rendering…'
              : isCalculatingVolume
                ? 'Calculating…'
                : 'Preview'}
          </button>
          <button style={closeBtn} onClick={onClose}>
            ×
          </button>
        </div>
        {isProcessing && (
          <div
            style={{
              fontSize: '11px',
              color: '#aaa',
            }}>
            Computing & drawing… This may take a while for large areas.
          </div>
        )}
      </div>

      {/* RENDERER: Mesh, Point Cloud, or Tile. Key by volumeId+mode only so zOffset/config changes update in place (no remount = no double offset). */}
      {activeConfig && activeConfig.renderMode === 'mesh' && (
        <VolumeMesh
          key={`${volumeId}-mesh-${previewCounter}`}
          viewer={viewer}
          points={points}
          config={activeConfig}
          onCalculationComplete={onMeshCalculationComplete}
        />
      )}
      {activeConfig && activeConfig.renderMode === 'pointcloud' && (
        <VolumePointCloud
          key={`${volumeId}-pointcloud-${previewCounter}`}
          viewer={viewer}
          points={points}
          config={activeConfig}
          onCalculationComplete={onMeshCalculationComplete}
        />
      )}
      {activeConfig && activeConfig.renderMode === 'tile' && (
        <VolumeTile
          key={`${volumeId}-tile-${previewCounter}`}
          viewer={viewer}
          points={points}
          config={activeConfig}
          onCalculationComplete={onMeshCalculationComplete}
        />
      )}
    </div>
  )
}

const panelStyle: React.CSSProperties = {
  position: 'absolute',
  top: '82px',
  right: '8px',
  width: '280px',
  background: 'rgba(30, 30, 30, 0.95)',
  color: 'white',
  padding: '15px',
  borderRadius: '8px',
  boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
  zIndex: 1000,
  fontFamily: 'Segoe UI, Tahoma, sans-serif',
}
const headerStyle: React.CSSProperties = {
  margin: '0 0 5px 0',
  fontSize: '16px',
  borderBottom: '1px solid #555',
  paddingBottom: '5px',
}
const controlStyle: React.CSSProperties = { marginBottom: '12px' }
const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  marginBottom: '5px',
  color: '#bbb',
}
const inputStyle: React.CSSProperties = {
  width: '60px',
  background: '#444',
  border: '1px solid #555',
  color: 'white',
  padding: '5px',
  borderRadius: '4px',
}
const btnBase: React.CSSProperties = {
  flex: 1,
  border: 'none',
  color: 'white',
  padding: '6px',
  cursor: 'pointer',
  borderRadius: '4px',
  fontSize: '11px',
  transition: '0.2s',
}
const primaryBtn: React.CSSProperties = {
  flex: 2,
  background: '#0078d4',
  border: 'none',
  color: 'white',
  padding: '5px 8px',
  borderRadius: '4px',
  cursor: 'pointer',
  fontSize: '12px',
}
const closeBtn: React.CSSProperties = {
  width: '28px',
  padding: '5px',
  background: '#555',
  border: 'none',
  color: 'white',
  borderRadius: '4px',
  cursor: 'pointer',
  fontSize: '14px',
}
const statsStyle: React.CSSProperties = {
  marginTop: '10px',
  padding: '10px',
  background: 'rgba(0,0,0,0.4)',
  borderRadius: '4px',
  fontSize: '13px',
  borderLeft: '3px solid #0078d4',
}
