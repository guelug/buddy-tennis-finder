import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { BlurView } from "expo-blur";
import { SymbolView } from "expo-symbols";
import { colors } from "@/theme";
import { useI18n } from "@/lib/i18n";

/**
 * Closed Duo parks the system NavigationStack back control on the trailing
 * edge, mid-screen, over the status column. Keep a leading glass chevron.
 */
export function HeaderBack() {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("common.back")}
      hitSlop={8}
      onPress={() => {
        if (router.canGoBack()) router.back();
        else router.replace("/home");
      }}
      style={{ marginLeft: 2 }}
    >
      <BlurView
        intensity={48}
        tint="systemChromeMaterial"
        style={{
          alignItems: "center",
          borderRadius: 18,
          height: 36,
          justifyContent: "center",
          overflow: "hidden",
          width: 36
        }}
      >
        <View style={{ alignItems: "center", height: 36, justifyContent: "center", width: 36 }}>
          <SymbolView name="chevron.left" size={20} tintColor={colors.textPrimary as string} weight="semibold" />
        </View>
      </BlurView>
    </Pressable>
  );
}
