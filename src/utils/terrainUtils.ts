import * as Cesium from "cesium";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import { point, polygon } from "@turf/helpers";

export interface VolumeResult {
  totalVolume: number; // Cubic meters (m3)
  cutVolume: number; // Volume above base plane
  fillVolume: number; // Volume below base plane
  baseHeight: number; // Meters
  area: number; // Square meters (m2)
}

/**
 * Calculates the volume of a terrain area defined by a polygon
 * @param viewer Cesium Viewer instance
 * @param positions Array of Cartesian3 vertices
 * @param gridSpacing Distance between sample points in meters (default: 10m)
 */
export const calculateVolume = async (
  viewer: Cesium.Viewer,
  positions: Cesium.Cartesian3[],
  gridSpacing: number = 10
): Promise<VolumeResult> => {
  if (positions.length < 3) {
    throw new Error("At least 3 points are required to calculate volume.");
  }

  // 1. Convert Cartesian3 to Cartographic (Radians)
  const cartographicPoints = positions.map((p) =>
    Cesium.Cartographic.fromCartesian(p)
  );

  // 2. Define Turf Polygon for intersection checks
  const turfCoords = cartographicPoints.map((p) => [
    Cesium.Math.toDegrees(p.longitude),
    Cesium.Math.toDegrees(p.latitude),
  ]);
  turfCoords.push(turfCoords[0]); // Close ring
  const turfPoly = polygon([turfCoords]);

  // 3. Determine Bounding Box and Base Height
  const rectangle = Cesium.Rectangle.fromCartographicArray(cartographicPoints);
  const baseHeight = Math.min(...cartographicPoints.map((p) => p.height));

  // 4. Generate Grid Points
  // Approximate meters to radians: 1 degree approx 111,320 meters
  const radSpacing = Cesium.Math.toRadians(gridSpacing / 111320);
  const gridPoints: Cesium.Cartographic[] = [];

  for (let lon = rectangle.west; lon <= rectangle.east; lon += radSpacing) {
    for (let lat = rectangle.south; lat <= rectangle.north; lat += radSpacing) {
      const currentPoint = new Cesium.Cartographic(lon, lat);

      // Convert to Turf Point to check if it's inside our measurement area
      const tPoint = point([
        Cesium.Math.toDegrees(lon),
        Cesium.Math.toDegrees(lat),
      ]);

      if (booleanPointInPolygon(tPoint, turfPoly)) {
        gridPoints.push(currentPoint);
      }
    }
  }

  if (gridPoints.length === 0) {
    throw new Error("Grid spacing is too large for the selected area.");
  }

  // 5. Sample Terrain (Asynchronous)
  // This fetches the actual ground elevation for every point in our grid
  const sampledPoints = await Cesium.sampleTerrainMostDetailed(
    viewer.terrainProvider,
    gridPoints
  );

  // 6. Integration (Summing the volumes of individual cells)
  const cellArea = gridSpacing * gridSpacing;
  let cutVolume = 0; // Volume to be removed (above base)
  let fillVolume = 0; // Volume to be added (below base)

  sampledPoints.forEach((p) => {
    const heightDiff = (p.height || 0) - baseHeight;
    if (heightDiff > 0) {
      cutVolume += heightDiff * cellArea;
    } else {
      fillVolume += Math.abs(heightDiff) * cellArea;
    }
  });

  return {
    totalVolume: cutVolume - fillVolume,
    cutVolume,
    fillVolume,
    baseHeight,
    area: gridPoints.length * cellArea,
  };
};

/**
 * Checks if a Cartographic point is inside a polygon using Turf.js
 * @param targetPoint The point to check (Cartographic/Radians)
 * @param polygonPoints Array of boundary vertices (Cartographic/Radians)
 * @returns boolean
 */
export function isPointInPolygon(
  targetPoint: Cesium.Cartographic,
  polygonPoints: Cesium.Cartographic[]
): boolean {
  if (polygonPoints.length < 3) return false;

  // 1. Convert Cesium point to Turf point (Degrees)
  const turfPoint = point([
    Cesium.Math.toDegrees(targetPoint.longitude),
    Cesium.Math.toDegrees(targetPoint.latitude),
  ]);

  // 2. Convert Cesium polygon points to Turf polygon (Degrees)
  // Turf requires the first and last point to be identical to close the ring
  const coords = polygonPoints.map((p) => [
    Cesium.Math.toDegrees(p.longitude),
    Cesium.Math.toDegrees(p.latitude),
  ]);
  coords.push(coords[0]); // Close the polygon

  const turfPolygon = polygon([coords]);

  // 3. Perform the check
  return booleanPointInPolygon(turfPoint, turfPolygon);
}
