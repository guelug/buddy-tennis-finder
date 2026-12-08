import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import plist from "@expo/plist";

type CollectedType = {
  NSPrivacyCollectedDataType: string;
  NSPrivacyCollectedDataTypeLinked: boolean;
  NSPrivacyCollectedDataTypeTracking: boolean;
  NSPrivacyCollectedDataTypePurposes: string[];
};

type PrivacyManifest = {
  NSPrivacyTracking: boolean;
  NSPrivacyTrackingDomains: string[];
  NSPrivacyCollectedDataTypes: CollectedType[];
  NSPrivacyAccessedAPITypes: unknown[];
};

const { expo } = JSON.parse(readFileSync("app.json", "utf8")) as {
  expo: {
    locales: Record<string, string>;
    ios: { privacyManifests: PrivacyManifest; infoPlist: Record<string, unknown> };
    plugins: Array<string | [string, Record<string, unknown>]>;
  };
};
// JSON de ida y vuelta: el parser devuelve objetos sin prototipo.
const nativeManifest = JSON.parse(JSON.stringify(
  plist.parse(readFileSync("ios/MatchPointTennis/PrivacyInfo.xcprivacy", "utf8"))
)) as PrivacyManifest;
const PERMISSION_KEYS = ["NSPhotoLibraryUsageDescription", "NSUserTrackingUsageDescription"];

function collected(type: string) {
  return nativeManifest.NSPrivacyCollectedDataTypes.find((item) => item.NSPrivacyCollectedDataType === `NSPrivacyCollectedDataType${type}`);
}

test("app.json refleja el manifiesto de privacidad nativo para que un prebuild no lo pierda", () => {
  assert.deepEqual(expo.ios.privacyManifests, nativeManifest);
});

test("el manifiesto declara lo que hace el código", () => {
  // src/lib/device-identity.ts guarda un hash del IDFV en users/{uid}.
  assert.match(readFileSync("src/lib/device-identity.ts", "utf8"), /getIosIdForVendorAsync/);
  const deviceId = collected("DeviceID");
  assert.equal(deviceId?.NSPrivacyCollectedDataTypeLinked, true);
  assert.equal(deviceId?.NSPrivacyCollectedDataTypeTracking, false);

  // Las compras se verifican en el backend y quedan asociadas a la cuenta.
  assert.equal(collected("PurchaseHistory")?.NSPrivacyCollectedDataTypeLinked, true);

  // src/lib/ads.native.ts pide ATT y arranca AdMob: la app rastrea si se acepta.
  assert.match(readFileSync("src/lib/ads.native.ts", "utf8"), /requestTrackingPermissionsAsync/);
  assert.equal(nativeManifest.NSPrivacyTracking, true);
  assert.ok(Array.isArray(nativeManifest.NSPrivacyTrackingDomains));
});

test("las cadenas de permiso están localizadas con el mecanismo de Expo y en el nativo", () => {
  const languages = Object.keys(expo.locales);
  assert.ok(languages.includes("es") && languages.includes("en"));

  const project = readFileSync("ios/MatchPointTennis.xcodeproj/project.pbxproj", "utf8");
  for (const language of languages) {
    const source = JSON.parse(readFileSync(expo.locales[language]!, "utf8")) as { ios: Record<string, string> };
    assert.deepEqual(Object.keys(source.ios).sort(), PERMISSION_KEYS, language);

    const stringsPath = `ios/MatchPointTennis/Supporting/${language}.lproj/InfoPlist.strings`;
    assert.ok(existsSync(stringsPath), `falta ${stringsPath}`);
    const strings = readFileSync(stringsPath, "utf8");
    for (const key of PERMISSION_KEYS) {
      const value = source.ios[key]!;
      assert.ok(value.length > 0 && !value.includes('"'), `${language}.${key}`);
      assert.ok(strings.includes(`${key} = "${value}";`), `${language}.${key} no coincide con el nativo`);
    }
    assert.ok(project.includes(`path = "${language}.lproj/InfoPlist.strings"`), `${language} no está en el proyecto Xcode`);
  }

  const nativeLanguages = readdirSync("ios/MatchPointTennis/Supporting")
    .filter((name) => name.endsWith(".lproj"))
    .map((name) => name.replace(/\.lproj$/, ""))
    .sort();
  assert.deepEqual(nativeLanguages, [...languages].sort());
});

test("el español localizado coincide con el texto base de Info.plist y app.json", () => {
  const spanish = (JSON.parse(readFileSync(expo.locales.es!, "utf8")) as { ios: Record<string, string> }).ios;
  const infoPlist = plist.parse(readFileSync("ios/MatchPointTennis/Info.plist", "utf8")) as Record<string, unknown>;
  for (const key of PERMISSION_KEYS) assert.equal(infoPlist[key], spanish[key], key);

  assert.equal(expo.ios.infoPlist.NSUserTrackingUsageDescription, spanish.NSUserTrackingUsageDescription);
  const imagePicker = expo.plugins.find((plugin): plugin is [string, Record<string, unknown>] => Array.isArray(plugin) && plugin[0] === "expo-image-picker");
  assert.equal(imagePicker?.[1].photosPermission, spanish.NSPhotoLibraryUsageDescription);
});
