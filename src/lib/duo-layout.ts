export type SizeClassName = "compact" | "regular" | "unspecified";

export type ReservedRegion = {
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
  divisions: ReservedRegion[];
  occlusions: ReservedRegion[];
  safeArea?: { top: number; left: number; bottom: number; right: number };
  tabBar?: { x: number; y: number; width: number; height: number };
};

export type DuoPose = "compact" | "open" | "book" | "tabletop";

export type DuoLayout = {
  pose: DuoPose;
  twoColumn: boolean;
  tableTop: boolean;
  book: boolean;
  foldGap: number;
  foldAxis: "vertical" | "horizontal" | null;
  fold: ReservedRegion | null;
  occlusionPadding: { top: number; right: number; bottom: number; left: number };
  safeArea: { top: number; right: number; bottom: number; left: number };
  tabBar: { x: number; y: number; width: number; height: number } | null;
  contentMaxWidth: number | undefined;
  hingeAvailable: boolean;
};

/** Inner portrait is about 669 pt wide; the outer display stays near 466. */
const OPEN_MIN_WIDTH = 600;
const OPEN_MIN_HEIGHT = 600;

export function activeDivision(divisions: ReservedRegion[]): ReservedRegion | null {
  return divisions.find((region) => region.active && region.width > 0 && region.height > 0) ?? null;
}

function sameRegion(left: ReservedRegion, right: ReservedRegion): boolean {
  return (
    left.active === right.active &&
    Math.abs(left.x - right.x) < 0.5 &&
    Math.abs(left.y - right.y) < 0.5 &&
    Math.abs(left.width - right.width) < 0.5 &&
    Math.abs(left.height - right.height) < 0.5
  );
}

/** Native probes can repeat an unchanged fold snapshot several times a second. */
export function sameDuoSnapshot(left: DuoNativeSnapshot, right: DuoNativeSnapshot): boolean {
  if (
    left.horizontalSizeClass !== right.horizontalSizeClass ||
    left.verticalSizeClass !== right.verticalSizeClass ||
    left.hingeAvailable !== right.hingeAvailable ||
    left.hingeStatus !== right.hingeStatus ||
    Math.abs(left.width - right.width) >= 0.5 ||
    Math.abs(left.height - right.height) >= 0.5 ||
    left.divisions.length !== right.divisions.length ||
    left.occlusions.length !== right.occlusions.length
  ) {
    return false;
  }
  return (
    left.divisions.every((region, index) => sameRegion(region, right.divisions[index])) &&
    left.occlusions.every((region, index) => sameRegion(region, right.occlusions[index])) &&
    sameSafeArea(left.safeArea, right.safeArea) &&
    sameTabBar(left.tabBar, right.tabBar)
  );
}

function sameTabBar(
  left: DuoNativeSnapshot["tabBar"],
  right: DuoNativeSnapshot["tabBar"]
): boolean {
  if (!left && !right) return true;
  if (!left || !right) return false;
  return (
    Math.abs(left.x - right.x) < 0.5 &&
    Math.abs(left.y - right.y) < 0.5 &&
    Math.abs(left.width - right.width) < 0.5 &&
    Math.abs(left.height - right.height) < 0.5
  );
}

function sameSafeArea(
  left: DuoNativeSnapshot["safeArea"],
  right: DuoNativeSnapshot["safeArea"]
): boolean {
  if (!left && !right) return true;
  if (!left || !right) return false;
  return (
    Math.abs(left.top - right.top) < 0.5 &&
    Math.abs(left.left - right.left) < 0.5 &&
    Math.abs(left.bottom - right.bottom) < 0.5 &&
    Math.abs(left.right - right.right) < 0.5
  );
}

export function foldAxisFor(region: ReservedRegion | null): "vertical" | "horizontal" | null {
  if (!region) return null;
  return region.height >= region.width ? "vertical" : "horizontal";
}

/**
 * Layout decisions use size classes, container size and reserved regions.
 * Hinge presence only identifies a foldable; pose never comes from hinge angle.
 */
