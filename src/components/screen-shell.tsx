import { PropsWithChildren, useCallback, useState } from "react";
import { Platform, RefreshControl, ScrollView, View, useWindowDimensions } from "react-native";
import { colors, contentWidth, spacing, useBreakpoint, useContentInsets, useTabBarScrollPadding } from "@/theme";
import { useDuoLayout } from "@/lib/duo-layout-context";

type ShellWidth = keyof typeof contentWidth;

type ScreenShellProps = PropsWithChildren<{
  /** Ancho máximo del contenido en pantallas grandes. Default `base` (640). */
  width?: ShellWidth;
  /**
   * Padding inferior extra por encima del clearance del tab bar.
   * En móvil el tab bar se calcula con safe-area real; este valor solo suma aire.
   */
  bottomInset?: number;
  /**
   * Añade padding superior según el notch/status bar.
   * Usar en pantallas sin header nativo (p. ej. perfil público, onboarding).
   */
  topSafe?: boolean;
  /** Recarga de datos al tirar hacia abajo (pull-to-refresh nativo). */
  onRefresh?: () => Promise<unknown> | void;
  /**
   * Ajuste automático de insets del teclado/scroll (default `true`, necesario
   * en pantallas con formularios). Desactivarlo en pantallas SIN inputs y con
   * SafeAreaView propio: la combinación de `automaticallyAdjustKeyboardInsets`
   * + `contentInsetAdjustmentBehavior="automatic"` con insets ya resueltos por
   * el contenedor puede corromper el contentOffset en iOS (la home se quedaba
   * "caída" mostrando solo el fondo, sin poder subir).
   */
  keyboardAware?: boolean;
}>;

/**
 * Contenedor de pantalla: en móvil ocupa todo el ancho; en tablet/desktop
 * centra el contenido con un ancho máximo para que la app no se "estire"
 * en ventanas grandes de web.
 *
 * El padding inferior se adapta a insets del sistema + tab bar flotante
 * para que botones (Cómo llegar, Perfil, etc.) no queden tapados en
 * móviles con gestos o pantallas estrechas.
 */
export function ScreenShell({
  children,
  width = "base",
  bottomInset = 0,
  topSafe = false,
  onRefresh,
  keyboardAware = true
}: ScreenShellProps) {
  const { isWide } = useBreakpoint();
  const duo = useDuoLayout();
  const { width: windowWidth } = useWindowDimensions();
  const tabPadding = useTabBarScrollPadding(bottomInset);
  const insets = useContentInsets();
  const canvasWide = isWide || duo.twoColumn;
  const safeBottom = canvasWide && !duo.twoColumn ? Math.max(40, bottomInset || 32) : tabPadding;
  const horizontalPad = canvasWide ? spacing.lg : spacing.base;
  // Status, camera, and the Duo vertical bar reserve the trailing edge in every
  // pose, including the closed outer display. Book columns still measure the
  // hinge from the window, so this inset does not pull them across the fold.
  const padLeft = horizontalPad + insets.left;
  const padRight = horizontalPad + insets.right;
  const maxWidth = duo.twoColumn ? contentWidth.wide : contentWidth[width];
  // A definite width stops percentage-sized children from stretching the scroll canvas.
  const contentPx = Math.max(
    0,
    Math.min(maxWidth, windowWidth - padLeft - padRight)
  );
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);

  return (
    <ScrollView
      // iOS no aparta el contenido al abrirse el teclado: sin esto, en las
      // pantallas con formulario (registrar dobles, anuncio de entrenador,
      // ligas privadas) el campo enfocado se quedaba debajo del teclado.
      // Android ya lo resuelve con adjustResize. En pantallas sin inputs
      // (home) se desactiva: doblar el ajuste automático con SafeAreaView
      // corruptía el contentOffset y la pantalla se quedaba caída.
      automaticallyAdjustKeyboardInsets={keyboardAware}
      contentInsetAdjustmentBehavior={keyboardAware ? "automatic" : "never"}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.neon as string}
            colors={[colors.neon as string]}
            progressBackgroundColor={colors.surfaceElevated as string}
          />
        ) : undefined
      }
      style={[
        { backgroundColor: "transparent", flex: 1 },
        Platform.OS === "web" ? ({ overscrollBehaviorY: "contain", touchAction: "pan-y" } as object) : null
      ]}
      contentContainerStyle={{
        paddingLeft: padLeft,
        paddingRight: padRight,
        paddingTop: topSafe ? Math.max(insets.top, spacing.sm) + spacing.sm : duo.occlusionPadding.top,
        paddingBottom: safeBottom + duo.occlusionPadding.bottom,
        alignItems: "center"
      }}
    >
      <View
        style={{
          width: windowWidth > 0 ? contentPx : "100%",
          maxWidth: "100%",
          gap: spacing.lg
        }}
      >
        {children}
      </View>
    </ScrollView>
  );
}
