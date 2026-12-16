"use client";
import { useListPageScroll } from "../../lib/use-list-page-scroll";
import ManagementHeader from "../shared/ManagementHeader";
import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./AccountManagement.module.css";
type Group = { role: string; total: number; active: number; locked: number };
type Entry = {
  entity: string;
  action: string;
  actor: string;
  recordId: string;
  at: string;
  revision: number | null;
};
export default function SystemManagement({
  history = false,
}: {
  history?: boolean;
}) {
  const [groups, setGroups] = useState<Group[]>([]),
    [rows, setRows] = useState<Entry[]>([]),
    [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [pages, setPages] = useState(1),
    [refresh, setRefresh] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const listScrollRef = useListPageScroll(page, !loading);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      void fetch(
        `/api/system-management/${history ? "history?" + new URLSearchParams({ q, page: String(page) }) : "overview"}`,
        { cache: "no-store", signal: controller.signal },
      )
        .then(async (r) => {
          const body = await r.json();
          if (!r.ok)
            throw new Error(body.message || "Không tải được dữ liệu hệ thống.");
          return body;
        })
        .then((body) => {
          if (controller.signal.aborted) return;
          if (history) {
            setRows(body.data);
            setTotal(body.total);
            setPages(body.totalPages);
            if (page !== body.page) setPage(body.page);
          } else setGroups(body.groups);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [history, q, page, refresh]);
  return (
    <section data-management-page className={styles.root}>
      <ManagementHeader
        title={history ? "Nhật ký hệ thống" : "Tổng quan hệ thống"}

      >
        <button onClick={() => setRefresh((v) => v + 1)}>Tải lại</button>
      </ManagementHeader>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {history ? (
        <>
          <div data-ui="filters" className={styles.filters}>
            <label>
              Tìm kiếm
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Tác nhân, chức năng hoặc mã bản ghi"
              />
            </label>
            <span>{total} thao tác</span>
          </div>
          <div
            ref={listScrollRef} data-list-scroll className={styles.scroll}
            role="region"
            tabIndex={0}
            aria-label="Nhật ký hệ thống"
          >
            <table className="excel-grid" data-grid="excel">
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Nhóm chức năng</th>
                  <th>Thao tác</th>
                  <th>Người thực hiện</th>
                  <th>Mã bản ghi</th>
                  <th>Phiên bản</th>
                </tr>
              </thead>
              <tbody>
                {!loading &&
                  rows.map((r, i) => (
                    <tr key={r.at + ":" + i}>
                      <td>
                        {r.at ? new Date(r.at).toLocaleString("vi-VN") : "—"}
                      </td>
                      <td>{r.entity}</td>
                      <td>{r.action}</td>
                      <td>{r.actor || "—"}</td>
                      <td>{r.recordId || "—"}</td>
                      <td>{r.revision ?? "—"}</td>
                    </tr>
                  ))}
                {(loading || !rows.length) && (
                  <tr>
                    <td colSpan={6}>
                      {loading
                        ? "Đang tải nhật ký..."
                        : "Chưa có nhật ký phù hợp."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div data-ui="pagination" className={styles.pagination}>
            <button
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Trang trước
            </button>
            <span>
              Trang {page}/{pages}
            </span>
            <button
              disabled={loading || page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Trang sau
            </button>
          </div>
        </>
      ) : (
        <>
          <dl
            className={styles.overviewMetrics}
            aria-label="Tổng quan tài khoản"
          >
            {[
              ["Tổng tài khoản", groups.reduce((n, g) => n + g.total, 0)],
              ["Đang hoạt động", groups.reduce((n, g) => n + g.active, 0)],
              ["Đã khóa", groups.reduce((n, g) => n + g.locked, 0)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {loading
                    ? "…"
                    : error
                      ? "—"
                      : Number(value).toLocaleString("vi-VN")}
                </dd>
              </div>
            ))}
          </dl>
          <section className={styles.overviewDetails}>
            <h3 className="expanded-section-title">Chi tiết theo nhóm tài khoản</h3>
            <div
              className={styles.scroll}
              role="region"
              tabIndex={0}
              aria-label="Tình trạng tài khoản"
              data-ui="compact-table"
            >
              <table className="excel-grid" data-grid="excel">
                <thead>
                  <tr>
                    <th>Nhóm tài khoản</th>
                    <th>Tổng tài khoản</th>
                    <th>Đang hoạt động</th>
                    <th>Đã khóa</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.role}>
                      <td>
                        {g.role === "exam_office"
                          ? "Khảo thí và ĐBCL"
                          : g.role === "training_office"
                          ? "Phòng đào tạo"
                          : g.role === "admin"
                            ? "Admin"
                            : g.role === "teacher"
                              ? "Giảng viên"
                              : "Học viên"}
                      </td>
                      <td>{g.total}</td>
                      <td>{g.active}</td>
                      <td>{g.locked}</td>
                    </tr>
                  ))}
                  {loading && (
                    <tr>
                      <td colSpan={4}>Đang tải...</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
          <p data-ui="quick-links">
            <Link href="/admin/tai-khoan">Quản lý người dùng và tài khoản</Link>
            <Link href="/admin/nhat-ky">Xem nhật ký hệ thống</Link>
          </p>
        </>
      )}
    </section>
  );
}
