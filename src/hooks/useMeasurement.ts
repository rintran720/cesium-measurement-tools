import { useState, useEffect, useCallback, useRef } from "react";
import * as Cesium from "cesium";

interface MeasurementState {
  activePoints: Cesium.Cartesian3[];
  mousePosition: Cesium.Cartesian3 | undefined;
  selectedIndex: number;
  isDrawing: boolean;
}

export const useMeasurement = (
  viewer: Cesium.Viewer | undefined,
  onFinish?: (finalPoints: Cesium.Cartesian3[]) => void
) => {
  const [state, setState] = useState<MeasurementState>({
    activePoints: [],
    mousePosition: undefined,
    selectedIndex: -1,
    isDrawing: false,
  });

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const reset = useCallback(() => {
    setState({
      activePoints: [],
      mousePosition: undefined,
      selectedIndex: -1,
      isDrawing: false,
    });
  }, []);

  useEffect(() => {
    if (!viewer) return;
    const scene = viewer.scene;
    const handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);

    handler.setInputAction((movement: { endPosition: Cesium.Cartesian2 }) => {
      const cartesian = scene.pickPosition(movement.endPosition);
      if (!Cesium.defined(cartesian)) return;

      if (stateRef.current.selectedIndex !== -1) {
        setState((prev) => {
          const updated = [...prev.activePoints];
          updated[stateRef.current.selectedIndex] = cartesian;
          return { ...prev, activePoints: updated, mousePosition: cartesian };
        });
      } else {
        setState((prev) => ({ ...prev, mousePosition: cartesian }));
      }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    handler.setInputAction((click: { position: Cesium.Cartesian2 }) => {
      const picked = scene.pick(click.position);
      if (Cesium.defined(picked) && picked.id?.name === "anchor") {
        setState((prev) => ({ ...prev, selectedIndex: picked.id.index }));
        scene.screenSpaceCameraController.enableRotate = false;
        return;
      }
      const cartesian = scene.pickPosition(click.position);
      if (Cesium.defined(cartesian)) {
        setState((prev) => ({
          ...prev,
          activePoints: [...prev.activePoints, cartesian],
          isDrawing: true,
        }));
      }
    }, Cesium.ScreenSpaceEventType.LEFT_DOWN);

    handler.setInputAction(() => {
      if (stateRef.current.selectedIndex !== -1) {
        setState((prev) => ({ ...prev, selectedIndex: -1 }));
        scene.screenSpaceCameraController.enableRotate = true;
      }
    }, Cesium.ScreenSpaceEventType.LEFT_UP);

    handler.setInputAction(() => {
      // When right click, send the current points array to onFinish
      if (onFinish) onFinish(stateRef.current.activePoints);
      reset();
    }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);

    return () => handler.destroy();
  }, [viewer, onFinish]);

  return { ...state, reset };
};
