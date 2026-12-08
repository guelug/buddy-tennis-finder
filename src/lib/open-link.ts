import { Alert, Linking } from "react-native";

/**
 * Abre un enlace externo (web, `mailto:`, `tel:`) sin dejar un rechazo sin
 * manejar: en un dispositivo sin app de correo o teléfono el botón no hacía
 * nada. Si falla, mostramos la dirección para que se pueda copiar a mano.
 */
export async function openExternalLink(url: string, failedTitle: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(failedTitle, readableTarget(url));
  }
}

export function readableTarget(url: string) {
  return decodeURIComponent(url.replace(/^(mailto|tel):/i, "").split("?")[0]);
}
