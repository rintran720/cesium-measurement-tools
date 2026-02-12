import React, { useEffect, useRef } from 'react'
import * as Cesium from 'cesium'
import * as turf from '@turf/turf'
import { getPolygonInnerPoint } from '../utils/measureMath'
import type { VolumeRenderConfig } from './MeasurementContext'
import { useCesiumControlOptional } from './CesiumControlContext'
import {
  MAX_VERTICES,
  CLAMP_BATCH_SIZE,
  GRID_CHUNK_ROWS,
} from '../constants/measure'

/** Yield to main thread */
const yieldToMain = (): Promise<void> =>
  new Promise(resolve => {
    if (typeof requestIdleCallback !== 'undefined') {
      requestIdleCallback(() => resolve(), { timeout: 16 })
    } else {
      requestAnimationFrame(() => setTimeout(resolve, 0))
    }
  })

/**
 * Find first Cesium3DTileset in scene and return its URL for cloning
 */
function findTilesetUrl(viewer: Cesium.Viewer): string | undefined {
  const primitives = viewer.scene.primitives
  for (let i = 0; i < primitives.length; i++) {
    const p = primitives.get(i)
    if (p instanceof Cesium.Cesium3DTileset) {
      const tileset = p as Cesium.Cesium3DTileset
      const tilesetWithUrl = tileset as unknown as {
        url?: string
        resource?: { getUrlComponent?: (includeQuery: boolean) => string }
      }
      const url =
        tilesetWithUrl.url ?? tilesetWithUrl.resource?.getUrlComponent?.(true)
      if (url && typeof url === 'string') return url
    }
  }
  return undefined
}

interface VolumeTileProps {
  viewer: Cesium.Viewer
  points: Cesium.Cartesian3[]
  config: VolumeRenderConfig
  onCalculationComplete?: (volume: number, area: number) => void
}

/**
 * VolumeTile: Clones 3D tiles within polygon (inverse clipping).
 * Auto-finds tileset from scene. Volume = grid sampling + clampToHeight (terrain + 3D tiles).
 *
 * Uses closure-scoped `cancelled` flag to safely handle React Strict Mode
 * double-mount and async cleanup without orphaning tilesets.
 */
