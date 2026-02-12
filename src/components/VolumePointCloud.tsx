import React, { useEffect, useRef } from 'react'
import * as Cesium from 'cesium'
import * as turf from '@turf/turf'
import type { VolumeRenderConfig } from './MeasurementContext'
import {
  getPointsInPolygonOnTileset,
  findPointsUsingClamp,
} from '../utils/tilesetPointExtraction'

interface VolumePointCloudProps {
  viewer: Cesium.Viewer
  points: Cesium.Cartesian3[]
  config: VolumeRenderConfig
  onCalculationComplete?: (volume: number, area: number) => void
}

const POINT_CLOUD_PIXEL_SIZE = 4
const CHUNK_SIZE = 5000 // Points per frame

/**
 * Find tileset from viewer scene
 */
function findTileset(viewer: Cesium.Viewer): Cesium.Cesium3DTileset | null {
  const primitives = viewer.scene.primitives
  for (let i = 0; i < primitives.length; i++) {
    const p = primitives.get(i)
    if (p instanceof Cesium.Cesium3DTileset) {
      return p as Cesium.Cesium3DTileset
    }
  }
  return null
}

/**
 * VolumePointCloud
 *
 * Renders points on 3D Tiles such that:
 * - (x, y) lie inside the user-drawn polygon
 * - point z on tiles satisfies z >= minZ of polygon points
 *
 * Uses closure-scoped `cancelled` flag to safely handle React Strict Mode
 * double-mount and async cleanup without orphaning point collections.
 */
