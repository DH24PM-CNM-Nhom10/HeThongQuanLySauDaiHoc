import { NextResponse } from "next/server";
import { requireAdmin } from "./admin-api";
const managers = new WeakMap<Request, string>();
export function studentManagerActor(request: Request) {
  return managers.get(request) || "training_office";
}

export async function requireStudentManager(request: Request) {
  const denied = NextResponse.json(
    {
      success: false,
      error: "Nghiệp vụ đào tạo thuộc quyền Phòng đào tạo.",
      message: "Nghiệp vụ đào tạo thuộc quyền Phòng đào tạo.",
    },
    { status: 403 },
  );
  if (!requireAdmin(request)) return denied;
  const origin = request.headers.get("origin");
  if (
    request.method !== "GET" &&
    origin &&
    origin !== new URL(request.url).origin
  )
    return denied;
  const cookie = request.headers.get("cookie") || "";
  if (
    !cookie
      .split(";")
      .some((part) => part.trim().startsWith("agu_training_office_session="))
  )
    return denied;
  try {
    const base = (process.env.NEST_API_URL || "http://127.0.0.1:3001").replace(
      /\/$/,
      "",
    );
    const response = await fetch(base + "/api/training-office/me", {
      headers: { cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const data = await response.json();
    if (response.ok && data.user?.role === "training_office") {
      managers.set(request, String(data.user.username || "training_office"));
      return null;
    }
    return denied;
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Không xác thực được Phòng đào tạo. Kiểm tra máy chủ API.",
      },
      { status: 502 },
    );
  }
}
