import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, useWindowDimensions } from "react-native";
import DuoLayoutNative, { type DuoNativeSnapshot } from "@/../modules/matchpoint-duo-layout/src";
import { resolveDuoLayout, sameDuoSnapshot, type DuoLayout } from "@/lib/duo-layout";

const DuoLayoutContext = createContext<DuoLayout>(
  resolveDuoLayout({ width: 390, height: 844, hingeAvailable: false })
);

const EMPTY_SNAPSHOT: DuoNativeSnapshot = {
  width: 0,
  height: 0,
  horizontalSizeClass: "unspecified",
  verticalSizeClass: "unspecified",
  hingeAvailable: false,
  hingeStatus: "unavailable",
  divisions: [],
  occlusions: [],
  safeArea: { top: 0, left: 0, bottom: 0, right: 0 },
  tabBar: { x: 0, y: 0, width: 0, height: 0 }
};

export function DuoLayoutProvider({ children }: { children: ReactNode }) {
  const window = useWindowDimensions();
  const [native, setNative] = useState<DuoNativeSnapshot>(EMPTY_SNAPSHOT);

  useEffect(() => {
    if (Platform.OS !== "ios" || !DuoLayoutNative) return;
    const accept = (snapshot: DuoNativeSnapshot) => {
      setNative((current) => (sameDuoSnapshot(current, snapshot) ? current : snapshot));
    };
    try {
      accept(DuoLayoutNative.getSnapshot());
    } catch {
      accept(EMPTY_SNAPSHOT);
    }
    const subscription = DuoLayoutNative.addListener("onLayoutChange", accept);
    return () => subscription.remove();
  }, []);

  const layout = useMemo(() => {
    // Prefer React Native window size: the native probe can lag a fold
    // transition and briefly report the previous display's bounds.
    const next = resolveDuoLayout({
      width: window.width,
      height: window.height,
      horizontalSizeClass: native.horizontalSizeClass,
      verticalSizeClass: native.verticalSizeClass,
      hingeAvailable: native.hingeAvailable,
      divisions: scaleRegions(native.divisions, native.width, native.height, window.width, window.height),
      occlusions: scaleRegions(native.occlusions, native.width, native.height, window.width, window.height),
      safeArea: native.safeArea,
      tabBar: scaleTabBar(native.tabBar, native.width, native.height, window.width, window.height),
      isPad: Platform.OS === "ios" && Platform.isPad
    });
    return next;
  }, [native, window.height, window.width]);

  return <DuoLayoutContext.Provider value={layout}>{children}</DuoLayoutContext.Provider>;
}

export function useDuoLayout() {
  return useContext(DuoLayoutContext);
}

function scaleTabBar(
  tabBar: DuoNativeSnapshot["tabBar"],
  nativeWidth: number,
  nativeHeight: number,
  width: number,
  height: number
) {
  if (!tabBar || nativeWidth <= 0 || nativeHeight <= 0 || width <= 0 || height <= 0) return tabBar;
  const scaleX = width / nativeWidth;
  const scaleY = height / nativeHeight;
  if (Math.abs(scaleX - 1) < 0.01 && Math.abs(scaleY - 1) < 0.01) return tabBar;
  return {
    x: tabBar.x * scaleX,
    y: tabBar.y * scaleY,
    width: tabBar.width * scaleX,
    height: tabBar.height * scaleY
  };
}

function scaleRegions(
  regions: DuoNativeSnapshot["divisions"],
  nativeWidth: number,
  nativeHeight: number,
  width: number,
  height: number
) {
  if (nativeWidth <= 0 || nativeHeight <= 0 || width <= 0 || height <= 0) return regions;
  const scaleX = width / nativeWidth;
  const scaleY = height / nativeHeight;
  if (Math.abs(scaleX - 1) < 0.01 && Math.abs(scaleY - 1) < 0.01) return regions;
  return regions.map((region) => ({
    ...region,
    x: region.x * scaleX,
    y: region.y * scaleY,
    width: region.width * scaleX,
    height: region.height * scaleY
  }));
}
