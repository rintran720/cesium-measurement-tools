import * as Cesium from "cesium";
import * as turf from "@turf/turf";

// Hàm hỗ trợ chuyển đổi Cesium Cartesian3 sang Turf Point (Longitude, Latitude)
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
 * TÍNH KHOẢNG CÁCH (DISTANCE)
 * Turf dùng thuật toán Haversine hoặc Vincenty cho độ chính xác cao trên mặt cầu
 */
export const calculateTurfDistance = (points: Cesium.Cartesian3[]): number => {
  if (points.length < 2) return 0;
  const line = turf.lineString(toTurfCoords(points));
  return turf.length(line, { units: "meters" });
};

/**
 * TÍNH DIỆN TÍCH (AREA)
 * Đảm bảo tính đúng cho cả đa giác phức tạp, tự động đóng vòng
 */
export const calculateTurfArea = (points: Cesium.Cartesian3[]): number => {
  if (points.length < 3) return 0;
  const coords = toTurfCoords(points);
  coords.push(coords[0]); // Đóng vòng
  const polygon = turf.polygon([coords]);
  return turf.area(polygon); // Trả về mét vuông
};

/**
 * TÌM ĐIỂM ĐẶT LABEL (INNER POINT)
 * Giải quyết triệt để hình lõm (concave), chữ U, trăng khuyết
 */
export const getPolygonInnerPoint = (
  points: Cesium.Cartesian3[]
): Cesium.Cartesian3 => {
  if (!points || points.length === 0) return new Cesium.Cartesian3();
  if (points.length < 3) return points[points.length - 1];

  const coords = toTurfCoords(points);
  coords.push(coords[0]);
  const polygon = turf.polygon([coords]);

  // 1. Tính trọng tâm khối lượng
  let centerFeature = turf.centerOfMass(polygon);

  // 2. Nếu trọng tâm nằm ngoài (hình chữ U), lấy điểm đại diện chắc chắn nằm trong
  if (!turf.booleanPointInPolygon(centerFeature, polygon)) {
    centerFeature = turf.pointOnFeature(polygon);
  }

  const [lng, lat] = centerFeature.geometry.coordinates;

  // Trả về Cartesian3 với độ cao của điểm đầu tiên để nhãn không bị chìm
  return Cesium.Cartesian3.fromDegrees(
    lng,
    lat,
    Cesium.Cartographic.fromCartesian(points[0]).height
  );
};
