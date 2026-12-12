// Validarea și pregătirea pozei atașate la un raport.

export const MAX_PHOTO_BYTES = 15 * 1024 * 1024; // pozele de pe telefon au de obicei 2–8 MB

export function validatePhoto(file: File): string | null {
  if (!file.type.startsWith("image/")) return "Fișierul ales nu e o imagine.";
  if (file.size > MAX_PHOTO_BYTES) return "Poza e prea mare (peste 15 MB). Alege alta sau fă o poză nouă.";
  if (file.size === 0) return "Poza e goală. Încearcă din nou.";
  return null;
}
