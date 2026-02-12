import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import * as Cesium from "cesium";

export interface TilesetItem {
  id: string;
  name: string;
  tileset: Cesium.Cesium3DTileset;
}

export interface CesiumControlContextValue {
  viewer: Cesium.Viewer | undefined;
  setViewer: (viewer: Cesium.Viewer) => void;
  /** Registered 3D tilesets - shown in ControlPanel list */
  tilesets: TilesetItem[];
  /** Call when loading a tileset to add it to the list. Returns unregister fn for cleanup.
   * @param options.name - Display name; null/undefined/empty = auto from URL
   * @param options.id - Custom id to avoid duplicates; omit for auto-generated unique id */
  registerTileset: (
    tileset: Cesium.Cesium3DTileset,
    options?: { name?: string | null; id?: string },
  ) => () => void;
  /** Remove tileset from list by id */
  unregisterTilesetById: (id: string) => void;
  /** Current globe visibility */
  globeVisible: boolean;
  /** Toggle globe visibility (updates viewer) */
  setGlobeVisible: (visible: boolean) => void;
  /** Default globe visibility (applied when viewer is set) */
  defaultGlobeVisible: boolean;
  setDefaultGlobeVisible: (visible: boolean) => void;
  /** Zoom factor for scroll wheel (default 5, higher = faster) */
  zoomFactor: number;
  setZoomFactor: (value: number) => void;
  /** HK 3D map visibility (tileset loaded upfront, toggle show only) */
  hk3dVisible: boolean;
  setHk3dVisible: (visible: boolean) => void;
}

const HK_3D_TILESET_URL =
  "https://data.map.gov.hk/api/3d-data/3dtiles/f2/tileset.json?key=3967f8f365694e0798af3e7678509421";

const CesiumControlContext = createContext<
  CesiumControlContextValue | undefined
>(undefined);

let tilesetIdCounter = 0;

function generateTilesetId(): string {
  return `tileset-${Date.now()}-${++tilesetIdCounter}`;
}

function getTilesetDisplayName(tileset: Cesium.Cesium3DTileset): string {
  try {
    const url = (tileset as unknown as { url?: string }).url ?? "";
    if (!url) return "3D Tileset";
    const segments = url.replace(/\/$/, "").split("/");
    const last = segments[segments.length - 1] || "";
    return last === "tileset.json"
      ? segments[segments.length - 2] || "3D Tileset"
      : last || "3D Tileset";
  } catch {
    return "3D Tileset";
  }
}

export interface CesiumControlProviderProps {
  children: ReactNode;
  /** Default globe visibility when viewer is set */
  defaultGlobeVisible?: boolean;
}

