import { Linking, Pressable, Text, View } from "react-native";
import { Card } from "@/components/card";
import { AdaptiveGrid } from "@/components/adaptive-split";
import { ScreenShell } from "@/components/screen-shell";
import { useI18n } from "@/lib/i18n";
import { colors, spacing, typography } from "@/theme";

const sectionKeys = ["data", "purpose", "location", "providers", "ads", "visibility", "retention", "contact"] as const;

export default function PrivacyScreen() {
  const { lang, t } = useI18n();
  const policyUrl = lang === "ko"
    ? "https://tennisleagueapp.win/ko/privacy/"
    : "https://tennisleagueapp.win/privacy/";
  return (
    <ScreenShell bottomInset={32}>
      <Card pad="lg">
        <Text selectable style={{ ...typography.title, color: colors.textPrimary, fontSize: 28 }}>{t("privacy.title")}</Text>
        <Text selectable style={{ ...typography.footnote, color: colors.textTertiary }}>{t("privacy.version")}</Text>
        <Text selectable style={{ ...typography.body, color: colors.textSecondary }}>{t("privacy.intro")}</Text>
      </Card>
      <AdaptiveGrid>
      {sectionKeys.map((section) => (
        <Card key={section}>
          <Text selectable style={{ ...typography.headline, color: colors.textPrimary, fontSize: 18 }}>{t(`privacy.${section}.title`)}</Text>
          <Text selectable style={{ ...typography.body, color: colors.textSecondary, fontSize: 15, lineHeight: 22 }}>{t(`privacy.${section}.body`)}</Text>
        </Card>
      ))}
      </AdaptiveGrid>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(policyUrl)}>
        <Text style={{ ...typography.body, color: colors.neon, textAlign: "center" }}>{t("privacy.fullPolicy")}</Text>
      </Pressable>
      <View style={{ height: spacing.lg }} />
    </ScreenShell>
  );
}
