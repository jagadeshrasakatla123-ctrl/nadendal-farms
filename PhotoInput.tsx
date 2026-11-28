"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/kit";

// LIVE PHOTO PICKER for farmers.
// On a phone it opens the camera, so the farmer can photograph today's harvest.
// Big phone photos (5–10 MB) are shrunk in the browser to about 300 KB before uploading –
// much faster on village internet. The server accepts JPG, PNG or WEBP up to 5 MB.

const MAX_BYTES = 5 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function shrink(file: File, maxSide = 1280): Promise<File> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
  return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
}

export default function PhotoInput({ name = "photo", current, label = "Photo" }: { name?: string; current?: string | null; label?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const clear = () => {
    if (inputRef.current) inputRef.current.value = "";
    setPreview(null); setInfo(null); setError(null);
  };

  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    setError(null); setInfo(null);
    if (!file) return setPreview(null);

    setWorking(true);
    const small = file.type.startsWith("image/") ? await shrink(file) : file;
    setWorking(false);

    if (!OK_TYPES.includes(small.type)) {
      input.value = "";
      setPreview(null);
      return setError("Please choose a JPG, PNG or WEBP photo.");
    }
    if (small.size > MAX_BYTES) {
      input.value = "";
      setPreview(null);
      return setError("This photo is too big (over 5 MB). Please take a new photo or choose a smaller one.");
    }
    try {
      const dt = new DataTransfer();
      dt.items.add(small);
      input.files = dt.files; // upload the small copy instead of the big original
    } catch {
      /* very old browsers: the original is uploaded */
    }
    setPreview(URL.createObjectURL(small));
    setInfo(`Ready to upload · ${Math.max(1, Math.round(small.size / 1024))} KB`);
  };

  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-bold">{label}</span>
      <div className="flex items-center gap-3">
        <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-page text-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="New photo" className="h-full w-full object-cover" />
            : current ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={current} alt="Current photo" className="h-full w-full object-cover" />
            : <Icon name="camera" className="h-6 w-6" />}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn-outline h-10 min-h-0 cursor-pointer px-3 text-xs">
            <Icon name="camera" className="h-4 w-4" />
            {working ? "Preparing…" : preview || current ? "Change photo" : "Take / upload photo"}
            <input ref={inputRef} type="file" name={name} accept="image/jpeg,image/png,image/webp" capture="environment" onChange={onChange} className="sr-only" />
          </label>
          {preview && <button type="button" onClick={clear} className="btn-ghost h-10 min-h-0 text-xs">Remove</button>}
        </div>
      </div>
      {error ? <p role="alert" className="text-xs font-semibold text-danger">{error}</p>
        : info ? <p className="text-xs text-brand-dark">{info}</p>
        : <p className="text-xs text-muted">JPG, PNG or WEBP. Phone photos are shrunk automatically.</p>}
    </div>
  );
}
