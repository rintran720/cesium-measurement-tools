import React from "react";
import { useMeasurementContext } from "./MeasurementContext";
import { DistanceTool } from "./DistanceTool";
import { AreaTool } from "./AreaTool";
import { VolumeTool } from "./VolumeTool";
import { MeasurementHistory } from "./MeasurementHistory";

/**
 * Quản lý việc hiển thị các công cụ đo đạc và lịch sử đo
 */
export const MeasurementManager: React.FC = () => {
  const { mode, viewer } = useMeasurementContext();

  // Nếu viewer chưa khởi tạo, không render gì cả
  if (!viewer) return null;

  return (
    <>
      {/* 1. Luôn hiển thị các kết quả đã đo xong */}
      <MeasurementHistory />

      {/* 2. Hiển thị công cụ tương ứng khi đang ở chế độ đo */}
      {mode === "DISTANCE" && <DistanceTool viewer={viewer} />}
      {mode === "AREA" && <AreaTool viewer={viewer} />}
      {mode === "VOLUME" && <VolumeTool viewer={viewer} />}
    </>
  );
};
