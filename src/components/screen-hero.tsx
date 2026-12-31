import * as React from "react";
import { ImageBackground, Text, View } from "react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import { CourtRally } from "@/components/court-rally";
import { bookColumnMetrics } from "@/lib/duo-layout";
import { useDuoLayout } from "@/lib/duo-layout-context";
import { colors, radii, spacing, typography, shadows, useThemeMode } from "@/theme";

const heroCourtDark = require("@/../assets/generated/hero-court-mobile-dark.webp");
const heroCourtLight = require("@/../assets/generated/hero-court-mobile-light.webp");

type ScreenHeroProps = {
  /** Texto corto de contexto (1 línea máx). */
  hint?: string;
  /** Métricas rápidas en la parte inferior del hero. */
  stats?: Array<{ label: string; value: string | number }>;
  /** Margen negativo horizontal para sangrar hasta los bordes del scroll. */
  bleed?: number;
  /** Mostrar el peloteo en pista a la derecha. Default true. */
  rally?: boolean;
};

/**
 * Banda superior con tinte de marca y decoración tennis. Da profundidad visual
 * sin duplicar el large title del navigation header.
 *
 * A la derecha vive el CourtRally: la mini-pista en perspectiva con el peloteo
 * en vivo (reemplaza a la antigua pelotita de lado a lado entre postes).
 */
