import { Image, Pressable, Text, useWindowDimensions, View } from "react-native";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { PrimaryButton } from "@/components/primary-button";
import { ScreenShell } from "@/components/screen-shell";
import { AdaptiveSplit } from "@/components/adaptive-split";
import { LiveBackground } from "@/components/live-visuals";
import { useAuth } from "@/lib/firebase-auth";
import { useI18n } from "@/lib/i18n";
import { shareAppInvite, shareCommunityBanner, type CommunityShareFormat } from "@/lib/share";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { colors, radii, spacing, typography } from "@/theme";

const FORMATS: Array<{ id: CommunityShareFormat; label: string; ratio: number; source: number }> = [
  { id: "story", label: "Story", ratio: 9 / 16, source: require("@/../assets/share/matchpoint-share-story-v2.png") },
  { id: "reel", label: "Reel", ratio: 9 / 16, source: require("@/../assets/share/matchpoint-share-reel.png") },
  { id: "post", label: "Post", ratio: 1, source: require("@/../assets/share/matchpoint-share-post.png") },
  { id: "message", label: "Message", ratio: 1, source: require("@/../assets/share/matchpoint-share-message.png") }
];

export default function InviteScreen() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const duo = useDuoLayout();
  const [format, setFormat] = useState<CommunityShareFormat>("story");
  const selected = FORMATS.find((item) => item.id === format) ?? FORMATS[0];
  // Table-top keeps the banner above the fold. Title and format chips end
  // near y=324, so the preview height is the remaining space above the hinge.
  const previewCap = duo.tableTop && duo.fold ? Math.max(120, duo.fold.y - 280) : height * 0.46;
  const previewWidth = Math.min(width - spacing.base * 2, selected.ratio < 1 ? previewCap * selected.ratio : Math.min(440, previewCap));
  const previewHeight = Math.min(previewWidth / selected.ratio, previewCap);
  const name = user?.displayName?.split(" ")[0] || t("invite.fallbackName");
  const bookPane = duo.book && duo.fold ? Math.max(240, duo.fold.x - spacing.xl - 8) : undefined;
  return (
    <LiveBackground overlay={0.48}>
      <ScreenShell>
        {duo.tableTop ? null : (
        <View style={{ gap: 4, maxWidth: bookPane, paddingTop: spacing.lg, width: bookPane ? "100%" : undefined }}>
          <Text style={{ ...typography.caption, color: colors.neon, fontWeight: "900", letterSpacing: 1.4 }}>{t("invite.kicker")}</Text>
          <Text style={{ ...typography.title, color: colors.textPrimary, fontSize: 32 }}>{t("invite.title")}</Text>
          <Text style={{ ...typography.body, color: colors.textSecondary }}>{t("invite.body")}</Text>
        </View>
        )}
        {duo.tableTop ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, maxWidth: bookPane, width: bookPane ? "100%" : undefined }}>
          {FORMATS.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: format === item.id }}
              onPress={() => setFormat(item.id)}
              style={{ backgroundColor: format === item.id ? colors.accentFill : colors.surface, borderColor: format === item.id ? colors.accentFill : colors.border, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
            >
              <Text style={{ ...typography.caption, color: format === item.id ? colors.onAccentFill : colors.textPrimary, fontWeight: "800" }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        )}
        <AdaptiveSplit
          primary={(
            <View style={{ alignItems: "center", gap: spacing.md, width: "100%" }}>
              {duo.tableTop ? (
                <View style={{ gap: 4, width: "100%" }}>
                  <Text style={{ ...typography.caption, color: colors.neon, fontWeight: "900", letterSpacing: 1.4 }}>{t("invite.kicker")}</Text>
                  <Text style={{ ...typography.title, color: colors.textPrimary, fontSize: 32 }}>{t("invite.title")}</Text>
                  <Text style={{ ...typography.body, color: colors.textSecondary }}>{t("invite.body")}</Text>
                </View>
              ) : null}
              <Image source={selected.source} resizeMode="contain" style={{ borderColor: `${colors.neon}44`, borderRadius: radii.xl, borderWidth: 1, height: previewHeight, maxWidth: "100%", width: previewWidth }} />
            </View>
          )}
          secondary={(
            <View style={{ gap: spacing.sm }}>
              {duo.tableTop ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                  {FORMATS.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: format === item.id }}
                      onPress={() => setFormat(item.id)}
                      style={{ backgroundColor: format === item.id ? colors.accentFill : colors.surface, borderColor: format === item.id ? colors.accentFill : colors.border, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
                    >
                      <Text style={{ ...typography.caption, color: format === item.id ? colors.onAccentFill : colors.textPrimary, fontWeight: "800" }}>{item.label}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <PrimaryButton label={t("invite.message")} icon={<Icon name="send" size={18} color={colors.textOnBrand as string} />} onPress={() => void shareAppInvite(name)} />
              <PrimaryButton label={`${t("invite.banner")} · ${selected.label}`} variant="outline" icon={<Icon name="globe" size={18} color={colors.neon as string} />} onPress={() => void shareCommunityBanner(name, format)} />
            </View>
          )}
        />
      </ScreenShell>
    </LiveBackground>
  );
}
