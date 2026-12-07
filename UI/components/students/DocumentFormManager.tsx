"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DocumentForm } from "../../../shared/document-forms.cjs";
import styles from "./DocumentForms.module.css";
import NewDocumentFields from "./NewDocumentFields";

const groups = [
  ["personal", "Hồ sơ cá nhân"],
  ["certificates", "Văn bằng, chứng chỉ"],
  ["thesis", "Luận văn và bảo vệ"],
  ["graduation", "Hồ sơ tốt nghiệp"],
];

function DeactivateFormDialog({
  form,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  form: DocumentForm;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.confirmDialog}
      role="alertdialog"
      aria-labelledby="deactivate-form-title"
      aria-describedby="deactivate-form-description"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id="deactivate-form-title">
        {form.active === false
          ? "Mở lại biểu mẫu?"
          : "Tạm ngừng sử dụng biểu mẫu?"}
      </h2>
      <p id="deactivate-form-description">
        {form.active === false
          ? `Mở lại “${form.name}”? Học viên có thể tiếp tục nộp hồ sơ mới bằng biểu mẫu này.`
          : `Tạm ngừng “${form.name}”? Học viên sẽ chưa thể nộp hồ sơ mới. Bạn có thể mở lại bất cứ lúc nào; hồ sơ đã nộp vẫn được giữ nguyên.`}
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.confirmActions}>
        <button type="button" disabled={busy} autoFocus onClick={onCancel}>
          Hủy
        </button>
        <button
          type="button"
          disabled={busy}
          data-variant={form.active === false ? "primary" : "warning"}
          onClick={onConfirm}
        >
          {busy
            ? "Đang xử lý..."
            : form.active === false
              ? "Xác nhận mở lại"
              : "Xác nhận tạm ngừng"}
        </button>
      </div>
    </dialog>
  );
}

export default function DocumentFormManager({
  forms,
  onRefresh,
}: {
  forms: DocumentForm[];
  onRefresh: () => Promise<void>;
}) {
  const [editor, setEditor] = useState<DocumentForm | "new" | null>(null);
  const [removing, setRemoving] = useState<DocumentForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const editing = editor && editor !== "new" ? editor : null;
  const editorRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editor)
      editorRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [editor]);

  async function mutate(
    url: string,
    method: string,
    body: Record<string, unknown>,
  ) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Không lưu được biểu mẫu.");
      await onRefresh();
      setEditor(null);
      setRemoving(null);
      setMessage(
        url.endsWith("/status")
          ? body.active
            ? "Đã mở lại biểu mẫu."
            : "Đã tạm ngừng biểu mẫu. Bạn có thể mở lại khi cần."
          : "Đã lưu biểu mẫu.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không thực hiện được.",
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void mutate(
      "/api/student-documents/forms" + (editing ? "/" + editing.id : ""),
      editing ? "PATCH" : "POST",
      {
        name: data.get("name"),
        instructions: data.get("instructions"),
        group: data.get("group"),
        ...(editing
          ? {
              baseVersion: editing.version,
              additionalFields: JSON.parse(
                String(data.get("additionalFields") || "[]"),
              ),
            }
          : { fields: JSON.parse(String(data.get("fields") || "[]")) }),
      },
    );
  }

  return (
    <section className={styles.manager} aria-label="Quản lý biểu mẫu">
      <div className={styles.managerToolbar}>
        <input
          type="search"
          aria-label="Tìm biểu mẫu"
          placeholder="Tìm biểu mẫu..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="button"
          data-variant="primary"
          disabled={busy}
          onClick={() => {
            setEditor("new");
            setRemoving(null);
            setError("");
          }}
        >
          Thêm biểu mẫu
        </button>
      </div>
      {error && !removing && (
        <p role="alert" className={styles.error}>
          {error}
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
        aria-label="Danh sách biểu mẫu"
      >
        <table data-grid="excel" className="excel-grid">
          <thead>
            <tr>
              <th>Tên biểu mẫu</th>
              <th>Phiên bản</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {forms
              .filter((form) =>
                form.name
                  .toLocaleLowerCase("vi")
                  .includes(query.trim().toLocaleLowerCase("vi")),
              )
              .map((form) => (
                <tr key={form.id}>
                  <td>{form.name}</td>
                  <td>{form.version}</td>
                  <td>
                    {form.active === false ? "Tạm ngừng" : "Đang sử dụng"}
                  </td>
                  <td>
                    <div className={styles.managerActions}>
                      <button
                        type="button"
                        disabled={busy}
                        data-variant="warning"
                        onClick={() => {
                          setEditor(form);
                          setRemoving(null);
                          setError("");
                        }}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        data-variant={
                          form.active === false ? "primary" : "warning"
                        }
                        onClick={() => {
                          setRemoving(form);
                          setEditor(null);
                          setError("");
                        }}
                      >
                        {form.active === false ? "Mở lại" : "Tạm ngừng"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {removing && (
        <DeactivateFormDialog
          form={removing}
          busy={busy}
          error={error}
          onCancel={() => {
            setRemoving(null);
            setError("");
          }}
          onConfirm={() => {
            if (!busy)
              void mutate(
                "/api/student-documents/forms/" + removing.id + "/status",
                "PATCH",
                {
                  baseVersion: removing.version,
                  active: removing.active === false,
                },
              );
          }}
        />
      )}
      {editor && (
        <form
          ref={editorRef}
          key={editing ? editing.id + ":" + editing.version : "new"}
          className={styles.managerEditor}
          onSubmit={submit}
        >
          <h2>{editing ? "Sửa biểu mẫu" : "Thêm biểu mẫu"}</h2>
          <label>
            Tên biểu mẫu
            <input
              name="name"
              required
              maxLength={255}
              defaultValue={editing?.name || ""}
            />
          </label>
          <label>
            Nhóm hồ sơ
            <select name="group" defaultValue={editing?.group || "personal"}>
              {groups.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Hướng dẫn kê khai
            <textarea
              name="instructions"
              maxLength={4000}
              rows={3}
              defaultValue={editing?.instructions || ""}
            />
          </label>
          <NewDocumentFields busy={busy} existingFields={editing?.fields} />
          <div className={styles.managerActions}>
            <button type="submit" data-variant="primary" disabled={busy}>
              {busy ? "Đang lưu..." : "Lưu biểu mẫu"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditor(null)}
            >
              Hủy
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
