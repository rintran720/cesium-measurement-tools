import * as Cesium from "cesium";
import * as turf from "@turf/turf";
import { CLAMP_BATCH_SIZE } from "../constants/measure";

// Helper function to convert Cesium Cartesian3 to Turf Point (Longitude, Latitude)
const toTurfCoords = (points: Cesium.Cartesian3[]) => {
  return points.map((p) => {
    const cartographic = Cesium.Cartographic.fromCartesian(p);
    return [
      Cesium.Math.toDegrees(cartographic.longitude),
      Cesium.Math.toDegrees(cartographic.latitude),
    ];
  });
};

/**
 * Calculate Distance (DISTANCE)
 * Turf uses Haversine or Vincenty algorithm for high accuracy on the sphere
 */
export const calculateTurfDistance = (points: Cesium.Cartesian3[]): number => {
  if (points.length < 2) return 0;
  const line = turf.lineString(toTurfCoords(points));
  return turf.length(line, { units: "meters" });
};

/**
 * Calculate Area (AREA)
 * Ensure correct calculation for complex polygons, automatically closing the ring
 */
export const calculateTurfArea = (points: Cesium.Cartesian3[]): number => {
  if (points.length < 3) return 0;
  const coords = toTurfCoords(points);
  coords.push(coords[0]); // Close the ring
  const polygon = turf.polygon([coords]);
  return turf.area(polygon); // Return square meters
};

/**
 * Find Label Position (INNER POINT)
 * Solve concave polygons, U-shaped, crescent-shaped
 */
export const getPolygonInnerPoint = (
  points: Cesium.Cartesian3[]
): Cesium.Cartesian3 => {
  if (!points || points.length === 0) return new Cesium.Cartesian3();
  if (points.length < 3) return points[points.length - 1];

  const coords = toTurfCoords(points);
  coords.push(coords[0]);
  const polygon = turf.polygon([coords]);

  // 1. Calculate center of mass
  let centerFeature = turf.centerOfMass(polygon);

  // 2. If the center of mass is outside (U-shaped), take a representative point definitely inside
  if (!turf.booleanPointInPolygon(centerFeature, polygon)) {
    centerFeature = turf.pointOnFeature(polygon);
  }

  const [lng, lat] = centerFeature.geometry.coordinates;

  const averageHeight =
    points.reduce(
      (sum, p) => sum + Cesium.Cartographic.fromCartesian(p).height,
      0
    ) / points.length;

  // Return Cartesian3 with the height of the first point to prevent the label from sinking
  return Cesium.Cartesian3.fromDegrees(lng, lat, averageHeight);
};

export const calculateHeightData = (
  p1: Cesium.Cartesian3,
  p2: Cesium.Cartesian3
) => {
  const c1 = Cesium.Cartographic.fromCartesian(p1);
  const c2 = Cesium.Cartographic.fromCartesian(p2);

  // High point and floor point
  const highCarto = c1.height > c2.height ? c1 : c2;
  const floorCarto = c1.height < c2.height ? c1 : c2;

  const highPoint = Cesium.Cartesian3.fromRadians(
    highCarto.longitude,
    highCarto.latitude,
    highCarto.height
  );
  const floorPoint = Cesium.Cartesian3.fromRadians(
    floorCarto.longitude,
    floorCarto.latitude,
    floorCarto.height
  );

  // Projected point: The projection of the high point onto the plane containing the floor point
  const projectedPoint = Cesium.Cartesian3.fromRadians(
    highCarto.longitude,
    highCarto.latitude,
    floorCarto.height
  );

  const height = highCarto.height - floorCarto.height;

  // Calculate the slope at the floor point
  const horizontalDistance = Cesium.Cartesian3.distance(
    floorPoint,
    projectedPoint
  );
  const slopeDeg = Cesium.Math.toDegrees(
    Math.atan2(height, horizontalDistance)
  );

  return { highPoint, floorPoint, projectedPoint, height, slopeDeg };
};

/**
 * Calculates the volume of a convex mound using grid sampling.
 * @param viewer Cesium Viewer instance
 * @param points Array of boundary points
 */
