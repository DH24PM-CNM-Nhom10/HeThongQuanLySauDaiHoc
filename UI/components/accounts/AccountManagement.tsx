"use client";
import { useListPageScroll } from "../../lib/use-list-page-scroll";
import ManagementHeader from "../shared/ManagementHeader";
import { useEffect, useState, useRef } from "react";
import styles from "./AccountManagement.module.css";
type Role = "admin" | "training_office" | "exam_office" | "teacher" | "student";
// Tài khoản cán bộ không gắn với hồ sơ học viên/giảng viên.
const isStaff = (role: Role) =>
  role === "admin" || role === "training_office" || role === "exam_office";
type Account = {
  key: string;
  role: Role;
  username: string;
  name: string;
  classCode: string;
  email: string;
  active: boolean;
  statusBlocked?: boolean;
  protected?: boolean;
  profileExists: boolean;
  revision: number;
};
type Candidate = {
  key: string;
  name: string;
  classCode: string;
  email: string;
  username: string;
};
type Form = { mode: "create" | "edit" | "reset-password"; row?: Account };
const label = (role: Role) =>
  role === "admin"
    ? "Admin"
    : role === "student"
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
  accountRole,
}: {
  manager: "admin" | "training_office";
  accountRole?: "student" | "teacher";
}) {
  const [role, setRole] = useState<Role>(
    manager === "admin" ? "training_office" : accountRole || "student",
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
  const listScrollRef = useListPageScroll(page, !loading);
  const [form, setForm] = useState<Form | null>(null),
    [profileSearch, setProfileSearch] = useState(""),
    [candidates, setCandidates] = useState<Candidate[]>([]),
    [candidateLoading, setCandidateLoading] = useState(false),
    [key, setKey] = useState(""),
    [username, setUsername] = useState(""),
    [name, setName] = useState(""),
    [formError, setFormError] = useState("");
  const [importing, setImporting] = useState(false),
    [importResults, setImportResults] = useState<
      Array<{ row: number; email: string; role: string; message: string }>
    >([]);
  const dialog = useRef<HTMLDialogElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    busy = useRef(false);
  useEffect(() => {
    setRole(manager === "admin" ? "training_office" : accountRole || "student");
    setPage(1);
    setQ("");
    setStatus("all");
    setMessage("");
    setImportResults([]);
    setForm(null);
  }, [manager, accountRole]);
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
    if (
      form?.mode !== "create" ||
      isStaff(role)
    )
      return;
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
    setFormError("");
    setProfileSearch("");
    setCandidates([]);
    setForm(next);
  };
  const close = () => {
    if (!busy.current) {
      setForm(null);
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
        email: username,
        username,
        name,
        displayName: name,
      });
      setMessage(
        form.mode === "create"
          ? "Đã cấp tài khoản."
          : form.mode === "reset-password"
            ? "Đã đặt lại mật khẩu và thu hồi phiên đăng nhập cũ."
            : "Đã cập nhật tài khoản.",
      );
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
  const downloadTemplate = async () => {
    try {
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([
        ["role", "email", "name"],
        ["training_office", "canbo@example.edu.vn", "Nguyễn Văn An"],
        ["teacher", "giangvien@example.edu.vn", "Nguyễn Văn Bình"],
        ["student", "hocvien@example.edu.vn", "Trần Thị Chi"],
        ["admin", "quantri@example.edu.vn", "Lê Văn Dũng"],
      ]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Tai khoan");
      XLSX.writeFile(workbook, "mau_tai_khoan.xlsx");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Không tạo được tệp mẫu Excel.",
      );
    }
  };
  const importFile = async (file: File) => {
    setImporting(true);
    setError("");
    setMessage("");
    setImportResults([]);
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("Tệp Excel không có trang tính.");
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
        raw: false,
      });
      if (!rawRows.length) throw new Error("Tệp Excel chưa có dòng tài khoản.");
      if (rawRows.length > 500)
        throw new Error("Mỗi lần chỉ nhập tối đa 500 tài khoản.");
      const normalizeHeader = (value: string) =>
        value
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[đĐ]/g, "d")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
      const normalizeRole = (value: unknown): Role | "" => {
        const role = normalizeHeader(String(value));
        if (["admin", "quantrivien", "quantrihethong"].includes(role))
          return "admin";
        if (["trainingoffice", "phongdaotao"].includes(role))
          return "training_office";
        if (["examoffice", "khaothi", "phongkhaothi"].includes(role))
          return "exam_office";
        if (["teacher", "giangvien"].includes(role)) return "teacher";
        if (["student", "hocvien"].includes(role)) return "student";
        return "";
      };
      const rows = rawRows.map((row) => {
        const fields = Object.fromEntries(
          Object.entries(row).map(([header, value]) => [
            normalizeHeader(header),
            value,
          ]),
        );
        return {
          role: normalizeRole(
            fields.role || fields.vaitro || fields.nhomtaikhoan,
          ),
          email: String(fields.email || fields.taikhoan || "").trim(),
          name: String(
            fields.name ||
            fields.fullname ||
            fields.hovaten ||
            fields.hoten ||
            "",
          ).trim(),
        };
      });
      const result = await read(
        await fetch("/api/account-management/bulk", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ rows }),
        }),
      );
      setImportResults(result.results);
      setMessage(`Đã tạo ${result.created}/${result.total} tài khoản.`);
      setRefresh((v) => v + 1);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Không thể nhập danh sách tài khoản.",
      );
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };
  return (
    <section data-management-page className={styles.root}>
      <ManagementHeader
        title={
          manager === "admin"
            ? "Quản lý người dùng và tài khoản"
            : accountRole
              ? `Tài khoản ${label(accountRole)}`
              : "Quản lý tài khoản"
        }

      >
        {manager === "admin" && (
          <>
            <button
              type="button"
              data-variant="info"
              onClick={() => fileInput.current?.click()}
              disabled={working || importing}
            >
              {importing ? "Đang nhập..." : "Nhập Excel"}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.xls,.csv"
              hidden
              aria-label="Chọn tệp Excel tài khoản"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => void downloadTemplate()}
              disabled={working || importing}
            >
              Tải mẫu Excel
            </button>
          </>
        )}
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
        {manager === "admin" && (
          <label>
            Nhóm quyền
            <select
              value={role}
              disabled={working || importing}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setPage(1);
                setMessage("");
              }}
            >
              <option value="training_office">Phòng đào tạo</option>
              <option value="exam_office">Khảo thí và ĐBCL</option>
              <option value="teacher">Giảng viên</option>
              <option value="student">Học viên</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        )}
        {manager === "training_office" && !accountRole && (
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
      {importResults.some((result) => result.message !== "Đã tạo tài khoản.") && (
        <div className={styles.error} role="status">
          <strong>Các dòng chưa nhập được:</strong>
          <ul>
            {importResults
              .filter((result) => result.message !== "Đã tạo tài khoản.")
              .map((result) => (
                <li key={`${result.row}:${result.email}`}>
                  Dòng {result.row} · {result.email || "chưa có email"}:{" "}
                  {result.message}
                </li>
              ))}
          </ul>
        </div>
      )}
      <div
        ref={listScrollRef} data-list-scroll className={styles.scroll}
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
              {(role === "student" || role === "teacher") && (
                <th>Lớp / đơn vị</th>
              )}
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
                  </td>
                  <td>
                    {row.name}
                    {!row.profileExists && (
                      <small className={styles.error}>
                        Thiếu hồ sơ liên kết
                      </small>
                    )}
                  </td>
                  {(role === "student" || role === "teacher") && (
                    <td>{row.classCode || "—"}</td>
                  )}
                  <td>
                    <span
                      className={row.active ? styles.active : styles.locked}
                    >
                      {row.active ? "Hoạt động" : "Đã khóa"}
                      {row.statusBlocked && <small>Khóa theo trạng thái học tập</small>}
                    </span>
                  </td>
                  <td>
                    <div className={styles.actions}>
                      {row.protected ? (
                        <span className={styles.note}>
                          Tài khoản gốc · quản lý trên máy chủ
                        </span>
                      ) : (
                        <>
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
                            disabled={working || row.statusBlocked}
                            title={row.statusBlocked ? "Học viên đã tốt nghiệp, thôi học hoặc xóa tên" : undefined}
                            onClick={() => void toggle(row)}
                          >
                            {row.active ? "Khóa" : "Mở khóa"}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            {(loading || !rows.length) && (
              <tr>
                <td
                  colSpan={
                    isStaff(role) ? 5 : 6
                  }
                >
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
            {form.mode === "create" &&
              !isStaff(role) && (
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
                  Email tài khoản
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
                {(isStaff(role)) && (
                  <label>
                    Họ và tên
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
              <p className={styles.note}>
                Mật khẩu khởi tạo/đặt lại là họ tên viết liền, bỏ dấu. Người
                dùng phải đổi mật khẩu ở lần đăng nhập đầu tiên.
              </p>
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
                  (form.mode === "create" &&
                    !isStaff(role) &&
                    !key)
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
