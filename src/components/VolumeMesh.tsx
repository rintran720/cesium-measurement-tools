import React, { useEffect, useRef } from 'react'
import * as Cesium from 'cesium'
import * as turf from '@turf/turf'
import type { VolumeRenderConfig } from './MeasurementContext'
import {
  MAX_VERTICES,
  CLAMP_BATCH_SIZE,
  GRID_CHUNK_ROWS,
} from '../constants/measure'
import {
  loadElevationRaster,
  sampleHeightsFromRaster,
} from '../utils/elevationRaster'

/** Yield to main thread - allows Cesium to render frames without blocking */
const yieldToMain = (): Promise<void> =>
  new Promise(resolve => {
    if (typeof requestIdleCallback !== 'undefined') {
      requestIdleCallback(() => resolve(), { timeout: 16 })
    } else {
      requestAnimationFrame(() => setTimeout(resolve, 0))
    }
  })

interface VolumeMeshProps {
  viewer: Cesium.Viewer
  points: Cesium.Cartesian3[]
  config: VolumeRenderConfig
  onCalculationComplete?: (volume: number, area: number) => void
}

/**
 * VolumeMesh: Computes volume grid, builds a colored triangle mesh,
 * and adds it to the Cesium scene.
 *
 * Uses closure-scoped `cancelled` flag to safely handle React Strict Mode
 * double-mount and async cleanup without orphaning primitives.
 */
