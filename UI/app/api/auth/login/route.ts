import { NextRequest, NextResponse } from "next/server";
import { scryptSync, timingSafeEqual } from "node:crypto";
import {
  AGU_SESSION_COOKIE,
  AGU_SESSION_MAX_AGE,
  createAguSession,
  safeEqual,
} from "../../../../lib/agu-auth";

export const runtime = "nodejs";
const cookies = {
  admin: AGU_SESSION_COOKIE,
  training_office: "agu_training_office_session",
  exam_office: "agu_exam_office_session",
  teacher: "agu_teacher_session",
  student: "agu_student_grades_session",
};
const options = () => ({
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
});
function reply(message: string, status: number) {
  return NextResponse.json(
    { message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
function clearOtherSessions(
  response: NextResponse,
  keep: keyof typeof cookies,
) {
  for (const [role, name] of Object.entries(cookies))
    if (role !== keep)
      response.cookies.set(name, "", { ...options(), maxAge: 0 });
}
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin)
    return reply("Yêu cầu đăng nhập không hợp lệ.", 403);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body))
    return reply("Vui lòng nhập tài khoản và mật khẩu hợp lệ.", 400);
  const input = body as Record<string, unknown>,
    username =
      typeof input.username === "string"
        ? input.username.trim().toLowerCase()
        : "",
    password = typeof input.password === "string" ? input.password : "";
  if (!username || !password || username.length > 200 || password.length > 200)
    return reply("Vui lòng nhập tài khoản và mật khẩu hợp lệ.", 400);
  const adminName = (
    process.env.AGU_ADMIN_USERNAME ||
    process.env.AGU_DEMO_ADMIN_USERNAME ||
    "admin"
  )
    .trim()
    .toLowerCase();
  const adminAliases =
    adminName === "admin"
      ? ["admin", "admin@agu.edu.vn", "admin@student.agu.edu.vn"]
      : [adminName];
  if (adminAliases.includes(username)) {
    const production = process.env.NODE_ENV === "production",
      encoded = process.env.AGU_ADMIN_PASSWORD_HASH || "";
    if (
      production &&
      (!encoded ||
        !process.env.AGU_SESSION_SECRET ||
        process.env.AGU_SESSION_SECRET.length < 32 ||
        process.env.AGU_SESSION_SECRET.startsWith("THAY_BANG_"))
    )
      return reply("Tài khoản quản trị chưa được cấu hình trên máy chủ.", 503);
    let valid = false;
    if (encoded) {
      const [algorithm, salt, digest, ...extra] = encoded.split(
        encoded.startsWith("scrypt$") ? "$" : ":",
      );
      if (
        algorithm !== "scrypt" ||
        extra.length ||
        !/^[a-f0-9]{32}$/.test(salt || "") ||
        !/^[a-f0-9]{128}$/.test(digest || "")
      )
        return reply("Cấu hình tài khoản quản trị không hợp lệ.", 503);
      valid = timingSafeEqual(
        scryptSync(password, Buffer.from(salt, "hex"), 64),
        Buffer.from(digest, "hex"),
      );
    } else if (!production)
      valid = safeEqual(
        password,
        process.env.AGU_DEMO_ADMIN_PASSWORD ?? "admin",
      );
    if (!valid) return reply("Tên đăng nhập hoặc mật khẩu không đúng.", 401);
    const user = { role: "admin" as const, hoTen: "Quản trị hệ thống" },
      response = NextResponse.json(
        { success: true, user },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    clearOtherSessions(response, "admin");
    response.cookies.set(AGU_SESSION_COOKIE, createAguSession(user), {
      ...options(),
      maxAge: AGU_SESSION_MAX_AGE,
    });
    return response;
  }
  try {
    const base = (process.env.NEST_API_URL || "http://127.0.0.1:3001").replace(
      /\/$/,
      "",
    );
    const upstream = await fetch(base + "/api/account-management/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    const result = await upstream.json().catch(() => null);
    if (!upstream.ok)
      return reply(
        typeof result?.message === "string"
          ? result.message
          : "Không thể đăng nhập. Vui lòng thử lại.",
        upstream.status >= 400 ? upstream.status : 502,
      );
    const role = result?.user?.role;
    if (!["admin", "training_office", "exam_office", "teacher", "student"].includes(role))
      return reply("Phản hồi đăng nhập không hợp lệ.", 502);
    const cookieName = cookies[role as keyof typeof cookies],
      session = upstream.headers
        .getSetCookie()
        .find((value) => value.startsWith(cookieName + "="));
    if (!session)
      return reply("Không tạo được phiên đăng nhập. Vui lòng thử lại.", 502);
    const response = NextResponse.json(
      { success: true, user: result.user },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    clearOtherSessions(response, role);
    response.headers.append("Set-Cookie", session);
    return response;
  } catch {
    return reply(
      "Không kết nối được máy chủ đăng nhập. Vui lòng thử lại.",
      502,
    );
  }
}
