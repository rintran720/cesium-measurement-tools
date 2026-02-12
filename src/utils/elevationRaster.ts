import { fromUrl } from 'geotiff'
import * as Cesium from 'cesium'

/**
 * Elevation raster source from GeoTIFF (DSM/DTM).
 * Samples height at lon/lat - much faster than Cesium clampToHeight for many points.
 *
 * Supports WGS84 (EPSG:4326) and common projected CRS.
 * For projected rasters, install proj4 + geotiff-geokeys-to-proj4 for reprojection.
 */
export interface ElevationRasterSource {
  /** Sample height at lon (degrees), lat (degrees). Returns meters or undefined if outside extent. */
  sampleHeight(lonDeg: number, latDeg: number): number | undefined
  /** Check if point is within raster extent */
  contains(lonDeg: number, latDeg: number): boolean
  /** Bounding box [minLon, minLat, maxLon, maxLat] in degrees */
  getBbox(): [number, number, number, number]
}

interface RasterData {
  data: Float32Array | Int16Array | Int32Array | Uint16Array
  width: number
  height: number
  bbox: [number, number, number, number] // [minX, minY, maxX, maxY]
  noDataValue?: number
}

/**
 * Load elevation raster from GeoTIFF URL.
 * Works best with WGS84 (EPSG:4326) rasters. For projected CRS, reprojection may be needed.
 */
export async function loadElevationRaster(
  url: string,
): Promise<ElevationRasterSource> {
  console.log('[ElevationRaster] Loading from:', url)
  const tiff = await fromUrl(url)
  const image = await tiff.getImage(0)

  const width = image.getWidth()
  const height = image.getHeight()
  const bbox = image.getBoundingBox() as [number, number, number, number]
  const [minX, minY, maxX, maxY] = bbox

  console.log('[ElevationRaster] Loaded:', {
    width,
    height,
    bbox: [minX.toFixed(4), minY.toFixed(4), maxX.toFixed(4), maxY.toFixed(4)],
    noDataValue: image.getGDALNoData?.() ?? 'none',
  })

  const rasters = await image.readRasters({
    samples: [0],
    interleave: false,
  })
  const rasterResult = rasters as {
    0?: Float32Array | Int16Array | Int32Array | Uint16Array
    width?: number
    height?: number
  }
  const data = (rasterResult[0] ?? rasterResult) as
    | Float32Array
    | Int16Array
    | Int32Array
    | Uint16Array

  const noDataValue = image.getGDALNoData?.() ?? undefined

  const rasterData: RasterData = {
    data,
    width,
    height,
    bbox,
    noDataValue,
  }

  return createElevationSource(rasterData)
}

function createElevationSource(raster: RasterData): ElevationRasterSource {
  const [minX, minY, maxX, maxY] = raster.bbox
  const { data, width, height, noDataValue } = raster

  return {
    sampleHeight(lonDeg: number, latDeg: number): number | undefined {
      if (!this.contains(lonDeg, latDeg)) return undefined

      const pixelX = Math.floor(((lonDeg - minX) / (maxX - minX)) * width)
      const pixelY = Math.floor(((maxY - latDeg) / (maxY - minY)) * height)
      const idx = Math.min(pixelY * width + pixelX, data.length - 1)
      const value = data[idx]

      if (noDataValue !== undefined && value === noDataValue) return undefined
      if (typeof value === 'number' && !Number.isFinite(value)) return undefined

      return Number(value)
    },

    contains(lonDeg: number, latDeg: number): boolean {
      return (
        lonDeg >= minX && lonDeg <= maxX && latDeg >= minY && latDeg <= maxY
      )
    },

    getBbox(): [number, number, number, number] {
      return [...raster.bbox]
    },
  }
}

/**
 * Sample heights for multiple Cartographic points from raster.
 * Returns array of Cartesian3 (with height from raster) or undefined for out-of-extent.
 */
export function sampleHeightsFromRaster(
  raster: ElevationRasterSource,
  points: Cesium.Cartographic[],
  _ellipsoid?: Cesium.Ellipsoid,
): (Cesium.Cartesian3 | undefined)[] {
  const result = points.map(c => {
    const lonDeg = Cesium.Math.toDegrees(c.longitude)
    const latDeg = Cesium.Math.toDegrees(c.latitude)
    const height = raster.sampleHeight(lonDeg, latDeg)
    if (height === undefined) return undefined
    return Cesium.Cartesian3.fromRadians(c.longitude, c.latitude, height)
  })
  const validCount = result.filter(r => r !== undefined).length
  console.log('[ElevationRaster] Sampled:', {
    total: points.length,
    valid: validCount,
    invalid: points.length - validCount,
  })
  return result
}