export const VolumeMesh: React.FC<VolumeMeshProps> = ({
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
    // ── Closure-scoped state ──
    let cancelled = false
    let localPrimitive: Cesium.Primitive | null = null

    const run = async () => {
      if (!points || points.length < 3) {
        onCompleteRef.current?.(0, 0)
        return
      }

      try {
        console.time('VolumeCalculation')
        const { gridDensity, elevationRasterUrl, colorMode, zOffset } = config
        console.log('[VolumeMesh] Start:', {
          points: points.length,
          gridDensity,
        })

        // --- 1. Geometry Prep: Convex hull of polygon ---
        const cartographics = points.map(p =>
          Cesium.Cartographic.fromCartesian(p),
        )
        const lonLats = cartographics.map(c => [
          Cesium.Math.toDegrees(c.longitude),
          Cesium.Math.toDegrees(c.latitude),
        ])
        const trueMinHeight = Math.min(...cartographics.map(c => c.height))

        const pointFeatures = turf.featureCollection(
          lonLats.map(c => turf.point(c)),
        )
        const convexHullPolygon = turf.convex(pointFeatures)
        const polygonGeojson =
          convexHullPolygon ?? turf.polygon([[...lonLats, lonLats[0]]])
        const bbox = turf.bbox(polygonGeojson)
        const polygonArea = turf.area(polygonGeojson)

        if (cancelled) return

        // --- 2. Grid Generation ---
        const minLon = bbox[0]
        const minLat = bbox[1]
        const maxLon = bbox[2]
        const maxLat = bbox[3]

        const centerLatRad = Cesium.Math.toRadians((minLat + maxLat) / 2)
        const latStep = gridDensity / 111111
        const lonStep = gridDensity / (111111 * Math.cos(centerLatRad))

        const cols = Math.floor((maxLon - minLon) / lonStep) + 1
        const rows = Math.floor((maxLat - minLat) / latStep) + 1
        console.log('[VolumeMesh] Grid:', {
          rows,
          cols,
          totalCells: rows * cols,
          polygonArea: polygonArea.toFixed(1),
          trueMinHeight: trueMinHeight.toFixed(2),
        })

        if (rows * cols > MAX_VERTICES) {
          onCompleteRef.current?.(0, polygonArea)
          return
        }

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

        // --- 3. Sample heights ---
        const ellipsoid = viewer.scene.globe.ellipsoid
        let updatedCartesians: (Cesium.Cartesian3 | undefined)[]

        if (elevationRasterUrl) {
          console.log('[VolumeMesh] Using elevation raster')
          const raster = await loadElevationRaster(elevationRasterUrl)
          updatedCartesians = sampleHeightsFromRaster(
            raster,
            gridPointsCarto,
            ellipsoid,
          )
        } else {
          console.log(
            '[VolumeMesh] Using Cesium clampToHeight, gridPoints:',
            gridPointsCarto.length,
          )
          const sampleCartesians = gridPointsCarto.map(c =>
            Cesium.Cartographic.toCartesian(c, ellipsoid),
          )
          updatedCartesians = []
          for (let i = 0; i < sampleCartesians.length; i += CLAMP_BATCH_SIZE) {
            const batch = sampleCartesians.slice(i, i + CLAMP_BATCH_SIZE)
            const batchResult =
              await viewer.scene.clampToHeightMostDetailed(batch)
            updatedCartesians.push(...batchResult)
            await yieldToMain()
            if (cancelled) return
          }
        }

        if (cancelled) return

        // --- 4. Data Packing (vertex positions + heights) ---
        const validCount = updatedCartesians.length
        const positions = new Float64Array(validCount * 3)
        const heights = new Float32Array(validCount)
        let vertexCount = 0
        let maxHeightRel = 0
        const areaPerCell = gridDensity * gridDensity

        let cartIdx = 0
        const centerSum = new Cesium.Cartesian3()

        for (let rStart = 0; rStart < rows; rStart += GRID_CHUNK_ROWS) {
          const rEnd = Math.min(rStart + GRID_CHUNK_ROWS, rows)
          for (let r = rStart; r < rEnd; r++) {
            for (let c = 0; c < cols; c++) {
              const flatIdx = r * cols + c
              if (gridMap[flatIdx] === -2) {
                const cartesian = updatedCartesians[cartIdx++]
                if (Cesium.defined(cartesian)) {
                  const carto = Cesium.Cartographic.fromCartesian(cartesian)
                  if (carto.height < trueMinHeight) {
                    gridMap[flatIdx] = -1
                    continue
                  }
                  const heightDiff = carto.height - trueMinHeight
                  if (heightDiff > 0.01) {
                    if (heightDiff > maxHeightRel) maxHeightRel = heightDiff
                    heights[vertexCount] = heightDiff
                    positions[vertexCount * 3] = cartesian.x
                    positions[vertexCount * 3 + 1] = cartesian.y
                    positions[vertexCount * 3 + 2] = cartesian.z
                    Cesium.Cartesian3.add(centerSum, cartesian, centerSum)
                    gridMap[flatIdx] = vertexCount++
                  } else {
                    gridMap[flatIdx] = -1
                  }
                } else {
                  gridMap[flatIdx] = -1
                }
              }
            }
          }
          await yieldToMain()
          if (cancelled) return
        }

        // --- 5. Volume & Triangulation ---
        const maxIndices = (rows - 1) * (cols - 1) * 6
        const indicesTemp = new Uint32Array(maxIndices)
        let indexCount = 0
        let calculatedVolume = 0

        for (let rStart = 0; rStart < rows - 1; rStart += GRID_CHUNK_ROWS) {
          const rEnd = Math.min(rStart + GRID_CHUNK_ROWS, rows - 1)
          for (let r = rStart; r < rEnd; r++) {
            for (let c = 0; c < cols - 1; c++) {
              const idx = r * cols + c
              const tl = gridMap[idx]
              const tr = gridMap[idx + 1]
              const bl = gridMap[idx + cols]
              const br = gridMap[idx + cols + 1]
              if (tl !== -1 && tr !== -1 && bl !== -1 && br !== -1) {
                const avgHeight =
                  (heights[tl] + heights[tr] + heights[bl] + heights[br]) / 4
                calculatedVolume += areaPerCell * avgHeight

                indicesTemp[indexCount++] = tl
                indicesTemp[indexCount++] = bl
                indicesTemp[indexCount++] = tr
                indicesTemp[indexCount++] = tr
                indicesTemp[indexCount++] = bl
                indicesTemp[indexCount++] = br
              }
            }
          }
          await yieldToMain()
          if (cancelled) return
        }

        // Trim arrays
        const finalIndices = indicesTemp.subarray(0, indexCount)
        const finalPositions = positions.subarray(0, vertexCount * 3)
        const finalHeights = heights.subarray(0, vertexCount)

        if (indexCount === 0 || indexCount % 3 !== 0 || vertexCount < 3) {
          console.warn('[VolumeMesh] No valid mesh:', {
            vertexCount,
            indexCount,
            calculatedVolume: calculatedVolume.toFixed(2),
          })
          onCompleteRef.current?.(calculatedVolume, polygonArea)
          return
        }

        // Compute center
        Cesium.Cartesian3.divideByScalar(centerSum, vertexCount, centerSum)

        if (cancelled) return

        // --- 6. Build colors ---
        const colors = new Uint8Array(finalHeights.length * 4)
        const heightRange = Math.max(maxHeightRel, 1.0)

        for (let i = 0; i < finalHeights.length; i++) {
          const h = finalHeights[i]
          let r: number, g: number, b: number
          const a = colorMode === 'height' ? 220 : 200
          if (colorMode === 'height') {
            const ratio = Math.min(h / heightRange, 1.0)
            const hue = 0.6 * (1.0 - ratio)
            const color = Cesium.Color.fromHsl(hue, 1.0, 0.5)
            r = Cesium.Color.floatToByte(color.red)
            g = Cesium.Color.floatToByte(color.green)
            b = Cesium.Color.floatToByte(color.blue)
          } else {
            r = 0
            g = 255
            b = 255
          }
          colors[i * 4] = r
          colors[i * 4 + 1] = g
          colors[i * 4 + 2] = b
          colors[i * 4 + 3] = a
        }

        // --- 7. Create geometry and primitive ---
        const positionsAsNumbers = finalPositions as unknown as number[]
        let geometry = new Cesium.Geometry({
          attributes: {
            position: new Cesium.GeometryAttribute({
              componentDatatype: Cesium.ComponentDatatype.DOUBLE,
              componentsPerAttribute: 3,
              values: finalPositions,
            }),
            color: new Cesium.GeometryAttribute({
              componentDatatype: Cesium.ComponentDatatype.UNSIGNED_BYTE,
              componentsPerAttribute: 4,
              values: colors,
              normalize: true,
            }),
          } as Cesium.GeometryAttributes,
          indices: finalIndices,
          primitiveType: Cesium.PrimitiveType.TRIANGLES,
          boundingSphere: Cesium.BoundingSphere.fromVertices(positionsAsNumbers),
        })

        geometry = Cesium.GeometryPipeline.computeNormal(geometry)

        if (cancelled) return

        const primitive = new Cesium.Primitive({
          geometryInstances: new Cesium.GeometryInstance({
            geometry,
            modelMatrix: Cesium.Matrix4.IDENTITY.clone(),
          }),
          asynchronous: false,
          appearance: new Cesium.PerInstanceColorAppearance({
            translucent: true,
            flat: false,
            closed: false,
            faceForward: true,
          }),
        })

        if (cancelled || viewer.isDestroyed()) return

        // Add to scene
        localPrimitive = primitive
        viewer.scene.primitives.add(primitive)

        // Apply zOffset
        if (Math.abs(zOffset) > 0.01) {
          const surfaceNormal = new Cesium.Cartesian3()
          Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(
            centerSum,
            surfaceNormal,
          )
          const translation = Cesium.Cartesian3.multiplyByScalar(
            surfaceNormal,
            zOffset,
            new Cesium.Cartesian3(),
          )
          primitive.modelMatrix = Cesium.Matrix4.fromTranslation(translation)
        }

        console.timeEnd('VolumeCalculation')
        console.log('[VolumeMesh] Done:', {
          vertexCount,
          indexCount,
          triangles: indexCount / 3,
          volume: calculatedVolume.toFixed(2),
          maxHeight: maxHeightRel.toFixed(2),
        })

        onCompleteRef.current?.(calculatedVolume, polygonArea)
      } catch (err) {
        console.error('Volume calc error', err)
        onCompleteRef.current?.(0, 0)
      }
    }

    run()

    // ── Cleanup ──
    // Runs on unmount, dependency change, or Strict Mode re-run.
    // Only touches THIS run's closure variables, so concurrent runs don't interfere.
    return () => {
      cancelled = true
      if (localPrimitive && !viewer.isDestroyed()) {
        try {
          viewer.scene.primitives.remove(localPrimitive)
        } catch {
          /* ignore */
        }
      }
    }
  }, [points, viewer, config])

  return null
}
