import React from "react";
import * as Cesium from "cesium";
import { useMeasurementContext } from "./MeasurementContext";
import type { FinishedMeasurement } from "./MeasurementContext";

/** Zoom level: 1 = closest, 8 = farthest */
const ZOOM_LEVELS: Record<
  1 | 2 | 3 | 5 | 8,
  { distanceMult: number; pitchDeg: number }
> = {
  1: { distanceMult: 0.6, pitchDeg: -50 },
  2: { distanceMult: 1.0, pitchDeg: -45 },
  3: { distanceMult: 1.8, pitchDeg: -35 },
  5: { distanceMult: 3.0, pitchDeg: -25 },
  8: { distanceMult: 5.0, pitchDeg: -15 },
};

function zoomToMeasurement(
  viewer: Cesium.Viewer,
  measurement: FinishedMeasurement,
  zoomLevel: 1 | 2 | 3 | 5 | 8 = 2,
): void {
  if (!measurement.points || measurement.points.length === 0) return;
  try {
    const boundingSphere = Cesium.BoundingSphere.fromPoints(measurement.points);
    const minRadius = 15;
    const radius = Math.max(boundingSphere.radius, minRadius);
    const { distanceMult, pitchDeg } = ZOOM_LEVELS[zoomLevel];
    viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 1,
      offset: new Cesium.HeadingPitchRange(
        0,
        Cesium.Math.toRadians(pitchDeg),
        radius * distanceMult,
      ),
    });
  } catch (err) {
    console.warn("[MeasurementsList] zoomToMeasurement failed:", err);
  }
}

const TYPE_LABELS: Record<FinishedMeasurement["type"], string> = {
  NONE: "—",
  HEIGHT: "Height",
  DISTANCE: "Distance",
  AREA: "Area",
  VOLUME: "Volume",
};

const listSectionStyle: React.CSSProperties = {
  marginTop: "16px",
  borderTop: "1px solid #505058",
  paddingTop: "12px",
};

const listHeaderStyle: React.CSSProperties = {
  fontSize: "12px",
  fontWeight: 600,
  color: "#F6F6F6",
  marginBottom: "8px",
};

const listContainerStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  maxHeight: "200px",
  overflowY: "auto",
};

const itemBaseStyle: React.CSSProperties = {
  padding: "8px 12px",
  textAlign: "left",
  border: "1px solid #505058",
  borderRadius: "6px",
  background: "#454550",
  cursor: "pointer",
  fontSize: "12px",
  color: "#F6F6F6",
  transition: "background 0.15s, border-color 0.15s",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px",
};

const itemSelectedStyle: React.CSSProperties = {
  ...itemBaseStyle,
  background: "#505058",
  borderColor: "#0078d4",
};

const deleteBtnStyle: React.CSSProperties = {
  padding: "2px 6px",
  fontSize: "10px",
  border: "none",
  borderRadius: "4px",
  background: "#6a2a2a",
  color: "#f0a0a0",
  cursor: "pointer",
  flexShrink: 0,
};

const zoomRowStyle: React.CSSProperties = {
  display: "flex",
  gap: "4px",
  marginTop: "4px",
  paddingTop: "4px",
  borderTop: "1px solid #505058",
  alignItems: "center",
};

const zoomBtnStyle: React.CSSProperties = {
  padding: "2px 8px",
  fontSize: "11px",
  border: "1px solid #505058",
  borderRadius: "4px",
  background: "#454550",
  color: "#F6F6F6",
  cursor: "pointer",
  flex: 1,
};

const viewBtnStyle: React.CSSProperties = {
  padding: "4px 10px",
  fontSize: "11px",
  border: "1px solid #0078d4",
  borderRadius: "4px",
  background: "#0078d4",
  color: "#fff",
  cursor: "pointer",
  flexShrink: 0,
};

/**
 * Fly to a Volume measurement's preview location.
 * Adjusts the bounding sphere upward by the renderConfig zOffset so the
 * camera targets the actual rendered preview, not the ground polygon.
 */
