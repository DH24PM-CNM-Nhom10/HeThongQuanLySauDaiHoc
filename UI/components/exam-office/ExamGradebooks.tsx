"use client";

import { useEffect, useState } from "react";
import ManagementHeader from "../shared/ManagementHeader";
import styles from "../students/StudentManagementTable.module.css";

type Scores = { processScore: number | null; examScore: number | null };
type Book = {
  assignment: {
    id: string;
    courseCode: string;
    courseName: string;
    classCode: string;
    schoolYear: string;
    semester: string;
    teacherName: string;
  };
  majorCodes: string[];
  status: "empty" | "saved" | "locked";
  total: number;
  graded: number;
  students: (Scores & {
    maHocVien: string;
    hoTen: string;
    totalScore: number | null;
    letterGrade: string | null;
  })[];
};
type Adjustment = Scores & {
  id: string;
  assignmentId: string;
  maHocVien: string;
  hoTen: string;
  before: Scores;
  reason: string;
  status: "pending" | "approved" | "rejected";
};
type Data = {
  majors: { code: string; name: string }[];
  data: Book[];
  adjustments: Adjustment[];
};
const statusLabels = {
  empty: "Chưa nhập",
  saved: "Đang nhập",
  locked: "Đã khóa",
};
const mark = (value: number | null) => value ?? "—";

export default function ExamGradebooks() {
  const [result, setResult] = useState<Data | null>(null);
  const [major, setMajor] = useState("");
  const [openId, setOpenId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/exam-office/gradebooks", {
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.message || "Không tải được bảng điểm");
    setResult(body);
  }
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, []);

  async function decide(id: string, approve: boolean) {
    const note = approve ? "" : window.prompt("Lý do từ chối:");
    if (note === null) return;
    if (approve && !window.confirm("Duyệt và cập nhật điểm mới?")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/exam-office/grade-adjustments/${encodeURIComponent(id)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ approve, note }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Không xử lý được");
      await load();
      setMessage(approve ? "Đã duyệt đề nghị." : "Đã từ chối đề nghị.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không xử lý được");
    } finally {
      setBusy(false);
    }
  }

  const books = (result?.data || []).filter(
    (book) => !major || book.majorCodes.includes(major),
  );
  const pending = (result?.adjustments || []).filter(
    (item) => item.status === "pending",
  );
  const bookOf = (id: string) =>
    result?.data.find((book) => book.assignment.id === id);
  const opened = books.find((book) => book.assignment.id === openId);

  return (
    <section
      data-management-page
      className={styles.management}
      style={{ display: "grid", gap: 14 }}
    >
      <ManagementHeader
        title="Bảng điểm"
        description="Theo dõi bảng điểm theo chuyên ngành và duyệt đề nghị sửa điểm."
      />
      {message && <p role="status">{message}</p>}

      <h2>Đề nghị sửa điểm chờ duyệt ({pending.length})</h2>
      {pending.length === 0 ? (
        <p>Không có đề nghị nào.</p>
      ) : (
        <div className={styles.tableWrap} style={{ overflowX: "auto" }}>
          <table data-grid="excel" className="excel-grid">
            <thead>
              <tr>
                <th>Lớp học phần</th>
                <th>Học viên</th>
                <th>Điểm cũ (QT / thi)</th>
                <th>Điểm mới (QT / thi)</th>
                <th>Lý do</th>
                <th>Xử lý</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((item) => {
                const book = bookOf(item.assignmentId);
                return (
                  <tr key={item.id}>
                    <td>
                      {book
                        ? `${book.assignment.courseName} · ${book.assignment.classCode}`
                        : "—"}
                    </td>
                    <td>
                      {item.maHocVien} – {item.hoTen}
                    </td>
                    <td>
                      {mark(item.before.processScore)} /{" "}
                      {mark(item.before.examScore)}
                    </td>
                    <td>
                      {mark(item.processScore)} / {mark(item.examScore)}
                    </td>
                    <td>{item.reason}</td>
                    <td>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(item.id, true)}
                      >
                        Duyệt
                      </button>{" "}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(item.id, false)}
                      >
                        Từ chối
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2>Bảng điểm lớp học phần</h2>
      <label>
        Chuyên ngành{" "}
        <select value={major} onChange={(e) => setMajor(e.target.value)}>
          <option value="">Tất cả chuyên ngành</option>
          {(result?.majors || []).map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} – {item.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        Đã khóa {books.filter((book) => book.status === "locked").length} /{" "}
        {books.length} bảng điểm.
      </p>
      {result && books.length === 0 ? (
        <p>Chưa có lớp học phần nào được phân công.</p>
      ) : (
        <div className={styles.tableWrap} style={{ overflowX: "auto" }}>
          <table data-grid="excel" className="excel-grid">
            <thead>
              <tr>
                <th>Học phần</th>
                <th>Lớp</th>
                <th>Năm học / HK</th>
                <th>Giảng viên</th>
                <th>Đủ điểm</th>
                <th>Trạng thái</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {books.map((book) => (
                <tr key={book.assignment.id}>
                  <td>
                    {book.assignment.courseCode} –{" "}
                    {book.assignment.courseName}
                  </td>
                  <td>{book.assignment.classCode}</td>
                  <td>
                    {book.assignment.schoolYear} / HK{book.assignment.semester}
                  </td>
                  <td>{book.assignment.teacherName}</td>
                  <td>
                    {book.graded}/{book.total}
                  </td>
                  <td>{statusLabels[book.status]}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenId(
                          openId === book.assignment.id
                            ? ""
                            : book.assignment.id,
                        )
                      }
                    >
                      {openId === book.assignment.id ? "Đóng" : "Xem điểm"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {opened && (
        <>
          <h2>
            {opened.assignment.courseName} · {opened.assignment.classCode}
          </h2>
          <div className={styles.tableWrap} style={{ overflowX: "auto" }}>
            <table data-grid="excel" className="excel-grid">
              <thead>
                <tr>
                  <th>Mã học viên</th>
                  <th>Họ và tên</th>
                  <th>Quá trình</th>
                  <th>Thi kết thúc</th>
                  <th>Tổng kết</th>
                  <th>Điểm chữ</th>
                </tr>
              </thead>
              <tbody>
                {opened.students.map((student) => (
                  <tr key={student.maHocVien}>
                    <td>{student.maHocVien}</td>
                    <td>{student.hoTen}</td>
                    <td>{mark(student.processScore)}</td>
                    <td>{mark(student.examScore)}</td>
                    <td>{mark(student.totalScore)}</td>
                    <td>{student.letterGrade ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
