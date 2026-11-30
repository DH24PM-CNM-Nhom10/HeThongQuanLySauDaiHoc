"use client";
import ManagementHeader from "../shared/ManagementHeader";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DB, type StoredRecord } from "../../lib/db";
import styles from "../students/StudentManagementTable.module.css";
const columns = [
  ["classCode", "Lớp"],
  ["courseCode", "Mã học phần"],
  ["courseName", "Tên học phần"],
  ["teacherId", "Mã giảng viên"],
  ["teacherName", "Giảng viên"],
  ["schoolYear", "Năm học"],
  ["semester", "Học kỳ"],
  ["date", "Ngày học"],
  ["startPeriod", "Tiết bắt đầu"],
  ["endPeriod", "Tiết kết thúc"],
  ["room", "Phòng"],
];
export default function ScheduleImport() {
  const [rows, setRows] = useState<StoredRecord[]>([]),
    [preview, setPreview] = useState<StoredRecord[] | null>(null),
    [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const [terms, setTerms] = useState<any[]>([]),
    [termYear, setTermYear] = useState(""),
    [termSemester, setTermSemester] = useState("1");
  const input = useRef<HTMLInputElement>(null);
  async function load() {
    try {
      setRows(await DB.syncFromApi("schedule"));
      const response = await fetch("/api/schedule/terms", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      setTerms((await response.json()).data);
    } catch {
      setMessage("Không tải được thời khóa biểu.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function saveTerm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/schedule/terms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(f),
          revision: terms.find(
            (t) => t.schoolYear === termYear && t.semester === termSemester,
          )?.revision,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      await load();
      setPreview(null);
      setMessage("Đã lưu khoảng ngày học kỳ.");
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(commit = false) {
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("commit", String(commit));
      const r = await fetch("/api/schedule/import", {
        method: "POST",
        body: form,
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.errors?.join("\n") || data.message);
      if (commit) {
        setPreview(null);
        setFile(null);
        if (input.current) input.current.value = "";
        await load();
        setMessage(
          `Đã thêm ${data.added} lịch; bỏ qua ${data.duplicates} dòng trùng.`,
        );
      } else {
        setPreview(data.data);
        setMessage(
          `Hợp lệ: ${data.added} lịch mới; ${data.duplicates} dòng trùng. Nhấn xác nhận để lưu.`,
        );
      }
    } catch (e) {
      setPreview(null);
      setMessage(e instanceof Error ? e.message : "Không nhập được.");
    } finally {
      setBusy(false);
    }
  }
  async function template() {
    const X = await import("xlsx");
    const sheet = X.utils.aoa_to_sheet([
      [
        "Mã phân công",
        "Năm học",
        "Học kỳ",
        "Lớp",
        "Mã học phần",
        "Mã giảng viên",
        "Ngày học",
        "Tiết bắt đầu",
        "Tiết kết thúc",
        "Phòng",
      ],
    ]);
    sheet["!cols"] = Array(10).fill({ wch: 22 });
    const book = X.utils.book_new();
    X.utils.book_append_sheet(book, sheet, "Thời khóa biểu");
    X.writeFile(book, "Mau_thoi_khoa_bieu.xlsx");
  }
  const data = (preview || rows).filter(
      (r) =>
        !search ||
        Object.values(r).join(" ").toLowerCase().includes(search.toLowerCase()),
    ),
    pages = Math.max(1, Math.ceil(data.length / 20)),
    current = Math.min(page, pages);
  return (
    <section data-management-page className={styles.management}>
      <ManagementHeader
        title="Thời khóa biểu"
        description="Nhập, kiểm tra và quản lý lịch học từ tệp Excel."
      >
        <div className={styles.actions}>
          <button onClick={() => void template()}>Tải file mẫu</button>
          <button onClick={() => void load()} disabled={busy}>
            Tải lại
          </button>
        </div>
      </ManagementHeader>
      <p>
        Nhập lịch đã lập từ Excel. Mỗi dòng là một ngày học, gắn với phân công
        đã lưu; hệ thống kiểm tra trùng lịch và giữ dữ liệu cũ.
      </p>
      <details className={styles.editSection}>
        <summary>
          Khoảng ngày học kỳ (cần cấu hình trước khi nhập Excel)
        </summary>
        <form onSubmit={saveTerm} className={styles.editFields}>
          <label>
            Năm học
            <input
              name="schoolYear"
              placeholder="2026-2027"
              pattern="20[0-9]{2}-20[0-9]{2}"
              required
              value={termYear}
              onChange={(e) => setTermYear(e.target.value)}
            />
          </label>
          <label>
            Học kỳ
            <select
              name="semester"
              value={termSemester}
              onChange={(e) => setTermSemester(e.target.value)}
            >
              <option value="1">Học kỳ 1</option>
              <option value="2">Học kỳ 2</option>
            </select>
          </label>
          <label>
            Từ ngày
            <input
              key={"start-" + termYear + termSemester}
              required
              type="date"
              name="startDate"
              defaultValue={
                terms.find(
                  (t) =>
                    t.schoolYear === termYear && t.semester === termSemester,
                )?.startDate || ""
              }
            />
          </label>
          <label>
            Đến ngày
            <input
              key={"end-" + termYear + termSemester}
              required
              type="date"
              name="endDate"
              defaultValue={
                terms.find(
                  (t) =>
                    t.schoolYear === termYear && t.semester === termSemester,
                )?.endDate || ""
              }
            />
          </label>
          <button disabled={busy}>Lưu khoảng ngày học kỳ</button>
        </form>
        <ul>
          {terms.map((t) => (
            <li key={t.schoolYear + t.semester}>
              {t.schoolYear} — HK{t.semester}: {t.startDate} đến {t.endDate}
            </li>
          ))}
        </ul>
      </details>
      <div className={styles.actions} style={{ marginBlock: 16 }}>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.xls"
          disabled={busy}
          aria-label="File thời khóa biểu"
          onChange={(e) => {
            setFile(e.target.files?.[0] || null);
            setPreview(null);
            setMessage("");
          }}
        />
        <button
          data-variant="success"
          className={styles.uploadButton}
          disabled={!file || busy}
          onClick={() => void upload()}
        >
          Kiểm tra Excel
        </button>
        {preview && (
          <button
            data-variant="primary"
            className={styles.addButton}
            disabled={busy}
            onClick={() => void upload(true)}
          >
            Xác nhận nhập {preview.length} lịch
          </button>
        )}
        <input
          aria-label="Tìm lịch"
          placeholder="Tìm lớp, học phần, giảng viên..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {message && (
        <p
          role="status"
          style={{
            whiteSpace: "pre-wrap",
            maxHeight: 180,
            overflow: "auto",
            marginBlock: 12,
          }}
        >
          {message}
        </p>
      )}
      <h2>{preview ? "Xem trước lịch sẽ nhập" : "Danh sách lịch đã lưu"}</h2>
      <div
        className={styles.sheet}
        tabIndex={0}
        role="region"
        aria-label="Lịch học"
      >
        <table className={`excel-grid ${styles.table}`} data-grid="excel">
          <thead>
            <tr>
              <th>STT</th>
              {columns.map(([k, l]) => (
                <th key={k}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.slice((current - 1) * 20, current * 20).map((r, i) => (
              <tr key={i}>
                <td>{(current - 1) * 20 + i + 1}</td>
                {columns.map(([k]) => (
                  <td key={k}>{String(r[k] ?? "—")}</td>
                ))}
              </tr>
            ))}
            {!data.length && (
              <tr>
                <td colSpan={12}>Chưa có lịch phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer data-ui="pagination" className={styles.pagination}>
        <button disabled={current <= 1} onClick={() => setPage(current - 1)}>
          Trước
        </button>
        <span>
          Trang {current}/{pages} · {data.length} lịch
        </span>
        <button
          disabled={current >= pages}
          onClick={() => setPage(current + 1)}
        >
          Sau
        </button>
      </footer>
    </section>
  );
}
