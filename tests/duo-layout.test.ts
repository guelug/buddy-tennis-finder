import assert from "node:assert/strict";
import test from "node:test";
import { bookColumnMetrics, evenColumnCount, foldAxisFor, resolveDuoLayout, safeAreaIncludingTabBar, sameDuoSnapshot, tableTopPrimaryPlacement, tableTopSplitClearance, trailingStatusReserve } from "../src/lib/duo-layout";

test("el iPhone cerrado conserva el layout compacto aunque el contenedor sea ancho", () => {
  const layout = resolveDuoLayout({
    width: 844,
    height: 390,
    horizontalSizeClass: "compact",
    verticalSizeClass: "compact",
    hingeAvailable: true,
    divisions: []
  });
  assert.equal(layout.pose, "compact");
  assert.equal(layout.twoColumn, false);

  const closedBySize = resolveDuoLayout({
    width: 844,
    height: 390,
    hingeAvailable: false
  });
  assert.equal(closedBySize.twoColumn, false);
});

test("el iPhone Duo abierto usa dos columnas por size class regular", () => {
  const layout = resolveDuoLayout({
    width: 890,
    height: 1260,
    horizontalSizeClass: "regular",
    verticalSizeClass: "regular",
    hingeAvailable: true,
    divisions: [{ x: 430, y: 0, width: 28, height: 1260, active: false }]
  });
  assert.equal(layout.pose, "open");
  assert.equal(layout.twoColumn, true);
  assert.equal(layout.foldGap, 0);
});

test("el pliegue vertical activo produce pose libro y reserva el hueco", () => {
  const layout = resolveDuoLayout({
    width: 890,
    height: 1260,
    horizontalSizeClass: "regular",
    verticalSizeClass: "regular",
    hingeAvailable: true,
    divisions: [{ x: 431, y: 0, width: 30, height: 1260, active: true }]
  });
  assert.equal(layout.pose, "book");
  assert.equal(layout.book, true);
  assert.equal(layout.foldGap, 30);
  assert.equal(layout.foldAxis, "vertical");
  assert.equal(layout.fold?.x, 431);
});

test("el pliegue horizontal activo produce table-top", () => {
  const layout = resolveDuoLayout({
    width: 1260,
    height: 890,
    horizontalSizeClass: "regular",
    verticalSizeClass: "regular",
    hingeAvailable: true,
    divisions: [{ x: 0, y: 430, width: 1260, height: 30, active: true }]
  });
  assert.equal(layout.pose, "tabletop");
  assert.equal(layout.tableTop, true);
  assert.equal(foldAxisFor({ x: 0, y: 430, width: 1260, height: 30, active: true }), "horizontal");
  assert.equal(layout.fold?.y, 430);
});

test("la oclusión de cámara en el borde reserva padding", () => {
  const layout = resolveDuoLayout({
    width: 669,
    height: 951,
    horizontalSizeClass: "regular",
    verticalSizeClass: "regular",
    occlusions: [{ x: 525, y: 0, width: 144, height: 82, active: true }]
  });
  assert.equal(layout.occlusionPadding.top, 82);
  assert.equal(layout.occlusionPadding.right, 144);
});

test("el inner display en vertical usa dos columnas aunque mida menos de 700 pt", () => {
  const layout = resolveDuoLayout({
    width: 669,
    height: 951,
    horizontalSizeClass: "unspecified",
    verticalSizeClass: "unspecified",
    hingeAvailable: false
  });
  assert.equal(layout.twoColumn, true);
  assert.equal(layout.pose, "open");
});

test("el inner display regular activa dos columnas aunque la bisagra aún no haya emitido", () => {
  const layout = resolveDuoLayout({
    width: 890,
    height: 1260,
    horizontalSizeClass: "regular",
    verticalSizeClass: "regular",
    hingeAvailable: false
  });
  assert.equal(layout.twoColumn, true);
  assert.equal(layout.pose, "open");
});

