import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, validId } from "@/lib/adminApi";
import { addProductImage, removeProductImage } from "@/lib/catalogAdmin";
import { removeImage, saveImage } from "@/lib/uploads";
import { isImageUrl } from "@/lib/productRules";
import { readJson, pick } from "@/lib/api";

// ADMIN – extra product photos (the gallery). The first photo of a product without one becomes its main photo.
// POST   /api/admin/products/:id/images   multipart form with "photo" (JPG/PNG/WEBP, max 5 MB) and optional "alt"
//                                          – or JSON { "url": "https://…", "alt": "…" }
// DELETE /api/admin/products/:id/images?imageId=<id>
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  let url: string | null = null, alt = "";
  try {
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await req.formData();
      url = await saveImage(form.get("photo")); // checks the real file type and size
      alt = String(form.get("alt") ?? "");
      if (!url) return fail(400, "invalid", "Choose a photo to upload (field name: photo).");
    } else {
      const body = await readJson(req);
      const u = String(pick(body, "url") ?? "");
      if (!isImageUrl(u)) return fail(400, "invalid", "Send a photo file, or JSON { url } with an https:// link.");
      url = u;
      alt = String(pick(body, "alt") ?? "");
    }
    return ok({ image: await addProductImage(id, url, alt) }, { status: 201 });
  } catch (e) {
    if (url?.startsWith("/api/uploads/")) await removeImage(url); // don't leave an unused file behind
    return apiError(e);
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  const imageId = new URL(req.url).searchParams.get("imageId") ?? "";
  if (!validId(id) || !validId(imageId)) return fail(404, "not_found", "Photo not found.");
  try {
    const url = await removeProductImage(id, imageId);
    await removeImage(url); // deletes the file only if it was one of our uploads
    return ok({ deleted: imageId });
  } catch (e) { return apiError(e); }
}
