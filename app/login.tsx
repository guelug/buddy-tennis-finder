import { useEffect, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams, useRootNavigationState } from "expo-router";
import Constants from "expo-constants";
import { Card } from "@/components/card";
import { PrimaryButton } from "@/components/primary-button";
import { Icon } from "@/components/icon";
import { GoogleLogo } from "@/components/icons/google-logo";
import { AppleLogo } from "@/components/icons/apple-logo";
import { BrandLockup } from "@/components/brand-lockup";
import { TennisBall } from "@/components/tennis-ball";
import { bgLoginLive, bgLoginLiveLight, LandingFeatureCards, LiveBackground, LiveBallStage } from "@/components/live-visuals";
import {
  describeAuthError,
  isNativeGoogleAuthConfigured,
  resetPassword,
  signInWithApple,
  signInWithEmail,
  signInWithGoogleNative,
  signInWithGooglePopup,
  signUpWithEmail,
  useAuth
} from "@/lib/firebase-auth";
import { broadcast, colors, radii, shadows, spacing, typography, useBreakpoint, useContentInsets, useThemeMode } from "@/theme";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { useI18n } from "@/lib/i18n";

type EmailMode = "signin" | "signup";

export default function LoginScreen() {
  const appVersion = Constants.expoConfig?.version ?? "1.0.4";
  const { isConfigured, user } = useAuth();
  // El root layout puede no estar montado aún cuando `user` cambia (p. ej. justo
  // tras registrarse); esperamos a que el navigator tenga key antes de navegar,
  // o expo-router lanza "Attempted to navigate before mounting the Root Layout".
  const rootNavigationState = useRootNavigationState();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const navReady = Boolean(rootNavigationState?.key);
  const { height: viewportHeight, width: viewportWidth } = useWindowDimensions();
  const { isDesktop } = useBreakpoint();
  const duo = useDuoLayout();
  const contentInsets = useContentInsets();
  const splitLogin = isDesktop || duo.twoColumn;
  const { isLight, toggleMode } = useThemeMode();
  const { t } = useI18n();
  const [busy, setBusy] = useState<"google" | "apple" | "email" | null>(null);

  // --- Email + contraseña ---
  const [emailMode, setEmailMode] = useState<EmailMode>("signin");
  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);

  // --- Anti-spam (sin dependencias externas; ver también App Check en firebase.config.ts) ---
  // Honeypot: campo invisible para personas, que los bots de registro masivo
  // rellenan igual porque no "ven" el formulario, solo el DOM/HTML.
  const [honeypot, setHoneypot] = useState("");
  // Time-trap: un registro completado en <900ms desde que se abrió el
  // formulario es casi seguro un script, no una persona escribiendo.
  const [formOpenedAt, setFormOpenedAt] = useState<number | null>(null);
  // Cooldown progresivo tras varios intentos fallidos seguidos (fuerza bruta
  // de contraseñas / credential stuffing contra una cuenta).
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);

  // Única fuente de navegación post-login: en cuanto hay sesión, salimos de
  // /login hacia /(tabs). Si el perfil está incompleto, AuthGate (que envuelve
  // todo el Stack) redirige a /onboarding — no duplicamos esa consulta aquí,
  // porque hacerlo en paralelo genera una carrera: AuthGate vuelve a mostrar su
  // loader (desmontando este Stack/pantalla) justo cuando `user` cambia, así
  // que un router.replace() propio puede disparar sobre un Stack ya desmontado
  // ("Attempted to navigate before mounting the Root Layout").
  useEffect(() => {
    if (!navReady || !user) return;
    const safeReturnTo = typeof returnTo === "string"
      && returnTo.startsWith("/")
      && !returnTo.startsWith("//")
      && returnTo.length <= 500
      ? returnTo
      : "/(tabs)";
    router.replace(safeReturnTo as never);
  }, [navReady, user, returnTo]);

  async function handleGoogle() {
    if (Platform.OS === "web") {
      try {
        setBusy("google");
        await signInWithGooglePopup();
        // La navegación la realiza el efecto que observa `user`, cuando
        // AuthProvider ya confirmó y persistió la sesión.
      } catch (error) {
        Alert.alert(t("auth.error.google"), describeError(error, t("auth.error.fallback")));
      } finally {
        setBusy(null);
      }
      return;
    }

    if (!isNativeGoogleAuthConfigured()) {
      Alert.alert(
        t("auth.googleNotConfigured"),
        Platform.OS === "android"
          ? t("auth.googleAndroidMissing")
          : t("auth.googleIosMissing")
      );
      return;
    }
    try {
      setBusy("google");
      await signInWithGoogleNative();
    } catch (error) {
      Alert.alert(t("auth.error.google"), describeError(error, t("auth.error.fallback")));
    } finally {
      setBusy(null);
    }
  }

  async function handleApple() {
    try {
      setBusy("apple");
      await signInWithApple();
    } catch (error) {
      if ((error as { code?: string })?.code === "ERR_CANCELED") return;
      Alert.alert(t("auth.error.apple"), describeError(error, t("auth.error.fallback")));
    } finally {
      setBusy(null);
    }
  }

  async function handleEmailSubmit() {
    setEmailError(null);

    // Cooldown activo: bloqueamos antes de tocar red o Firebase.
    if (cooldownUntil && Date.now() < cooldownUntil) {
      const secondsLeft = Math.ceil((cooldownUntil - Date.now()) / 1000);
      setEmailError(t("auth.error.tooManyAttempts", { seconds: secondsLeft }));
      return;
    }

    // Honeypot relleno → tráfico automatizado. No llamamos a Firebase (evita
    // gastar cuota) ni damos pistas de qué falló.
    if (honeypot.trim().length > 0) {
      setEmailError(t("auth.error.request"));
      return;
    }

    // Formulario completado sospechosamente rápido (solo al crear cuenta).
    if (emailMode === "signup" && formOpenedAt && Date.now() - formOpenedAt < 900) {
      setEmailError(t("auth.error.wait"));
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setEmailError(t("auth.error.credentials"));
      return;
    }
    if (emailMode === "signup" && password.length < 6) {
      setEmailError(t("auth.error.passwordLength"));
      return;
    }
    try {
      setBusy("email");
      if (emailMode === "signup") {
        await signUpWithEmail(trimmedEmail, password, name);
      } else {
        await signInWithEmail(trimmedEmail, password);
      }
      // La navegación la realiza el efecto que observa `user`.
      setFailedAttempts(0);
    } catch (error) {
      setEmailError(describeAuthError(error));
      setFailedAttempts((count) => {
        const next = count + 1;
        if (next >= 5) {
          setCooldownUntil(Date.now() + 30_000);
          return 0;
        }
        return next;
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleForgotPassword() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError(t("auth.error.emailForReset"));
      return;
    }
    try {
      setBusy("email");
      await resetPassword(trimmedEmail);
      Alert.alert(t("auth.resetSent"), t("auth.resetSentBody", { email: trimmedEmail }));
    } catch (error) {
      setEmailError(describeAuthError(error));
    } finally {
      setBusy(null);
    }
  }

  // Apple web necesita Service ID + redirect OAuth propio. Hasta configurarlo,
  // mostramos el botón únicamente donde el flujo nativo está implementado.
  const showApple = Platform.OS === "ios";
  const showGoogle = true;
  const pageBackground = isLight ? "#EEF5E9" : colors.background;
  const cardBackground = isLight ? "#FFFFFF" : colors.surface;
  const cardBorder = isLight ? "rgba(77,143,25,0.20)" : `${colors.neon}28`;
  const textPrimary = isLight ? "#102016" : colors.textPrimary;
  const textSecondary = isLight ? "#53635A" : colors.textSecondary;
  const textTertiary = isLight ? "#748176" : colors.textTertiary;

  const loginCard = (
    <Animated.View entering={FadeInUp.delay(120).duration(520)} style={{ width: "100%", maxWidth: 440 }}>
      <Card
        variant="elevated"
        pad={duo.tableTop ? "md" : isDesktop ? "xl" : "lg"}
        style={{
          backgroundColor: cardBackground,
          borderColor: cardBorder,
          boxShadow: shadows.floating
        }}
      >
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, marginBottom: duo.tableTop ? spacing.sm : spacing.md }}>
          <View
            style={{
              alignItems: "center",
              backgroundColor: colors.courtLight,
              borderRadius: radii.lg,
              height: 48,
              justifyContent: "center",
              width: 48
            }}
          >
            <TennisBall size={30} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ ...broadcast.jersey, color: colors.neon, fontSize: 12, letterSpacing: 2 }}>
              MATCHPOINT TENNIS
            </Text>
            <Text style={{ ...typography.footnote, color: textSecondary }}>
              {t("auth.tagline")}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isLight ? t("common.enableDarkMode") : t("common.enableLightMode")}
            onPress={toggleMode}
            style={{
              alignItems: "center",
              backgroundColor: isLight ? "rgba(15,32,22,0.07)" : "rgba(255,255,255,0.08)",
              borderColor: isLight ? "rgba(77,143,25,0.16)" : "rgba(255,255,255,0.12)",
              borderRadius: radii.pill,
              borderWidth: 1,
              height: 48,
              justifyContent: "center",
              width: 48
            }}
          >
            <Icon name={isLight ? "globe" : "zap"} size={17} color={isLight ? colors.court : colors.neon} weight="bold" />
          </Pressable>
        </View>

        <View style={{ gap: spacing.xs, marginBottom: duo.tableTop ? spacing.sm : spacing.lg }}>
          <Text style={{ ...typography.title, color: textPrimary, fontSize: duo.tableTop ? 22 : 26 }}>
            {t("auth.title")}
          </Text>
          {duo.tableTop ? null : (
          <Text style={{ ...typography.body, color: textSecondary }}>
            {t("auth.subtitle")}
          </Text>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
            <View
              style={{
                backgroundColor: isLight ? "rgba(77,143,25,0.12)" : "rgba(198,241,53,0.14)",
                borderRadius: radii.pill,
                paddingHorizontal: spacing.sm,
                paddingVertical: 4
              }}
            >
              <Text
                style={{
                  ...broadcast.jersey,
                  color: isLight ? colors.court : colors.neon,
                  fontSize: 10,
                  letterSpacing: 1.4
                }}
              >
                {t("auth.recommended")}
              </Text>
            </View>
            <Text style={{ ...typography.footnote, color: textTertiary }}>
              {t("auth.fastest")}
            </Text>
          </View>

          {showGoogle ? (
            <PrimaryButton
              label={busy === "google" ? t("auth.connecting") : t("auth.continueGoogle")}
              onPress={handleGoogle}
              disabled={busy !== null}
              variant="solid"
              size="lg"
              textColor="#1F1F1F"
              style={{
                backgroundColor: "#FFFFFF",
                borderColor: "rgba(31,31,31,0.18)",
                borderWidth: 1,
                boxShadow: isLight
                  ? "0 10px 26px -8px rgba(35,73,30,0.34)"
                  : "0 10px 30px -8px rgba(198,241,53,0.32)",
                height: duo.tableTop ? 48 : 58
              }}
              icon={<GoogleLogo size={21} />}
            />
          ) : null}

          {showApple ? (
            <PrimaryButton
              label={busy === "apple" ? t("auth.connecting") : t("auth.continueApple")}
              onPress={handleApple}
              disabled={busy !== null}
              variant="solid"
              size="lg"
              textColor="#FFFFFF"
              style={{ backgroundColor: "#000000" }}
              icon={<AppleLogo size={20} color="#FFFFFF" />}
            />
          ) : null}

          {!emailFormOpen ? (
            <>
              <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingVertical: 2 }}>
                <View style={{ backgroundColor: cardBorder, flex: 1, height: 1 }} />
                <Text style={{ ...typography.footnote, color: textTertiary }}>{t("auth.otherOption")}</Text>
                <View style={{ backgroundColor: cardBorder, flex: 1, height: 1 }} />
              </View>
              <PrimaryButton
                label={t("auth.emailEntry")}
                onPress={() => {
                  setEmailFormOpen(true);
                  setFormOpenedAt(Date.now());
                }}
                disabled={busy !== null}
                variant="ghost"
                size="md"
                style={{ backgroundColor: isLight ? "rgba(15,32,22,0.04)" : "rgba(255,255,255,0.04)" }}
                icon={<Icon name="user" size={17} color={textSecondary} />}
              />
            </>
          ) : null}
        </View>

        {emailFormOpen ? (
          <Animated.View entering={FadeIn.duration(200)} style={{ gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
              <View style={{ backgroundColor: cardBorder, flex: 1, height: 1 }} />
              <Text style={{ ...typography.footnote, color: textTertiary }}>
                {emailMode === "signup" ? t("auth.createAccount") : t("auth.title")}
              </Text>
              <View style={{ backgroundColor: cardBorder, flex: 1, height: 1 }} />
            </View>

            {/* Honeypot: invisible y no navegable para personas (aria-hidden +
                fuera de pantalla), pero presente en el DOM para que los bots
                de registro masivo lo rellenen igual. Si llega con contenido,
                tratamos el envío como spam. */}
            <TextInput
              value={honeypot}
              onChangeText={setHoneypot}
              placeholder="Sitio web"
              autoComplete="off"
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              tabIndex={-1}
              {...({ "aria-hidden": true } as object)}
              style={{ height: 0, opacity: 0, position: "absolute", width: 0 }}
            />

            {emailMode === "signup" ? (
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t("auth.namePlaceholder")}
                placeholderTextColor={textTertiary}
                autoCapitalize="words"
                style={[emailInputStyle, { borderColor: cardBorder, color: textPrimary }]}
              />
            ) : null}
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={t("auth.emailPlaceholder")}
              placeholderTextColor={textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              style={[emailInputStyle, { borderColor: cardBorder, color: textPrimary }]}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={t("auth.passwordPlaceholder")}
              placeholderTextColor={textTertiary}
              secureTextEntry
              textContentType={emailMode === "signup" ? "newPassword" : "password"}
              style={[emailInputStyle, { borderColor: cardBorder, color: textPrimary }]}
            />

            {emailError ? (
              <Text style={{ ...typography.footnote, color: colors.danger }}>{emailError}</Text>
            ) : null}

            <PrimaryButton
              label={
                busy === "email"
                  ? t("auth.working")
                  : emailMode === "signup"
                    ? t("auth.createAccount")
                    : t("auth.title")
              }
              onPress={handleEmailSubmit}
              disabled={busy !== null}
              size="lg"
            />

            <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
              <Pressable
                onPress={() => {
                  setEmailError(null);
                  setFormOpenedAt(Date.now());
                  setEmailMode((mode) => (mode === "signup" ? "signin" : "signup"));
                }}
                disabled={busy !== null}
              >
                <Text style={{ ...typography.footnote, color: isLight ? colors.court : colors.neon, fontWeight: "700" }}>
                  {emailMode === "signup" ? t("auth.haveAccount") : t("auth.createNew")}
                </Text>
              </Pressable>
              {emailMode === "signin" ? (
                <Pressable onPress={handleForgotPassword} disabled={busy !== null}>
                  <Text style={{ ...typography.footnote, color: textSecondary }}>
                    {t("auth.forgotPassword")}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </Animated.View>
        ) : null}

        {!isConfigured ? (
          <Pressable
            onPress={() => router.replace("/home")}
            style={({ pressed }) => ({
              alignItems: "center",
              backgroundColor: pressed ? "rgba(198,241,53,0.20)" : colors.courtLight,
              borderColor: `${colors.neon}36`,
              borderRadius: radii.pill,
              borderWidth: 1,
              marginTop: duo.tableTop ? spacing.sm : spacing.lg,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm
            })}
          >
            <Text style={{ ...typography.caption, color: colors.neon }}>
              {t("auth.demo")}
            </Text>
          </Pressable>
        ) : null}

        {duo.tableTop ? null : (
        <Text
          style={{
            ...typography.footnote,
            color: textTertiary,
            marginTop: spacing.lg,
            textAlign: "center"
          }}
        >
          {t("auth.privacyConsent")}
        </Text>
        )}
      </Card>
    </Animated.View>
  );

  // -------------------------------------------------------------------------
  // Desktop (≥1024): split-screen — panel de marca a la izquierda, login a la derecha.
  // -------------------------------------------------------------------------
  if (splitLogin) {
    const bookPane = duo.book && duo.fold ? Math.max(280, duo.fold.x - 8) : undefined;
    const tableTopBrand = duo.tableTop && duo.fold ? Math.max(220, duo.fold.y - 48) : undefined;
    // LiveBackground defaults to width/minWidth 100%. Keep every split pane on a
    // pixel width: switching from "100%" to a number leaves the brand pane full
    // bleed after table-top unfolds, and the sign-in column collapses.
    const openSplit = duo.twoColumn && !duo.book && !duo.tableTop;
    const openBrandWidth = openSplit ? Math.round(viewportWidth * 0.5) : undefined;
    const brandWidth = duo.book && bookPane
      ? bookPane
      : duo.tableTop
        ? viewportWidth
        : (openBrandWidth ?? Math.round(viewportWidth * 0.5));
    const formWidth = duo.book && duo.fold
      ? Math.max(280, viewportWidth - (duo.fold.x + duo.fold.width))
      : duo.tableTop
        ? viewportWidth
        : Math.max(0, viewportWidth - brandWidth);
    const narrowOpenPane = openSplit && brandWidth < 420;
    const formPadLeft = (duo.tableTop ? spacing.md : narrowOpenPane ? spacing.lg : spacing.xxl) + contentInsets.left;
    const formPadRight = (duo.tableTop ? spacing.md : narrowOpenPane ? spacing.lg : spacing.xxl) + contentInsets.right;
    const splitCardWidth = Math.min(440, Math.max(0, formWidth - formPadLeft - formPadRight));
    const brandHeight = tableTopBrand ?? viewportHeight;
    return (
      <View style={{ flex: 1, flexDirection: duo.tableTop ? "column" : "row", gap: duo.book ? Math.max(duo.foldGap, 16) : duo.tableTop ? Math.max(duo.foldGap, 16) : 0, backgroundColor: pageBackground, minHeight: viewportHeight, overflow: "hidden" }}>
        <LiveBackground
          source={bgLoginLive}
          lightSource={bgLoginLiveLight}
          overlay={isLight ? 0.32 : 0.46}
          style={{
            flex: duo.tableTop || duo.book ? 0 : 1,
            flexGrow: duo.tableTop || duo.book ? 0 : 1,
            height: brandHeight,
            maxHeight: brandHeight,
            minHeight: brandHeight,
            minWidth: 0,
            width: brandWidth,
            justifyContent: "center",
            overflow: "hidden",
            padding: duo.tableTop || duo.book || narrowOpenPane ? spacing.lg : spacing.xxxl,
            paddingRight: (duo.tableTop || duo.book || narrowOpenPane ? spacing.lg : spacing.xxxl) + contentInsets.right
          }}
        >
          <Animated.View entering={FadeIn.duration(600)} style={{ gap: duo.tableTop ? spacing.md : spacing.xl, maxWidth: bookPane ? bookPane - 32 : 720, alignSelf: "center", width: "100%" }}>
            <BrandLockup size={duo.tableTop ? "md" : "lg"} light={isLight} />

            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xl, flexWrap: "wrap" }}>
              <View style={{ flex: 1, gap: spacing.lg, minWidth: duo.book || narrowOpenPane ? 0 : 280 }}>
                <Text
                  style={{
                    ...broadcast.hero,
                    color: isLight ? "#102016" : "#FFFFFF",
                    fontSize: duo.tableTop || duo.book || narrowOpenPane ? 34 : 50,
                    lineHeight: duo.tableTop || duo.book || narrowOpenPane ? 38 : 52,
                    textShadowColor: isLight ? "rgba(255,255,255,0.6)" : "rgba(2,5,3,0.85)",
                    textShadowOffset: { width: 0, height: 2 },
                    textShadowRadius: 14
                  }}
                >
                  {t("auth.desktopTitle")}
                </Text>
                <Text style={{ ...typography.body, color: isLight ? "rgba(16,32,22,0.72)" : "rgba(255,255,255,0.78)", fontSize: 16, lineHeight: 24 }}>
                  {t("auth.desktopBody")}
                </Text>
              </View>
              {duo.tableTop || duo.book || narrowOpenPane ? null : <LiveBallStage label="APP" size={120} />}
            </View>

            {duo.tableTop ? null : <LandingFeatureCards />}
          </Animated.View>
        </LiveBackground>

        <ScrollView
          style={{
            flex: 1,
            minWidth: 0,
            width: formWidth
          }}
          contentContainerStyle={{
            alignItems: "center",
            flexGrow: 1,
            justifyContent: duo.tableTop ? "flex-start" : "center",
            padding: duo.tableTop ? spacing.md : narrowOpenPane ? spacing.lg : spacing.xxl,
            paddingBottom: duo.tableTop ? spacing.xxl + 48 : undefined,
            paddingLeft: formPadLeft,
            paddingRight: formPadRight
          }}
        >
          <View style={{ width: splitCardWidth }}>{loginCard}</View>
        </ScrollView>
      </View>
    );
  }

  // -------------------------------------------------------------------------
  // Móvil / tablet (<1024): fondo de marca a pantalla completa + branding + card.
  // Layout compacto que cabe en una pantalla sin scroll (como el concepto).
  // -------------------------------------------------------------------------
  return (
    <LiveBackground
      source={bgLoginLive}
      lightSource={bgLoginLiveLight}
      overlay={isLight ? 0.5 : 0.55}
      style={{ flex: 1 }}
    >
      <SafeAreaView edges={["top", "bottom", "left"]} style={{ flex: 1 }}>
        <ScrollView
          // Sin esto, en iOS el teclado tapaba los campos de correo y
          // contraseña al enfocarlos. Android ya lo cubre con adjustResize.
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, overscrollBehaviorY: "contain", touchAction: "pan-y" } as object}
          contentContainerStyle={{
            flexGrow: 1,
            alignItems: "center",
            justifyContent: "space-between",
            paddingLeft: spacing.base + contentInsets.left,
            paddingRight: spacing.base + contentInsets.right,
            paddingVertical: spacing.lg
          }}
        >
          {/* Branding compacto arriba (~25% de la pantalla) */}
          <Animated.View
            entering={FadeIn.duration(600)}
            style={{ alignItems: "center", gap: spacing.sm, paddingTop: spacing.md }}
          >
            <View
              style={{
                alignItems: "center",
                backgroundColor: isLight ? "rgba(255,255,255,0.36)" : "rgba(7,12,8,0.42)",
                borderColor: isLight ? "rgba(77,143,25,0.22)" : `${colors.neon}30`,
                borderRadius: 999,
                height: 72,
                justifyContent: "center",
                width: 72
              }}
            >
              <TennisBall size={48} />
            </View>
            <Text style={{ ...typography.title, color: textPrimary, textAlign: "center", fontSize: 20 }}>
              MP Tennis League App
            </Text>
            <Text
              style={{
                ...typography.body,
                color: textSecondary,
                textAlign: "center",
                maxWidth: 280,
                fontSize: 13,
                lineHeight: 18
              }}
            >
              {t("auth.mobileTagline")}
            </Text>
          </Animated.View>

          {/* Card de login al centro/abajo (~55%) */}
          <View style={{ width: Math.min(420, Math.max(0, viewportWidth - (spacing.base + contentInsets.left) - (spacing.base + contentInsets.right))) }}>{loginCard}</View>

          {/* Footer fino (~10%) */}
          <Pressable onPress={toggleMode} style={{ padding: spacing.sm }}>
            <Text style={{ ...typography.footnote, color: textTertiary, fontSize: 12 }}>
              {isLight ? t("common.darkMode") : t("common.lightMode")} · v{appVersion}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </LiveBackground>
  );
}

function describeError(error: unknown, fallback = "Try again in a few moments.") {
  if (error instanceof Error) return error.message;
  return fallback;
}

const emailInputStyle = {
  ...typography.body,
  borderRadius: radii.md,
  borderWidth: 1,
  height: 50,
  paddingHorizontal: spacing.md
} as const;