test("iPad y iPhone sin bisagra no activan el layout Duo", () => {
  const phone = resolveDuoLayout({
    width: 430,
    height: 932,
    horizontalSizeClass: "compact",
    verticalSizeClass: "regular",
    hingeAvailable: false
  });
  const pad = resolveDuoLayout({
    width: 1024,
    height: 1366,
    horizontalSizeClass: "regular",
    verticalSizeClass: "regular",
    hingeAvailable: false,
    isPad: true
  });
  assert.equal(phone.twoColumn, false);
  assert.equal(pad.twoColumn, false);
});

test("las grillas Duo usan un número par de columnas", () => {
  assert.equal(evenColumnCount(false, 2), 1);
  assert.equal(evenColumnCount(true, 2), 2);
  assert.equal(evenColumnCount(true, 3), 4);
});

test("las columnas libro reservan el pliegue aunque el host esté inset", () => {
  const metrics = bookColumnMetrics(24, 903, { x: 455.5, y: 0, width: 40, height: 669, active: true });
  assert.equal(metrics.leftWidth, 423.5);
  assert.equal(metrics.gap, 56);
  assert.equal(metrics.rightWidth, 423.5);
});

test("table-top mueve un bloque compacto fuera del pliegue", () => {
  const fold = { x: 0, y: 455.5, width: 669, height: 40, active: true };
  const fitsAbove = tableTopPrimaryPlacement(280, 160, fold);
  assert.equal(fitsAbove.lead, 0);
  assert.ok(fitsAbove.spacer >= 40);

  const pushedBelow = tableTopPrimaryPlacement(320, 180, fold);
  assert.equal(pushedBelow.lead, 187.5);
  assert.equal(pushedBelow.spacer, 40);

  const flushOnFold = tableTopPrimaryPlacement(494.7, 54, fold);
  assert.ok(Math.abs(flushOnFold.lead - 12.8) < 0.01);
  assert.equal(flushOnFold.spacer, 40);

  const tall = tableTopPrimaryPlacement(200, 500, fold);
  assert.equal(tall.lead, 0);
});

test("una instantánea nativa repetida no cuenta como cambio de layout", () => {
  const snapshot = {
    width: 669,
    height: 951,
    horizontalSizeClass: "regular" as const,
    verticalSizeClass: "regular" as const,
    hingeAvailable: true,
    hingeStatus: "partiallyOpen" as const,
    divisions: [{ x: 0, y: 455.5, width: 669, height: 40, active: true }],
    occlusions: []
  };
  assert.equal(sameDuoSnapshot(snapshot, { ...snapshot, divisions: [{ ...snapshot.divisions[0], y: 455.6 }] }), true);
  assert.equal(sameDuoSnapshot(snapshot, { ...snapshot, height: 669, width: 951 }), false);
});

test("el display exterior cerrado reserva la columna de estado derecha", () => {
  assert.equal(trailingStatusReserve(466, 678, 0), 76);
  assert.equal(trailingStatusReserve(466, 678, 62), 76);
  assert.equal(trailingStatusReserve(669, 951, 0), 0);
  assert.equal(trailingStatusReserve(669, 951, 20, true), 76);
});

test("la safe area incorpora el tab bar medido, vertical u horizontal", () => {
  const closed = safeAreaIncludingTabBar(
    { top: 0, left: 0, bottom: 0, right: 0 },
    { x: 394, y: 392, width: 48, height: 262 },
    466,
    678
  );
  assert.equal(closed.right, 72);
  assert.equal(closed.bottom, 0);

  const tableTop = safeAreaIncludingTabBar(
    { top: 0, left: 0, bottom: 34, right: 0 },
    { x: 120, y: 860, width: 429, height: 64 },
    669,
    951
  );
  assert.equal(tableTop.bottom, 91);
  assert.equal(tableTop.right, 0);
});

test("table-top secondary pane starts below the fold", () => {
  const fold = { x: 0, y: 455.5, width: 669, height: 40, active: true };
  const clear = tableTopSplitClearance(180, 160, fold);
  assert.equal(clear.lead, 0);
  assert.ok(clear.upperMinHeight >= 455.5 - 12 - 180);
  assert.ok(180 + clear.upperMinHeight + clear.spacer >= 455.5 + 40 + 12);
});
