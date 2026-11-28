"use server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { allow, clientIp, MINUTES } from "@/lib/ratelimit";
import { cleanPhone, ENQUIRY_TOPICS, isEmail, isMobile, longText, text, type EnquiryTopic } from "@/lib/validate";
import type { FormState } from "./auth";

// CONTACT / ENQUIRY FORM. Messages are saved in the database and shown in the admin panel
// (Admin → Support). Signed-in customers also have /account/support (src/lib/support.ts).

export async function submitEnquiry(_prev: FormState, form: FormData): Promise<FormState> {
  // Spam trap: a hidden field real people never fill in.
  if (String(form.get("website") ?? "") !== "") return { ok: "Thank you! We'll get back to you soon." };
  const r = await saveEnquiry({
    name: form.get("name"), phone: form.get("phone"), email: form.get("email"),
    topic: form.get("topic"), message: form.get("message"),
  });
  return r.ok ? { ok: "Thank you! Your message has reached our team. We'll get back to you soon." } : { error: r.error };
}

/** Shared with POST /api/enquiries. */
export async function saveEnquiry(input: { name: unknown; phone: unknown; email: unknown; topic: unknown; message: unknown }): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  const ip = await clientIp();
  const name = text(input.name, 2, 80);
  const phoneRaw = String(input.phone ?? "").trim();
  const emailRaw = String(input.email ?? "").trim();
  const topic = (ENQUIRY_TOPICS as readonly string[]).includes(String(input.topic)) ? (String(input.topic) as EnquiryTopic) : "OTHER";
  const message = longText(input.message, 10, 2000);

  if (!name) return { ok: false, status: 400, error: "Please enter your name." };
  if (!phoneRaw && !emailRaw) return { ok: false, status: 400, error: "Please give a phone number or an email so we can reply." };
  if (phoneRaw && !isMobile(phoneRaw)) return { ok: false, status: 400, error: "Please enter a valid 10-digit mobile number." };
  if (emailRaw && !isEmail(emailRaw)) return { ok: false, status: 400, error: "That email address doesn't look right." };
  if (!message) return { ok: false, status: 400, error: "Please write your message (at least 10 characters)." };
  if (!(await allow(`enquiry:ip:${ip}`, 5, MINUTES(60)))) return { ok: false, status: 429, error: "You have sent several messages already. Please try again in an hour." };

  const user = await getUser();
  const e = await db.enquiry.create({
    data: { name, phone: phoneRaw ? cleanPhone(phoneRaw) : null, email: emailRaw ? emailRaw.toLowerCase() : null, topic, message, userId: user?.id ?? null },
  });
  return { ok: true, id: e.id };
}