function zoomToVolumePreview(
  viewer: Cesium.Viewer,
  measurement: FinishedMeasurement,
): void {
  if (!measurement.points || measurement.points.length === 0) return;
  try {
    const boundingSphere = Cesium.BoundingSphere.fromPoints(
      measurement.points,
    );

    // Shift bounding sphere center upward by zOffset so camera targets preview
    const zOffset = measurement.renderConfig?.zOffset ?? 0;
    if (Math.abs(zOffset) > 0.01) {
      const surfaceNormal = new Cesium.Cartesian3();
      Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(
        boundingSphere.center,
        surfaceNormal,
      );
      const offset = Cesium.Cartesian3.multiplyByScalar(
        surfaceNormal,
        zOffset,
        new Cesium.Cartesian3(),
      );
      Cesium.Cartesian3.add(
        boundingSphere.center,
        offset,
        boundingSphere.center,
      );
    }

    const minRadius = 20;
    const radius = Math.max(boundingSphere.radius, minRadius);
    viewer.camera.flyToBoundingSphere(boundingSphere, {
      duration: 1.5,
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(-30),
        Cesium.Math.toRadians(-45),
        radius * 2.5,
      ),
    });
  } catch (err) {
    console.warn("[MeasurementsList] zoomToVolumePreview failed:", err);
  }
}

export const MeasurementsList: React.FC = () => {
  const {
    history,
    viewer,
    selectedMeasurementId,
    setSelectedMeasurementId,
    removeHistory,
  } = useMeasurementContext();

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    removeHistory(id);
  };

  if (history.length === 0) return null;

  return (
    <div style={listSectionStyle}>
      <div style={listHeaderStyle}>Measurements</div>
      <div style={listContainerStyle}>
        {history.map((m) => {
          const isSelected = m.id === selectedMeasurementId;
          return (
            <div
              key={m.id}
              style={{
                ...(isSelected ? itemSelectedStyle : itemBaseStyle),
                flexDirection: "column",
                alignItems: "stretch",
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.background = "#505058";
                  e.currentTarget.style.borderColor = "#6a6a72";
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.background = "#454550";
                  e.currentTarget.style.borderColor = "#505058";
                }
              }}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (isSelected) {
                    setSelectedMeasurementId(null);
                  } else {
                    setSelectedMeasurementId(m.id);
                    if (viewer && m.points?.length) {
                      zoomToMeasurement(viewer, m, 2);
                    }
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (isSelected) setSelectedMeasurementId(null);
                    else {
                      setSelectedMeasurementId(m.id);
                      if (viewer && m.points?.length)
                        zoomToMeasurement(viewer, m, 2);
                    }
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  cursor: "pointer",
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ opacity: 0.8, marginRight: "6px" }}>
                    {TYPE_LABELS[m.type]}
                  </span>
                  <span style={{ fontWeight: 500 }}>{m.result}</span>
                </span>
                <div style={{ display: "flex", gap: "4px", flexShrink: 0 }}>
                  {m.type === "VOLUME" && viewer && (
                    <button
                      type="button"
                      style={viewBtnStyle}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedMeasurementId(m.id);
                        zoomToVolumePreview(viewer, m);
                      }}
                      title="Zoom to volume preview"
                      aria-label="Zoom to volume preview"
                    >
                      View
                    </button>
                  )}
                  <button
                    type="button"
                    style={deleteBtnStyle}
                    onClick={(e) => handleDelete(e, m.id)}
                    title="Remove measurement"
                    aria-label="Remove measurement"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <div style={zoomRowStyle}>
                <span
                  style={{
                    fontSize: "10px",
                    color: "#F6F6F6",
                    marginRight: "4px",
                  }}
                >
                  Zoom:
                </span>
                {([1, 2, 3, 5, 8] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    style={zoomBtnStyle}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMeasurementId(m.id);
                      if (viewer && m.points?.length) {
                        zoomToMeasurement(viewer, m, level);
                      }
                    }}
                    title={`Zoom level ${level}`}
                    aria-label={`Zoom to measurement, level ${level}`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
