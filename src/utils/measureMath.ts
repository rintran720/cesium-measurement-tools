import * as Cesium from "cesium";
import * as turf from "@turf/turf";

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

  // Return Cartesian3 with the height of the first point to prevent the label from sinking
  return Cesium.Cartesian3.fromDegrees(
    lng,
    lat,
    Cesium.Cartographic.fromCartesian(points[0]).height
  );
};
