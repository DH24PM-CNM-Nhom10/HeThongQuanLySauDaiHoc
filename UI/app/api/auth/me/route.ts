import { NextRequest, NextResponse } from "next/server";
import { AGU_SESSION_COOKIE, readAguSession } from "../../../../lib/agu-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = readAguSession(request.cookies.get(AGU_SESSION_COOKIE)?.value);
  if (!user) {
    return NextResponse.json({ message: "Chưa đăng nhập hoặc phiên đã hết hạn." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (user.role === "admin" && user.username) {
    try {
      const base = (process.env.NEST_API_URL || "http://127.0.0.1:3001").replace(
        /\/$/,
        "",
      );
      const upstream = await fetch(base + "/api/account-management/me", {
        headers: { cookie: request.headers.get("cookie") || "" },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const result = await upstream.json().catch(() => null);
      if (!upstream.ok)
        return NextResponse.json(
          result || { message: "Phiên Admin không còn hợp lệ." },
          {
            status: upstream.status,
            headers: { "Cache-Control": "no-store" },
          },
        );
      return NextResponse.json(result, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch {
      return NextResponse.json(
        { message: "Không kiểm tra được phiên Admin. Vui lòng thử lại." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
  }
  return NextResponse.json({ success: true, user }, {
    headers: { "Cache-Control": "no-store" },
  });
}
