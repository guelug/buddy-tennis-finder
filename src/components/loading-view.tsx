import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { TennisBall } from "@/components/tennis-ball";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { useI18n } from "@/lib/i18n";
import { colors, spacing, typography } from "@/theme";

/** Global loading screen with animated tennis ball. */
export function LoadingView() {
  const { t } = useI18n();
  const duo = useDuoLayout();
  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      style={{
        alignItems: duo.book ? "flex-start" : "center",
        backgroundColor: colors.background,
        flex: 1,
        justifyContent: duo.tableTop ? "flex-end" : "center",
        gap: spacing.md,
        padding: spacing.base,
        paddingBottom: duo.tableTop ? 96 : spacing.base,
        paddingLeft: duo.book ? 72 : spacing.base,
        paddingRight: duo.book ? "52%" : spacing.base
      }}
    >
      <TennisBall size={48} animated />
      <Text style={{ ...typography.body, color: colors.textSecondary }}>{t("common.loading")}</Text>
    </Animated.View>
  );
}
