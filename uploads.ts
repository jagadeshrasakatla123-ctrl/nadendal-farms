import "server-only";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { detectImageType } from "./validate";

// PHOTO UPLOADS
// Farmers take a live photo of today's harvest with their phone camera.
// We check the file's REAL type from its first bytes (not the name or what the browser says),
// save it under a random name in /uploads and serve it at /api/uploads/<file>.
// For the live website, move this to cloud storage (S3 / Cloudinary): most hosts wipe local files.

export const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const UPLOAD_NAME = /^[\w-]+\.(jpg|png|webp)$/;

/** Saves an uploaded image and returns its public URL. Returns null if no file was chosen. */
export async function saveImage(file: FormDataEntryValue | null): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_BYTES) throw new Error("Photo is too big (max 5 MB).");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = detectImageType(bytes);
  if (!ext) throw new Error("Please upload a JPG, PNG or WEBP photo.");

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return `/api/uploads/${name}`;
}

/** Deletes a photo we stored earlier (ignored for stock photos or anything outside /uploads). */
export async function removeImage(url: string | null | undefined) {
  if (!url?.startsWith("/api/uploads/")) return;
  const name = url.slice("/api/uploads/".length);
  if (!UPLOAD_NAME.test(name)) return;
  await unlink(path.join(UPLOAD_DIR, name)).catch(() => {});
}
