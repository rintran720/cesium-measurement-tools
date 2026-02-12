import React, { useState } from "react";
import * as Cesium from "cesium";
import { useCesiumControl } from "./CesiumControlContext";
import { MeasurementsList } from "./MeasurementsList";

/**
 * ControlPanel - Cesium settings UI (globe toggle, 3D tiles list)

 * Requires CesiumControlProvider. Tilesets are registered via registerTileset from useCesiumControl().
 */
export interface ControlPanelProps {
  /** Optional position. Default: top-right */
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** Optional CSS class name */
  className?: string;
  /** Optional inline styles */
  style?: React.CSSProperties;
}

const POSITION_STYLES: Record<
  NonNullable<ControlPanelProps["position"]>,
  React.CSSProperties
> = {
  "top-left": { top: "8px", left: "8px" },
  "top-right": { top: "8px", right: "8px" },
  "bottom-left": { bottom: "8px", left: "8px" },
  "bottom-right": { bottom: "40px", right: "8px" },
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  position = "bottom-right",
  className,
  style,
}) => {
  const {
    viewer,
    tilesets: tilesetList,
    globeVisible,
    setGlobeVisible,
    hk3dVisible,
    setHk3dVisible,
    zoomFactor,
    setZoomFactor,
  } = useCesiumControl();
  const [expanded, setExpanded] = useState(true);

  const handleGlobeToggle = () => {
    setGlobeVisible(!globeVisible);
  };

  const handleHk3dToggle = () => {
    setHk3dVisible(!hk3dVisible);
  };

  const handleFlyToTileset = (tileset: Cesium.Cesium3DTileset) => {
    if (!viewer) return;
    try {
      viewer.zoomTo(tileset);
    } catch (err) {
      console.warn("ControlPanel: zoomTo failed", err);
    }
  };

  const collapsedStyle: React.CSSProperties = {
    position: "absolute",
    zIndex: 9999,
    ...POSITION_STYLES[position],
    ...style,
  };

  const expandedStyle: React.CSSProperties = {
    position: "absolute",
    zIndex: 9999,
    backgroundColor: "#393941",
    borderRadius: "8px",
    boxShadow: "0 4px 15px rgba(0, 0, 0, 0.15)",
    minWidth: "220px",
    maxWidth: "320px",
    overflow: "hidden",
    ...POSITION_STYLES[position],
    ...style,
  };

  if (!viewer) return null;

  if (!expanded) {
    return (
      <button
        type="button"
        className={className}
        onClick={() => setExpanded(true)}
        aria-label="Cesium Settings"
        style={{
          ...collapsedStyle,
          width: "40px",
          height: "40px",
          padding: 0,
          border: "none",
          borderRadius: "8px",
          backgroundColor: "#393941",
          boxShadow: "0 4px 15px rgba(0, 0, 0, 0.15)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "20px",
        }}
      >
        ⚙️
      </button>
    );
  }

  return (
    <div className={className} style={expandedStyle}>
      <button
        type="button"
        onClick={() => setExpanded(false)}
        style={{
          width: "100%",
          padding: "12px 16px",
          border: "none",
          background: "transparent",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: "14px",
          fontWeight: 600,
          color: "#F6F6F6",
        }}
      >
        <span>Cesium Settings</span>
        <span style={{ fontSize: "10px" }}>▲</span>
      </button>

      <div style={{ padding: "0 16px 16px", borderTop: "1px solid #505058" }}>
        <div style={{ marginTop: "12px" }}>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              cursor: "pointer",
              fontSize: "13px",
              color: "#F6F6F6",
            }}
          >
            <input
              type="checkbox"
              checked={globeVisible}
              onChange={handleGlobeToggle}
            />
            Show Globe
          </label>
        </div>

        <div style={{ marginTop: "12px" }}>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              cursor: "pointer",
              fontSize: "13px",
              color: "#F6F6F6",
            }}
          >
            <input
              type="checkbox"
              checked={hk3dVisible}
              onChange={handleHk3dToggle}
              disabled={!viewer}
            />
            HK 3D map
          </label>
        </div>

        <div style={{ marginTop: "16px" }}>
          <label
            style={{
              display: "block",
              fontSize: "12px",
              fontWeight: 600,
              color: "#F6F6F6",
              marginBottom: "6px",
            }}
          >
            Zoom speed: {zoomFactor}
          </label>
          <input
            type="range"
            min={2}
            max={15}
            step={1}
            value={zoomFactor}
            onChange={(e) => setZoomFactor(Number(e.target.value))}
            style={{ width: "100%", cursor: "pointer" }}
          />
        </div>

        <div style={{ marginTop: "16px" }}>
          <div
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "#F6F6F6",
              marginBottom: "8px",
            }}
          >
            3D Tiles
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              maxHeight: "200px",
              overflowY: "auto",
            }}
          >
            {tilesetList.length === 0 ? (
              <div
                style={{
                  fontSize: "12px",
                  color: "#F6F6F6",
                  padding: "8px 0",
                }}
              >
                No 3D tiles loaded
              </div>
            ) : (
              tilesetList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFlyToTileset(item.tileset)}
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    border: "1px solid #505058",
                    borderRadius: "6px",
                    background: "#454550",
                    cursor: "pointer",
                    fontSize: "12px",
                    color: "#F6F6F6",
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "#505058";
                    e.currentTarget.style.borderColor = "#6a6a72";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "#454550";
                    e.currentTarget.style.borderColor = "#505058";
                  }}
                >
                  {item.name}
                </button>
              ))
            )}
          </div>
        </div>

        <MeasurementsList />
      </div>
    </div>
  );
};
