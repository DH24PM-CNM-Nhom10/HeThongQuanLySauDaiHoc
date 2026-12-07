import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ parts?: string[] }> },
) {
  const { parts = [] } = await ctx.params;
  if (
    parts.length > 1 ||
    parts.some(
      (p) => !["login", "bulk", "me", "change-password"].includes(p),
    )
  )
    return NextResponse.json(
      { message: "Đường dẫn không hợp lệ." },
      { status: 404 },
    );
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (origin && origin !== req.nextUrl.origin)
      return NextResponse.json(
        { message: "Origin không hợp lệ." },
        { status: 403 },
      );
  }
  const base = (process.env.NEST_API_URL || "http://127.0.0.1:3001").replace(
    /\/$/,
    "",
  );
  try {
    const headers = new Headers({ "content-type": "application/json" }),
      cookie = req.headers.get("cookie");
    if (cookie) headers.set("cookie", cookie);
    const response = await fetch(
      `${base}/api/account-management${parts.length ? "/" + parts[0] : ""}${req.nextUrl.search}`,
      {
        method: req.method,
        headers,
        body: req.method === "GET" ? undefined : await req.text(),
        cache: "no-store",
        redirect: "manual",
      },
    );
    const outgoing = new Headers({
      "content-type": "application/json",
      "cache-control": "private, no-store",
    });
    for (const value of response.headers.getSetCookie())
      outgoing.append("set-cookie", value);
    return new NextResponse(await response.text(), {
      status: response.status,
      headers: outgoing,
    });
  } catch {
    return NextResponse.json(
      { message: "Không kết nối được máy chủ tài khoản. Vui lòng thử lại." },
      { status: 502 },
    );
  }
}
export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
