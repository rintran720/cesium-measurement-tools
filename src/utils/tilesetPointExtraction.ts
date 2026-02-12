import * as Cesium from "cesium";
import * as turf from "@turf/turf";

/**
 * Main function: find all points on 3D Tiles within the polygon region
 */
export async function getPointsInPolygonOnTileset(
  tileset: Cesium.Cesium3DTileset,
  polygonCoords: Cesium.Cartographic[],
): Promise<Cesium.Cartesian3[]> {
  const results: Cesium.Cartesian3[] = [];
  
  if (!polygonCoords || polygonCoords.length < 3) {
    return results;
  }

  const minZ = Math.min(...polygonCoords.map((p) => p.height));
  const polygonRectangle =
    Cesium.Rectangle.fromCartographicArray(polygonCoords);

  try {
    // Access private API safely via type assertion
    const selectedTiles = (tileset as any)._selectedTiles as any[];

    if (!selectedTiles || selectedTiles.length === 0) {
      return results;
    }

    for (const tile of selectedTiles) {
      // 1. Filter tile by spatial extent
      if (!tileIntersectsPolygon(tile, polygonRectangle)) continue;

      const content = tile.content;
      const model = content._model || content._contentModel;

      if (model && model.sceneGraph) {
        // 2. Extract vertices from mesh (including vertical walls)
        const worldPoints = extractPositionsWithTransform(
          model,
          tile.computedTransform,
        );

        for (const pos of worldPoints) {
          const carto = Cesium.Cartographic.fromCartesian(pos);

          // 3. Check: inside XY polygon and Z >= minZ
          if (carto.height >= minZ && isPointInPolygon(carto, polygonCoords)) {
            results.push(pos);
          }
        }
      }
    }
  } catch (err) {
    console.warn(
      "[tilesetPointExtraction] Error extracting points from tileset:",
      err,
    );
  }
  
  // Final filter: ensure points with z < minZ are excluded (double-check)
  return results.filter((pos) => {
    const carto = Cesium.Cartographic.fromCartesian(pos);
    return carto.height >= minZ;
  });
}

export function tileIntersectsPolygon(
  tile: any,
  polygonRectangle: Cesium.Rectangle,
): boolean {
  if (!tile || !tile.boundingVolume) return false;

  try {
    // Check if tile has rectangle property directly
    if (tile.rectangle) {
      return !!Cesium.Rectangle.intersection(tile.rectangle, polygonRectangle);
    }

    // BoundingVolume may be OrientedBoundingBox, BoundingSphere, or BoundingRegion
    const bv = tile.boundingVolume.boundingVolume;
    if (!bv) return false;

    const tileRect = bv.rectangle || (bv instanceof Cesium.Rectangle ? bv : null);

    if (tileRect) {
      return !!Cesium.Rectangle.intersection(tileRect, polygonRectangle);
    }

    // Fallback for BoundingSphere: check if center lies inside polygon extent
    if (tile.boundingSphere) {
      const center = Cesium.Cartographic.fromCartesian(
        tile.boundingSphere.center,
      );
      return Cesium.Rectangle.contains(polygonRectangle, center);
    }
  } catch (err) {
    console.warn("[tilesetPointExtraction] Error checking tile intersection:", err);
  }

  return false;
}

export function extractPositionsWithTransform(
  model: any,
  tileMatrix: Cesium.Matrix4,
): Cesium.Cartesian3[] {
  const positions: Cesium.Cartesian3[] = [];

  try {
    if (!model || !model.sceneGraph || !model.sceneGraph._components) {
      return positions;
    }

    const nodes = model.sceneGraph._components.nodes;
    if (!nodes || !Array.isArray(nodes)) {
      return positions;
    }

    nodes.forEach((node: any) => {
      if (!node || !node.worldMatrix || !node.primitives) return;

      const worldMatrix = Cesium.Matrix4.multiply(
        tileMatrix,
        node.worldMatrix,
        new Cesium.Matrix4(),
      );

      if (!Array.isArray(node.primitives)) return;

      node.primitives.forEach((primitive: any) => {
        if (!primitive || !primitive.attributes) return;

        const posAttr = primitive.attributes.find(
          (a: any) => a && a.name === "POSITION",
        );
        if (posAttr && posAttr.typedArray) {
          const data = posAttr.typedArray;
          for (let i = 0; i < data.length; i += 3) {
            const localPos = new Cesium.Cartesian3(
              data[i],
              data[i + 1],
              data[i + 2],
            );
            const worldPos = Cesium.Matrix4.multiplyByPoint(
              worldMatrix,
              localPos,
              new Cesium.Cartesian3(),
            );
            positions.push(worldPos);
          }
        }
      });
    });
  } catch (err) {
    console.warn(
      "[tilesetPointExtraction] Error extracting positions from model:",
      err,
    );
  }

  return positions;
}

