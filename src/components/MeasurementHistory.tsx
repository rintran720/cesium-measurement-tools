import React from "react";
import {
  Entity,
  PolylineGraphics,
  PolygonGraphics,
  LabelGraphics,
} from "resium";
import * as Cesium from "cesium";
import { useMeasurementContext } from "./MeasurementContext";
import { getPolygonInnerPoint } from "../utils/measureMath";

export const MeasurementHistory: React.FC = () => {
  const { history } = useMeasurementContext();

  return (
    <>
      {history.map((m) => {
        // Tính toán các nhãn đoạn cho Distance
        const segments = [];
        if (m.type === "DISTANCE") {
          for (let i = 0; i < m.points.length - 1; i++) {
            const mid = Cesium.Cartesian3.lerp(
              m.points[i],
              m.points[i + 1],
              0.5,
              new Cesium.Cartesian3()
            );
            const dist = Cesium.Cartesian3.distance(
              m.points[i],
              m.points[i + 1]
            );
            segments.push({
              pos: mid,
              txt:
                dist > 1000
                  ? `${(dist / 1000).toFixed(2)}km`
                  : `${dist.toFixed(2)}m`,
            });
          }
        }

        // Vị trí nhãn tổng: Dùng Turf cho Area, điểm cuối cho Distance
        const labelPosition =
          m.type === "AREA"
            ? getPolygonInnerPoint(m.points)
            : m.points[m.points.length - 1];

        return (
          <React.Fragment key={m.id}>
            <Entity>
              {m.type === "DISTANCE" ? (
                <PolylineGraphics
                  positions={m.points}
                  width={2}
                  material={Cesium.Color.YELLOW} // MÀU VÀNG CHO DISTANCE
                  depthFailMaterial={
                    new Cesium.PolylineDashMaterialProperty({
                      color: Cesium.Color.YELLOW.withAlpha(0.5),
                      dashLength: 12,
                    })
                  }
                />
              ) : (
                <PolygonGraphics
                  hierarchy={new Cesium.PolygonHierarchy(m.points)}
                  material={Cesium.Color.BLUE.withAlpha(0.2)} // FILL XANH DƯƠNG NHẠT
                  perPositionHeight={true}
                  outline={true}
                  outlineColor={Cesium.Color.BLUE} // VIỀN XANH DƯƠNG
                  outlineWidth={2}
                />
              )}
            </Entity>

            {/* Nhãn đoạn Distance - Màu vàng */}
            {m.type === "DISTANCE" &&
              segments.map((seg, idx) => (
                <Entity key={`${m.id}-seg-${idx}`} position={seg.pos}>
                  <LabelGraphics
                    text={seg.txt}
                    font="10px monospace"
                    fillColor={Cesium.Color.YELLOW}
                    horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
                    verticalOrigin={Cesium.VerticalOrigin.CENTER}
                    showBackground
                    backgroundColor={new Cesium.Color(0.1, 0.1, 0.1, 0.5)}
                    disableDepthTestDistance={Number.POSITIVE_INFINITY}
                  />
                </Entity>
              ))}

            {/* Nhãn kết quả tổng - Căn giữa tuyệt đối */}
            <Entity position={labelPosition}>
              <LabelGraphics
                text={m.result}
                font="bold 11pt sans-serif"
                fillColor={Cesium.Color.WHITE}
                showBackground
                backgroundColor={
                  m.type === "DISTANCE"
                    ? Cesium.Color.DARKGOLDENROD
                    : Cesium.Color.DARKBLUE
                }
                horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
                verticalOrigin={Cesium.VerticalOrigin.CENTER}
                pixelOffset={
                  m.type === "DISTANCE"
                    ? new Cesium.Cartesian2(0, -20)
                    : new Cesium.Cartesian2(0, 0)
                }
                disableDepthTestDistance={Number.POSITIVE_INFINITY}
              />
            </Entity>
          </React.Fragment>
        );
      })}
    </>
  );
};
