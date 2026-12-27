import { CapacitorHttp } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import type { GpsReading, NoticePermission } from "./native";
import { noticeId, pulses } from "./native-rules";

// Doar pentru aplicația de iPhone. Se folosește prin lib/native.ts, nu direct.

let timers: ReturnType<typeof setTimeout>[] = [];

export function vibrate(pattern: number | number[]) {
  timers.forEach(clearTimeout);
  const plan = pulses(pattern);
  if (plan.kind === "tap") void Haptics.impact({ style: ImpactStyle.Light });
  else if (plan.kind === "confirm") void Haptics.notification({ type: NotificationType.Success });
  timers = plan.kind === "alarm" ? plan.beats.map(({ at, duration }) => setTimeout(() => void Haptics.vibrate({ duration }), at)) : [];
}

// Cerere nativă: nu trece prin regulile CORS ale paginii, deci serverul nu trebuie deschis altor site-uri.
export async function request<T>(url: string, body: unknown, timeoutMs: number): Promise<T> {
  const { data } = await CapacitorHttp.request({
    url,
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    ...(body === undefined ? {} : { data: body }),
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
    responseType: "json",
  });
  if (typeof data !== "object" || data === null) throw new Error("Serverul nu a răspuns cu JSON.");
  return data as T;
}

export async function watchGps(onFix: (reading: GpsReading) => void, onProblem: (code: number) => void) {
  const { location } = await Geolocation.requestPermissions();
  if (location === "denied") {
    onProblem(1);
    return () => undefined;
  }
  const id = await Geolocation.watchPosition({ enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 }, (position) => {
    if (position) onFix(position.coords);
    else onProblem(2);
  });
  return () => void Geolocation.clearWatch({ id });
}

export async function noticePermission(ask: boolean): Promise<NoticePermission> {
  const { display } = await (ask ? LocalNotifications.requestPermissions() : LocalNotifications.checkPermissions());
  return display === "granted" || display === "denied" ? display : "default";
}

export async function notify(title: string, body: string, tag: string, href?: string) {
  if ((await noticePermission(false)) !== "granted") return false;
  await LocalNotifications.schedule({ notifications: [{ id: noticeId(tag), title, body, extra: { href } }] });
  return true;
}

/** Atingerea unei notificări deschide ecranul ei. */
export async function onNoticeTap(open: (href: string) => void) {
  const handle = await LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
    const href: unknown = notification.extra?.href;
    if (typeof href === "string" && href.startsWith("/field")) open(href);
  });
  return () => void handle.remove();
}