export const calculateVolume = async (
  viewer: Cesium.Viewer,
  points: Cesium.Cartesian3[]
): Promise<number> => {
  if (points.length < 3) return 0;

  // 1. Convert Cartesian to Turf Polygon coordinates (Longitude, Latitude)
  const coordinates = points.map((p) => {
    const cartographic = Cesium.Cartographic.fromCartesian(p);
    return [
      Cesium.Math.toDegrees(cartographic.longitude),
      Cesium.Math.toDegrees(cartographic.latitude),
    ];
  });
  coordinates.push(coordinates[0]); // Close the ring

  const polygon = turf.polygon([coordinates]);

  // 2. Define the Base Plane (Minimum height of clicked points)
  const heights = points.map(
    (p) => Cesium.Cartographic.fromCartesian(p).height
  );
  const baseHeight = Math.min(...heights);

  // 3. Generate a sampling grid (0.5 meter resolution)
  const bbox = turf.bbox(polygon);
  const grid = turf.pointGrid(bbox, 0.5, { units: "meters", mask: polygon });

  if (grid.features.length === 0) return 0;

  // 4. Convert Grid to Cartographic points for height sampling
  const samplePoints = grid.features.map((f) => {
    return Cesium.Cartographic.fromDegrees(
      f.geometry.coordinates[0],
      f.geometry.coordinates[1]
    );
  });

  // 5. Convert Cartographic to Cartesian for scene sampling
  // Fix: Using ellispoid.cartographicToCartesian to avoid Type errors
  const ellipsoid = viewer.scene.globe.ellipsoid;
  const sampleCartesians = samplePoints.map((cp) =>
    Cesium.Cartographic.toCartesian(cp, ellipsoid)
  );

  // 6. Sample detailed heights from 3D Tiles/Terrain
  const updatedCartesians = await viewer.scene.clampToHeightMostDetailed(
    sampleCartesians
  );

  let totalVolume = 0;
  const areaPerCell = 0.5 * 0.5; // Area of a 0.5m x 0.5m cell

  updatedCartesians.forEach((p) => {
    if (!Cesium.defined(p)) return;
    const carto = Cesium.Cartographic.fromCartesian(p);
    const sampledHeight = carto.height;
    // Calculate the height difference from the base plane
    const heightDiff = sampledHeight - baseHeight;

    if (heightDiff > 0) {
      totalVolume += heightDiff * areaPerCell;
    }
  });

  return totalVolume;
};

/**
 * Calculate volume using grid-based method (standard formula used by VolumeMesh and VolumeTile).
 * This is the unified volume calculation method for all volume render modes.
 * 
 * @param gridMap - Int32Array mapping grid cells to height indices (-1 = outside polygon, >= 0 = height index)
 * @param heights - Array of height differences from base (in meters)
 * @param rows - Number of grid rows
 * @param cols - Number of grid columns
 * @param gridDensity - Grid spacing in meters
 * @returns Calculated volume in cubic meters
 */
export const calculateVolumeFromGrid = (
  gridMap: Int32Array,
  heights: number[],
  rows: number,
  cols: number,
  gridDensity: number
): number => {
  const areaPerCell = gridDensity * gridDensity;
  let calculatedVolume = 0;

  // Calculate volume for each cell using average height of 4 corners
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const idx = r * cols + c;
      const tl = gridMap[idx];      // top-left
      const tr = gridMap[idx + 1];  // top-right
      const bl = gridMap[idx + cols]; // bottom-left
      const br = gridMap[idx + cols + 1]; // bottom-right

      // Only calculate volume if all 4 corners have valid heights
      if (tl !== -1 && tr !== -1 && bl !== -1 && br !== -1) {
        // Volume: prism with quad base = area * avg height above base
        const avgHeight = (heights[tl] + heights[tr] + heights[bl] + heights[br]) / 4;
        calculatedVolume += areaPerCell * avgHeight;
      }
    }
  }

  return calculatedVolume;
};

/**
 * Calculate volume using standard grid-based method (same as VolumeMesh/VolumeTile).
 * This function calculates volume independently of rendering.
 * Uses a fixed grid density (0.5m) to ensure consistent volume calculation regardless of rendering settings.
 * 
 * @param viewer - Cesium Viewer instance
 * @param points - Array of boundary points
 * @returns Object with volume (cubic meters) and area (square meters)
 */
