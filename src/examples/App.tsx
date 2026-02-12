import { useState, useEffect, useRef } from "react";
import { Viewer } from "resium";
import * as Cesium from "cesium";
import {
  MeasurementProvider,
  useMeasurementContext,
} from "../components/MeasurementContext";
import { MeasurementManager } from "../components/MeasurementManager";
import { MeasurementTools } from "../components/MeasurementTools";
import { ControlPanel } from "../components/ControlPanel";
import {
  CesiumControlProvider,
  useCesiumControl,
} from "../components/CesiumControlContext";

// const TILESET_URL =
//   "https://data.map.gov.hk/api/3d-data/3dtiles/f2/tileset.json?key=3967f8f365694e0798af3e7678509421";
const TILESET_URL =
  "https://cesium-demo-assets.s3.ap-southeast-1.amazonaws.com/3dtiles/egbert_3dtiles/tileset.json";

const ExamplePage = () => {
  const { setViewer } = useMeasurementContext();
  const { setViewer: setCesiumViewer, registerTileset } = useCesiumControl();
  const [terrainProvider, setTerrainProvider] =
    useState<Cesium.TerrainProvider>();
  const isTilesetLoaded = useRef(false);

  useEffect(() => {
    // Initialize Terrain (Async API new)
    Cesium.CesiumTerrainProvider.fromIonAssetId(1).then(setTerrainProvider);
  }, []);

  const handleViewerReady = (
    element: { cesiumElement?: Cesium.Viewer } | null,
  ) => {
    if (!element || !element.cesiumElement || isTilesetLoaded.current) return;

    const v = element.cesiumElement;
    setViewer(v);
    setCesiumViewer(v);

    v.scene.globe.depthTestAgainstTerrain = true;

    void Cesium.Cesium3DTileset.fromUrl(TILESET_URL)
      .then((tileset) => {
        v.scene.primitives.add(tileset);
        registerTileset(tileset, { name: "Main Tiles", id: "main-tiles" });
        v.zoomTo(tileset);
        isTilesetLoaded.current = true;
        console.log("3D Tiles loaded and camera zoomed.");
      })
      .catch((error) => {
        console.error(
          "3D Tiles load failed. Check your Ion Token and Asset ID.",
          error,
        );
      });
  };

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      <MeasurementTools />
      <ControlPanel position="top-left" />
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
      <CesiumControlProvider defaultGlobeVisible={false}>
        <ExamplePage />
      </CesiumControlProvider>
    </MeasurementProvider>
  );
}
