// De ce nu merge microfonul și ce are de făcut omul. După un refuz, browserul nu mai arată
// fereastra de permisiune, iar o pagină web nu o poate redeschide: se schimbă doar din setările lui.

import { MOBILE } from "@/lib/mobile";

export interface MicrophoneProblem {
  title: string;
  steps: string[];
}

function unblockSteps(): string[] {
  const agent = navigator.userAgent;
  const iphone = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
  if (iphone && /CriOS|FxiOS|EdgiOS/.test(agent)) {
    return ["Deschide Setări pe iPhone și caută browserul în lista de aplicații.", "Pornește Microfon.", "Revino aici și reîncarcă pagina."];
  }
  if (iphone) {
    return ["Apasă butonul de meniu din bara de adresă Safari.", "Deschide setările site-ului și pune Microfon pe Permite.", "Reîncarcă pagina."];
  }
  if (/Android/.test(agent)) {
    return [
      "Apasă iconița din stânga adresei site-ului.",
      "Deschide Permisiuni și pune Microfon pe Permite.",
      "Dacă Microfon nu apare, permite-l browserului din setările telefonului, la Aplicații.",
      "Reîncarcă pagina.",
    ];
  }
  return ["Apasă iconița din stânga adresei site-ului.", "Pune Microfon pe Permite.", "Reîncarcă pagina."];
}

export async function explainMicrophoneError(error: unknown): Promise<MicrophoneProblem> {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";

  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return { title: "Nu am găsit niciun microfon", steps: ["Conectează un microfon sau o cască și încearcă din nou."] };
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return { title: "Microfonul e folosit de altă aplicație", steps: ["Închide celelalte apeluri sau înregistrări și încearcă din nou."] };
  }
  if (/system/i.test(message)) {
    return { title: "Sistemul nu lasă browserul să folosească microfonul", steps: ["Permite microfonul pentru browser din setările telefonului sau ale calculatorului.", "Reîncarcă pagina."] };
  }
  if (MOBILE) {
    return {
      title: "Microfonul e oprit pentru FESTIVAL OS",
      steps: ["Deschide Setări pe iPhone (Settings) și intră la Aplicații (Apps), apoi FESTIVAL OS.", "Pornește Microfon (Microphone).", "Revino aici și apasă din nou butonul de apel."],
    };
  }
  // Fereastra a fost doar închisă: la următoarea apăsare apare din nou.
  const state = await navigator.permissions
    ?.query({ name: "microphone" as PermissionName })
    .then((permission) => permission.state)
    .catch(() => null);
  if (state === "prompt") {
    return { title: "Nu ai ales nimic în fereastra browserului", steps: ["Apasă din nou butonul de apel și alege Permite."] };
  }
  return { title: "Microfonul e blocat pentru acest site", steps: unblockSteps() };
}