export const calculateVolumeStandard = async (
  viewer: Cesium.Viewer,
  points: Cesium.Cartesian3[]
): Promise<{ volume: number; area: number }> => {
  // Use fixed grid density for volume calculation (independent of rendering grid density)
  const VOLUME_CALCULATION_GRID_DENSITY = 0.5; // meters
  if (points.length < 3) {
    return { volume: 0, area: 0 };
  }

  // 1. Convert points to Cartographic and get polygon
  const cartographics = points.map((p) =>
    Cesium.Cartographic.fromCartesian(p)
  );
  const lonLats = cartographics.map((c) => [
    Cesium.Math.toDegrees(c.longitude),
    Cesium.Math.toDegrees(c.latitude),
  ]);
  const trueMinHeight = Math.min(...cartographics.map((c) => c.height));

  const pointFeatures = turf.featureCollection(
    lonLats.map((c) => turf.point(c))
  );
  const convexHullPolygon = turf.convex(pointFeatures);
  const polygonGeojson = convexHullPolygon ?? turf.polygon([[...lonLats, lonLats[0]]]);
  const bbox = turf.bbox(polygonGeojson);
  const polygonArea = turf.area(polygonGeojson);

  // 2. Create grid using fixed density for volume calculation
  const minLon = bbox[0];
  const minLat = bbox[1];
  const maxLon = bbox[2];
  const maxLat = bbox[3];
  const centerLatRad = Cesium.Math.toRadians((minLat + maxLat) / 2);
  const latStep = VOLUME_CALCULATION_GRID_DENSITY / 111111;
  const lonStep = VOLUME_CALCULATION_GRID_DENSITY / (111111 * Math.cos(centerLatRad));
  const cols = Math.floor((maxLon - minLon) / lonStep) + 1;
  const rows = Math.floor((maxLat - minLat) / latStep) + 1;

  const gridPointsCarto: Cesium.Cartographic[] = [];
  const gridMap = new Int32Array(rows * cols).fill(-1);
  const tempPoint = turf.point([0, 0]);

  for (let r = 0; r < rows; r++) {
    const lat = minLat + r * latStep;
    for (let c = 0; c < cols; c++) {
      const lon = minLon + c * lonStep;
      tempPoint.geometry!.coordinates[0] = lon;
      tempPoint.geometry!.coordinates[1] = lat;
      if (turf.booleanPointInPolygon(tempPoint, polygonGeojson)) {
        gridPointsCarto.push(Cesium.Cartographic.fromDegrees(lon, lat));
        gridMap[r * cols + c] = -2;
      }
    }
  }

  if (gridPointsCarto.length === 0) {
    return { volume: 0, area: polygonArea };
  }

  // 3. Sample heights from scene
  const ellipsoid = viewer.scene.globe.ellipsoid;
  const sampleCartesians = gridPointsCarto.map((c) =>
    Cesium.Cartographic.toCartesian(c, ellipsoid)
  );
  const updatedCartesians: (Cesium.Cartesian3 | undefined)[] = [];
  for (let i = 0; i < sampleCartesians.length; i += CLAMP_BATCH_SIZE) {
    const batch = sampleCartesians.slice(i, i + CLAMP_BATCH_SIZE);
    const batchResult = await viewer.scene.clampToHeightMostDetailed(batch);
    updatedCartesians.push(...batchResult);
  }

  // 4. Calculate volume using standard formula
  const heightsArr: number[] = [];
  let vertexCount = 0;
  let cartIdx = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const flatIdx = r * cols + c;
      if (gridMap[flatIdx] === -2) {
        const cartesian = updatedCartesians[cartIdx++];
        if (!Cesium.defined(cartesian)) {
          heightsArr.push(0);
          gridMap[flatIdx] = vertexCount++;
          continue;
        }
        const carto = Cesium.Cartographic.fromCartesian(cartesian);
        // Ensure points with z < polygon minZ are excluded
        if (carto.height < trueMinHeight) {
          heightsArr.push(0);
          gridMap[flatIdx] = vertexCount++;
          continue;
        }
        const heightDiff = carto.height - trueMinHeight;
        const h = heightDiff > 0.01 ? heightDiff : 0;
        heightsArr.push(h);
        gridMap[flatIdx] = vertexCount++;
      }
    }
  }

  const calculatedVolume = calculateVolumeFromGrid(
    gridMap,
    heightsArr,
    rows,
    cols,
    VOLUME_CALCULATION_GRID_DENSITY
  );

  return { volume: calculatedVolume, area: polygonArea };
};
