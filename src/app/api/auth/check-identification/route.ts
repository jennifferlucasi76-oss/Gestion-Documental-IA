import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeIdentification } from "@/lib/admin-users";
import { maskEmailAddress } from "@/lib/password-reset";

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ exists: false }, { status: 400 });
  }

  const identification = normalizeIdentification(
    String(body.identification ?? "")
  );

  if (!identification) {
    return NextResponse.json({ exists: false });
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, institutional_email")
    .eq("identification", identification)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({ exists: false });
  }

  const email = profile.institutional_email?.trim() || null;

  return NextResponse.json({
    exists: true,
    hasEmail: Boolean(email),
    maskedEmail: email ? maskEmailAddress(email) : null,
  });
}
