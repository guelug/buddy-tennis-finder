import * as React from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming
} from "react-native-reanimated";
import { Icon } from "@/components/icon";
import { colors, spacing, typography } from "@/theme";

type SectionTitleProps = {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  live?: boolean;
};

export function SectionTitle({ title, actionLabel, onAction, live }: SectionTitleProps) {
  const [hovered, setHovered] = React.useState(false);

  return (
    <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.sm }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        {live ? <PulseDot /> : null}
        <Text style={{ ...typography.headline, color: colors.textPrimary, fontSize: 18 }}>{title}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onHoverIn={() => setHovered(true)}
          onHoverOut={() => setHovered(false)}
          onPress={onAction}
          style={({ pressed }) => ({
            alignItems: "center",
            backgroundColor: hovered ? "rgba(11,94,58,0.08)" : "transparent",
            borderRadius: 8,
            flexDirection: "row",
            gap: 4,
            paddingHorizontal: 6,
            paddingVertical: 2,
            transform: pressed ? [{ scale: 0.98 }] : undefined
          })}
        >
          <Text style={{ ...typography.caption, color: colors.court, fontWeight: "700" }}>{actionLabel}</Text>
          <Icon name="chevron-right" size={12} color={colors.court as string} />
        </Pressable>
      ) : null}
    </View>
  );
}

function PulseDot() {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const reduceMotion = useReducedMotion();

  React.useEffect(() => {
    // Reduce Motion: punto fijo, sin onda expansiva en bucle.
    if (reduceMotion) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = withRepeat(
      withTiming(2.2, { duration: 900, easing: Easing.out(Easing.quad) }),
      -1,
      false
    );
    opacity.value = withRepeat(
      withTiming(0, { duration: 900, easing: Easing.out(Easing.quad) }),
      -1,
      false
    );
  }, [scale, opacity, reduceMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value
  }));

  return (
    <View style={{ height: 8, width: 8 }}>
      <Animated.View
        style={[
          {
            backgroundColor: colors.clay,
            borderRadius: 4,
            height: 8,
            position: "absolute",
            width: 8
          },
          ringStyle
        ]}
      />
      <View
        style={{
          backgroundColor: colors.clay,
          borderRadius: 4,
          height: 8,
          position: "absolute",
          width: 8
        }}
      />
    </View>
  );
}
