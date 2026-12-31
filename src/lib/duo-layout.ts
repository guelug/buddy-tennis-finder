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
};

export type DuoPose = "compact" | "open" | "book" | "tabletop";

export type DuoLayout = {
  pose: DuoPose;
  twoColumn: boolean;
  tableTop: boolean;
  book: boolean;
  foldGap: number;
  foldAxis: "vertical" | "horizontal" | null;
  contentMaxWidth: number | undefined;
  hingeAvailable: boolean;
};

/** Inner portrait is about 669 pt wide; the outer display stays near 466. */
const OPEN_MIN_WIDTH = 600;
const OPEN_MIN_HEIGHT = 600;

export function activeDivision(divisions: ReservedRegion[]): ReservedRegion | null {
  return divisions.find((region) => region.active && region.width > 0 && region.height > 0) ?? null;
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
  isPad?: boolean;
}): DuoLayout {
  const fold = activeDivision(input.divisions ?? []);
  const axis = foldAxisFor(fold);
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
    contentMaxWidth: twoColumn ? undefined : 640,
    hingeAvailable: Boolean(input.hingeAvailable)
  };
}

export function evenColumnCount(twoColumn: boolean, preferred = 2): number {
  if (!twoColumn) return 1;
  return preferred % 2 === 0 ? preferred : preferred + 1;
}
