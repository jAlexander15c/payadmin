import { createHash, timingSafeEqual } from "node:crypto";
import { transaction } from "@/lib/db";
import { readData } from "@/lib/store";
import { chunkyLoan } from "@/lib/chunky-loan";
import { panamaToday } from "@/lib/finance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  const token = process.env.CHUNKY_LOAN_READ_TOKEN;
  if (!token || token.length < 32)
    return json({ error: "Servicio no disponible." }, 503);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (
    !timingSafeEqual(
      digest(request.headers.get("authorization") ?? ""),
      digest("Bearer " + token),
    )
  )
    return json({ error: "Acceso no autorizado." }, 401);

  try {
    const result = await transaction(async (client) => {
      await client.query(
        "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY",
      );
      return chunkyLoan(await readData(client), panamaToday());
    });
    return json(result);
  } catch {
    return json({ error: "Servicio no disponible." }, 503);
  }
}
