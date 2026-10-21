import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming
} from "react-native-reanimated";
import { useEffect } from "react";
import { colors, radii, useThemeMode } from "@/theme";

/**
 * Shimmer / skeleton placeholder estilo Betguate.
 * Usar en cards de carga para dar sensación de premium.
 * Con Reduce Motion activo el barrido se detiene: la barra de brillo queda
 * fija y el placeholder sigue leyéndose como carga sin moverse en bucle.
 */
export function Skeleton({
  width = "100%",
  height = 16,
  borderRadius = radii.md,
  style
}: {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: object;
}) {
  const { isLight } = useThemeMode();
  const reduceMotion = useReducedMotion();
  const translateX = useSharedValue(-200);

  useEffect(() => {
    if (reduceMotion) {
      translateX.value = 0;
      return;
    }
    translateX.value = withRepeat(
      withTiming(200, { duration: 1400 }),
      -1,
      false
    );
  }, [translateX, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }]
  }));

  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.border as string,
          overflow: "hidden"
        },
        style
      ]}
    >
      <Animated.View
        style={[
          animatedStyle,
          {
            // Reduce Motion: brillo a ancho completo y atenuado — la barra se
            // ve como placeholder estático en vez de un borde brillante raro.
            width: reduceMotion ? "100%" : "60%",
            height: "100%",
            opacity: reduceMotion ? 0.4 : 1,
            // En claro la base es casi blanca: el brillo blanco necesita más
            // opacidad para que el barrido se perciba.
            backgroundColor: isLight ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.55)"
          }
        ]}
      />
    </View>
  );
}

export function SkeletonCircle({ size = 48 }: { size?: number }) {
  return <Skeleton width={size} height={size} borderRadius={size / 2} />;
}
