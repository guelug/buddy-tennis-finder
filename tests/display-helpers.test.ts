import assert from "node:assert/strict";
import test from "node:test";
import { displayDay } from "../src/lib/display-day";
import { DICTIONARIES, translate } from "../src/lib/i18n-catalog";
import { localizeReason } from "../src/lib/match-reasons";
import { rankCandidates } from "../src/lib/matching";
import { players } from "../src/data/seed";

const tFor = (lang: keyof typeof DICTIONARIES) =>
  (key: string, params?: Record<string, string | number>) => translate(DICTIONARIES[lang], DICTIONARIES.en, key, params);

test("los días canónicos en español se muestran en el idioma activo", () => {
  assert.equal(displayDay(tFor("en"), "Miércoles"), DICTIONARIES.en["days.miercoles"]);
  assert.equal(displayDay(tFor("es"), "sábado"), DICTIONARIES.es["days.sabado"]);
  assert.equal(displayDay(tFor("en"), "Funday"), "Funday");
  assert.equal(displayDay(tFor("en"), undefined as unknown as string), "");
});

test("los motivos de compatibilidad se traducen y lo desconocido se conserva", () => {
  const en = tFor("en");
  assert.equal(localizeReason("comparten club", en), DICTIONARIES.en["rivals.reason.sharedClub"]);
  assert.equal(localizeReason("comparten 3 clubes", en), "3 clubs in common");
  assert.equal(localizeReason("singles, doubles", en), "Singles, Doubles");
  assert.equal(localizeReason("algo nuevo", en), "algo nuevo");
});

test("todos los motivos que genera rankCandidates tienen traducción", () => {
  const [me, ...others] = players;
  const candidates = rankCandidates(me, others.map((player) => ({ ...player, isDemo: false })), {
    level: "any",
    formats: ["singles", "doubles", "mixed"],
    ageMin: 0,
    ageMax: 120,
    requireSharedAvailability: false
  });
  assert.ok(candidates.length > 0, "el seed debería producir candidatos");
  const ja = tFor("ja");
  for (const candidate of candidates) {
    for (const reason of candidate.reasons) {
      assert.notEqual(localizeReason(reason, ja), reason, `sin traducir: ${reason}`);
    }
  }
});
