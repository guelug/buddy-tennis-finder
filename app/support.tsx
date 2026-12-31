import { Linking, Text } from "react-native";
import { Card } from "@/components/card";
import { AdaptiveSplit } from "@/components/adaptive-split";
import { LiveBackground } from "@/components/live-visuals";
import { PrimaryButton } from "@/components/primary-button";
import { ScreenShell } from "@/components/screen-shell";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { useI18n } from "@/lib/i18n";
import { colors, typography } from "@/theme";

export default function SupportScreen() {
  const { t } = useI18n();
  const duo = useDuoLayout();
  const contactButton = (
    <PrimaryButton label={t("support.contact")} onPress={() => Linking.openURL("mailto:support@puchica.uk?subject=MatchPoint%20Tennis%20Support")} />
  );
  return (
    <LiveBackground overlay={0.58} treatment="quiet">
    <ScreenShell bottomInset={32} topSafe>
      <AdaptiveSplit
        primary={(
          <Card pad="lg">
            <Text selectable style={{ ...typography.title, color: colors.textPrimary, fontSize: 28 }}>{t("support.title")}</Text>
            <Text selectable style={{ ...typography.body, color: colors.textSecondary }}>{t("support.owner")}</Text>
            <Text selectable style={{ ...typography.body, color: colors.textPrimary }}>support@puchica.uk</Text>
            {duo.tableTop ? null : contactButton}
          </Card>
        )}
        secondary={(
          <>
            {duo.tableTop ? contactButton : null}
            <Card>
              <Text selectable style={{ ...typography.headline, color: colors.textPrimary }}>{t("support.matches.title")}</Text>
              <Text selectable style={{ ...typography.body, color: colors.textSecondary }}>{t("support.matches.body")}</Text>
            </Card>
            <Card>
              <Text selectable style={{ ...typography.headline, color: colors.textPrimary }}>{t("support.account.title")}</Text>
              <Text selectable style={{ ...typography.body, color: colors.textSecondary }}>{t("support.account.body")}</Text>
            </Card>
          </>
        )}
      />
    </ScreenShell>
    </LiveBackground>
  );
}
