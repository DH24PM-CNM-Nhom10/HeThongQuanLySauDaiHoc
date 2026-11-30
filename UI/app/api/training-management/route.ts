import { NextResponse } from "next/server";
import {
  requireStudentManager,
  studentManagerActor,
} from "../../../lib/student-manager";
import { getStore, saveStoreToFile } from "../../../lib/store";
import {
  classify,
  saveAdmission,
  admissionSummary,
  workforce,
} from "../../../../shared/training-management.cjs";
export async function GET(req: Request) {
  const denied = await requireStudentManager(req);
  if (denied) return denied;
  try {
    const store = getStore(),
      query = new URL(req.url).searchParams,
      type = query.get("type");
    if (type === "classification")
      return NextResponse.json({ success: true, data: store.classifications });
    if (type === "admissions")
      return NextResponse.json({
        success: true,
        data: store.admissionPlans.map(admissionSummary),
        majors: store.catalogs.filter(
          (r) => r.kind === "major" && !/^9\d{6}$/.test(r.code),
        ),
      });
    if (type === "workforce")
      return NextResponse.json({
        success: true,
        ...workforce(store.teachers, query.get("unit") || ""),
        classifications: store.classifications,
        majors: store.catalogs.filter((r) => r.kind === "major"),
      });
    return NextResponse.json(
      { message: "Loại dữ liệu không hợp lệ." },
      { status: 400 },
    );
  } catch {
    return NextResponse.json(
      { message: "Không tải được dữ liệu quản lý." },
      { status: 500 },
    );
  }
}
async function mutate(req: Request) {
  const denied = await requireStudentManager(req);
  if (denied) return denied;
  try {
    const body = await req.json(),
      store = getStore();
    store.trainingManagementHistory ??= [];
    store.admissionPlans ??= [];
    if (!body || !["classification", "admissions"].includes(body.type))
      return NextResponse.json(
        { message: "Loại dữ liệu không hợp lệ." },
        { status: 400 },
      );
    const before = JSON.parse(
      JSON.stringify(
        body.type === "classification"
          ? store.classifications
          : store.admissionPlans,
      ),
    );
    const row =
      body.type === "classification"
        ? classify(store, body, req.method === "DELETE")
        : req.method === "DELETE"
          ? null
          : saveAdmission(store, body);
    if (!row)
      return NextResponse.json(
        {
          message:
            "Kế hoạch tuyển sinh chỉ hỗ trợ thêm và sửa để giữ số liệu đối chiếu.",
        },
        { status: 405 },
      );
    store.trainingManagementHistory.push({
      entity: body.type,
      action: req.method,
      actor: studentManagerActor(req),
      at: new Date().toISOString(),
      before,
      after: row,
    });
    saveStoreToFile(store);
    return NextResponse.json({ success: true, data: row });
  } catch (e) {
    const error = e as Error & { status?: number };
    return NextResponse.json(
      {
        message: error.status
          ? error.message
          : "Không lưu được dữ liệu. Hãy tải lại và thử lại.",
      },
      { status: error.status || 409 },
    );
  }
}
export const POST = mutate,
  PUT = mutate,
  DELETE = mutate;
