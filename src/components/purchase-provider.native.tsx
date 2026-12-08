import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { PropsWithChildren } from "react";
import { Platform } from "react-native";
import { useIAP } from "expo-iap";
// `ExpoPurchaseError` es el que entregan los callbacks del hook; el
// `PurchaseError` de la raíz declara `code` como obligatorio y no encaja.
import type { ExpoPurchaseError, Purchase } from "expo-iap";
import {
  COACH_PRODUCTS,
  PRIVATE_LEAGUE_PRODUCT
} from "@/lib/community";
import { AppErrorBoundary } from "@/components/app-error-boundary";
import { useAuth } from "@/lib/firebase-auth";
import { PURCHASES_ENABLED } from "@/lib/features";
import {
  loadPurchaseIntents,
  removePurchaseIntent,
  savePurchaseIntent,
  PURCHASE_PRODUCT_IDS,
  type PurchaseIntent,
  type PurchaseOutcome
} from "@/lib/purchase-intents";
import {
  isPurchaseAwaitingApproval,
  isPurchaseCancelled,
  purchaseErrorDisposition
} from "@/lib/purchase-error-policy";
import type { CoachAd, PrivateLeagueInput } from "@/types";
import { iapAccountTokenForUid } from "@/lib/iap-account-token";
import { verifyApplePurchase, verifyAndroidPurchase } from "@/lib/secure-backend";
import { canPresentOfferCode, presentOfferCodeRedeemSheet } from "@/lib/offer-code";

export type { PurchaseOutcome } from "@/lib/purchase-intents";

type PurchaseContextValue = {
  connected: boolean;
  products: Array<{ id: string; displayPrice?: string }>;
  outcome: PurchaseOutcome | null;
  startCoachPurchase: (ad: CoachAd) => Promise<number>;
  startLeaguePurchase: (input: PrivateLeagueInput) => Promise<number>;
  redeemCoachOfferCode: (ad: CoachAd) => Promise<number>;
  redeemLeagueOfferCode: (input: PrivateLeagueInput) => Promise<number>;
};

const PurchaseContext = createContext<PurchaseContextValue | null>(null);

/**
 * Si el módulo de facturación de Play falla en un dispositivo (billing no
 * disponible, servicio caído), las compras quedan desactivadas pero la app
 * sigue funcionando: nunca debe tumbar el arranque.
 */
export function PurchaseProvider({ children }: PropsWithChildren) {
  if (!PURCHASES_ENABLED) {
    return <UnavailablePurchaseProvider>{children}</UnavailablePurchaseProvider>;
  }

  return (
    <AppErrorBoundary fallback={<UnavailablePurchaseProvider>{children}</UnavailablePurchaseProvider>}>
      <ConnectedPurchaseProvider>{children}</ConnectedPurchaseProvider>
    </AppErrorBoundary>
  );
}

const purchasesUnavailable = async (): Promise<number> => {
  throw new Error("Las compras no están disponibles en este dispositivo ahora mismo.");
};

function UnavailablePurchaseProvider({ children }: PropsWithChildren) {
  return (
    <PurchaseContext.Provider
      value={{ connected: false, products: [], outcome: null, startCoachPurchase: purchasesUnavailable, startLeaguePurchase: purchasesUnavailable, redeemCoachOfferCode: purchasesUnavailable, redeemLeagueOfferCode: purchasesUnavailable }}
    >
      {children}
    </PurchaseContext.Provider>
  );
}

function ConnectedPurchaseProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  // expo-iap 4 sustituyó `currentPurchase`/`currentPurchaseError` por
  // callbacks; los reflejamos en estado para conservar el flujo por efectos.
  const [currentPurchase, setCurrentPurchase] = useState<Purchase | null>(null);
  const [currentPurchaseError, setCurrentPurchaseError] = useState<ExpoPurchaseError | null>(null);
  const { connected, products, fetchProducts, finishTransaction, getAvailablePurchases, availablePurchases, requestPurchase } = useIAP({
    onPurchaseSuccess: setCurrentPurchase,
    onPurchaseError: setCurrentPurchaseError
  });
  const [intents, setIntents] = useState<PurchaseIntent[]>([]);
  const [intentsLoaded, setIntentsLoaded] = useState(false);
  const [outcome, setOutcome] = useState<PurchaseOutcome | null>(null);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const processingTokens = useRef(new Set<string>());
  const handledPurchaseError = useRef<unknown>(null);

  useEffect(() => {
    setIntentsLoaded(false);
    setIntents([]);
    if (!user?.uid) return;
    let active = true;
    void loadPurchaseIntents(user.uid).then((stored) => {
      if (!active) return;
      setIntents(stored);
      setIntentsLoaded(true);
    }).catch(() => {
      // Si el almacenamiento local falla, no bloqueamos la recuperación de
      // compras de esta sesión: seguimos sin intents guardados.
      if (active) setIntentsLoaded(true);
    });
    return () => { active = false; };
  }, [user?.uid]);

  useEffect(() => {
    if (!connected) return;
    void fetchProducts({ skus: [...PURCHASE_PRODUCT_IDS], type: "in-app" });
    void getAvailablePurchases();
  }, [connected, fetchProducts, getAvailablePurchases]);

  const forgetIntent = useCallback(async (ownerId: string, productId: string) => {
    await removePurchaseIntent(ownerId, productId);
    setIntents((current) => current.filter((item) => !(item.ownerId === ownerId && item.productId === productId)));
  }, []);

  const processRecoveredPurchase = useCallback(async (purchase: Purchase) => {
    // En iOS el identificador de transacción es transactionId; en Android
    // es purchaseToken. Usamos el que exista para deduplicar y para pasar
    // al verificador correcto.
    const dedupKey = purchase.transactionId ?? purchase.purchaseToken;
    if (!dedupKey || !user?.uid || processingTokens.current.has(dedupKey)) return;
    const intent = intents.find((item) => item.ownerId === user.uid && item.productId === purchase.productId);
    if (!intent) return;
    processingTokens.current.add(dedupKey);
    setOutcome({ kind: intent.kind, productId: intent.productId, status: "recovering", adId: intent.kind === "coach" ? intent.adId : undefined, intentCreatedAt: intent.createdAt, occurredAt: Date.now() });
    try {
      if (Platform.OS === "ios") {
        if (!purchase.transactionId) throw new Error("La transacción de App Store no es válida.");
        const verified = await verifyApplePurchase(intent, purchase.transactionId);
        await finishTransaction({ purchase, isConsumable: true });
        await forgetIntent(intent.ownerId, intent.productId);
        setOutcome(intent.kind === "coach"
          ? { kind: "coach", productId: intent.productId, status: "verified", adId: intent.adId, intentCreatedAt: intent.createdAt, occurredAt: Date.now() }
          : { kind: "league", productId: intent.productId, status: "verified", leagueId: verified.leagueId, intentCreatedAt: intent.createdAt, occurredAt: Date.now() });
      } else {
        if (!purchase.purchaseToken) throw new Error("La compra de Google Play no es válida.");
        const verified = await verifyAndroidPurchase(intent, purchase.purchaseToken);
        await finishTransaction({ purchase, isConsumable: true });
        await forgetIntent(intent.ownerId, intent.productId);
        setOutcome(intent.kind === "coach"
          ? { kind: "coach", productId: intent.productId, status: "verified", adId: intent.adId, intentCreatedAt: intent.createdAt, occurredAt: Date.now() }
          : { kind: "league", productId: intent.productId, status: "verified", leagueId: verified.leagueId, intentCreatedAt: intent.createdAt, occurredAt: Date.now() });
      }
      void getAvailablePurchases();
    } catch (error) {
      setOutcome({
        kind: intent.kind,
        productId: intent.productId,
        status: "error",
        adId: intent.kind === "coach" ? intent.adId : undefined,
        intentCreatedAt: intent.createdAt,
        message: error instanceof Error ? error.message : "La compra sigue pendiente de verificación.",
        occurredAt: Date.now()
      });
    } finally {
      processingTokens.current.delete(dedupKey);
    }
  }, [user?.uid, intents, finishTransaction, forgetIntent, getAvailablePurchases]);

  useEffect(() => {
    if (!intentsLoaded) return;
    const purchases = [...availablePurchases, ...(currentPurchase ? [currentPurchase] : [])];
    // En iOS el identificador es transactionId; en Android es purchaseToken.
    // Usamos el que exista para deduplicar. Si usamos solo purchaseToken,
    // las compras de iOS (donde purchaseToken es undefined) se filtran y
    // nunca se procesan — dejando transacciones pendientes en StoreKit.
    const unique = new Map(purchases.map((item) => [
      item.transactionId ?? item.purchaseToken,
      item
    ]).filter((entry): entry is [string, typeof purchases[number]] => Boolean(entry[0])));
    unique.forEach((purchase) => { void processRecoveredPurchase(purchase); });
  }, [intentsLoaded, intents, availablePurchases, currentPurchase, processRecoveredPurchase]);

  useEffect(() => {
    if (!currentPurchaseError || !user?.uid) return;
    if (handledPurchaseError.current === currentPurchaseError) return;
    handledPurchaseError.current = currentPurchaseError;
    const productId = currentPurchaseError.productId || activeProductId;
    if (!productId) return;
    const intent = intents.find((item) => item.productId === productId && item.ownerId === user.uid);
    const disposition = purchaseErrorDisposition(currentPurchaseError.code);
    if (disposition === "recover") {
      setOutcome({ kind: productId === PRIVATE_LEAGUE_PRODUCT.id ? "league" : "coach", productId, status: "recovering", adId: intent?.kind === "coach" ? intent.adId : undefined, intentCreatedAt: intent?.createdAt, message: "Recuperando la compra anterior…", occurredAt: Date.now() });
      void getAvailablePurchases();
      return;
    }
    const kind = productId === PRIVATE_LEAGUE_PRODUCT.id ? "league" : "coach";
    // Solo se borra el intent si es seguro que no habrá transacción. Con un
    // error no terminal (red, pago pendiente o diferido) la tienda puede
    // cobrar más tarde y el intent es lo que permite entregar esa compra.
    if (disposition === "forget") void forgetIntent(user.uid, productId);
    const cancelled = isPurchaseCancelled(currentPurchaseError.code);
    const awaitingApproval = isPurchaseAwaitingApproval(currentPurchaseError.code);
    setOutcome({
      kind,
      productId,
      status: cancelled ? "cancelled" : "error",
      adId: intent?.kind === "coach" ? intent.adId : undefined,
      intentCreatedAt: intent?.createdAt,
      // Sin mensaje, el checkout enseña su texto traducido de «pago pendiente».
      message: cancelled || awaitingApproval ? undefined : currentPurchaseError.message,
      occurredAt: Date.now()
    });
  }, [currentPurchaseError, activeProductId, user?.uid, intents, forgetIntent, getAvailablePurchases]);

  const start = useCallback(async (intent: PurchaseIntent) => {
    if (!connected) throw new Error(`${Platform.OS === "ios" ? "App Store" : "Google Play"} no está disponible en este momento.`);
    await savePurchaseIntent(intent);
    setIntents((current) => [...current.filter((item) => item.productId !== intent.productId), intent]);
    setActiveProductId(intent.productId);
    setOutcome(null);
    let appAccountToken: string;
    try {
      appAccountToken = await iapAccountTokenForUid(intent.ownerId);
    } catch (error) {
      // La tienda aún no ha recibido nada: no puede existir transacción.
      await forgetIntent(intent.ownerId, intent.productId);
      throw error;
    }
    try {
      await requestPurchase({
        request: Platform.OS === "ios"
          ? { apple: { sku: intent.productId, appAccountToken } }
          : { google: { skus: [intent.productId], obfuscatedAccountId: appAccountToken } },
        type: "in-app"
      });
    } catch (error) {
      const code = (error as { code?: string })?.code;
      const disposition = purchaseErrorDisposition(code);
      if (disposition === "recover") {
        void getAvailablePurchases();
        return intent.createdAt;
      }
      if (disposition === "forget") await forgetIntent(intent.ownerId, intent.productId);
      throw error;
    }
    return intent.createdAt;
  }, [connected, forgetIntent, getAvailablePurchases, requestPurchase]);

  const startCoachPurchase = useCallback(async (ad: CoachAd) => {
    if (!user?.uid || ad.ownerId !== user.uid) throw new Error("La sesión no coincide con el anuncio.");
    const productId = COACH_PRODUCTS[ad.plan].id;
    return start({ kind: "coach", ownerId: user.uid, productId, adId: ad.id, plan: ad.plan, createdAt: Date.now() });
  }, [user?.uid, start]);

  const startLeaguePurchase = useCallback(async (input: PrivateLeagueInput) => {
    if (!user?.uid) throw new Error("Inicia sesión para crear la liga.");
    return start({ kind: "league", ownerId: user.uid, productId: PRIVATE_LEAGUE_PRODUCT.id, input, createdAt: Date.now() });
  }, [user?.uid, start]);

  const redeemWithIntent = useCallback(async (intent: PurchaseIntent) => {
    if (!canPresentOfferCode()) {
      throw new Error("Los códigos promocionales de App Store solo están disponibles en iOS.");
    }
    await savePurchaseIntent(intent);
    setIntents((current) => [...current.filter((item) => item.productId !== intent.productId), intent]);
    setActiveProductId(intent.productId);
    setOutcome(null);
    try {
      await presentOfferCodeRedeemSheet();
      // Keep the saved intent recoverable if the store is temporarily offline.
      void getAvailablePurchases().catch(() => {});
    } catch (error) {
      await forgetIntent(intent.ownerId, intent.productId);
      throw error;
    }
    return intent.createdAt;
  }, [forgetIntent, getAvailablePurchases]);

  const redeemCoachOfferCode = useCallback(async (ad: CoachAd) => {
    if (!user?.uid || ad.ownerId !== user.uid) throw new Error("La sesión no coincide con el anuncio.");
    const productId = COACH_PRODUCTS[ad.plan].id;
    return redeemWithIntent({ kind: "coach", ownerId: user.uid, productId, adId: ad.id, plan: ad.plan, createdAt: Date.now() });
  }, [user?.uid, redeemWithIntent]);

  const redeemLeagueOfferCode = useCallback(async (input: PrivateLeagueInput) => {
    if (!user?.uid) throw new Error("Inicia sesión para crear la liga.");
    return redeemWithIntent({ kind: "league", ownerId: user.uid, productId: PRIVATE_LEAGUE_PRODUCT.id, input, createdAt: Date.now() });
  }, [user?.uid, redeemWithIntent]);

  const value = useMemo<PurchaseContextValue>(() => ({ connected, products, outcome, startCoachPurchase, startLeaguePurchase, redeemCoachOfferCode, redeemLeagueOfferCode }), [connected, products, outcome, startCoachPurchase, startLeaguePurchase, redeemCoachOfferCode, redeemLeagueOfferCode]);
  return <PurchaseContext.Provider value={value}>{children}</PurchaseContext.Provider>;
}

export function usePurchases() {
  const value = useContext(PurchaseContext);
  if (!value) throw new Error("usePurchases debe usarse dentro de PurchaseProvider.");
  return value;
}
