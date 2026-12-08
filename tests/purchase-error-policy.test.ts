import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isPurchaseAwaitingApproval,
  isPurchaseCancelled,
  purchaseErrorDisposition
} from "../src/lib/purchase-error-policy";

// Códigos reales de expo-iap, leídos del paquete instalado para que el test
// falle si una actualización renombra alguno de los que usa la política.
const declaredCodes = new Set(
  [...readFileSync("node_modules/expo-iap/build/types.d.ts", "utf8")
    .split("export declare enum ErrorCode {")[1]!
    .split("}")[0]!
    .matchAll(/= "([^"]+)"/g)].map((match) => match[1]!)
);

test("los errores no terminales conservan el intent guardado", () => {
  for (const code of [
    "network-error",
    "pending",
    "deferred-payment",
    "interrupted",
    "service-error",
    "service-disconnected",
    "service-timeout",
    "connection-closed",
    "remote-error",
    "billing-unavailable",
    "purchase-error",
    "unknown"
  ]) {
    assert.ok(declaredCodes.has(code), `${code} ya no existe en expo-iap`);
    assert.equal(purchaseErrorDisposition(code), "keep", code);
  }
});

test("un error sin código o con un código nuevo conserva el intent", () => {
  assert.equal(purchaseErrorDisposition(undefined), "keep");
  assert.equal(purchaseErrorDisposition(null), "keep");
  assert.equal(purchaseErrorDisposition(""), "keep");
  assert.equal(purchaseErrorDisposition("codigo-que-no-existe"), "keep");
});

test("solo se borra el intent cuando no puede existir transacción", () => {
  const forgotten = [...declaredCodes].filter((code) => purchaseErrorDisposition(code) === "forget").sort();
  assert.deepEqual(forgotten, [
    "empty-sku-list",
    "feature-not-supported",
    "iap-not-available",
    "item-unavailable",
    "sku-not-found",
    "sku-offer-mismatch",
    "user-cancelled"
  ]);
});

test("una compra ya existente se recupera sin borrar el intent", () => {
  assert.ok(declaredCodes.has("already-owned"));
  assert.equal(purchaseErrorDisposition("already-owned"), "recover");
});

test("cancelar y quedar a la espera de aprobación no son fallos", () => {
  assert.equal(isPurchaseCancelled("user-cancelled"), true);
  assert.equal(isPurchaseCancelled("network-error"), false);
  assert.equal(isPurchaseAwaitingApproval("pending"), true);
  assert.equal(isPurchaseAwaitingApproval("deferred-payment"), true);
  assert.equal(isPurchaseAwaitingApproval("user-cancelled"), false);
  assert.equal(isPurchaseAwaitingApproval(undefined), false);
});

test("el proveedor de compras solo borra el intent a través de la política", () => {
  const provider = readFileSync("src/components/purchase-provider.native.tsx", "utf8");
  const start = provider.slice(provider.indexOf("const start = useCallback"), provider.indexOf("const startCoachPurchase"));
  const errorEffect = provider.slice(provider.indexOf("if (!currentPurchaseError || !user?.uid) return;"), provider.indexOf("const start = useCallback"));

  assert.match(errorEffect, /if \(disposition === "forget"\) void forgetIntent\(/);
  assert.equal(errorEffect.match(/forgetIntent\(/g)?.length, 1);
  // En `start` hay dos borrados: el previo a llamar a la tienda (aún no puede
  // haber transacción) y el condicionado por la política.
  assert.match(start, /if \(disposition === "forget"\) await forgetIntent\(/);
  assert.equal(start.match(/forgetIntent\(/g)?.length, 2);
  assert.doesNotMatch(provider, /ErrorCode\./);
});
