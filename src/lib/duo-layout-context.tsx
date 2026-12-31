import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, useWindowDimensions } from "react-native";
import DuoLayoutNative, { type DuoNativeSnapshot } from "@/../modules/matchpoint-duo-layout/src";
import { resolveDuoLayout, type DuoLayout } from "@/lib/duo-layout";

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
  occlusions: []
};

export function DuoLayoutProvider({ children }: { children: ReactNode }) {
  const window = useWindowDimensions();
  const [native, setNative] = useState<DuoNativeSnapshot>(EMPTY_SNAPSHOT);

  useEffect(() => {
    if (Platform.OS !== "ios" || !DuoLayoutNative) return;
    try {
      setNative(DuoLayoutNative.getSnapshot());
    } catch {
      setNative(EMPTY_SNAPSHOT);
    }
    const subscription = DuoLayoutNative.addListener("onLayoutChange", setNative);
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
      divisions: native.divisions,
      occlusions: native.occlusions,
      isPad: Platform.OS === "ios" && Platform.isPad
    });
    return next;
  }, [native, window.height, window.width]);

  return <DuoLayoutContext.Provider value={layout}>{children}</DuoLayoutContext.Provider>;
}

export function useDuoLayout() {
  return useContext(DuoLayoutContext);
}
