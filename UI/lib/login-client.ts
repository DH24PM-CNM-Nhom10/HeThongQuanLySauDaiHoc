import type { SessionUser } from "./session-client";

export async function loginAccount(
  username: string,
  password: string,
): Promise<SessionUser> {
  const normalized = username.trim().toLowerCase();
  const endpoint = "/api/auth/login";
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: normalized, password }),
    });
  } catch {
    throw new Error("Không kết nối được máy chủ đăng nhập. Vui lòng thử lại.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof data?.message === "string"
        ? data.message
        : response.status >= 500
          ? "Máy chủ đăng nhập chưa sẵn sàng. Vui lòng thử lại sau."
          : "Tên đăng nhập hoặc mật khẩu không đúng.";
    throw new Error(message);
  }
  if (
    !data?.user ||
    !["admin", "student", "teacher", "training_office", "exam_office"].includes(data.user.role)
  )
    throw new Error("Máy chủ trả về phiên đăng nhập không hợp lệ.");
  return data.user;
}
