"use client";
import ManagementHeader from "../shared/ManagementHeader";
import { useEffect, useState, useRef } from "react";
import styles from "./AccountManagement.module.css";
type Role = "training_office" | "teacher" | "student";
type Account = {
  key: string;
  role: Role;
  username: string;
  name: string;
  classCode: string;
  email: string;
  active: boolean;
  profileExists: boolean;
  revision: number;
};
type Candidate = {
  key: string;
  name: string;
  classCode: string;
  username: string;
};
type Form = { mode: "create" | "edit" | "reset-password"; row?: Account };
const label = (role: Role) =>
  role === "student"
    ? "học viên"
    : role === "teacher"
      ? "giảng viên"
      : "Phòng đào tạo";
async function read(response: Response) {
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof body?.message === "string"
        ? body.message
        : "Không xử lý được yêu cầu.",
    );
  return body;
}
export default function AccountManagement({
  manager,
}: {
  manager: "admin" | "training_office";
}) {
  const [role, setRole] = useState<Role>(
    manager === "admin" ? "training_office" : "teacher",
  );
  const [q, setQ] = useState(""),
    [status, setStatus] = useState("all"),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState<Account[]>([]),
    [total, setTotal] = useState(0),
    [pages, setPages] = useState(1),
    [loading, setLoading] = useState(true),
    [working, setWorking] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [form, setForm] = useState<Form | null>(null),
    [profileSearch, setProfileSearch] = useState(""),
    [candidates, setCandidates] = useState<Candidate[]>([]),
    [candidateLoading, setCandidateLoading] = useState(false),
    [key, setKey] = useState(""),
    [username, setUsername] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState(""),
    [formError, setFormError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    busy = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      void fetch(
        `/api/account-management?${new URLSearchParams({ role, q, status, page: String(page) })}`,
        { cache: "no-store", signal: controller.signal },
      )
        .then(read)
        .then((body) => {
          setRows(body.data);
          setTotal(body.total);
          setPages(body.totalPages);
          if (body.page !== page) setPage(body.page);
        })
        .catch((e) => {
          if (!controller.signal.aborted) {
            setRows([]);
            setError(e.message);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [role, q, status, page, refresh]);
  useEffect(() => {
    if (!form) return;
    const el = dialog.current;
    el?.showModal();
    return () => {
      el?.close();
    };
  }, [form]);
  useEffect(() => {
    if (form?.mode !== "create" || role === "training_office") return;
    const controller = new AbortController();
    setCandidateLoading(true);
    const timer = setTimeout(() => {
      void fetch(
        `/api/account-management?${new URLSearchParams({ role, candidates: "true", q: profileSearch })}`,
        { cache: "no-store", signal: controller.signal },
      )
        .then(read)
        .then((body) => setCandidates(body.data))
        .catch((e) => {
          if (!controller.signal.aborted) setFormError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setCandidateLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form, role, profileSearch]);
  const open = (next: Form) => {
    setKey("");
    setUsername(next.row?.username || "");
    setName(next.row?.name || "");
    setPassword("");
    setFormError("");
    setProfileSearch("");
    setCandidates([]);
    setForm(next);
  };
  const close = () => {
    if (!busy.current) {
      setForm(null);
      setPassword("");
      setFormError("");
    }
  };
  const mutate = async (method: string, body: object) =>
    read(
      await fetch("/api/account-management", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || busy.current) return;
    busy.current = true;
    setWorking(true);
    setFormError("");
    try {
      await mutate(form.mode === "create" ? "POST" : "PATCH", {
        role,
        key: form.mode === "create" ? key : form.row!.key,
        revision: form.row?.revision,
        action: form.mode === "reset-password" ? "reset-password" : "edit",
        username,
        displayName: name,
        password,
      });
      setMessage(
        form.mode === "create"
          ? "Đã cấp tài khoản."
          : form.mode === "reset-password"
            ? "Đã đặt lại mật khẩu và thu hồi phiên đăng nhập cũ."
            : "Đã cập nhật tài khoản.",
      );
      setPassword("");
      setForm(null);
      setRefresh((v) => v + 1);
    } catch (e) {
      setFormError(
        e instanceof Error ? e.message : "Không lưu được tài khoản.",
      );
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };
  const toggle = async (row: Account) => {
    if (
      busy.current ||
      !window.confirm(
        `${row.active ? "Khóa" : "Mở khóa"} tài khoản ${row.username}?`,
      )
    )
      return;
    busy.current = true;
    setWorking(true);
    setError("");
    setMessage("");
    try {
      await mutate("PATCH", {
        role,
        key: row.key,
        revision: row.revision,
        action: "status",
        active: !row.active,
      });
      setMessage(
        row.active
          ? "Đã khóa tài khoản và thu hồi phiên đăng nhập."
          : "Đã mở khóa tài khoản.",
      );
      setRefresh((v) => v + 1);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không cập nhật được tài khoản.",
      );
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };
  return (
    <section data-management-page className={styles.root}>
      <ManagementHeader
        title={
          manager === "admin" ? "Tài khoản Phòng đào tạo" : "Quản lý tài khoản"
        }
        description={
          manager === "admin"
            ? "Cấp và quản lý tài khoản cho cán bộ Phòng đào tạo."
            : "Quản lý tài khoản đăng nhập của giảng viên và học viên."
        }
      >
        <button
          data-variant="primary"
          className={styles.primary}
          onClick={() => open({ mode: "create" })}
          disabled={loading || working}
        >
          Cấp tài khoản
        </button>
      </ManagementHeader>
      <div data-ui="filters" className={styles.filters}>
        {manager === "training_office" && (
          <label>
            Nhóm tài khoản
            <select
              value={role}
              disabled={working}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setPage(1);
                setMessage("");
              }}
            >
              <option value="teacher">Giảng viên</option>
              <option value="student">Học viên</option>
            </select>
          </label>
        )}
        <label>
          Tìm kiếm
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Tên đăng nhập, mã hoặc họ tên"
          />
        </label>
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>
        </label>
        <span>{total} tài khoản</span>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}{" "}
          <button onClick={() => setRefresh((v) => v + 1)}>Tải lại</button>
        </p>
      )}
      {message && (
        <p role="status" className={styles.success}>
          {message}
        </p>
      )}
      <div
        className={styles.scroll}
        tabIndex={0}
        role="region"
        aria-label="Danh sách tài khoản"
      >
        <table className="excel-grid" data-grid="excel">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên đăng nhập</th>
              <th>Họ và tên</th>
              {role !== "training_office" && <th>Lớp / đơn vị</th>}
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!loading &&
              rows.map((row, i) => (
                <tr key={row.key}>
                  <td>{(page - 1) * 20 + i + 1}</td>
                  <td>
                    {row.username}
                    {role === "student" && row.email && (
                      <small>{row.email}</small>
                    )}
                  </td>
                  <td>
                    {row.name}
                    {!row.profileExists && (
                      <small className={styles.error}>
                        Thiếu hồ sơ liên kết
                      </small>
                    )}
                  </td>
                  {role !== "training_office" && (
                    <td>{row.classCode || "—"}</td>
                  )}
                  <td>
                    <span
                      className={row.active ? styles.active : styles.locked}
                    >
                      {row.active ? "Hoạt động" : "Đã khóa"}
                    </span>
                  </td>
                  <td>
                    <div className={styles.actions}>
                      {role !== "student" && (
                        <button
                          data-variant="warning"
                          className={styles.edit}
                          disabled={working}
                          onClick={() => open({ mode: "edit", row })}
                        >
                          Sửa
                        </button>
                      )}
                      <button
                        data-variant="info"
                        className={styles.reset}
                        disabled={working}
                        onClick={() => open({ mode: "reset-password", row })}
                      >
                        Đặt lại mật khẩu
                      </button>
                      <button
                        className={row.active ? styles.lock : styles.unlock}
                        disabled={working}
                        onClick={() => void toggle(row)}
                      >
                        {row.active ? "Khóa" : "Mở khóa"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            {(loading || !rows.length) && (
              <tr>
                <td colSpan={role === "training_office" ? 5 : 6}>
                  {loading
                    ? "Đang tải tài khoản..."
                    : error
                      ? "Không tải được danh sách."
                      : "Chưa có tài khoản phù hợp."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div data-ui="pagination" className={styles.pagination}>
        <button
          disabled={page <= 1 || loading || working}
          onClick={() => setPage((p) => p - 1)}
        >
          Trang trước
        </button>
        <span>
          Trang {page}/{pages} · 20 tài khoản/trang
        </span>
        <button
          disabled={page >= pages || loading || working}
          onClick={() => setPage((p) => p + 1)}
        >
          Trang sau
        </button>
      </div>
      {form && (
        <dialog
          ref={dialog}
          className={styles.dialog}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <form onSubmit={submit}>
            <div className={styles.heading}>
              <h2>
                {form.mode === "create"
                  ? `Cấp tài khoản ${label(role)}`
                  : form.mode === "edit"
                    ? "Sửa tài khoản"
                    : "Đặt lại mật khẩu"}
              </h2>
              <button type="button" onClick={close} disabled={working}>
                Đóng
              </button>
            </div>
            {form.mode === "create" && role !== "training_office" && (
              <>
                <label>
                  Tìm hồ sơ chưa có tài khoản
                  <input
                    value={profileSearch}
                    onChange={(e) => {
                      setProfileSearch(e.target.value);
                      setKey("");
                      setUsername("");
                    }}
                    placeholder="Tìm mã, họ tên hoặc lớp"
                  />
                </label>
                <label>
                  Chọn {label(role)}
                  <select
                    required
                    value={key}
                    disabled={candidateLoading || working}
                    onChange={(e) => {
                      const c = candidates.find(
                        (p) => p.key === e.target.value,
                      );
                      setKey(e.target.value);
                      setUsername(c?.username || "");
                    }}
                  >
                    <option value="">
                      {candidateLoading ? "Đang tìm hồ sơ..." : "Chọn hồ sơ"}
                    </option>
                    {candidates.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.key} — {p.name}{" "}
                        {p.classCode ? `(${p.classCode})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <p className={styles.note}>
                  Chỉ hiển thị tối đa 50 hồ sơ phù hợp chưa được cấp tài khoản.
                </p>
              </>
            )}
            {form.mode !== "reset-password" ? (
              <>
                <label>
                  Tên đăng nhập
                  <input
                    required
                    value={username}
                    readOnly={role === "student"}
                    disabled={working}
                    onChange={(e) => setUsername(e.target.value)}
                    maxLength={200}
                    autoComplete="off"
                  />
                </label>
                {role === "training_office" && (
                  <label>
                    Họ và tên cán bộ
                    <input
                      required
                      maxLength={150}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={working}
                    />
                  </label>
                )}
              </>
            ) : (
              <p>
                Tài khoản: <strong>{form.row?.username}</strong> ·{" "}
                {form.row?.name}
              </p>
            )}
            {form.mode !== "edit" && (
              <>
                <label>
                  {form.mode === "create" ? "Mật khẩu ban đầu" : "Mật khẩu mới"}
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required={role === "training_office"}
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    disabled={working}
                  />
                </label>
                {role !== "training_office" && (
                  <p className={styles.note}>
                    Để trống sẽ dùng{" "}
                    {role === "student" ? "mã học viên" : "mã giảng viên"} làm
                    mật khẩu. Mật khẩu tự nhập cần ít nhất 8 ký tự.
                  </p>
                )}
              </>
            )}
            {formError && (
              <p role="alert" className={styles.error}>
                {formError}
              </p>
            )}
            <div className={styles.actions}>
              <button
                type="submit"
                data-variant="primary"
                className={styles.primary}
                disabled={
                  working ||
                  (form.mode === "create" && role !== "training_office" && !key)
                }
              >
                {working
                  ? "Đang lưu..."
                  : form.mode === "create"
                    ? "Cấp tài khoản"
                    : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </section>
  );
}