export const CesiumControlProvider: React.FC<CesiumControlProviderProps> = ({
  children,
  defaultGlobeVisible = false,
}) => {
  const [viewer, setViewerState] = useState<Cesium.Viewer>();
  const [tilesets, setTilesets] = useState<TilesetItem[]>([]);
  const [globeVisible, setGlobeVisibleState] = useState(defaultGlobeVisible);
  const [defaultGlobe, setDefaultGlobe] = useState(defaultGlobeVisible);
  const [zoomFactor, setZoomFactorState] = useState(5);
  const [hk3dVisible, setHk3dVisibleState] = useState(true);
  const hk3dTilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
  const viewerRef = useRef<Cesium.Viewer | undefined>(undefined);
  useEffect(() => {
    viewerRef.current = viewer;
  }, [viewer]);

  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;
    viewerRef.current = viewer;
    let cancelled = false;
    void Cesium.Cesium3DTileset.fromUrl(HK_3D_TILESET_URL)
      .then((tileset) => {
        if (cancelled) {
          tileset.destroy();
          return;
        }
        const v = viewerRef.current;
        if (!v || v.isDestroyed() || !v.scene) {
          tileset.destroy();
          return;
        }
        tileset.show = hk3dVisible;
        v.scene.primitives.add(tileset);
        hk3dTilesetRef.current = tileset;
        setTilesets((prev) => {
          if (prev.some((t) => t.id === "hk-3d-map")) return prev;
          return [...prev, { id: "hk-3d-map", name: "HK 3D map", tileset }];
        });
      })
      .catch((err) => console.error("Failed to preload HK 3D map", err));
    return () => {
      cancelled = true;
      const t = hk3dTilesetRef.current;
      const v = viewerRef.current;
      if (t && v && !v.isDestroyed() && v.scene) {
        v.scene.primitives.remove(t);
        try {
          t.destroy();
        } catch {
          /* ignore */
        }
        hk3dTilesetRef.current = null;
        setTilesets((prev) => prev.filter((x) => x.id !== "hk-3d-map"));
      }
    };
  }, [viewer, hk3dVisible]);

  const setViewer = useCallback(
    (v: Cesium.Viewer) => {
      if (!v || v.isDestroyed() || !v.scene) return;
      setViewerState(v);
      viewerRef.current = v;
      v.scene.globe.show = defaultGlobeVisible;
      setGlobeVisibleState(defaultGlobeVisible);
    },
    [defaultGlobeVisible],
  );

  const setGlobeVisible = useCallback((visible: boolean) => {
    setGlobeVisibleState(visible);
    const v = viewerRef.current;
    if (v && !v.isDestroyed() && v.scene) {
      v.scene.globe.show = visible;
    }
  }, []);

  const setHk3dVisible = useCallback((visible: boolean) => {
    setHk3dVisibleState(visible);
    const t = hk3dTilesetRef.current;
    if (t) t.show = visible;
  }, []);

  const setZoomFactor = useCallback((value: number) => {
    setZoomFactorState(value);
    const v = viewerRef.current;
    if (v && !v.isDestroyed() && v.scene) {
      const controller = v.scene.screenSpaceCameraController as unknown as {
        _zoomFactor?: number;
      };
       
      controller._zoomFactor = value;
    }
  }, []);

  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;
    const v = viewerRef.current ?? viewer;
    if (v && !v.isDestroyed() && v.scene) {
      const controller = v.scene.screenSpaceCameraController as unknown as {
        _zoomFactor?: number;
      };
      // eslint-disable-next-line react-hooks/immutability
      controller._zoomFactor = zoomFactor;
    }
  }, [viewer, zoomFactor]);

  const unregisterTilesetById = useCallback((id: string) => {
    setTilesets((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const registerTileset = useCallback(
    (
      tileset: Cesium.Cesium3DTileset,
      options?: { name?: string | null; id?: string },
    ) => {
      const customId = options?.id?.trim();
      const id = customId || generateTilesetId();
      const displayName =
        options?.name != null && options.name !== ""
          ? options.name
          : getTilesetDisplayName(tileset);

      let added = false;
      setTilesets((prev) => {
        if (prev.some((t) => t.tileset === tileset)) return prev;
        if (customId && prev.some((t) => t.id === id)) return prev;
        added = true;
        return [...prev, { id, name: displayName, tileset }];
      });

      return () => {
        if (added) setTilesets((prev) => prev.filter((t) => t.id !== id));
      };
    },
    [],
  );

  const value: CesiumControlContextValue = {
    viewer,
    setViewer,
    tilesets,
    registerTileset,
    unregisterTilesetById,
    globeVisible,
    setGlobeVisible,
    defaultGlobeVisible: defaultGlobe,
    setDefaultGlobeVisible: setDefaultGlobe,
    zoomFactor,
    setZoomFactor,
    hk3dVisible,
    setHk3dVisible,
  };

  return (
    <CesiumControlContext.Provider value={value}>
      {children}
    </CesiumControlContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useCesiumControl(): CesiumControlContextValue {
  const ctx = useContext(CesiumControlContext);
  if (!ctx)
    throw new Error(
      "useCesiumControl must be used within CesiumControlProvider",
    );
  return ctx;
}

/** Optional hook - returns undefined when not inside CesiumControlProvider */
// eslint-disable-next-line react-refresh/only-export-components
export function useCesiumControlOptional():
  | CesiumControlContextValue
  | undefined {
  return useContext(CesiumControlContext);
}
