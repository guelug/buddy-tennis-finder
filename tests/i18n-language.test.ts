import assert from "node:assert/strict";
import test from "node:test";
import {
  DICTIONARIES,
  languageCodes,
  normalizeLanguageCode,
  SUPPORTED_LANGUAGES
} from "../src/lib/i18n-catalog";

const placeholdersOf = (value: string) => [...value.matchAll(/\{[A-Za-z0-9_]+\}/g)].map(([token]) => token).sort();

test("los dispositivos en español de España usan el catálogo peninsular", () => {
  assert.equal(normalizeLanguageCode("es-ES"), "es");
  assert.equal(normalizeLanguageCode("es_ES"), "es");
  assert.equal(normalizeLanguageCode("es"), "es");
  assert.equal(DICTIONARIES.es["onboarding.step1.title"], "¿Quién eres?");
});

test("el resto de regiones en español conserva el catálogo latinoamericano", () => {
  assert.equal(normalizeLanguageCode("es-GT"), "es-GT");
  assert.equal(normalizeLanguageCode("es-MX"), "es-GT");
  assert.equal(normalizeLanguageCode("es-419"), "es-GT");
  assert.equal(normalizeLanguageCode("es-US"), "es-GT");
});

test("cada idioma seleccionable tiene catálogo completo y etiqueta", () => {
  const canonical = Object.keys(DICTIONARIES.en);
  for (const code of languageCodes) {
    assert.ok(SUPPORTED_LANGUAGES.some((item) => item.code === code), `${code} sin etiqueta`);
    assert.deepEqual(Object.keys(DICTIONARIES[code]), canonical, `${code} no coincide con en.json`);
    for (const key of canonical) {
      assert.deepEqual(
        placeholdersOf(DICTIONARIES[code][key]),
        placeholdersOf(DICTIONARIES.en[key]),
        `${code}: placeholders distintos en ${key}`
      );
    }
  }
  assert.equal(normalizeLanguageCode("fr-FR"), null);
  assert.equal(normalizeLanguageCode(undefined), null);
});
