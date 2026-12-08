import { Pressable, Text } from "react-native";
import { useI18n } from "@/lib/i18n";
import { openExternalLink } from "@/lib/open-link";
import { colors, typography } from "@/theme";

const SUPPORT_EMAIL = "support@puchica.uk";

/**
 * Vía mínima para denunciar contenido de otros usuarios (perfil o anuncio):
 * abre un correo a soporte con el identificador ya puesto en el asunto.
 */
export function ReportLink({ subject, label }: { subject: string; label: string }) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => void openExternalLink(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`, t("common.openLinkFailed"))}
      style={{ alignItems: "center", alignSelf: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 12 }}
    >
      <Text style={{ ...typography.footnote, color: colors.textTertiary, fontWeight: "700", textDecorationLine: "underline" }}>
        {label}
      </Text>
    </Pressable>
  );
}
