import * as React from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming
} from "react-native-reanimated";
import { colors, mobileTabBar, motion, radii, shadows, spacing, useBreakpoint } from "@/theme";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { useI18n } from "@/lib/i18n";

type ModalSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Ancho máximo del diálogo en pantallas anchas. Default 520. */
  maxWidth?: number;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Aceleración de salida: la hoja cae ganando velocidad, como UIKit. */
const EXIT_DURATION = 210;
const ENTER_DURATION_REDUCED = 140;

/**
 * Contenedor de sobreposición adaptativo:
 *  - Móvil: bottom sheet con grabber y esquinas superiores redondeadas.
 *  - Tablet/desktop: diálogo centrado (card flotante).
 *
 * Presentación al estilo UISheetPresentationController: la hoja entra con un
 * spring que sobrepasa un pelín y se asienta, el scrim funde su opacidad, y al
 * cerrar la hoja acelera hacia abajo mientras desaparece. Con Reduce Motion
 * activo todo se reduce a un crossfade, igual que UIKit.
 *
 * El contenido se mantiene montado durante la animación de salida para que la
 * hoja no se deslice vacía (los llamadores suelen desmontar los children en
 * cuanto `visible` pasa a false, p. ej. `room` → null en matches).
 *
 * Se renderiza dentro de la pantalla, sin crear una segunda ventana nativa.
 * Esto evita el fallo de Android/React Native que deja algunos Modal
 * transparentes capturando todos los toques.
 */
export function ModalSheet({ visible, onClose, children, maxWidth = 520 }: ModalSheetProps) {
  const { isWide } = useBreakpoint();
  const duo = useDuoLayout();
  const wideSheet = isWide || duo.twoColumn;
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const [mounted, setMounted] = React.useState(visible);
  const lastChildren = React.useRef(children);

  // Cachea el último contenido mientras la hoja está abierta: al cerrar, los
  // llamadores suelen pasar children=null inmediatamente y sin esto la hoja se
  // deslizaría vacía durante la animación de salida.
  if (visible && children) {
    lastChildren.current = children;
  }

  React.useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = reduceMotion
        ? withTiming(1, { duration: ENTER_DURATION_REDUCED })
        : withSpring(1, motion.enter);
    } else {
      progress.value = withTiming(
        0,
        { duration: reduceMotion ? ENTER_DURATION_REDUCED : EXIT_DURATION, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(setMounted)(false);
        }
      );
    }
  }, [visible, reduceMotion, progress]);

  React.useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose, visible]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  const sheetStyle = useAnimatedStyle(() => {
    const p = progress.value;
    if (wideSheet) {
      // Diálogo centrado: fundido + escala, como un UIAlertController grande.
      return {
        opacity: p,
        transform: [
          { translateY: reduceMotion ? 0 : interpolate(p, [0, 1], [16, 0]) },
          { scale: reduceMotion ? 1 : interpolate(p, [0, 1], [0.94, 1]) }
        ]
      };
    }
    // Bottom sheet: desliza siempre; el fundido se concentra al final del
    // recorrido para que la entrada sea opaca (como una hoja nativa) y la
    // salida no corte en seco al desmontar.
    return {
      opacity: reduceMotion ? p : interpolate(p, [0, 0.4, 1], [0, 1, 1]),
      transform: [{ translateY: reduceMotion ? 0 : interpolate(p, [0, 1], [120, 0]) }]
    };
  }, [wideSheet, reduceMotion]);

  if (!mounted) return null;

  return (
    // El panel va anclado abajo, así que sin esto el teclado tapaba los campos
    // de texto que lleva dentro (comentario de una reseña, mensaje al publicar)
    // y no se veía lo que se escribía. En Android basta con adjustResize.
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{
        alignItems: wideSheet ? "center" : "stretch",
        bottom: 0,
        elevation: 100,
        justifyContent: wideSheet ? "center" : "flex-end",
        left: 0,
        padding: wideSheet ? spacing.xl : 0,
        paddingLeft: duo.book ? "50%" : wideSheet ? spacing.xl : 0,
        paddingTop: duo.tableTop ? "46%" : 0,
        position: "absolute",
        right: 0,
        top: 0,
        zIndex: 1000
      }}
    >
      <AnimatedPressable
        accessibilityLabel={t("common.closePanel")}
        style={[
          { backgroundColor: "rgba(6,18,10,0.72)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
          scrimStyle
        ]}
        onPress={onClose}
      />
      <Animated.View
        accessibilityViewIsModal
        style={[
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderCurve: "continuous",
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
            borderBottomLeftRadius: wideSheet ? radii.xl : 0,
            borderBottomRightRadius: wideSheet ? radii.xl : 0,
            borderWidth: wideSheet ? 1 : 0,
            borderTopWidth: 1,
            boxShadow: shadows.floating,
            maxHeight: wideSheet ? "88%" : "92%",
            maxWidth: wideSheet ? maxWidth : undefined,
            overflow: "hidden",
            width: wideSheet ? "100%" : undefined
          },
          sheetStyle
        ]}
      >
        {!wideSheet ? (
          <View
            style={{
              alignSelf: "center",
              backgroundColor: colors.borderStrong,
              borderRadius: radii.pill,
              height: 5,
              marginBottom: spacing.xs,
              marginTop: spacing.sm,
              width: 40
            }}
          />
        ) : null}
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: wideSheet
              ? spacing.lg
              : Math.max(spacing.xxl, insets.bottom + mobileTabBar.contentClearance * 2 + spacing.lg)
          }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {lastChildren.current}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