export function resolveDuoLayout(input: {
  width: number;
  height: number;
  horizontalSizeClass?: SizeClassName;
  verticalSizeClass?: SizeClassName;
  hingeAvailable?: boolean;
  divisions?: ReservedRegion[];
  occlusions?: ReservedRegion[];
  safeArea?: { top: number; left: number; bottom: number; right: number };
  tabBar?: { x: number; y: number; width: number; height: number };
  isPad?: boolean;
}): DuoLayout {
  const fold = activeDivision(input.divisions ?? []);
  const axis = foldAxisFor(fold);
  const occlusion = activeDivision(input.occlusions ?? []);
  const regular =
    input.horizontalSizeClass === "regular" && input.verticalSizeClass === "regular";
  const wideContainer = input.width >= OPEN_MIN_WIDTH && input.height >= OPEN_MIN_HEIGHT;
  // iPad stays on the existing tablet layout. Duo inner display is regular/regular
  // on a phone; hinge presence is a capability check, not a pose signal.
  const twoColumn = !input.isPad && (regular || Boolean(fold) || wideContainer);
  const book = twoColumn && axis === "vertical";
  const tableTop = twoColumn && axis === "horizontal";
  const pose: DuoPose = !twoColumn ? "compact" : tableTop ? "tabletop" : book ? "book" : "open";

  return {
    pose,
    twoColumn,
    tableTop,
    book,
    foldGap: fold ? (axis === "vertical" ? fold.width : fold.height) : 0,
    foldAxis: twoColumn ? axis : null,
    fold: twoColumn ? fold : null,
    occlusionPadding: occlusionPaddingFor(occlusion, input.width, input.height),
    safeArea: safeAreaIncludingTabBar(
      input.safeArea ?? { top: 0, left: 0, bottom: 0, right: 0 },
      input.tabBar,
      input.width,
      input.height
    ),
    tabBar: usableTabBar(input.tabBar),
    contentMaxWidth: twoColumn ? undefined : 640,
    hingeAvailable: Boolean(input.hingeAvailable)
  };
}

function usableTabBar(
  tabBar: DuoNativeSnapshot["tabBar"]
): DuoLayout["tabBar"] {
  if (!tabBar || tabBar.width < 24 || tabBar.height < 24) return null;
  return tabBar;
}

/** Fold the measured tab bar into the safe area. No fixed bar widths. */
export function safeAreaIncludingTabBar(
  safeArea: { top: number; left: number; bottom: number; right: number },
  tabBar: DuoNativeSnapshot["tabBar"],
  width: number,
  height: number
): { top: number; left: number; bottom: number; right: number } {
  const bar = usableTabBar(tabBar);
  if (!bar || width <= 0 || height <= 0) return safeArea;
  const vertical = bar.height > bar.width;
  const trailing = vertical && bar.x + bar.width > width * 0.7;
  const leading = vertical && bar.x < width * 0.3;
  const bottomBar = !vertical && bar.y + bar.height > height * 0.7;
  return {
    top: safeArea.top,
    left: leading ? Math.max(safeArea.left, bar.x + bar.width) : safeArea.left,
    bottom: bottomBar ? Math.max(safeArea.bottom, height - bar.y) : safeArea.bottom,
    right: trailing ? Math.max(safeArea.right, width - bar.x) : safeArea.right
  };
}

function occlusionPaddingFor(
  region: ReservedRegion | null,
  width: number,
  height: number
): { top: number; right: number; bottom: number; left: number } {
  if (!region) return { top: 0, right: 0, bottom: 0, left: 0 };
  const rightGap = width - (region.x + region.width);
  const bottomGap = height - (region.y + region.height);
  return {
    top: region.y <= 8 ? region.y + region.height : 0,
    right: rightGap <= 8 ? rightGap + region.width : 0,
    bottom: bottomGap <= 8 ? bottomGap + region.height : 0,
    left: region.x <= 8 ? region.x + region.width : 0
  };
}

