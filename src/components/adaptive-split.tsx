import { Children, useCallback, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { spacing } from "@/theme";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { evenColumnCount } from "@/lib/duo-layout";

type AdaptiveSplitProps = {
  primary: ReactNode;
  secondary: ReactNode;
  /** When compact, stack secondary after primary. Default true. */
  stackSecondary?: boolean;
};

/**
 * Two related panes. Compact stays a single column. Open and book sit
 * side by side with the fold gap reserved. Table-top puts primary above
 * the fold and secondary below.
 */
export function AdaptiveSplit({ primary, secondary, stackSecondary = true }: AdaptiveSplitProps) {
  const layout = useDuoLayout();
  const hostRef = useRef<View>(null);
  const primaryRef = useRef<View>(null);
  const [tableSpacer, setTableSpacer] = useState(Math.max(layout.foldGap, spacing.md));
  const [hostWidth, setHostWidth] = useState(0);
  const splitGap = layout.book ? Math.max(layout.foldGap, spacing.md) : spacing.lg;
  const columnWidth = hostWidth > 0 ? Math.max(0, (hostWidth - splitGap) / 2) : undefined;

  const measureTableTop = useCallback(() => {
    if (!layout.tableTop || !layout.fold) {
      setTableSpacer(Math.max(layout.foldGap, spacing.md));
      return;
    }
    const fold = layout.fold;
    primaryRef.current?.measureInWindow((_x, y, _w, height) => {
      const primaryBottom = y + height;
      const foldBottom = fold.y + fold.height;
      const clear = Math.max(layout.foldGap, spacing.md, foldBottom - primaryBottom);
      setTableSpacer(clear);
    });
  }, [layout.fold, layout.foldGap, layout.tableTop]);

  if (!layout.twoColumn) {
    return (
      <View style={{ gap: spacing.lg, width: "100%" }}>
        <View style={{ gap: spacing.lg, width: "100%" }}>{primary}</View>
        {stackSecondary ? <View style={{ gap: spacing.lg, width: "100%" }}>{secondary}</View> : null}
      </View>
    );
  }

  if (layout.tableTop) {
    return (
      <View ref={hostRef} onLayout={measureTableTop} style={{ width: "100%" }}>
        <View ref={primaryRef} onLayout={measureTableTop} style={{ gap: spacing.lg, width: "100%" }}>
          {primary}
        </View>
        <View style={{ height: tableSpacer }} />
        <View style={{ gap: spacing.lg, width: "100%" }}>{secondary}</View>
      </View>
    );
  }

  return (
    <View
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        setHostWidth((current) => (Math.abs(current - next) < 0.5 ? current : next));
      }}
      style={{ alignItems: "stretch", flexDirection: "row", gap: splitGap, width: "100%" }}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, gap: spacing.lg, minWidth: 0, width: columnWidth }}>{primary}</View>
      <View style={{ flexGrow: 1, flexShrink: 1, gap: spacing.lg, minWidth: 0, width: columnWidth }}>{secondary}</View>
    </View>
  );
}

type AdaptiveGridProps = {
  children: ReactNode;
  compactGap?: number;
};

/** Card grids use an even column count when the fold can divide the canvas. */
export function AdaptiveGrid({ children, compactGap }: AdaptiveGridProps) {
  const layout = useDuoLayout();
  const columns = evenColumnCount(layout.twoColumn, 2);
  const items = Children.toArray(children).filter(Boolean);
  const gap = layout.twoColumn ? spacing.lg : (compactGap ?? spacing.sm);

  if (columns === 1) {
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap, width: "100%" }}>
        {items}
      </View>
    );
  }

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap, width: "100%" }}>
      {items.map((child, index) => (
        <View key={index} style={{ flexGrow: 1, minWidth: 0, width: layout.book ? "46%" : "48%" }}>
          {child}
        </View>
      ))}
    </View>
  );
}
