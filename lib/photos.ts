import { idbStore } from "./idb";
import { supabase } from "./supabase";

const BUCKET = "incident-photos";
const withStore = idbStore("festival-os", "photos");
const MAX_SIDE = 1280;
const JPEG_QUALITY = 0.8;
const UPLOAD_TIMEOUT = 15000;

export type UploadResult = { status: "trimisa"; url: string } | { status: "reincearca" } | { status: "renunta" };

export async function compressPhoto(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Poza nu poate fi procesată");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Poza nu poate fi procesată"))),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}

export async function savePhoto(id: string, photo: Blob) {
  await withStore("readwrite", (store) => store.put(photo, id));
}

export async function readPhoto(id: string): Promise<Blob | null> {
  const photo = await withStore<Blob | undefined>("readonly", (store) => store.get(id));
  return photo ?? null;
}

export async function deletePhoto(id: string) {
  await withStore("readwrite", (store) => store.delete(id));
}

export async function uploadPhoto(id: string, photo: Blob): Promise<UploadResult> {
  if (!supabase) return { status: "renunta" };
  const bucket = supabase.storage.from(BUCKET);
  const path = `${id}.jpg`;
  const upload = bucket.upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" });
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), UPLOAD_TIMEOUT));
  const result = await Promise.race([upload, timeout]);

  if (!result) return { status: "renunta" };
  const { error } = result;
  const alreadyUploaded = error?.statusCode === "409";
  if (!error || alreadyUploaded) {
    return { status: "trimisa", url: bucket.getPublicUrl(path).data.publicUrl };
  }
  return error.status && error.status < 500 ? { status: "renunta" } : { status: "reincearca" };
}
