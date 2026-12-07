"use client";

import { useRef, useState } from "react";
import type { FormField } from "../../../shared/document-forms.cjs";
import styles from "./DocumentForms.module.css";

const types = {
  text: "Văn bản",
  textarea: "Nội dung dài",
  date: "Ngày",
  month: "Tháng / năm",
  number: "Số",
  select: "Danh sách chọn",
} as const;
type DraftField = {
  id: number;
  label: string;
  type: keyof typeof types;
  required: boolean;
  options: string;
};

export default function NewDocumentFields({
  busy,
  existingFields,
}: {
  busy: boolean;
  existingFields?: FormField[];
}) {
  const nextId = useRef(2);
  const [fields, setFields] = useState<DraftField[]>([
    ...(existingFields
      ? []
      : [
          {
            id: 1,
            label: "",
            type: "text" as const,
            required: false,
            options: "",
          },
        ]),
  ]);
  const [preview, setPreview] = useState(false);
  const values = fields.map((field) => ({
    label: field.label,
    type: field.type,
    required: field.required,
    ...(field.type === "select"
      ? {
          options: field.options
            .split("\n")
            .map((value) => value.trim())
            .filter(Boolean),
        }
      : {}),
  }));
  function update(id: number, change: Partial<DraftField>) {
    setFields((previous) =>
      previous.map((field) =>
        field.id === id ? { ...field, ...change } : field,
      ),
    );
  }
  function move(index: number, direction: number) {
    setFields((previous) => {
      const result = [...previous];
      [result[index], result[index + direction]] = [
        result[index + direction],
        result[index],
      ];
      return result;
    });
  }
  return (
    <section
      className={styles.fieldBuilder}
      aria-label="Thiết lập trường biểu mẫu"
    >
      <input
        type="hidden"
        name={existingFields ? "additionalFields" : "fields"}
        value={JSON.stringify(values)}
      />
      <div className={styles.managerToolbar}>
        <h3>
          {existingFields
            ? "Bổ sung trường thông tin"
            : "Thông tin học viên cần điền"}
        </h3>
        <button type="button" disabled={!fields.length} onClick={() => setPreview((value) => !value)}>
          {preview ? "Ẩn xem trước" : "Xem trước"}
        </button>
      </div>
      {existingFields ? (
        <>
          <p>
            Các trường hiện có được giữ nguyên. Trường bổ sung chỉ áp dụng cho
            lượt nộp theo phiên bản mới.
          </p>
          <ul>
            {existingFields
              .filter((field) => !field.hidden)
              .map((field) => (
                <li key={field.key}>
                  {field.label}
                  {field.required ? " (bắt buộc)" : ""}
                </li>
              ))}
          </ul>
        </>
      ) : (
        <p>
          Thiết lập các trường riêng cho biểu mẫu này. Học viên điền thông tin
          và đính kèm tài liệu khi nộp hồ sơ.
        </p>
      )}
      {fields.map((field, index) => (
        <fieldset
          key={field.id}
          className={styles.fieldDefinition}
          disabled={busy}
        >
          <legend>Trường {index + 1}</legend>
          <div className={styles.fieldDefinitionRow}>
            <label>
              Tên trường
              <input
                aria-label={`Tên trường ${index + 1}`}
                value={field.label}
                maxLength={150}
                required
                onChange={(event) =>
                  update(field.id, { label: event.target.value })
                }
                placeholder="Ví dụ: Đơn vị công tác"
              />
            </label>
            <label>
              Kiểu nhập
              <select
                aria-label={`Kiểu nhập trường ${index + 1}`}
                value={field.type}
                onChange={(event) =>
                  update(field.id, {
                    type: event.target.value as DraftField["type"],
                  })
                }
              >
                {Object.entries(types).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.fieldRequired}>
              <input
                type="checkbox"
                checked={field.required}
                onChange={(event) =>
                  update(field.id, { required: event.target.checked })
                }
              />
              Bắt buộc
            </label>
            <div className={styles.managerActions}>
              <button
                type="button"
                aria-label={`Đưa trường ${index + 1} lên`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Đưa trường ${index + 1} xuống`}
                disabled={index === fields.length - 1}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                disabled={!existingFields && fields.length === 1}
                onClick={() =>
                  setFields((previous) =>
                    previous.filter((item) => item.id !== field.id),
                  )
                }
              >
                Bỏ trường
              </button>
            </div>
          </div>
          {field.type === "select" && (
            <label>
              Các lựa chọn (mỗi dòng một giá trị)
              <textarea
                aria-label={`Lựa chọn trường ${index + 1}`}
                value={field.options}
                required
                maxLength={7549}
                rows={3}
                onChange={(event) =>
                  update(field.id, { options: event.target.value })
                }
              />
            </label>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        disabled={
          busy ||
          fields.length >= (existingFields ? 60 - existingFields.length : 59)
        }
        onClick={() => {
          const id = nextId.current++;
          setFields((previous) => [
            ...previous,
            { id, label: "", type: "text", required: false, options: "" },
          ]);
        }}
      >
        Thêm trường thông tin
      </button>
      {preview && (
        <fieldset disabled className={styles.fieldPreview}>
          <legend>{existingFields ? "Trường bổ sung học viên sẽ điền" : "Học viên sẽ điền"}</legend>
          {values.map((field, index) => (
            <label key={fields[index].id}>
              {field.label || `Trường ${index + 1}`}
              {field.required ? " *" : ""}
              {field.type === "select" ? (
                <select>
                  <option>Chọn giá trị</option>
                  {field.options?.map((value, i) => (
                    <option key={i}>{value}</option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea rows={3} />
              ) : (
                <input type={field.type} />
              )}
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}