/** Duo keeps status and the vertical bar on the trailing edge. */
export function trailingStatusReserve(
  width: number,
  height: number,
  safeRight: number,
  hingeAvailable = false
): number {
  if (safeRight >= 64) return safeRight;
  if (hingeAvailable) return Math.max(safeRight, 76);
  const outer = Math.min(width, height) <= 500 && Math.max(width, height) <= 720;
  return outer ? Math.max(safeRight, 76) : safeRight;
}

export function evenColumnCount(twoColumn: boolean, preferred = 2): number {
  if (!twoColumn) return 1;
  return preferred % 2 === 0 ? preferred : preferred + 1;
}

/**
 * Keep a table-top block on one side of the fold when it fits.
 * Tall scrolling blocks stay put so the upper half does not open empty.
 */
export function tableTopPrimaryPlacement(
  naturalY: number,
  height: number,
  fold: ReservedRegion
): { lead: number; spacer: number } {
  const foldTop = fold.y;
  const foldBottom = fold.y + fold.height;
  const clearance = 12;
  const minGap = Math.max(fold.height, clearance);
  const clearBelow = foldBottom + clearance;
  // A control that starts inside the fold, or sits flush on its lower edge,
  // moves fully into the lower pane.
  if (naturalY >= foldTop && naturalY < clearBelow) {
    return {
      lead: clearBelow - naturalY,
      spacer: minGap
    };
  }
  if (naturalY < foldTop && naturalY + height > foldTop - clearance) {
    const roomAbove = foldTop - clearance - naturalY;
    if (height <= roomAbove) {
      return {
        lead: 0,
        spacer: Math.max(minGap, clearBelow - (naturalY + height))
      };
    }
    const roomBelow = Math.max(0, foldTop * 2 - foldBottom);
    if (height <= roomBelow) {
      return {
        lead: Math.max(0, clearBelow - naturalY),
        spacer: minGap
      };
    }
  }
  return {
    lead: 0,
    spacer: Math.max(minGap, clearBelow - (naturalY + height))
  };
}

/**
 * Table-top split: keep a short primary pane above the fold and start the
 * secondary pane below it. Tall primary blocks keep the existing placement.
 */
export function tableTopSplitClearance(
  hostY: number,
  primaryHeight: number,
  fold: ReservedRegion
): { lead: number; upperMinHeight: number; spacer: number } {
  const clearance = 12;
  const foldTop = fold.y;
  const clearBelow = fold.y + fold.height + clearance;
  const primaryBottom = hostY + primaryHeight;
  if (hostY < foldTop && primaryBottom <= foldTop - clearance) {
    return {
      lead: 0,
      upperMinHeight: Math.max(primaryHeight, foldTop - clearance - hostY),
      spacer: Math.max(fold.height, clearance) + clearance * 2
    };
  }
  const placed = tableTopPrimaryPlacement(hostY, primaryHeight, fold);
  const afterPrimary = hostY + placed.lead + primaryHeight;
  return {
    lead: placed.lead,
    upperMinHeight: 0,
    spacer: afterPrimary < clearBelow ? clearBelow - afterPrimary : Math.max(fold.height, clearance)
  };
}

/** Keep book columns off the hinge, even when the host is inset from the window. */
const BOOK_FOLD_CLEARANCE = 8;

export function bookColumnMetrics(
  hostX: number,
  hostWidth: number,
  fold: ReservedRegion
): { leftWidth: number; gap: number; rightWidth: number } {
  const leftWidth = Math.max(0, fold.x - hostX - BOOK_FOLD_CLEARANCE);
  const rightStart = Math.max(leftWidth, fold.x + fold.width - hostX + BOOK_FOLD_CLEARANCE);
  const rightWidth = Math.max(0, hostWidth - rightStart);
  return {
    leftWidth,
    gap: Math.max(0, rightStart - leftWidth),
    rightWidth
  };
}
