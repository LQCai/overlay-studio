import { createContext, useContext, type ReactNode } from "react";
import { stageGeom, type StageGeom } from "./stageGeom";

const StageContext = createContext<StageGeom | null>(null);

export function StageProvider({ ratio, children }: { ratio?: string; children: ReactNode }) {
  return <StageContext.Provider value={stageGeom(ratio)}>{children}</StageContext.Provider>;
}

/** 当前画布画幅几何;效果库单卡预览无 Provider 时回退横版 */
export function useStageGeom(): StageGeom {
  const ctx = useContext(StageContext);
  return ctx ?? stageGeom("h");
}