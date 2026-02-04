import React, { useState, useEffect, useRef } from "react";
import { Viewer } from "resium";
import * as Cesium from "cesium";
import {
  MeasurementProvider,
  useMeasurementContext,
} from "../components/MeasurementContext";
import { MeasurementManager } from "../components/MeasurementManager";

const Toolbar = () => {
  const { mode, setMode, resetAll } = useMeasurementContext();

  const btnStyle = (m: string) => ({
    padding: "10px",
    margin: "5px 0",
    backgroundColor: mode === m ? "#2563eb" : "#fff",
    color: mode === m ? "#fff" : "#000",
    border: "1px solid #ccc",
    borderRadius: "4px",
    cursor: "pointer",
    fontWeight: "bold" as const,
  });

  return (
    <div
      style={{
        position: "fixed",
        top: "20px",
        left: "20px",
        zIndex: 9999,
        backgroundColor: "rgba(255,255,255,0.9)",
        padding: "15px",
        borderRadius: "8px",
        display: "flex",
        flexDirection: "column",
        boxShadow: "0 4px 15px rgba(0,0,0,0.3)",
        minWidth: "160px",
      }}
    >
      <h4 style={{ margin: "0 0 10px 0", color: "#333", textAlign: "center" }}>
        MEASURE TOOLS
      </h4>
      <button style={btnStyle("DISTANCE")} onClick={() => setMode("DISTANCE")}>
        📏 Distance
      </button>
      <button style={btnStyle("AREA")} onClick={() => setMode("AREA")}>
        📐 Area
      </button>
      <button style={btnStyle("HEIGHT")} onClick={() => setMode("HEIGHT")}>
        📏 Height
      </button>
      <button
        style={{
          ...btnStyle("NONE"),
          backgroundColor: "#fee2e2",
          color: "#b91c1c",
          marginTop: "10px",
        }}
        onClick={resetAll}
      >
        🗑️ Reset All
      </button>
    </div>
  );
};

const ExamplePage = () => {
  const { setViewer } = useMeasurementContext();
  const [terrainProvider, setTerrainProvider] =
    useState<Cesium.TerrainProvider>();
  const isTilesetLoaded = useRef(false);

  useEffect(() => {
    // Initialize Terrain (Async API new)
    Cesium.CesiumTerrainProvider.fromIonAssetId(1).then(setTerrainProvider);
  }, []);

  const handleViewerReady = async (element: any) => {
    // Only run initialization logic once
    if (!element || !element.cesiumElement || isTilesetLoaded.current) return;

    const viewer = element.cesiumElement;
    setViewer(viewer);

    // Enable depth test to ensure measurement points stick to the 3D surface
    viewer.scene.globe.depthTestAgainstTerrain = true;

    try {
      // FIX: In Cesium new, fromIonAssetId returns a Promise of a ready Tileset
      // You don't need to use readyPromise anymore.
      const tileset = await Cesium.Cesium3DTileset.fromUrl(
        "https://data.map.gov.hk/api/3d-data/3dtiles/f2/tileset.json?key=3967f8f365694e0798af3e7678509421"
      );

      viewer.scene.primitives.add(tileset);

      // Zoom directly because the tileset is now ready
      viewer.zoomTo(tileset);

      isTilesetLoaded.current = true;
      console.log("3D Tiles loaded and camera zoomed.");
    } catch (error) {
      console.error(
        "3D Tiles load failed. Check your Ion Token and Asset ID.",
        error
      );
    }
  };

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      <Toolbar />
      <Viewer
        full
        terrainProvider={terrainProvider}
        ref={handleViewerReady}
        selectionIndicator={false}
        infoBox={false}
        animation={false}
        timeline={false}
        baseLayerPicker={true}
      >
        <MeasurementManager />
      </Viewer>
    </div>
  );
};

export default function App() {
  return (
    <MeasurementProvider>
      <ExamplePage />
    </MeasurementProvider>
  );
}
