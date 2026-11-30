"use client";
import ManagementHeader from "../../components/shared/ManagementHeader";
import { useEffect, useState } from "react";
import styles from "../../components/students/StudentManagementTable.module.css";
export default function CoursesPage() {
  const [rows, setRows] = useState<any[]>([]),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    const c = new AbortController();
    void fetch("/api/courses", { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.message || "Không tải được danh mục.");
        setRows(d.courses);
        setMessage(d.message);
      })
      .catch((e) => {
        if (!c.signal.aborted) setMessage(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, []);
  const filtered = rows.filter((c) =>
    `${c.code} ${c.name} ${c.majorName}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <section data-management-page className={styles.management}>
      <ManagementHeader
        title="Môn học tham chiếu"
        description="Tra cứu môn học theo ngành và định hướng đào tạo."
      />
      <p role="status">{message}</p>
      <div data-ui="filters" className={styles.toolbar}>
        <input
          aria-label="Tìm môn học"
          placeholder="Tìm mã, tên môn hoặc ngành"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span>{filtered.length} môn tham chiếu</span>
      </div>
      <div
        className={styles.sheet}
        tabIndex={0}
        role="region"
        aria-label="Danh mục môn học"
      >
        <table className={`excel-grid ${styles.table}`} data-grid="excel">
          <thead>
            <tr>
              <th>Mã môn</th>
              <th>Tên môn</th>
              <th>Ngành</th>
              <th>Định hướng</th>
              <th>Tín chỉ tham chiếu</th>
              <th>Học kỳ tham chiếu</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c, i) => (
              <tr key={c.code + ":" + i}>
                <td>{c.code}</td>
                <td>{c.name}</td>
                <td>{c.majorName}</td>
                <td>{c.track === "nghien_cuu" ? "Nghiên cứu" : "Ứng dụng"}</td>
                <td>{c.credits ?? "—"}</td>
                <td>{c.semesters?.join(", ") || "—"}</td>
                <td>
                  {c.needsReview
                    ? "Cần đối chiếu nội dung học phần"
                    : "Danh mục tham chiếu"}
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={7}>
                  {loading ? "Đang tải..." : "Không có môn phù hợp."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
