import { db } from "@/lib/db";
import { apiUser, isResponse, ok } from "@/lib/api";

// GET /api/me – the logged-in person, their saved addresses and wallet balance. 401 if not logged in.
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (isResponse(user)) return user;
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, label: true, name: true, phone: true, house: true, street: true, area: true, landmark: true, city: true, state: true, pin: true, instructions: true, isDefault: true },
  });
  return ok({ user, addresses });
}
