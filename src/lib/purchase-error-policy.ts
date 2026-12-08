import type { ErrorCode } from "expo-iap";

/**
 * Qué hacer con el intent guardado cuando la tienda devuelve un error.
 *
 * El intent es lo único que permite entregar una compra que la tienda cobra
 * más tarde (pago diferido / «Ask to Buy», corte de red a mitad de la compra,
 * servicio de facturación caído): `processRecoveredPurchase` ignora cualquier
 * transacción sin intent. Por eso la regla es conservadora: solo se borra
 * cuando es seguro que no existe ni existirá transacción; ante la duda se
 * conserva. Un intent que sobra es inofensivo (el siguiente intento del mismo
 * producto lo sobrescribe); uno que falta es un cobro sin entrega.
 */
export type PurchaseErrorDisposition =
  /** Ya hay una compra previa: se consulta la tienda y se conserva el intent. */
  | "recover"
  /** No hay transacción ni la habrá: se borra el intent. */
  | "forget"
  /** La tienda puede completar la compra más tarde: se conserva el intent. */
  | "keep";

type Code = `${ErrorCode}`;

const RECOVER: readonly Code[] = ["already-owned"];

/**
 * Errores que ocurren antes de que la tienda llegue a crear una transacción.
 * Todo lo que no esté aquí (red, pendiente, diferido, interrumpido, servicio,
 * desconocido…) se trata como no terminal.
 */
const FORGET: readonly Code[] = [
  "user-cancelled",
  "item-unavailable",
  "sku-not-found",
  "empty-sku-list",
  "sku-offer-mismatch",
  "iap-not-available",
  "feature-not-supported"
];

export function purchaseErrorDisposition(code: string | null | undefined): PurchaseErrorDisposition {
  if (!code) return "keep";
  if ((RECOVER as readonly string[]).includes(code)) return "recover";
  if ((FORGET as readonly string[]).includes(code)) return "forget";
  return "keep";
}

/** El usuario cerró la hoja de pago: no es un fallo y no se muestra aviso. */
export function isPurchaseCancelled(code: string | null | undefined): boolean {
  return code === ("user-cancelled" satisfies Code);
}

/**
 * La tienda ha dejado la compra a la espera de una aprobación o de un medio de
 * pago; no hay mensaje de error útil que enseñar, solo «pago pendiente».
 */
export function isPurchaseAwaitingApproval(code: string | null | undefined): boolean {
  return code === ("pending" satisfies Code) || code === ("deferred-payment" satisfies Code);
}
