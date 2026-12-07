const baseFields = [
  { key: "title", label: "Tên hồ sơ / văn bằng", type: "text", required: true },
  {
    key: "serial",
    label: "Số hiệu / số chứng chỉ",
    type: "text",
    required: false,
  },
  { key: "issuer", label: "Đơn vị cấp", type: "text", required: false },
  { key: "issuedAt", label: "Ngày cấp", type: "date", required: false },
];
const definitions = [
  [
    "admission",
    "Hồ sơ nhập học",
    [
      {
        key: "application_note",
        label: "Nội dung hồ sơ nhập học",
        type: "textarea",
        required: false,
      },
    ],
  ],
  [
    "bachelor",
    "Văn bằng đại học",
    [
      {
        key: "degree_major",
        label: "Ngành tốt nghiệp đại học",
        type: "text",
        required: false,
      },
    ],
  ],
  [
    "language",
    "Chứng chỉ ngoại ngữ",
    [
      {
        key: "language_level",
        label: "Trình độ / bậc ngoại ngữ",
        type: "text",
        required: false,
      },
    ],
  ],
  [
    "informatics",
    "Chứng chỉ tin học",
    [
      {
        key: "informatics_level",
        label: "Trình độ chứng chỉ",
        type: "text",
        required: false,
      },
    ],
  ],
  [
    "evidence",
    "Minh chứng khác",
    [
      {
        key: "evidence_description",
        label: "Nội dung cần minh chứng",
        type: "textarea",
        required: false,
      },
    ],
  ],
].map(([id, name, extra]) => ({
  id,
  kind: id,
  name,
  version: 1,
  fields: [...baseFields, ...extra],
  publishedAt: null,
  publishedBy: "system",
}));
function defaultDocumentForms() {
  return JSON.parse(
    JSON.stringify([
      ...definitions,
      ...require("./data/agu-student-document-forms.json"),
    ]),
  );
}
function documentForms(store) {
  const saved = store.documentForms || [];
  const ids = new Set(saved.map((form) => form.id));
  return [
    ...saved,
    ...defaultDocumentForms().filter((form) => !ids.has(form.id)),
  ];
}
function latestForms(store) {
  const forms = new Map();
  for (const row of documentForms(store)) {
    if (!forms.has(row.id) || forms.get(row.id).version < row.version)
      forms.set(row.id, row);
  }
  return [...forms.values()];
}
function publishedForm(store, id, version) {
  return documentForms(store).find(
    (row) => row.id === id && row.version === version,
  );
}
function addFormField(store, input, actor, key) {
  const latest = latestForms(store).find((row) => row.id === input.formId);
  if (!latest) throw new Error("Không tìm thấy biểu mẫu.");
  if (input.baseVersion !== latest.version)
    throw new Error("Biểu mẫu đã thay đổi. Hãy tải lại trước khi thêm trường.");
  const label = String(input.label || "").trim(),
    type = input.type;
  if (
    !label ||
    label.length > 150 ||
    !["text", "textarea", "date", "number", "select"].includes(type) ||
    typeof input.required !== "boolean"
  )
    throw new Error("Kiểm tra tên, kiểu và yêu cầu bắt buộc của trường.");
  if (
    latest.fields.length >= 60 ||
    latest.fields.some(
      (field) =>
        field.label.toLocaleLowerCase("vi") === label.toLocaleLowerCase("vi"),
    )
  )
    throw new Error(
      "Tên trường đã tồn tại hoặc biểu mẫu đã đạt giới hạn 60 trường.",
    );
  const options =
    type === "select" && Array.isArray(input.options)
      ? input.options.map((value) => String(value).trim())
      : [];
  if (
    type === "select" &&
    (!options.length ||
      options.length > 50 ||
      options.some((value) => !value || value.length > 150) ||
      new Set(options).size !== options.length)
  )
    throw new Error(
      "Nhập từ 1 đến 50 lựa chọn khác nhau, mỗi lựa chọn tối đa 150 ký tự.",
    );
  const next = {
    ...JSON.parse(JSON.stringify(latest)),
    version: latest.version + 1,
    publishedAt: new Date().toISOString(),
    publishedBy: actor,
  };
  next.fields.push({
    key,
    label,
    type,
    required: input.required,
    ...(type === "select" ? { options } : {}),
  });
  store.documentForms = [...documentForms(store), next];
  return next;
}
function validateFormValues(form, input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Dữ liệu biểu mẫu không hợp lệ.");
  const allowed = new Set(form.fields.map((field) => field.key));
  if (Object.keys(input).some((key) => !allowed.has(key)))
    throw new Error("Có trường không thuộc phiên bản biểu mẫu đã chọn.");
  const values = {};
  for (const field of form.fields) {
    if (input[field.key] != null && typeof input[field.key] !== "string")
      throw new Error("Giá trị trường không hợp lệ.");
    const value = String(input[field.key] ?? "").trim();
    if (field.required && !value) throw new Error("Cần nhập: " + field.label);
    if (value && field.type === "table") {
      let rows;
      try {
        rows = JSON.parse(value);
      } catch {
        throw new Error("Bảng không hợp lệ: " + field.label);
      }
      if (
        !Array.isArray(rows) ||
        rows.length > 50 ||
        (field.required && !rows.length)
      )
        throw new Error("Bảng cần từ 1 đến 50 dòng: " + field.label);
      const columns = field.columns || [];
      for (const row of rows) {
        if (
          !row ||
          typeof row !== "object" ||
          Array.isArray(row) ||
          Object.keys(row).some(
            (key) => !columns.some((column) => column.key === key),
          )
        )
          throw new Error("Dòng dữ liệu không hợp lệ: " + field.label);
        const cells = validateFormValues({ fields: columns }, row);
        if (!Object.values(cells).some(Boolean))
          throw new Error("Không để dòng trống trong bảng: " + field.label);
        if (
          form.id === "thesis-progress-report" &&
          field.key === "monthly_progress" &&
          (!/^[1-6]$/.test(cells.month) || !cells.date || !cells.content)
        )
          throw new Error(
            "Mỗi dòng tiến độ cần tháng từ 1 đến 6, ngày và nội dung.",
          );
      }
      values[field.key] = JSON.stringify(rows);
      continue;
    }
    if (
      value &&
      field.type === "month" &&
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    )
      throw new Error("Tháng không hợp lệ: " + field.label);
    if (value.length > (field.type === "textarea" ? 4000 : 255))
      throw new Error("Nội dung quá dài: " + field.label);
    if (value && field.type === "date") {
      const date = new Date(value + "T00:00:00Z");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
      )
        throw new Error("Ngày không hợp lệ: " + field.label);
    }
    if (
      value &&
      field.type === "number" &&
      (!/^-?\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
    )
      throw new Error("Số không hợp lệ: " + field.label);
    if (value && field.type === "select" && !field.options.includes(value))
      throw new Error("Lựa chọn không hợp lệ: " + field.label);
    values[field.key] = value;
  }
  if (form.id === "thesis-topic-advisor-change") {
    if (values.change_scope?.includes("Đề tài") && !values.new_topic)
      throw new Error("Cần nhập tên đề tài mới.");
    if (
      (values.change_scope === "Người hướng dẫn" ||
        values.change_scope === "Đề tài và người hướng dẫn") &&
      !values.new_advisor
    )
      throw new Error("Cần nhập người hướng dẫn mới.");
  }
  return values;
}
function displayFormValue(field, value) {
  if (field.type !== "table") return value || "";
  try {
    return JSON.parse(value || "[]")
      .map(
        (row, index) =>
          `${index + 1}. ` +
          (field.columns || [])
            .map((column) => `${column.label}: ${row[column.key] || ""}`)
            .join("; "),
      )
      .join("\n");
  } catch {
    return "";
  }
}
module.exports = {
  defaultDocumentForms,
  documentForms,
  latestForms,
  publishedForm,
  addFormField,
  validateFormValues,
  displayFormValue,
};
