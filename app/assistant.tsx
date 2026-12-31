import { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import Animated, { FadeInUp } from "react-native-reanimated";
import { Icon } from "@/components/icon";
import { LiveBackground } from "@/components/live-visuals";
import { LoadingView } from "@/components/loading-view";
import { PrimaryButton } from "@/components/primary-button";
import { MatchBuddyAvatar, useMatchBuddy } from "@/components/match-buddy-picker";
import { useAuth } from "@/lib/firebase-auth";
import { SUPPORTED_LANGUAGES, useI18n } from "@/lib/i18n";
import {
  askMatchPointAssistant,
  getAssistantContext,
  getLocalAIAvailability,
  type AssistantAction,
  type AssistantContext
} from "@/lib/matchpoint-assistant";
import { colors, radii, spacing, typography, useContentInsets } from "@/theme";
import { useDuoLayout } from "@/lib/duo-layout-context";

type Message = { id: string; role: "assistant" | "user"; text: string; actions?: AssistantAction[] };

const SUGGESTION_KEYS = [
  "assistant.suggestion.results",
  "assistant.suggestion.ranking",
  "assistant.suggestion.upcoming",
  "assistant.suggestion.search",
  "assistant.suggestion.league",
  "assistant.suggestion.improve"
];

export default function AssistantScreen() {
  const { user } = useAuth();
  const { buddy } = useMatchBuddy();
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const contentInsets = useContentInsets();
  const duo = useDuoLayout();
  const { height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const conversationHost = useRef<View>(null);
  const [tableTopPane, setTableTopPane] = useState<number | undefined>(undefined);
  const [tableTopSpacer, setTableTopSpacer] = useState(0);
  const [conversationHeight, setConversationHeight] = useState(0);
  const [composerHeight, setComposerHeight] = useState(88);
  const [context, setContext] = useState<AssistantContext | null>(null);

  const layoutConversationFold = () => {
    if (!duo.tableTop || !duo.fold) {
      setTableTopPane(undefined);
      setTableTopSpacer(0);
      return;
    }
    const fold = duo.fold;
    conversationHost.current?.measureInWindow((_x, y) => {
      const pane = Math.max(160, fold.y - 20 - y);
      const spacer = Math.max(fold.height, 16) + Math.max(0, fold.y + fold.height + 16 - (y + pane));
      setTableTopPane((current) => (current != null && Math.abs(current - pane) < 1 ? current : pane));
      setTableTopSpacer((current) => (Math.abs(current - spacer) < 1 ? current : spacer));
    });
  };

  const foldKey = duo.fold
    ? `${duo.fold.x}:${duo.fold.y}:${duo.fold.width}:${duo.fold.height}:${duo.fold.active}`
    : "";
  useEffect(() => {
    layoutConversationFold();
  }, [duo.tableTop, foldKey, windowHeight]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [provider, setProvider] = useState(() => t("assistant.provider.basic"));
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const requestGeneration = useRef(0);
  const inFlight = useRef(false);

  // El modelo local debe responder en el idioma de la app; `Intl.DisplayNames`
  // no está garantizado en Hermes, así que usamos el propio catálogo.
  const languageName = useMemo(
    () => SUPPORTED_LANGUAGES.find((item) => item.code === lang)?.label ?? lang,
    [lang]
  );

  useEffect(() => {
    requestGeneration.current += 1;
    inFlight.current = false;
    setSending(false);
    setInput("");
    setMessages([{ id: "welcome", role: "assistant", text: t("assistant.welcome", { name: buddy.name }) }]);
    return () => { requestGeneration.current += 1; };
  }, [t, buddy.name, user?.uid]);

  useEffect(() => {
    let active = true;
    setContext(null);
    setLoadError(null);
    void Promise.all([getAssistantContext(user?.uid), getLocalAIAvailability()])
      .then(([value, availability]) => {
        if (!active) return;
        setContext(value);
        setProvider(describeProvider(availability.available ? availability.provider : "fallback", t));
      })
      .catch((error: unknown) => {
        // Sin contexto la pantalla no llega a renderizarse, así que el mensaje
        // dentro del chat no se veía nunca y quedaba un spinner eterno (por
        // ejemplo con el correo sin confirmar). Lo mostramos como estado.
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : t("assistant.error"));
      });
    return () => { active = false; };
  }, [user?.uid, t, retryToken]);

  const send = async (preset?: string) => {
    const question = (preset ?? input).trim();
    if (!question || !context || inFlight.current) return;
    inFlight.current = true;
    const generation = requestGeneration.current;
    setInput("");
    setMessages((current) => [...current, { id: `u-${Date.now()}`, role: "user", text: question }]);
    setSending(true);
    try {
      const answer = await askMatchPointAssistant(question, context, t, languageName, buddy.name);
      if (generation !== requestGeneration.current) return;
      setProvider(describeProvider(answer.provider, t));
      setMessages((current) => [...current, { id: `a-${Date.now()}`, role: "assistant", text: answer.text, actions: answer.actions }]);
    } catch {
      if (generation !== requestGeneration.current) return;
      setMessages((current) => [...current, { id: `a-${Date.now()}`, role: "assistant", text: t("assistant.error") }]);
    } finally {
      if (generation === requestGeneration.current) {
        inFlight.current = false;
        setSending(false);
        requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
      }
    }
  };

  if (loadError) {
    return (
      <LiveBackground overlay={0.58} treatment="quiet">
        <View style={{ alignItems: "center", flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.xl }}>
          <Icon name="close" size={28} color={colors.warning as string} />
          <Text style={{ ...typography.body, color: colors.textSecondary, textAlign: "center" }}>{loadError}</Text>
          <PrimaryButton
            label={t("common.retry")}
            variant="outline"
            fullWidth={false}
            onPress={() => setRetryToken((value) => value + 1)}
          />
        </View>
      </LiveBackground>
    );
  }
  if (!context) return <LoadingView />;
  return (
    <LiveBackground overlay={0.58} treatment="quiet">
      {/*
        En Android el sistema ya encoge la ventana (windowSoftInputMode
        adjustResize), así que KeyboardAvoidingView sobra y solo estorba. En
        iOS sí hace falta, y hay que descontarle la cabecera nativa del Stack:
        el componente mide su marco respecto al padre, que empieza bajo la
        cabecera, y sin este offset levanta de menos.
      */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 44 : 0}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1, flexDirection: duo.twoColumn && !duo.tableTop ? "row" : "column", paddingTop: 8 }}>
        {duo.twoColumn && !duo.tableTop ? (
          <View style={{ gap: spacing.md, overflow: "hidden", padding: spacing.base, width: duo.book && duo.fold ? Math.max(240, duo.fold.x - 8) : "38%" }}>
            <Animated.View entering={FadeInUp} style={{ backgroundColor: colors.courtLight, borderColor: `${colors.neon}55`, borderRadius: radii.xl, borderWidth: 1, gap: spacing.sm, padding: spacing.lg }}>
              <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                <MatchBuddyAvatar size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={{ ...typography.headline, color: colors.textPrimary }}>{buddy.name} · Match Buddy</Text>
                  <Text style={{ ...typography.footnote, color: colors.neon }}>{provider}</Text>
                </View>
              </View>
              <Text style={{ ...typography.footnote, color: colors.textSecondary }}>{t("assistant.disclaimer")}</Text>
            </Animated.View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {SUGGESTION_KEYS.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  disabled={sending}
                  accessibilityState={{ disabled: sending }}
                  onPress={() => void send(t(key))}
                  style={{ backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.pill, borderWidth: 1, minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }}
                >
                  <Text style={{ ...typography.footnote, color: colors.textPrimary }}>{t(key)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {duo.book ? <View style={{ width: Math.max(duo.foldGap, spacing.md) }} /> : null}
        <View
          ref={conversationHost}
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height;
            setConversationHeight((current) => (Math.abs(current - next) < 1 ? current : next));
            layoutConversationFold();
          }}
          style={{ flex: 1, flexDirection: "column", minHeight: 0, minWidth: 0, overflow: "hidden", paddingRight: Math.max(contentInsets.right, spacing.sm), paddingLeft: Math.max(contentInsets.left, spacing.sm) }}
        >
        <View style={{ flex: duo.tableTop ? 0 : 1, height: duo.tableTop ? tableTopPane : undefined, minHeight: 0, overflow: "hidden" }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => {
            if (messages.some((message) => message.role === "user")) {
              scrollRef.current?.scrollToEnd({ animated: false });
            }
          }}
          contentContainerStyle={{ gap: spacing.md, padding: spacing.base, paddingTop: spacing.lg, paddingBottom: composerHeight + spacing.md }}
        >
          {duo.twoColumn && !duo.tableTop ? null : (
            <>
          <Animated.View entering={FadeInUp} style={{ backgroundColor: colors.courtLight, borderColor: `${colors.neon}55`, borderRadius: radii.xl, borderWidth: 1, gap: spacing.sm, padding: spacing.lg }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
              <MatchBuddyAvatar size={48} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...typography.headline, color: colors.textPrimary }}>{buddy.name} · Match Buddy</Text>
                <Text style={{ ...typography.footnote, color: colors.neon }}>{provider}</Text>
              </View>
            </View>
            <Text style={{ ...typography.footnote, color: colors.textSecondary }}>{t("assistant.disclaimer")}</Text>
          </Animated.View>

          {duo.tableTop ? null : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {SUGGESTION_KEYS.map((key) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                disabled={sending}
                accessibilityState={{ disabled: sending }}
                onPress={() => void send(t(key))}
                style={{ backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.pill, borderWidth: 1, minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }}
              >
                <Text style={{ ...typography.footnote, color: colors.textPrimary }}>{t(key)}</Text>
              </Pressable>
            ))}
          </View>
          )}
            </>
          )}

          {messages.map((message) => (
            <View key={message.id} style={{ alignSelf: message.role === "user" ? "flex-end" : "flex-start", gap: spacing.xs, maxWidth: "92%" }}>
              <View style={{ alignSelf: message.role === "user" ? "flex-end" : "flex-start", backgroundColor: message.role === "user" ? colors.accentFill : colors.surface, borderColor: message.role === "user" ? colors.accentFill : colors.border, borderRadius: radii.lg, borderWidth: 1, padding: spacing.md }}>
                <Text selectable style={{ ...typography.body, color: message.role === "user" ? colors.onAccentFill : colors.textPrimary }}>{message.text}</Text>
              </View>
              {message.actions?.length ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                  {message.actions.map((action) => (
                    <Pressable
                      key={action.id}
                      accessibilityRole="button"
                      onPress={() => router.push(action.route as never)}
                      style={{ alignItems: "center", backgroundColor: colors.courtLight, borderColor: `${colors.neon}55`, borderRadius: radii.pill, borderWidth: 1, flexDirection: "row", gap: spacing.xs, minHeight: 40, paddingHorizontal: spacing.md }}
                    >
                      <Icon name="chevron-right" size={13} color={colors.neon as string} />
                      <Text style={{ ...typography.footnote, color: colors.neon, fontWeight: "800" }}>{t(action.labelKey)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
          {sending ? <Text style={{ ...typography.footnote, color: colors.textSecondary }}>{t("assistant.thinking")}</Text> : null}
        </ScrollView>
        </View>

        {/*
          Antes iba en position:absolute, fuera del flujo: el teclado la tapaba
          y no se veía lo que se escribía. Dentro de la columna de conversación
          queda en el panel derecho en libro y bajo el pliegue en table-top.
        */}
        {duo.tableTop ? <View style={{ height: tableTopSpacer }} /> : null}
        {duo.tableTop ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingBottom: composerHeight, paddingHorizontal: spacing.base, paddingTop: spacing.sm }}>
            {SUGGESTION_KEYS.map((key) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                disabled={sending}
                accessibilityState={{ disabled: sending }}
                onPress={() => void send(t(key))}
                style={{ backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.pill, borderWidth: 1, minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }}
              >
                <Text style={{ ...typography.footnote, color: colors.textPrimary }}>{t(key)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <BlurView
          intensity={48}
          tint="systemChromeMaterial"
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height;
            setComposerHeight((current) => (Math.abs(current - next) < 1 ? current : next));
          }}
          style={{
          alignItems: "center",
          borderTopColor: colors.border,
          borderTopWidth: 1,
          bottom: 0,
          flexDirection: "row",
          gap: spacing.sm,
          left: 0,
          overflow: "hidden",
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          position: "absolute",
          right: 0,
          zIndex: 20,
          paddingBottom: spacing.md + insets.bottom
        }}>
          <TextInput
            accessibilityLabel={t("assistant.inputLabel")}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => void send()}
            placeholder={t("assistant.placeholder")}
            placeholderTextColor={colors.textTertiary}
            returnKeyType="send"
            maxLength={2000}
            style={{ ...typography.body, backgroundColor: "transparent", borderColor: colors.border, borderRadius: radii.pill, borderWidth: 1, color: colors.textPrimary, flex: 1, minHeight: 48, paddingHorizontal: spacing.md }}
          />
          <Pressable
            accessibilityLabel={t("assistant.send")}
            disabled={!input.trim() || sending}
            onPress={() => void send()}
            style={{ alignItems: "center", backgroundColor: input.trim() ? colors.accentFill : colors.border, borderRadius: 24, height: 48, justifyContent: "center", width: 48 }}
          >
            <Icon name="send" size={20} color={input.trim() ? (colors.onAccentFill as string) : (colors.textTertiary as string)} />
          </Pressable>
        </BlurView>
        </View>
        </View>
      </KeyboardAvoidingView>
    </LiveBackground>
  );
}

function describeProvider(provider: string, t: (key: string) => string) {
  if (provider === "apple-intelligence") return t("assistant.provider.apple");
  if (provider === "gemini-nano") return t("assistant.provider.gemini");
  return t("assistant.provider.basic");
}
