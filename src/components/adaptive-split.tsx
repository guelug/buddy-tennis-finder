import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { spacing } from "@/theme";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { bookColumnMetrics, evenColumnCount } from "@/lib/duo-layout";

type AdaptiveSplitProps = {
  primary: ReactNode;
  secondary: ReactNode;
  /** When compact, stack secondary after primary. Default true. */
  stackSecondary?: boolean;
};

type HostFrame = { x: number; width: number };

/**
 * Two related panes. Compact stays a single column. Open and book sit
 * side by side with the fold gap reserved. Table-top puts primary above
 * the fold and secondary below.
 */
export function AdaptiveSplit({ primary, secondary, stackSecondary = true }: AdaptiveSplitProps) {
  const layout = useDuoLayout();
  const hostRef = useRef<View>(null);
  const primaryRef = useRef<View>(null);
  const foldUpperFallback = layout.tableTop && layout.fold ? Math.max(120, layout.fold.y - 56) : 0;
  const foldSpacerFallback = layout.tableTop && layout.fold
    ? Math.max(layout.fold.height + 16, spacing.md)
    : Math.max(layout.foldGap, spacing.md);
  const [tableSpacer, setTableSpacer] = useState(foldSpacerFallback);
  const [tableLead, setTableLead] = useState(0);
  const [tableUpperMin, setTableUpperMin] = useState(foldUpperFallback);
  const tableLeadRef = useRef(0);
  const [hostWidth, setHostWidth] = useState(0);
  const [hostFrame, setHostFrame] = useState<HostFrame>({ x: 0, width: 0 });
  const splitGap = layout.book ? Math.max(layout.foldGap, spacing.md) : spacing.lg;
  const bookMetrics =
    layout.book && layout.fold && hostFrame.width > 0
      ? bookColumnMetrics(hostFrame.x, hostFrame.width, layout.fold)
      : null;
  const columnWidth = hostWidth > 0 ? Math.max(0, (hostWidth - splitGap) / 2) : undefined;

  const measureHost = useCallback(() => {
    hostRef.current?.measureInWindow((x, _y, width) => {
      setHostFrame((current) =>
        Math.abs(current.x - x) < 0.5 && Math.abs(current.width - width) < 0.5 ? current : { x, width }
      );
      setHostWidth((current) => (Math.abs(current - width) < 0.5 ? current : width));
    });
  }, []);

  const foldKey = layout.fold
    ? `${layout.fold.x}:${layout.fold.y}:${layout.fold.width}:${layout.fold.height}:${layout.fold.active}`
    : "";

  const measureTableTop = useCallback(() => {
    if (!layout.tableTop || !layout.fold) {
      const spacer = Math.max(layout.foldGap, spacing.md);
      setTableSpacer((current) => (Math.abs(current - spacer) < 0.5 ? current : spacer));
      setTableLead((current) => (current === 0 ? current : 0));
      setTableUpperMin((current) => (current === 0 ? current : 0));
      tableLeadRef.current = 0;
      return;
    }
    const fold = layout.fold;
    // Look stays in the upper pane. Touch starts below the fold. Pushing a
    // short primary into the lower half left the top empty.
    hostRef.current?.measureInWindow((_x, y) => {
      const hostY = Number.isFinite(y) ? y : 0;
      const upper = Math.max(120, fold.y - 56 - hostY);
      const clearBelow = fold.y + fold.height + 36;
      const spacer = Math.max(layout.foldGap, spacing.md, clearBelow - (hostY + upper));
      tableLeadRef.current = 0;
      setTableLead((current) => (current === 0 ? current : 0));
      setTableUpperMin((current) => (Math.abs(current - upper) < 0.5 ? current : upper));
      setTableSpacer((current) => (Math.abs(current - spacer) < 0.5 ? current : spacer));
    });
  }, [foldKey, layout.fold, layout.foldGap, layout.tableTop]);

  // Fold regions can arrive after the first layout pass. Remeasure so a
  // control that landed on the hinge is moved without waiting for a resize.
  useEffect(() => {
    measureHost();
    measureTableTop();
  }, [measureHost, measureTableTop, layout.book, foldKey, layout.tableTop, layout.twoColumn]);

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
        <View style={{ height: tableUpperMin || foldUpperFallback || undefined, overflow: "hidden", width: "100%" }}>
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, gap: spacing.lg, justifyContent: "flex-start", width: "100%" }}
          >
            <View ref={primaryRef} onLayout={measureTableTop} style={{ gap: spacing.lg, width: "100%" }}>
              {primary}
            </View>
          </ScrollView>
        </View>
        <View style={{ height: tableSpacer || foldSpacerFallback }} />
        <View style={{ gap: spacing.lg, width: "100%" }}>{secondary}</View>
      </View>
    );
  }

  return (
    <View
      ref={hostRef}
      onLayout={measureHost}
      style={{ alignItems: "stretch", flexDirection: "row", width: "100%" }}
    >
      <View
        style={{
          flexGrow: bookMetrics ? 0 : 1,
          flexShrink: 1,
          gap: spacing.lg,
          minWidth: 0,
          width: bookMetrics ? bookMetrics.leftWidth : columnWidth
        }}
      >
        {primary}
      </View>
      <View style={{ width: bookMetrics ? bookMetrics.gap : splitGap }} />
      <View
        style={{
          flexGrow: bookMetrics ? 0 : 1,
          flexShrink: 1,
          gap: spacing.lg,
          minWidth: 0,
          width: bookMetrics ? bookMetrics.rightWidth : columnWidth
        }}
      >
        {secondary}
      </View>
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
  const hostRef = useRef<View>(null);
  const [hostFrame, setHostFrame] = useState<HostFrame>({ x: 0, width: 0 });
  const foldKey = layout.fold
    ? `${layout.fold.x}:${layout.fold.y}:${layout.fold.width}:${layout.fold.height}:${layout.fold.active}`
    : "";
  const bookMetrics =
    layout.book && layout.fold && hostFrame.width > 0
      ? bookColumnMetrics(hostFrame.x, hostFrame.width, layout.fold)
      : null;

  const measureHost = useCallback(() => {
    hostRef.current?.measureInWindow((x, _y, width) => {
      setHostFrame((current) =>
        Math.abs(current.x - x) < 0.5 && Math.abs(current.width - width) < 0.5 ? current : { x, width }
      );
    });
  }, []);

  useEffect(() => {
    measureHost();
  }, [measureHost, layout.book, foldKey]);

  if (columns === 1) {
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap, width: "100%" }}>
        {items}
      </View>
    );
  }

  if (bookMetrics) {
    return (
      <View
        ref={hostRef}
        onLayout={measureHost}
        style={{ flexDirection: "row", flexWrap: "wrap", width: "100%" }}
      >
        {items.map((child, index) => {
          const left = index % 2 === 0;
          return (
            <View
              key={index}
              style={{
                marginBottom: gap,
                marginLeft: left ? 0 : bookMetrics.gap,
                minWidth: 0,
                width: left ? bookMetrics.leftWidth : bookMetrics.rightWidth
              }}
            >
              {child}
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View
      ref={hostRef}
      onLayout={measureHost}
      style={{ flexDirection: "row", flexWrap: "wrap", gap, width: "100%" }}
    >
      {items.map((child, index) => (
        <View key={index} style={{ flexGrow: 1, minWidth: 0, width: "48%" }}>
          {child}
        </View>
      ))}
    </View>
  );
}
