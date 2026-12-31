import { requireOptionalNativeModule } from "expo-modules-core";

export type SizeClassName = "compact" | "regular" | "unspecified";

export type ReservedRegionSnapshot = {
  x: number;
  y: number;
  width: number;
  height: number;
  active: boolean;
};

export type DuoNativeSnapshot = {
  width: number;
  height: number;
  horizontalSizeClass: SizeClassName;
  verticalSizeClass: SizeClassName;
  hingeAvailable: boolean;
  hingeStatus: "closed" | "partiallyOpen" | "fullyOpen" | "unknown" | "unavailable";
  divisions: ReservedRegionSnapshot[];
  occlusions: ReservedRegionSnapshot[];
  safeArea?: { top: number; left: number; bottom: number; right: number };
  tabBar?: { x: number; y: number; width: number; height: number };
};

type MatchPointDuoLayoutModule = {
  getSnapshot(): DuoNativeSnapshot;
  addListener(event: "onLayoutChange", listener: (snapshot: DuoNativeSnapshot) => void): { remove(): void };
};

export default requireOptionalNativeModule<MatchPointDuoLayoutModule>("MatchPointDuoLayout");
