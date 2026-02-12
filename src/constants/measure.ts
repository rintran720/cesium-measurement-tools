import * as Cesium from "cesium";

/** Max vertices per mesh - higher allows denser grids with chunked processing */
export const MAX_VERTICES = 150000;

/** Batch size for clampToHeightMostDetailed - smaller = more yields, less blocking */
export const CLAMP_BATCH_SIZE = 800;

/** Rows to process per chunk in grid generation - yields between chunks */
export const GRID_CHUNK_ROWS = 15;

const DEFAULT_DASH_LENGTH = 8;
const DEFAULT_WIDTH = 2;
const DEFAULT_POINT_SIZE = 8;
const DEFAULT_POINT_OUTLINE_WIDTH = 2;
const DEFAULT_LABEL_COLOR = Cesium.Color.WHITE;
const DEFAULT_LABEL_FONT = "13px sans-serif";
const DEFAULT_LABEL_BACKGROUND_COLOR = Cesium.Color.BLACK.withAlpha(0.5);

export const MEASUREMENT_CONFIG = {
  DISTANCE: {
    color: Cesium.Color.YELLOW,
    pointSize: DEFAULT_POINT_SIZE,
    pointOutlineWidth: DEFAULT_POINT_OUTLINE_WIDTH,
    labelColor: DEFAULT_LABEL_COLOR,
    labelFont: DEFAULT_LABEL_FONT,
    labelBackgroundColor: DEFAULT_LABEL_BACKGROUND_COLOR,
    width: DEFAULT_WIDTH,
    dashLength: DEFAULT_DASH_LENGTH,
    depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
      color: Cesium.Color.YELLOW.withAlpha(0.2),
      dashLength: DEFAULT_DASH_LENGTH,
    }),
  },
  AREA: {
    color: Cesium.Color.AQUA,
    pointSize: DEFAULT_POINT_SIZE,
    pointOutlineWidth: DEFAULT_POINT_OUTLINE_WIDTH,
    labelColor: DEFAULT_LABEL_COLOR,
    labelFont: DEFAULT_LABEL_FONT,
    labelBackgroundColor: DEFAULT_LABEL_BACKGROUND_COLOR,
    width: DEFAULT_WIDTH,
    dashLength: DEFAULT_DASH_LENGTH,
    depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
      color: Cesium.Color.AQUA.withAlpha(0.2),
      dashLength: DEFAULT_DASH_LENGTH,
    }),
  },
  VOLUME: {
    color: Cesium.Color.VIOLET,
    pointSize: DEFAULT_POINT_SIZE,
    pointOutlineWidth: DEFAULT_POINT_OUTLINE_WIDTH,
    labelColor: DEFAULT_LABEL_COLOR,
    labelFont: DEFAULT_LABEL_FONT,
    labelBackgroundColor: DEFAULT_LABEL_BACKGROUND_COLOR,
    width: DEFAULT_WIDTH,
    dashLength: DEFAULT_DASH_LENGTH,
    depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
      color: Cesium.Color.VIOLET.withAlpha(0.2),
      dashLength: DEFAULT_DASH_LENGTH,
    }),
  },
  HEIGHT: {
    color: Cesium.Color.DARKMAGENTA,
    pointSize: DEFAULT_POINT_SIZE,
    pointOutlineWidth: DEFAULT_POINT_OUTLINE_WIDTH,
    labelColor: DEFAULT_LABEL_COLOR,
    labelFont: DEFAULT_LABEL_FONT,
    labelBackgroundColor: DEFAULT_LABEL_BACKGROUND_COLOR,
    width: DEFAULT_WIDTH,
    dashLength: DEFAULT_DASH_LENGTH,
    depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
      color: Cesium.Color.DARKMAGENTA.withAlpha(0.2),
      dashLength: DEFAULT_DASH_LENGTH,
    }),
  },
};
