# Architecture Specification: Cesium Measurement System (Refined)

This document details the software architecture and technical strategies implemented in the Cesium-based measurement system, focusing on performance, modularity, and visual consistency.

---

## 1. Core Architectural Pillars

### A. Configuration-Driven UI (`MEASUREMENT_CONFIG`)

The system utilizes a centralized configuration object to define the visual identity of each tool. This ensures that colors, line widths, and materials remain identical between the active drawing state and the persistent history state.

- **Single Point of Truth**: Modifying a value in the config updates the tool, history, and UI markers simultaneously.
- **Synchronized Materials**: Uniform `depthFailMaterial` across all tools ensures a consistent "X-ray" effect when lines are occluded by 3D Tiles.

### B. High-Performance Real-time Rendering

To maintain a stable 60 FPS during complex 3D interactions:

- **CallbackProperty Strategy**: Used for positions and labels to allow Cesium to poll data directly from its internal update loop, bypassing React's expensive reconciliation and re-render cycles.
- **Ref-based Geometry Tracking**: High-frequency data (like mouse hovering) is stored in `useRef` to prevent UI stuttering.

---

## 2. Technical Solution Strategies

### C. Advanced Occlusion Handling (Depth Failure)

Standard Cesium polygon outlines do not support dashed materials when hidden behind buildings. The system solves this via **Entity Decoupling**:

- **Polygon Decoupling**: Area measurements separate the "Fill" (Polygon) from the "Border" (Polyline). This allows the border to use `depthFailMaterial` for real-time dashed effects.
- **Vertical Projection**: The Height Tool renders a dynamic right-triangle using three independent Polylines. This ensures each segment (Hypotenuse, Vertical, Base) correctly calculates its own occlusion state.

### D. Geometric Intelligence

- **Turf.js Integration**: Used for all Geodetic calculations (Area and Distance) to ensure accuracy on the WGS84 ellipsoid.
- **Concave Labeling**: Area labels use the "Center of Mass" algorithm fallback to "Point on Feature" to ensure text stays inside "U-shaped" or complex polygons.

---

## 3. Data Flow & State Machine

1.  **Input**: `useMeasurement` hook captures `Cartesian3` coordinates via `scene.pickPosition`.
2.  **Processing**: The active Tool component (e.g., `DistanceTool`) calculates geometry in real-time using `mousePosition`.
3.  **Visual Feedback**:
    - `HoverMarker` provides immediate snapping feedback.
    - `PointGraphics` (Anchors) mark clicked locations with `disableDepthTestDistance` to remain visible above 3D Tiles.
4.  **Finalization**:
    - **Height**: Auto-terminates after 2 points.
    - **Distance/Area**: Terminated by Right-Click.
5.  **Storage**: Formatted results are pushed to `MeasurementContext`, which triggers `MeasurementHistory` to render static, optimized versions of the measurement.

---

## 4. Visual Standards Summary

| Feature            | Technical Implementation | Purpose                                                     |
| :----------------- | :----------------------- | :---------------------------------------------------------- |
| **Anchors**        | `PointGraphics`          | Provides clear markers for vertex points; always on top.    |
| **Occluded Lines** | `depthFailMaterial`      | Visualizes segments passing through/behind 3D buildings.    |
| **Segment Labels** | `LabelGraphics`          | Real-time distance updates for each segment of a polyline.  |
| **Fill Rendering** | `perPositionHeight`      | Ensures polygons "float" correctly on rooftops and terrain. |

---

## 5. Technology Stack

- **Framework**: React 18 + TypeScript (Vite)
- **Map Engine**: CesiumJS + Resium
- **GIS Engine**: Turf.js
- **State**: React Context API