export function ScreenHero({ hint, stats, bleed = spacing.base, rally = true }: ScreenHeroProps) {
  const { isLight } = useThemeMode();
  const duo = useDuoLayout();
  const secondary = isLight ? "rgba(16,32,22,.84)" : "rgba(255,255,255,.76)";
  const splitHero = duo.twoColumn && !duo.tableTop;
  const heroGap = duo.book ? Math.max(duo.foldGap, spacing.md) : spacing.lg;
  const hostRef = React.useRef<View>(null);
  const [hostFrame, setHostFrame] = React.useState({ x: 0, width: 0 });
  const measureHost = React.useCallback(() => {
    hostRef.current?.measureInWindow((x, _y, width) => {
      setHostFrame((current) =>
        Math.abs(current.x - x) < 0.5 && Math.abs(current.width - width) < 0.5 ? current : { x, width }
      );
    });
  }, []);
  const foldKey = duo.fold
    ? `${duo.fold.x}:${duo.fold.y}:${duo.fold.width}:${duo.fold.height}:${duo.fold.active}`
    : "";
  React.useEffect(() => {
    measureHost();
  }, [measureHost, duo.book, foldKey]);
  const bookMetrics =
    duo.book && duo.fold && hostFrame.width > 0
      ? bookColumnMetrics(hostFrame.x, hostFrame.width, duo.fold)
      : null;
  const court = isLight ? heroCourtLight : heroCourtDark;
  const wash = isLight ? "rgba(244,247,241,.34)" : "rgba(2,7,4,.08)";
  const paneChrome = {
    backgroundColor: isLight ? "#EEF2E7" : colors.courtDeep,
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
    borderColor: `${colors.neon}1F`,
    borderCurve: "continuous" as const,
    borderTopWidth: 0,
    borderWidth: 1,
    boxShadow: shadows.subtle,
    overflow: "hidden" as const
  };
  const statsBlock = stats && stats.length > 0 ? (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {stats.map((stat, index) => (
        <Animated.View
          entering={FadeInUp.delay(120 + index * 60).springify().damping(18)}
          key={stat.label}
          style={{
            backgroundColor: isLight ? "rgba(255,255,255,.86)" : "rgba(2,8,5,.68)",
            borderColor: isLight ? "rgba(68,101,45,.18)" : `${colors.neon}2E`,
            borderCurve: "continuous",
            borderRadius: radii.md,
            borderWidth: 1,
            flexGrow: 1,
            flexBasis: splitHero ? 120 : 0,
            gap: 2,
            minWidth: 108,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm
          }}
        >
          <Text
            style={{
              ...typography.metric,
              color: colors.neon,
              fontSize: 22,
              fontVariant: ["tabular-nums"]
            }}
          >
            {stat.value}
          </Text>
          <Text style={{ ...typography.footnote, color: secondary, fontWeight: "600" }}>
            {stat.label}
          </Text>
        </Animated.View>
      ))}
    </View>
  ) : null;
  const rallyBlock = rally ? (
    <Animated.View entering={FadeIn.delay(180).duration(400)} style={{ alignItems: "center", justifyContent: "center", minWidth: 100 }}>
      <View style={{ backgroundColor: isLight ? "rgba(255,255,255,.50)" : "rgba(2,8,5,.44)", borderColor: `${colors.neon}33`, borderRadius: radii.lg, borderWidth: 1, overflow: "hidden" }}>
        <CourtRally size={duo.tableTop ? 72 : 96} duration={3000} />
      </View>
    </Animated.View>
  ) : null;

  if (duo.book) {
    return (
      <Animated.View entering={FadeInUp.springify().damping(20)} style={{ marginHorizontal: -bleed }}>
        <View
          ref={hostRef}
          onLayout={measureHost}
          style={{ flexDirection: "row", minHeight: 146 }}
        >
          <ImageBackground
            source={court}
            resizeMode="cover"
            style={{
              ...paneChrome,
              paddingBottom: spacing.lg,
              paddingHorizontal: bleed,
              paddingTop: spacing.lg,
              width: bookMetrics ? bookMetrics.leftWidth : "46%"
            }}
          >
            <View pointerEvents="none" style={{ backgroundColor: wash, bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }} />
            <View style={{ gap: spacing.md, minWidth: 0 }}>
              {hint ? (
                <Text style={{ ...typography.body, color: secondary, fontSize: 15, lineHeight: 20 }}>
                  {hint}
                </Text>
              ) : null}
              {statsBlock}
            </View>
          </ImageBackground>
          <View style={{ width: bookMetrics ? bookMetrics.gap : heroGap }} />
          <ImageBackground
            source={court}
            resizeMode="cover"
            style={{
              ...paneChrome,
              alignItems: "center",
              flex: bookMetrics ? 0 : 1,
              justifyContent: "center",
              paddingBottom: spacing.lg,
              paddingHorizontal: bleed,
              paddingTop: spacing.lg,
              width: bookMetrics ? bookMetrics.rightWidth : undefined
            }}
          >
            <View pointerEvents="none" style={{ backgroundColor: wash, bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }} />
            {rallyBlock}
          </ImageBackground>
        </View>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      entering={FadeInUp.springify().damping(20)}
      style={{
        ...paneChrome,
        marginHorizontal: -bleed
      }}
    >
      <ImageBackground
        source={court}
        resizeMode="cover"
        style={{ paddingBottom: spacing.lg, paddingHorizontal: bleed, paddingTop: spacing.lg }}
      >
      <View pointerEvents="none" style={{ backgroundColor: wash, bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }} />
      <View
        ref={hostRef}
        onLayout={measureHost}
        style={{ alignItems: "center", flexDirection: "row", gap: splitHero ? heroGap : spacing.md, minHeight: duo.tableTop ? 88 : 146 }}
      >
        {/* Columna de contenido */}
        <View style={{ flex: 1, gap: spacing.md, minWidth: 0, maxWidth: splitHero ? "50%" : undefined }}>
          {hint ? (
            <Text style={{ ...typography.body, color: secondary, fontSize: 15, lineHeight: 20, maxWidth: 270 }}>
              {hint}
            </Text>
          ) : null}
          {statsBlock}
        </View>

        {/* Peloteo en vivo: devuelve la acción y explica visualmente el producto. */}
        {rally ? (
          <View style={{ alignItems: "center", flex: splitHero ? 1 : undefined, justifyContent: "center", minWidth: 100 }}>
            {rallyBlock}
          </View>
        ) : null}
      </View>
      </ImageBackground>
    </Animated.View>
  );
}
