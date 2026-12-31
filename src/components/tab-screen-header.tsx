import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { BrandLockup } from "@/components/brand-lockup";
import { MatchBuddyAvatar } from "@/components/match-buddy-picker";
import { colors, spacing, typography, useContentInsets, useThemeMode } from "@/theme";

/** In-screen header for native tab roots, which no longer use the JS tab header. */
export function TabScreenHeader({ title }: { title: string }) {
  const { isLight } = useThemeMode();
  const insets = useContentInsets();
  return (
    <View
      style={{
        alignItems: "center",
        flexDirection: "row",
        gap: spacing.sm,
        justifyContent: "space-between",
        paddingTop: Math.max(insets.top, spacing.sm),
        paddingBottom: spacing.sm,
        paddingLeft: insets.left,
        paddingRight: insets.right
      }}
    >
      <BrandLockup size="sm" stacked={false} light={isLight} />
      <Text numberOfLines={1} style={{ ...typography.headline, color: colors.textPrimary, flex: 1, textAlign: "center" }}>
        {title}
      </Text>
      <Link href={"/assistant" as never} asChild>
        <Pressable accessibilityLabel="Abrir Match Buddy" hitSlop={8}>
          <MatchBuddyAvatar size={40} />
        </Pressable>
      </Link>
    </View>
  );
}
