"use client";
// QR SCANNER – uses the phone's camera and the browser's built-in QR reader (BarcodeDetector).
// Works in Chrome on Android and most newer browsers. Where it is not supported (e.g. some iPhones),
// the customer can type the code printed under the QR instead – shown right below.
// Nothing is uploaded: the picture never leaves the phone; only the code read from it is used.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, inputCls } from "@/components/kit";

type Detected = { rawValue: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<Detected[]> };
type DetectorClass = new (opts: { formats: string[] }) => Detector;
type State = "idle" | "starting" | "scanning" | "unsupported" | "denied" | "error";

const CODE = /^[A-Za-z0-9_-]{4,64}$/;

/** Reads a trace code from a scanned value: our /trace/<code> link, or a bare code. */
export function codeFrom(raw: string): string | null {
  const v = raw.trim();
  try {
    const u = new URL(v);
    const m = u.pathname.match(/\/trace\/([A-Za-z0-9_-]{4,64})\/?$/);
    return m ? m[1] : null;
  } catch {
    return CODE.test(v) ? v : null;
  }
}

export default function QrScanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, setState] = useState<State>("idle");
  const [notOurs, setNotOurs] = useState(false);
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);
  useEffect(() => stop, [stop]); // turn the camera off when leaving the page

  const start = async () => {
    setNotOurs(false);
    const BD = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      stream.current = s;
      if (!video.current) { stop(); return; }
      video.current.srcObject = s;
      await video.current.play();
      setState("scanning");
      const detector = new BD({ formats: ["qr_code"] });
      const tick = async () => {
        if (!video.current || !stream.current) return;
        try {
          const found = await detector.detect(video.current);
          if (found[0]?.rawValue) {
            const code = codeFrom(found[0].rawValue);
            if (code) { stop(); setState("idle"); router.push(`/trace/${encodeURIComponent(code)}`); return; }
            setNotOurs(true);
          }
        } catch {}
        timer.current = setTimeout(tick, 300);
      };
      tick();
    } catch (e) {
      stop();
      setState(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "error");
    }
  };

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const code = codeFrom(manual);
    if (!code) { setManualError("Enter the code printed under the QR (letters, numbers, - or _)."); return; }
    setManualError(null);
    router.push(`/trace/${encodeURIComponent(code)}`);
  };

  const scanning = state === "scanning" || state === "starting";

  return (
    <div className="space-y-4">
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-3xl bg-forest">
        <video ref={video} playsInline muted className={`h-full w-full object-cover ${scanning ? "opacity-100" : "opacity-0"}`} aria-label="Camera preview" />
        {/* Frame corners */}
        <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-white/30" aria-hidden="true">
          {scanning && <span className="absolute inset-x-2 h-[3px] animate-scan-line rounded-full bg-turmeric shadow-[0_0_12px_#F7B500]" />}
        </div>
        {!scanning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <Icon name="qr" className="h-16 w-16 opacity-90" strokeWidth={1.4} />
            {state === "idle" && <p className="text-sm text-[#DDE8CF]">Point your camera at the QR code on the pack.</p>}
            {state === "unsupported" && <p className="text-sm text-[#DDE8CF]">This browser can&apos;t read QR codes with the camera. Type the code printed under the QR below instead.</p>}
            {state === "denied" && <p className="text-sm text-[#DDE8CF]">Camera permission was refused. Allow camera access for this site in your browser settings, or type the code below.</p>}
            {state === "error" && <p className="text-sm text-[#DDE8CF]">The camera could not start. Close other apps using the camera and try again, or type the code below.</p>}
          </div>
        )}
      </div>

      {notOurs && <p role="status" className="text-center text-sm font-semibold text-chilli">That QR code is not a Nadendla Farms trace code. Keep scanning.</p>}

      <div className="flex justify-center">
        {scanning ? (
          <button type="button" onClick={() => { stop(); setState("idle"); }} className="btn-outline">Stop camera</button>
        ) : state !== "unsupported" ? (
          <button type="button" onClick={start} className="btn-primary h-12 px-6"><Icon name="camera" className="h-5 w-5" /> {state === "idle" ? "Start camera" : "Try again"}</button>
        ) : null}
      </div>

      <form onSubmit={submitManual} noValidate className="card space-y-2 p-4">
        <label htmlFor="trace-code" className="block text-sm font-bold">Or type the code</label>
        <div className="flex gap-2">
          <input id="trace-code" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Code printed under the QR" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!manualError} className={inputCls} />
          <button type="submit" className="btn-primary shrink-0">Check</button>
        </div>
        {manualError && <p role="alert" className="text-xs font-semibold text-danger">{manualError}</p>}
      </form>
    </div>
  );
}
