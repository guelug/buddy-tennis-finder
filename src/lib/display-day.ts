/**
 * Los días de disponibilidad se guardan canónicamente en español para que sean
 * comparables entre usuarios; aquí solo se traduce lo que se muestra.
 */
const DAY_I18N_KEYS: Record<string, string> = {
  lunes: "days.lunes",
  martes: "days.martes",
  miercoles: "days.miercoles",
  jueves: "days.jueves",
  viernes: "days.viernes",
  sabado: "days.sabado",
  domingo: "days.domingo"
};

export function displayDay(t: (key: string) => string, day: string) {
  const normalized = String(day ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const key = DAY_I18N_KEYS[normalized];
  return key ? t(key) : String(day ?? "");
}
