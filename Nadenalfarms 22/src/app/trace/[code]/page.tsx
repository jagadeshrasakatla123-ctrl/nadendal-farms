import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { Icon, PendingTag, VerifiedTick, type IconName } from "@/components/kit";
import ProductImage from "@/components/ProductImage";

export const metadata: Metadata = { title: "Traceability" };

type Props = { params: Promise<{ code: string }> };

// TRACE RESULT – /trace/<code>
// 1. The code is a harvest batch's QR code (ProductBatch.qrCode) → shows that batch's REAL record:
//    product name, harvest date, harvest time, farm location and batch details, as saved by the farmer/admin.
// 2. Otherwise, if the code is a product link (slug or id) → product-level information only
//    (farm location only when the farm is verified).
// 3. Otherwise → "No record found". Nothing is ever made up.
export default async function TraceResult({ params }: Props) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).trim();
  const valid = /^[A-Za-z0-9_-]{4,100}$/.test(code);

  const batch = valid
    ? await db.productBatch.findUnique({
        where: { qrCode: code.toUpperCase() },
        include: { product: { select: { name: true, slug: true, unit: true, imageUrl: true, emoji: true, isActive: true, deletedAt: true, isSample: true, farmer: { select: { name: true, farmName: true, verified: true } } } } },
      })
    : null;

  const product = !batch && valid
    ? await db.product.findFirst({
        where: { OR: [{ slug: code.toLowerCase() }, { id: code }], deletedAt: null, farmer: { approved: true, blocked: false } },
        select: {
          id: true, name: true, slug: true, unit: true, imageUrl: true, emoji: true, isActive: true, harvestedAt: true,
          categoryRef: { select: { name: true } },
          farmer: { select: { name: true, farmName: true, location: true, verified: true } },
          batches: { orderBy: { harvestDate: "desc" }, take: 5, select: { qrCode: true, harvestDate: true, harvestTime: true } },
        },
      })
    : null;

  const date = (d: Date) => d.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "UTC" });

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <Link href="/trace" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"><Icon name="back" className="h-4 w-4" /> Scan another code</Link>

      {batch ? (
        <section className="card overflow-hidden">
          {batch.product.isSample && (
            <p className="bg-turmeric px-4 py-2 text-center text-sm font-extrabold text-ink">SAMPLE RECORD – test data, not a real harvest</p>
          )}
          <div className="flex items-center gap-3 border-b border-line bg-brand-50 p-4 sm:p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white"><Icon name="check" className="h-6 w-6" strokeWidth={2.6} /></span>
            <div>
              <h1 className="text-xl font-extrabold">Batch record found</h1>
              <p className="text-sm text-brand-dark">Recorded by Nadendla Farms for this QR code</p>
            </div>
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <ProductImage src={batch.product.imageUrl} alt={batch.product.name} emoji={batch.product.emoji} sizes="64px" className="h-16 w-16 shrink-0 rounded-xl text-3xl" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Product</p>
                <p className="text-lg font-extrabold">{batch.product.name}</p>
                <p className="flex items-center gap-1 text-sm text-muted">{batch.product.farmer.farmName ?? batch.product.farmer.name}{batch.product.farmer.verified && <VerifiedTick className="h-4 w-4" />}</p>
              </div>
            </div>
            <dl className="divide-y divide-line rounded-xl border border-line">
              <Row icon="calendar" label="Harvest date" value={date(batch.harvestDate)} />
              <Row icon="clock" label="Harvest time" value={batch.harvestTime ?? null} missing="Not recorded" />
              <Row icon="pin" label="Farm location" value={batch.farmLocation} />
              <Row icon="qr" label="Batch (QR code)" value={batch.qrCode} mono />
              {batch.quantity !== null && <Row icon="box" label="Batch size" value={`${batch.quantity.toLocaleString("en-IN")} units`} />}
              {batch.originDetails && <Row icon="leaf" label="Origin details" value={batch.originDetails} />}
              <Row icon="doc" label="Recorded on" value={batch.createdAt.toLocaleDateString("en-IN", { dateStyle: "medium" })} />
            </dl>
            {batch.product.isActive && !batch.product.deletedAt && (
              <Link href={`/product/${batch.product.slug}`} className="btn-outline">View product <Icon name="next" className="h-4 w-4" /></Link>
            )}
          </div>
        </section>
      ) : product ? (
        <>
          <section className="card space-y-4 p-4 sm:p-5">
            <p className="flex items-start gap-2 rounded-xl bg-turmeric-50 p-3 text-sm text-turmeric-ink">
              <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
              This is a product link, not a batch QR code. Batch QR codes show the exact harvest of your pack.
            </p>
            <div className="flex items-center gap-3">
              <ProductImage src={product.imageUrl} alt={product.name} emoji={product.emoji} sizes="64px" className="h-16 w-16 shrink-0 rounded-xl text-3xl" />
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold">{product.name}</h1>
                <p className="text-sm text-muted">{product.unit} · {product.categoryRef.name}</p>
              </div>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-page p-3">
                <dt className="text-xs font-semibold text-muted">Grown by</dt>
                <dd className="flex items-center gap-1 font-bold">{product.farmer.farmName ?? product.farmer.name}{product.farmer.verified && <VerifiedTick className="h-4 w-4" />}</dd>
              </div>
              <div className="rounded-xl bg-page p-3">
                <dt className="text-xs font-semibold text-muted">Farm location</dt>
                <dd className="font-bold">{product.farmer.verified ? product.farmer.location || "Not provided" : "Shown once the farm is verified"}</dd>
              </div>
              <div className="rounded-xl bg-page p-3 sm:col-span-2">
                <dt className="text-xs font-semibold text-muted">Last harvest date saved by the farmer</dt>
                <dd className="font-bold">{product.harvestedAt.toLocaleDateString("en-IN", { dateStyle: "long" })}</dd>
                <dd className="text-xs text-muted">For the product in general, not for one particular pack.</dd>
              </div>
            </dl>
            {product.isActive && <Link href={`/product/${product.slug}`} className="btn-outline">View product <Icon name="next" className="h-4 w-4" /></Link>}
          </section>
          {product.batches.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="h-section mb-2">Recorded harvest batches</h2>
              <ul className="divide-y divide-line">
                {product.batches.map((b) => (
                  <li key={b.qrCode}><Link href={`/trace/${b.qrCode}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand">
                    <span><b>{date(b.harvestDate)}</b>{b.harvestTime && ` · ${b.harvestTime}`}</span><span className="font-mono text-xs text-muted">{b.qrCode}</span>
                  </Link></li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <section className="card space-y-3 p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Code</p>
          <p className="break-all font-mono text-sm font-bold">{valid ? code : "—"}</p>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-turmeric-50 text-turmeric-ink"><Icon name="info" className="h-5 w-5" /></span>
            <div>
              <h1 className="font-extrabold">{valid ? "No record found for this code" : "This doesn't look like a Nadendla Farms code"}</h1>
              <p className="mt-0.5 text-sm text-muted">Check the code printed under the QR and try again. If it still doesn&apos;t work, <Link href="/contact" className="font-semibold text-brand underline">contact us</Link>.</p>
            </div>
          </div>
          <p className="flex items-center gap-2 text-xs text-muted"><PendingTag>Note</PendingTag> Only batches recorded by Nadendla Farms can be traced.</p>
        </section>
      )}
    </div>
  );
}

function Row({ icon, label, value, missing, mono = false }: { icon: IconName; label: string; value: string | null; missing?: string; mono?: boolean }) {
  return (
    <div className="flex items-start gap-3 px-3 py-3">
      <Icon name={icon} className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
      <dt className="w-32 shrink-0 text-sm font-semibold text-muted sm:w-40">{label}</dt>
      <dd className={`min-w-0 flex-1 text-sm font-bold ${mono ? "break-all font-mono" : ""}`}>{value ?? <span className="font-semibold text-muted">{missing ?? "—"}</span>}</dd>
    </div>
  );
}
