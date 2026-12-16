import { deletePhoto, readPhoto, savePhoto } from "@/lib/photos";
import type { DepartmentId, MapPosition, Severity } from "@/lib/types";

// Ciorna raportului rămâne pe telefon cât timp îl completezi: textul în localStorage, poza în IndexedDB
// (același depozit ca pozele din coada offline). Se șterge doar după ce raportul e salvat (trimis sau pus în coadă).

export interface ReportDraft {
  title: string;
  category: string | null;
  description: string;
  severity: Severity | null;
  departmentId: DepartmentId | "";
  zoneId: string | null;
  position: MapPosition | null;
}

const KEY = "festival-os.field.report-draft";
const PHOTO_KEY = "report-draft";

export function readDraft(): ReportDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<ReportDraft> | null;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      title: typeof parsed.title === "string" ? parsed.title : "",
      category: typeof parsed.category === "string" ? parsed.category : null,
      description: typeof parsed.description === "string" ? parsed.description : "",
      severity: parsed.severity ?? null,
      departmentId: parsed.departmentId ?? "",
      zoneId: typeof parsed.zoneId === "string" ? parsed.zoneId : null,
      position: parsed.position && typeof parsed.position.x === "number" && typeof parsed.position.y === "number" ? parsed.position : null,
    };
  } catch {
    return null;
  }
}

export function isEmptyDraft(draft: ReportDraft) {
  return !draft.title.trim() && !draft.description.trim() && !draft.category && !draft.severity && !draft.position;
}

export function writeDraft(draft: ReportDraft) {
  try {
    if (isEmptyDraft(draft)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // spațiu plin sau navigare privată: formularul merge mai departe, doar fără ciornă
  }
}

export async function readDraftPhoto(): Promise<File | null> {
  const blob = await readPhoto(PHOTO_KEY).catch(() => null);
  if (!blob) return null;
  return blob instanceof File ? blob : new File([blob], "poza.jpg", { type: blob.type || "image/jpeg" });
}

export function writeDraftPhoto(file: File | null) {
  return (file ? savePhoto(PHOTO_KEY, file) : deletePhoto(PHOTO_KEY)).catch(() => {});
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignorăm: ciorna e doar o comoditate
  }
  return writeDraftPhoto(null);
}
