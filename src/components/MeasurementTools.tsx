import React from "react";
import { useMeasurementContext } from "./MeasurementContext";

/**
 * MeasurementTools - Compact toolbar for switching measurement modes
 * Requires MeasurementProvider.
 */
export const MeasurementTools: React.FC = () => {
  const { mode, setMode, resetAll } = useMeasurementContext();

  const btnStyle = (m: string) => ({
    padding: "6px 10px",
    backgroundColor: mode === m ? "#2563eb" : "#454550",
    color: mode === m ? "#fff" : "#F6F6F6",
    border: "1px solid #505058",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: 500 as const,
  });

  return (
    <div
      style={{
        position: "absolute",
        top: "40px",
        right: "10px",
        zIndex: 9999,
        backgroundColor: "#393941",
        padding: "6px 8px",
        borderRadius: "6px",
        display: "flex",
        flexDirection: "row",
        flexWrap: "wrap",
        gap: "4px",
        alignItems: "center",
        boxShadow: "0 4px 15px rgba(0,0,0,0.3)",
      }}
    >
      <span style={{ fontSize: "11px", color: "#F6F6F6", marginRight: "4px" }}>
        Tools
      </span>
      <button style={btnStyle("DISTANCE")} onClick={() => setMode("DISTANCE")}>
        Distance
      </button>
      <button style={btnStyle("AREA")} onClick={() => setMode("AREA")}>
        Area
      </button>
      <button style={btnStyle("HEIGHT")} onClick={() => setMode("HEIGHT")}>
        Height
      </button>
      <button style={btnStyle("VOLUME")} onClick={() => setMode("VOLUME")}>
        Volume
      </button>
      <button
        style={{
          ...btnStyle("NONE"),
          backgroundColor: "#5c2a2a",
          color: "#F6F6F6",
          marginLeft: "4px",
        }}
        onClick={resetAll}
      >
        Reset
      </button>
    </div>
  );
};
