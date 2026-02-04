# Architecture Specification: Cesium Measurement System

This document outlines the software architecture, data flow, and technical strategies implemented in the Cesium-based measurement tool.

---

## 1. Architectural Philosophy

The system follows a **Decoupled State-Driven Architecture**. It separates low-level spatial interactions (mouse events, coordinate picking) from high-level React state management, ensuring that the heavy rendering cycles of CesiumJS do not compromise the responsiveness of the UI.

## 2. Structural Layers

### A. Global State Layer (`MeasurementContext`)

- **Centralized Store**: Manages the application lifecycle via a State Machine (Modes: `DISTANCE`, `AREA`, `NONE`).
- **Persistence**: Maintains a `history` registry of completed measurements, allowing features to persist on the globe even after a specific tool is deactivated.
- **Dependency Injection**: Provides the `Cesium.Viewer` instance to all sub-components, eliminating the need for complex prop-drilling.

### B. Interaction & Event Layer (`useMeasurement` Hook)

- **Abstraction**: Encapsulates Cesium's `ScreenSpaceEventHandler` to prevent memory leaks and redundant event listeners.
- **Stale Closure Management**: Utilizes `useRef` to bridge the gap between Cesium’s persistent event callbacks and React’s ephemeral render cycles.
- **Spatial Picking Engine**: Implements `scene.pickPosition` to ensure coordinates are captured on 3D surfaces (3D Tiles/Terrain) rather than the flat ellipsoid.

### C. Geometry & Computational Layer (`Turf.js`)

- **Geo-Spatial Standards**: Offloads complex spherical trigonometry to **Turf.js**.
- **Projection Bridge**: Maps ECEF (`Cartesian3`) coordinates to WGS84 (`Lng/Lat`) for precise planar and geodetic calculations.
- **Intelligent Placement**: Solves the "Concave Polygon Problem" using `centerOfMass` and `booleanPointInPolygon` to ensure labels are always visually contained within drawn areas.

### D. Presentation Layer (React + Resium)

- **Declarative Rendering**: Uses **Resium** to map measurement data into Cesium Entities.
- **Dynamic Graphics**: Employs `CallbackProperty` for "rubber-band" lines, allowing real-time visual feedback at 60 FPS without re-primitive overhead.
- **Depth Orchestration**:
  - `perPositionHeight`: Ensures polygons align with 3D building rooftops.
  - `depthFailMaterial`: Provides visual X-ray effects (dashed lines) when segments are occluded by structures.

---

## 3. Data Flow

1.  **Input**: User clicks the 3D canvas.
2.  **State Update**: `useMeasurement` captures the `Cartesian3` and updates the local `activePoints`.
3.  **Real-time Logic**:
    - The tool component calculates the current area/distance via Turf.js.
    - `getPolygonInnerPoint` determines the optimal label anchor.
4.  **Completion**: Right-click triggers the `onFinish` callback.
5.  **Persistence**: The finalized data is pushed to `history` in the Context.
6.  **Deactivation**: The tool unmounts; `MeasurementHistory` takes over the rendering with static, optimized materials.

---

## 4. Technical Solutions for Common GIS Challenges

| Challenge                 | Technical Solution                                                                                                                  |
| :------------------------ | :---------------------------------------------------------------------------------------------------------------------------------- |
| **Z-Fighting**            | Implementation of `perPositionHeight` combined with a +0.1m altitude offset to prevent flickering against 3D Tiles.                 |
| **Label Misalignment**    | Setting `HorizontalOrigin.CENTER` and `VerticalOrigin.CENTER` to ensure the label expands symmetrically from the calculated center. |
| **Stale State in Events** | Ref-forwarding state within the `useMeasurement` handler to access the latest points without re-binding handlers.                   |
| **Concave Geometry**      | Using Turf.js `centerOfMass` with a fallback to `pointOnFeature` if the center falls outside the polygon bounds.                    |

---

## 5. Technology Stack

- **Core Framework**: React 18, TypeScript
- **3D Engine**: CesiumJS, Resium
- **GIS Utilities**: Turf.js
- **Styling**: CSS Modules / Inline Styles (Z-index management)
