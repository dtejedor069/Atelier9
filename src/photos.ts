import { supabase } from "./supabase";

const BUCKET = "stylist-photos";

function fileName(stylist: string): string {
  return (
    stylist
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") + ".jpg"
  );
}

/** Retourne { prénom -> URL temporaire } pour les photos déjà envoyées. */
export async function loadPhotoUrls(stylists: readonly string[]): Promise<Record<string, string>> {
  const { data: files, error } = await supabase.storage.from(BUCKET).list("", { limit: 100 });
  if (error || !files) return {};
  const existing = new Set(files.map((f) => f.name));
  const wanted = stylists.filter((s) => existing.has(fileName(s)));
  if (wanted.length === 0) return {};
  const { data, error: e2 } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(wanted.map(fileName), 60 * 60 * 12);
  if (e2 || !data) return {};
  const out: Record<string, string> = {};
  wanted.forEach((s, i) => {
    const url = data[i]?.signedUrl;
    if (url) out[s] = url;
  });
  return out;
}

/** Recadre la photo en carré 256×256 (JPEG) pour qu'elle reste légère. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = 256;
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  canvas.getContext("2d")!.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image illisible."))), "image/jpeg", 0.85),
  );
}

export async function uploadPhoto(stylist: string, file: File): Promise<void> {
  if (!file.type.startsWith("image/")) throw new Error("Choisissez un fichier image.");
  const blob = await toSquareJpeg(file);
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(fileName(stylist), blob, { upsert: true, contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
}

export async function removePhoto(stylist: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([fileName(stylist)]);
  if (error) throw new Error(error.message);
}
