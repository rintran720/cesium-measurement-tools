import React from "react";
import {
  Entity,
  PolylineGraphics,
  PolygonGraphics,
  LabelGraphics,
  PointGraphics,
} from "resium";
import * as Cesium from "cesium";
import { useMeasurementContext } from "./MeasurementContext";
import {
  calculateHeightData,
  getPolygonInnerPoint,
} from "../utils/measureMath";
import { MEASUREMENT_CONFIG } from "../common/constants/measure";

export const MeasurementHistory: React.FC = () => {
  const { history } = useMeasurementContext();

  // --- 1. Render the height tool ---
  const renderHeight = (m: any) => {
    const data = calculateHeightData(m.points[0], m.points[1]);
    const midHeightPoint = Cesium.Cartesian3.lerp(
      data.highPoint,
      data.projectedPoint,
      0.5,
      new Cesium.Cartesian3()
    );
    const config = MEASUREMENT_CONFIG.HEIGHT;

    return (
      <React.Fragment key={m.id}>
        <Entity>
          <PolylineGraphics
            positions={[
              data.highPoint,
              data.floorPoint,
              data.projectedPoint,
              data.highPoint,
            ]}
            width={config.width}
            material={config.color.withAlpha(0.7)}
            depthFailMaterial={config.depthFailMaterial}
          />
        </Entity>
        <Entity position={midHeightPoint}>
          <LabelGraphics
            text={`${data.height.toFixed(2)} m`}
            font={config.labelFont}
            fillColor={config.labelColor}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.CENTER}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
        <Entity position={data.floorPoint}>
          <LabelGraphics
            text={`S: ${data.slopeDeg.toFixed(1)}°`}
            font={config.labelFont}
            fillColor={config.labelColor}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.TOP}
            pixelOffset={new Cesium.Cartesian2(0, 10)}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>

        {/* VẼ CÁC ĐIỂM NÚT */}
        {m.points.map((p: Cesium.Cartesian3, idx: number) => (
          <Entity key={`${m.id}-pt-${idx}`} position={p}>
            <PointGraphics
              pixelSize={config.pointSize}
              color={config.color}
              outlineWidth={config.pointOutlineWidth}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
          </Entity>
        ))}
      </React.Fragment>
    );
  };

  // --- 2. Render the distance tool ---
  const renderDistance = (m: any) => {
    const config = MEASUREMENT_CONFIG.DISTANCE;
    const segments = [];
    for (let i = 0; i < m.points.length - 1; i++) {
      const mid = Cesium.Cartesian3.lerp(
        m.points[i],
        m.points[i + 1],
        0.5,
        new Cesium.Cartesian3()
      );
      const dist = Cesium.Cartesian3.distance(m.points[i], m.points[i + 1]);
      segments.push({
        pos: mid,
        txt:
          dist > 1000 ? `${(dist / 1000).toFixed(2)}km` : `${dist.toFixed(2)}m`,
      });
    }

    return (
      <React.Fragment key={m.id}>
        <Entity>
          <PolylineGraphics
            positions={m.points}
            width={config.width}
            material={config.color}
            depthFailMaterial={config.depthFailMaterial}
          />
        </Entity>
        {segments.map((seg, idx) => (
          <Entity key={`${m.id}-seg-${idx}`} position={seg.pos}>
            <LabelGraphics
              text={seg.txt}
              font="10px monospace"
              fillColor={config.labelColor}
              showBackground
              backgroundColor={config.labelBackgroundColor}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
          </Entity>
        ))}
        <Entity position={m.points[m.points.length - 1]}>
          <LabelGraphics
            text={m.result}
            font={config.labelFont}
            fillColor={config.labelColor}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            pixelOffset={new Cesium.Cartesian2(0, -20)}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>

        {/* VẼ CÁC ĐIỂM NÚT */}
        {m.points.map((p: Cesium.Cartesian3, idx: number) => (
          <Entity key={`${m.id}-pt-${idx}`} position={p}>
            <PointGraphics
              pixelSize={config.pointSize}
              color={config.color}
              outlineWidth={config.pointOutlineWidth}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
          </Entity>
        ))}
      </React.Fragment>
    );
  };

  // --- 3. Render the area tool ---
  const renderArea = (m: any) => {
    const config = MEASUREMENT_CONFIG.AREA;
    const labelPos = getPolygonInnerPoint(m.points);

    // Create the array of points for the outline
    const outlinePositions = [...m.points, m.points[0]];

    return (
      <React.Fragment key={m.id}>
        {/* 1. Display the area polygon */}
        <Entity>
          <PolygonGraphics
            hierarchy={new Cesium.PolygonHierarchy(m.points)}
            material={config.color.withAlpha(0.2)}
            perPositionHeight={true}
            outline={false}
          />
        </Entity>

        {/* 2. Display the area outline */}
        <Entity>
          <PolylineGraphics
            positions={outlinePositions}
            width={config.width}
            material={config.color}
            depthFailMaterial={config.depthFailMaterial}
          />
        </Entity>

        {/* 3. Display the area points */}
        {m.points.map((p: any, idx: number) => (
          <Entity key={`${m.id}-pt-${idx}`} position={p}>
            <PointGraphics
              pixelSize={8}
              color={config.color}
              outlineWidth={config.pointOutlineWidth}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
          </Entity>
        ))}

        {/* 4. Display the area label */}
        <Entity position={labelPos}>
          <LabelGraphics
            text={m.result}
            font={config.labelFont}
            fillColor={config.labelColor}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.CENTER}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      </React.Fragment>
    );
  };

  // --- Main map ---
  return (
    <>
      {history.map((m) => {
        switch (m.type) {
          case "HEIGHT":
            return renderHeight(m);
          case "DISTANCE":
            return renderDistance(m);
          case "AREA":
            return renderArea(m);
          default:
            return null;
        }
      })}
    </>
  );
};
