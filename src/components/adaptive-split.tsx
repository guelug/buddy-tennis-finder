import { Children, type ReactNode } from "react";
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
      <View style={{ gap: spacing.lg, width: "100%" }}>
        <View style={{ gap: spacing.lg, width: "100%" }}>{primary}</View>
        <View style={{ height: Math.max(layout.foldGap, spacing.md) }} />
        <View style={{ gap: spacing.lg, width: "100%" }}>{secondary}</View>
      </View>
    );
  }

  return (
    <View style={{ alignItems: "stretch", flexDirection: "row", gap: layout.book ? Math.max(layout.foldGap, spacing.md) : spacing.lg, width: "100%" }}>
      <View style={{ flex: 1, gap: spacing.lg, minWidth: 0 }}>{primary}</View>
      <View style={{ flex: 1, gap: spacing.lg, minWidth: 0 }}>{secondary}</View>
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
