import { useEffect, useRef, useState } from "react";
import { Link, Redirect, Tabs, usePathname } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Alert, Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { markNotificationRead, subscribeToMyNotifications, type AppNotification } from "@/lib/notifications";
import { useNotificationPrefs } from "@/lib/notification-settings";
import { notifySound } from "@/lib/feedback";
import { Icon, type IconName } from "@/components/icon";
import { BrandLockup } from "@/components/brand-lockup";
import { MatchBuddyAvatar } from "@/components/match-buddy-picker";
import { useAuth } from "@/lib/firebase-auth";
import { getPlayer } from "@/lib/firestore";
import { useI18n } from "@/lib/i18n";
import { colors, contentWidth, radii, shadows, spacing, typography, useBreakpoint, useThemeMode } from "@/theme";

const inactiveColor = "#5E7266";

const NAV_ITEMS: Array<{ href: string; name: string; labelKey: string; icon: IconName; sf: string }> = [
  { href: "/home", name: "home", labelKey: "tabs.home", icon: "tennis", sf: "house.fill" },
  { href: "/", name: "index", labelKey: "tabs.rivals", icon: "tennis", sf: "figure.tennis" },
  { href: "/matches", name: "matches", labelKey: "tabs.matches", icon: "calendar-clock", sf: "calendar.badge.clock" },
  { href: "/liga", name: "liga", labelKey: "tabs.ranking", icon: "trophy", sf: "trophy.fill" },
  { href: "/profile", name: "profile", labelKey: "tabs.profile", icon: "user", sf: "person.crop.circle.fill" }
];

function InAppNotificationListener({ uid }: { uid?: string }) {
  const { prefs } = useNotificationPrefs();
  const { t } = useI18n();
  const initialized = useRef(false);
  const seenIds = useRef(new Set<string>());

  useEffect(() => {
    initialized.current = false;
    seenIds.current = new Set();
    if (!uid) return;

    return subscribeToMyNotifications(uid, (items) => {
      if (!initialized.current) {
        items.forEach((item) => seenIds.current.add(item.id));
        initialized.current = true;
        return;
      }

      const fresh = items.filter((item) => !item.read && !seenIds.current.has(item.id));
      fresh.forEach((item) => seenIds.current.add(item.id));
      const visible = fresh.find((item) => notificationEnabled(item, prefs));
      if (!visible) return;

      void notifySound();
      void markNotificationRead(visible.id);
      Alert.alert("MatchPoint", localizedNotificationMessage(visible, t));
    });
  }, [prefs, t, uid]);

  return null;
}

function localizedNotificationMessage(item: AppNotification, t: (key: string) => string) {
  const key = `notifications.toast.${item.type}`;
  return t(key).replace("{name}", item.actorName);
}

function notificationEnabled(item: AppNotification, prefs: ReturnType<typeof useNotificationPrefs>["prefs"]) {
  if (item.type === "team_seeking") return prefs.teamSeeking;
  if (item.type === "auto_match") return prefs.autoMatch;
  return prefs.matchInterest;
}

export default function TabsLayout() {
  const { isDesktop } = useBreakpoint();
  const { user, isConfigured } = useAuth();
  const isWeb = Platform.OS === "web";
  const { t } = useI18n();
  const [coachOnly, setCoachOnly] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user?.uid) {
      setCoachOnly(false);
      return;
    }
    void getPlayer(user.uid).then((player) => {
      if (active) setCoachOnly(player?.accountRole === "coach");
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.uid]);

  const itemLabel = (item: (typeof NAV_ITEMS)[number]) =>
    item.name === "index" && coachOnly ? t("nav.coachAd") : t(item.labelKey);

  if (isConfigured && !user) {
    return <Redirect href="/login" />;
  }

  if (isWeb) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <InAppNotificationListener uid={user?.uid} />
        {isDesktop ? <TopNav coachOnly={coachOnly} /> : null}
        <Tabs
          initialRouteName="home"
          screenOptions={{
            headerShown: false,
            tabBarStyle: { display: "none" }
          }}
        >
          {NAV_ITEMS.map((item) => (
            <Tabs.Screen key={item.name} name={item.name} options={{ title: itemLabel(item), href: item.href as never }} />
          ))}
        </Tabs>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <InAppNotificationListener uid={user?.uid} />
      <NativeTabs tintColor={colors.neon as string} minimizeBehavior="never">
        {NAV_ITEMS.map((item) => (
          <NativeTabs.Trigger key={item.name} name={item.name}>
            <NativeTabs.Trigger.Icon sf={item.sf as never} />
            <NativeTabs.Trigger.Label>{itemLabel(item)}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </View>
  );
}

function TopNav({ compact = false, coachOnly = false }: { compact?: boolean; coachOnly?: boolean }) {
  const pathname = usePathname();
  const inactive = inactiveColor;
  const textSecondary = colors.textSecondary;
  const { isLight } = useThemeMode();
  const { t } = useI18n();

  return (
    <View
      style={[
        {
          alignItems: "center",
          backgroundColor: isLight ? "rgba(249,252,247,.90)" : "rgba(10,15,11,.90)",
          borderBottomColor: colors.border,
          borderBottomWidth: 1,
          boxShadow: shadows.subtle,
          paddingHorizontal: compact ? spacing.base : spacing.xl,
          position: "sticky" as "relative",
          top: 0,
          zIndex: 20
        },
        Platform.OS === "web"
          ? ({ backdropFilter: "blur(20px)" } as ViewStyle & { backdropFilter: string })
          : undefined
      ]}
    >
      <View
        style={{
          alignItems: "center",
          flexDirection: "row",
          height: compact ? 58 : 72,
          justifyContent: "space-between",
          maxWidth: contentWidth.wide,
          width: "100%"
        }}
      >
        <Link href={"/home" as never} asChild>
          <Pressable style={{ alignItems: "center", flexDirection: "row", minWidth: compact ? undefined : 210 }}>
            <BrandLockup size={compact ? "sm" : "md"} stacked={!compact} light={isLight} />
          </Pressable>
        </Link>

        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link key={item.name} href={item.href as never} asChild>
                <Pressable
                  style={{
                    alignItems: "center",
                    backgroundColor: active ? colors.courtLight : "transparent",
                    borderRadius: radii.pill,
                    flexDirection: "row",
                    gap: compact ? 0 : spacing.sm,
                    height: 40,
                    justifyContent: "center",
                    paddingHorizontal: compact ? spacing.md : spacing.base
                  }}
                >
                  <Icon
                    name={item.icon}
                    size={17}
                    color={(active ? colors.neon : inactive) as string}
                    weight={active ? "bold" : "regular"}
                  />
                  {!compact ? (
                    <Text
                      style={{
                        ...typography.bodyEmphasized,
                        color: (active ? colors.neon : textSecondary) as string,
                        fontSize: 14
                      }}
                    >
                      {item.name === "index" && coachOnly ? t("nav.coachAd") : t(item.labelKey)}
                    </Text>
                  ) : null}
                </Pressable>
              </Link>
            );
          })}
          <Link href={"/assistant" as never} asChild>
            <Pressable accessibilityLabel="Abrir Match Buddy" style={{ marginLeft: spacing.sm }}>
              <MatchBuddyAvatar size={42} />
            </Pressable>
          </Link>
        </View>
      </View>
    </View>
  );
}