export const VolumeTile: React.FC<VolumeTileProps> = ({
  viewer,
  points,
  config,
  onCalculationComplete,
}) => {
  const registerTileset = useCesiumControlOptional()?.registerTileset

  // Stable callback ref – avoids re-running the effect when parent re-renders
  const onCompleteRef = useRef(onCalculationComplete)
  useEffect(() => {
    onCompleteRef.current = onCalculationComplete
  }, [onCalculationComplete])

  useEffect(() => {
    // ── Closure-scoped state ──
    // Each effect run gets its own `cancelled` flag. When React cleans up
    // (unmount, dependency change, or Strict Mode re-run), `cancelled` is
    // set to true so any in-flight async work stops and doesn't leak.
    let cancelled = false
    let localTileset: Cesium.Cesium3DTileset | null = null
    let localUnregister: (() => void) | undefined

    const run = async () => {
      if (!points || points.length < 3) {
        onCompleteRef.current?.(0, 0)
        return
      }

      try {
        console.time('VolumeTile')

        // 1. Auto-find tileset URL from scene (or use config fallback)
        const tilesetUrl = findTilesetUrl(viewer) ?? config.tilesetUrl?.trim()
        if (!tilesetUrl) {
          console.warn(
            '[VolumeTile] No tileset in scene and no tilesetUrl in config',
          )
          onCompleteRef.current?.(0, 0)
          return
        }
        console.log(
          '[VolumeTile] Using tileset:',
          tilesetUrl.substring(0, 60) + '...',
        )

        // 2. Convex hull + geometry
        const lonLats = points.map(p => {
          const c = Cesium.Cartographic.fromCartesian(p)
          return [
            Cesium.Math.toDegrees(c.longitude),
            Cesium.Math.toDegrees(c.latitude),
          ]
        })
        const trueMinHeight = Math.min(
          ...points.map(p => Cesium.Cartographic.fromCartesian(p).height),
        )

        const pointFeatures = turf.featureCollection(
          lonLats.map(c => turf.point(c)),
        )
        const convexHullPolygon = turf.convex(pointFeatures)
        const ringCoords = convexHullPolygon
          ? convexHullPolygon.geometry.coordinates[0]
          : [...lonLats, lonLats[0]]
        const polygonGeojson = turf.polygon([ringCoords])
        const polygonArea = turf.area(polygonGeojson)
        const bbox = turf.bbox(polygonGeojson)

        if (cancelled) return

        const gridDensity = config.gridDensity ?? 0.5
        const minLon = bbox[0]
        const minLat = bbox[1]
        const maxLon = bbox[2]
        const maxLat = bbox[3]
        const centerLatRad = Cesium.Math.toRadians((minLat + maxLat) / 2)
        const latStep = gridDensity / 111111
        const lonStep = gridDensity / (111111 * Math.cos(centerLatRad))
        const cols = Math.floor((maxLon - minLon) / lonStep) + 1
        const rows = Math.floor((maxLat - minLat) / latStep) + 1

        if (rows * cols > MAX_VERTICES) {
          onCompleteRef.current?.(0, polygonArea)
          return
        }

        // 3. Grid within convex hull
        const gridPointsCarto: Cesium.Cartographic[] = []
        const gridMap = new Int32Array(rows * cols).fill(-1)
        const tempPoint = turf.point([0, 0])

        for (let rStart = 0; rStart < rows; rStart += GRID_CHUNK_ROWS) {
          const rEnd = Math.min(rStart + GRID_CHUNK_ROWS, rows)
          for (let r = rStart; r < rEnd; r++) {
            const lat = minLat + r * latStep
            for (let c = 0; c < cols; c++) {
              const lon = minLon + c * lonStep
              tempPoint.geometry!.coordinates[0] = lon
              tempPoint.geometry!.coordinates[1] = lat
              if (turf.booleanPointInPolygon(tempPoint, polygonGeojson)) {
                gridPointsCarto.push(Cesium.Cartographic.fromDegrees(lon, lat))
                gridMap[r * cols + c] = -2
              }
            }
          }
          await yieldToMain()
          if (cancelled) return
        }

        if (gridPointsCarto.length === 0) {
          onCompleteRef.current?.(0, polygonArea)
          return
        }

        // 4. Sample heights from scene (terrain + 3D tiles)
        const ellipsoid = viewer.scene.globe.ellipsoid
        const sampleCartesians = gridPointsCarto.map(c =>
          Cesium.Cartographic.toCartesian(c, ellipsoid),
        )
        const updatedCartesians: (Cesium.Cartesian3 | undefined)[] = []
        for (let i = 0; i < sampleCartesians.length; i += CLAMP_BATCH_SIZE) {
          const batch = sampleCartesians.slice(i, i + CLAMP_BATCH_SIZE)
          const batchResult =
            await viewer.scene.clampToHeightMostDetailed(batch)
          updatedCartesians.push(...batchResult)
          await yieldToMain()
          if (cancelled) return
        }

        // 5. Volume per cell (same formula as VolumeMesh)
        const areaPerCell = gridDensity * gridDensity
        const heightsArr: number[] = []
        let vertexCount = 0
        let cartIdx = 0

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const flatIdx = r * cols + c
            if (gridMap[flatIdx] === -2) {
              const cartesian = updatedCartesians[cartIdx++]
              const heightDiff = Cesium.defined(cartesian)
                ? Cesium.Cartographic.fromCartesian(cartesian).height -
                  trueMinHeight
                : 0
              const h = heightDiff > 0.01 ? heightDiff : 0
              heightsArr.push(h)
              gridMap[flatIdx] = vertexCount++
            }
          }
        }

        let calculatedVolume = 0
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const idx = r * cols + c
            const tl = gridMap[idx]
            const tr = gridMap[idx + 1]
            const bl = gridMap[idx + cols]
            const br = gridMap[idx + cols + 1]
            if (tl !== -1 && tr !== -1 && bl !== -1 && br !== -1) {
              const avgH =
                (heightsArr[tl] +
                  heightsArr[tr] +
                  heightsArr[bl] +
                  heightsArr[br]) /
                4
              calculatedVolume += areaPerCell * avgH
            }
          }
        }

        if (cancelled) return

        // 6. Load & add clipped tileset
        const tileset = await Cesium.Cesium3DTileset.fromUrl(tilesetUrl)

        // Check if cancelled while awaiting (Strict Mode cleanup may have run)
        if (cancelled) {
          tileset.destroy()
          return
        }

        const hullPositions = ringCoords
          .slice(0, -1)
          .map((c: number[]) => Cesium.Cartesian3.fromDegrees(c[0], c[1]))
        const clippingPolygons = new Cesium.ClippingPolygonCollection({
          polygons: [new Cesium.ClippingPolygon({ positions: hullPositions })],
          inverse: true,
        })
        tileset.clippingPolygons = clippingPolygons

        // Apply zOffset
        const zOffset = config.zOffset ?? 0
        if (Math.abs(zOffset) > 0.01) {
          const centerPos = getPolygonInnerPoint(points)
          const surfaceNormal = new Cesium.Cartesian3()
          Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(centerPos, surfaceNormal)
          const offsetVector = Cesium.Cartesian3.multiplyByScalar(
            surfaceNormal,
            zOffset,
            new Cesium.Cartesian3(),
          )
          tileset.modelMatrix = Cesium.Matrix4.fromTranslation(offsetVector)
        }

        // Store in closure-local variable for cleanup, then add to scene
        localTileset = tileset
        viewer.scene.primitives.add(tileset)
        localUnregister = registerTileset?.(tileset, {
          name: 'Volume Tile (clipped)',
        })

        console.timeEnd('VolumeTile')
        console.log('[VolumeTile] Done:', {
          volume: calculatedVolume.toFixed(2),
          area: polygonArea.toFixed(1),
        })

        onCompleteRef.current?.(calculatedVolume, polygonArea)
      } catch (err) {
        console.error('[VolumeTile] Error:', err)
        onCompleteRef.current?.(0, 0)
      }
    }

    run()

    // ── Cleanup ──
    // Runs on unmount, dependency change, or Strict Mode re-run.
    // Only touches THIS run's closure variables, so concurrent runs don't interfere.
    return () => {
      cancelled = true

      // 1. Unregister from CesiumControlContext
      if (localUnregister) {
        try {
          localUnregister()
        } catch {
          /* ignore */
        }
      }

      // 2. Remove from scene and destroy
      if (localTileset) {
        if (!viewer.isDestroyed() && viewer.scene) {
          try {
            viewer.scene.primitives.remove(localTileset)
          } catch {
            /* ignore */
          }
        }
        try {
          if (!localTileset.isDestroyed()) localTileset.destroy()
        } catch {
          /* ignore */
        }
      }
    }
  }, [points, viewer, config, registerTileset])

  return null
}