export function isPointInPolygon(
  point: Cesium.Cartographic,
  polygon: Cesium.Cartographic[],
): boolean {
  if (!point || !polygon || polygon.length < 3) {
    return false;
  }

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].longitude,
      yi = polygon[i].latitude;
    const xj = polygon[j].longitude,
      yj = polygon[j].latitude;
    
    // Ray casting algorithm
    const intersect =
      yi > point.latitude !== yj > point.latitude &&
      point.longitude < ((xj - xi) * (point.latitude - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Fallback: Use clampToHeightMostDetailed for point extraction
 * This is more stable but may miss some wall points
 * @param viewer Cesium Viewer instance
 * @param polygonPoints Array of Cartesian3 polygon vertices
 * @param gridDensity Grid spacing in meters (default: 0.5)
 * @param clampBatchSize Batch size for clamp operations (default: 800)
 */
export async function findPointsUsingClamp(
  viewer: Cesium.Viewer,
  polygonPoints: Cesium.Cartesian3[],
  gridDensity: number = 0.5,
  clampBatchSize: number = 800,
): Promise<Cesium.Cartesian3[]> {
  const scene = viewer.scene;
  if (!scene) return [];

  const cartos = polygonPoints.map((p) =>
    Cesium.Cartographic.fromCartesian(p),
  );
  const minZ = Math.min(...cartos.map((c) => c.height));

  // Create bounding box and grid using turf
  const lonLats = cartos.map((c) => [
    Cesium.Math.toDegrees(c.longitude),
    Cesium.Math.toDegrees(c.latitude),
  ]);
  const polygonGeojson = turf.polygon([[...lonLats, lonLats[0]]]);
  const bbox = turf.bbox(polygonGeojson);

  const minLon = bbox[0];
  const minLat = bbox[1];
  const maxLon = bbox[2];
  const maxLat = bbox[3];
  const centerLatRad = Cesium.Math.toRadians((minLat + maxLat) / 2);
  const latStep = gridDensity / 111111;
  const lonStep = gridDensity / (111111 * Math.cos(centerLatRad));

  const cols = Math.floor((maxLon - minLon) / lonStep) + 1;
  const rows = Math.floor((maxLat - minLat) / latStep) + 1;

  // Generate grid points inside polygon (point count determined by gridDensity)
  const gridPointsCarto: Cesium.Cartographic[] = [];
  const tempPoint = turf.point([0, 0]);

  for (let r = 0; r < rows; r++) {
    const lat = minLat + r * latStep;
    for (let c = 0; c < cols; c++) {
      const lon = minLon + c * lonStep;
      tempPoint.geometry!.coordinates[0] = lon;
      tempPoint.geometry!.coordinates[1] = lat;
      if (turf.booleanPointInPolygon(tempPoint, polygonGeojson)) {
        gridPointsCarto.push(Cesium.Cartographic.fromDegrees(lon, lat));
      }
    }
  }

  if (gridPointsCarto.length === 0) return [];

  // Clamp points to surface
  const ellipsoid = scene.globe.ellipsoid;
  const sampleCartesians = gridPointsCarto.map((c) =>
    Cesium.Cartographic.toCartesian(c, ellipsoid),
  );

  const results: Cesium.Cartesian3[] = [];
  const totalBatches = Math.ceil(sampleCartesians.length / clampBatchSize);
  let batchIndex = 0;

  for (let i = 0; i < sampleCartesians.length; i += clampBatchSize) {
    batchIndex++;
    const batchStartTime = performance.now();
    const batch = sampleCartesians.slice(i, i + clampBatchSize);
    const clamped = await scene.clampToHeightMostDetailed(batch);
    const batchDuration = performance.now() - batchStartTime;

    let validCount = 0;
    for (const p of clamped) {
      if (Cesium.defined(p)) {
        const carto = Cesium.Cartographic.fromCartesian(p);
        if (carto.height >= minZ && isPointInPolygon(carto, cartos)) {
          results.push(p);
          validCount++;
        }
      }
    }

    // Log each batch for debugging
    if (totalBatches > 1) {
      console.log(
        `[findPointsUsingClamp] Batch ${batchIndex}/${totalBatches}: ${batch.length} points → ${validCount} valid in ${batchDuration.toFixed(2)}ms`,
      );
    }
  }

  // Final filter: ensure points with z < minZ are excluded (double-check)
  return results.filter((pos) => {
    const carto = Cesium.Cartographic.fromCartesian(pos);
    return carto.height >= minZ;
  });
}