export const VolumePointCloud: React.FC<VolumePointCloudProps> = ({
  viewer,
  points,
  config,
  onCalculationComplete,
}) => {
  // Stable callback ref – avoids re-running the effect when parent re-renders
  const onCompleteRef = useRef(onCalculationComplete)
  useEffect(() => {
    onCompleteRef.current = onCalculationComplete
  }, [onCalculationComplete])

  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return

    // ── Closure-scoped state ──
    let cancelled = false
    let localCollection: Cesium.PointPrimitiveCollection | null = null

    const run = async () => {
      if (!points || points.length < 3) {
        onCompleteRef.current?.(0, 0)
        return
      }

      const computeStartTime = performance.now()

      try {
        const cartos = points.map(p => Cesium.Cartographic.fromCartesian(p))
        const minZ = Math.min(...cartos.map(c => c.height))

        // 1. Find tileset from scene
        const tileset = findTileset(viewer)

        // 2. Get points inside polygon from tileset
        let pointsInsidePolygon: Cesium.Cartesian3[] = []
        let extractionMethod = ''
        try {
          if (tileset) {
            const tilesetStartTime = performance.now()
            pointsInsidePolygon = await getPointsInPolygonOnTileset(
              tileset,
              cartos,
            )
            const tilesetDuration = performance.now() - tilesetStartTime
            extractionMethod = `tileset extraction (${tilesetDuration.toFixed(2)}ms)`
          }
          if (cancelled) return

          // Fallback when no tileset or empty result
          if (pointsInsidePolygon.length === 0) {
            const clampStartTime = performance.now()
            pointsInsidePolygon = await findPointsUsingClamp(
              viewer,
              points,
              Math.max(config.gridDensity || 0.5, 0.1),
              2000,
            )
            const clampDuration = performance.now() - clampStartTime
            extractionMethod = `clamp fallback (${clampDuration.toFixed(2)}ms)`
          }
        } catch (err) {
          console.warn(
            '[VolumePointCloud] Error using tileset extraction, falling back to clamp:',
            err,
          )
          const clampStartTime = performance.now()
          pointsInsidePolygon = await findPointsUsingClamp(
            viewer,
            points,
            Math.max(config.gridDensity || 0.5, 0.1),
            2000,
          )
          const clampDuration = performance.now() - clampStartTime
          extractionMethod = `clamp error fallback (${clampDuration.toFixed(2)}ms)`
        }

        if (cancelled) return

        // 3. Filter points with z < minZ
        pointsInsidePolygon = pointsInsidePolygon.filter(p => {
          const carto = Cesium.Cartographic.fromCartesian(p)
          return carto.height >= minZ
        })

        // 4. Compute relative heights for color mode
        const heightCalcStartTime = performance.now()
        const heights = pointsInsidePolygon.map(p => {
          const carto = Cesium.Cartographic.fromCartesian(p)
          return Math.max(0, carto.height - minZ)
        })
        const maxHeightRel = Math.max(...heights, 1.0)
        const heightCalcDuration = performance.now() - heightCalcStartTime

        const computeDuration = performance.now() - computeStartTime
        console.log(
          `[VolumePointCloud] Computation completed: ${pointsInsidePolygon.length} points found using ${extractionMethod}, height calculation: ${heightCalcDuration.toFixed(2)}ms, total: ${computeDuration.toFixed(2)}ms`,
        )

        // 5. Compute polygon area for callback
        const lonLats = cartos.map(c => [
          Cesium.Math.toDegrees(c.longitude),
          Cesium.Math.toDegrees(c.latitude),
        ])
        const polygonGeojson = turf.polygon([[...lonLats, lonLats[0]]])
        const polygonArea = turf.area(polygonGeojson)

        if (cancelled) return

        // 6. Prepare point data (colors + offsets)
        const { colorMode, zOffset } = config
        const heightRange = Math.max(maxHeightRel, 1.0)
        const totalPoints = pointsInsidePolygon.length

        const prepStartTime = performance.now()
        const preparedPoints: Array<{
          position: Cesium.Cartesian3
          color: Cesium.Color
        }> = []

        const surfaceNormal = new Cesium.Cartesian3()
        const offsetVector = new Cesium.Cartesian3()
        const offsetPosition = new Cesium.Cartesian3()
        const solidColor = Cesium.Color.CYAN.withAlpha(0.85)

        for (let i = 0; i < totalPoints; i++) {
          const pos = pointsInsidePolygon[i]
          const h = heights[i]

          const color =
            colorMode === 'height'
              ? Cesium.Color.fromHsl(
                  0.6 * (1.0 - Math.min(h / heightRange, 1.0)),
                  1.0,
                  0.5,
                ).withAlpha(0.9)
              : solidColor

          let position = pos
          if (Math.abs(zOffset) > 0.01) {
            Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(
              pos,
              surfaceNormal,
            )
            Cesium.Cartesian3.multiplyByScalar(
              surfaceNormal,
              zOffset,
              offsetVector,
            )
            Cesium.Cartesian3.add(pos, offsetVector, offsetPosition)
            position = offsetPosition.clone()
          }

          preparedPoints.push({ position, color })
        }

        const prepDuration = performance.now() - prepStartTime
        console.log(
          `[VolumePointCloud] Pre-calculation completed: ${totalPoints} points in ${prepDuration.toFixed(2)}ms`,
        )

        if (cancelled) return

        // 7. Create collection and render in chunks
        const collection = viewer.scene.primitives.add(
          new Cesium.PointPrimitiveCollection(),
        )
        localCollection = collection

        const renderStartTime = performance.now()
        let i = 0

        const tick = () => {
          // Check cancelled in every chunk tick
          if (cancelled || !collection || viewer.isDestroyed()) return

          const end = Math.min(i + CHUNK_SIZE, totalPoints)
          for (; i < end; i++) {
            const { position, color } = preparedPoints[i]
            collection.add({
              position,
              color,
              pixelSize: POINT_CLOUD_PIXEL_SIZE,
            })
          }

          if (i < totalPoints) {
            requestAnimationFrame(tick)
          } else {
            // All points added
            const renderDuration = performance.now() - renderStartTime
            const totalDuration = performance.now() - prepStartTime
            console.log(
              `[VolumePointCloud] Render completed: ${totalPoints} points in ${renderDuration.toFixed(2)}ms (${(totalPoints / (renderDuration / 1000)).toFixed(0)} points/sec), total: ${totalDuration.toFixed(2)}ms`,
            )
            onCompleteRef.current?.(0, polygonArea)
          }
        }

        tick()
      } catch (err) {
        console.error('[VolumePointCloud] computePoints error:', err)
        // Still call callback to reset button even on error
        try {
          const cartos = points.map(p => Cesium.Cartographic.fromCartesian(p))
          const lonLats = cartos.map(c => [
            Cesium.Math.toDegrees(c.longitude),
            Cesium.Math.toDegrees(c.latitude),
          ])
          const polygonGeojson = turf.polygon([[...lonLats, lonLats[0]]])
          const polygonArea = turf.area(polygonGeojson)
          onCompleteRef.current?.(0, polygonArea)
        } catch {
          onCompleteRef.current?.(0, 0)
        }
      }
    }

    run()

    // ── Cleanup ──
    return () => {
      cancelled = true
      if (localCollection && !viewer.isDestroyed()) {
        try {
          viewer.scene.primitives.remove(localCollection)
        } catch {
          /* ignore */
        }
      }
    }
  }, [viewer, points, config])

  return null
}
