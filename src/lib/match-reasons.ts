/**
 * `rankCandidates` describe la compatibilidad con frases fijas en español.
 * Aquí se traducen al idioma activo; una frase desconocida se muestra tal cual.
 */
export function localizeReason(reason: string, t: (key: string, params?: Record<string, string | number>) => string) {
  const sharedClubs = /^comparten (\d+) clubes$/.exec(reason);
  if (sharedClubs) return t("rivals.reason.sharedClubs", { count: sharedClubs[1] });
  const fixed: Record<string, string> = {
    "comparten club": "rivals.reason.sharedClub",
    "otros clubes": "rivals.reason.otherClubs",
    "horarios compatibles": "rivals.reason.sharedSlots",
    "sin horario exacto compartido": "rivals.reason.noSharedSlots",
    "nivel cercano": "rivals.reason.closeLevel",
    "nivel distinto": "rivals.reason.differentLevel",
    "formato flexible": "rivals.reason.flexibleFormat"
  };
  if (fixed[reason]) return t(fixed[reason]);
  const formats = reason.split(", ");
  if (formats.every((item) => item === "singles" || item === "doubles" || item === "mixed")) {
    return formats.map((item) => t(`onboarding.format.${item}`)).join(", ");
  }
  return reason;
}
