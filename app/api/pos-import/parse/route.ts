import { posImportSr } from "@/lib/i18n/pos-import";
import { assertAppOrigin } from "@/lib/security/origin";
import {
  isParsePosFileError,
  parsePosFile,
  POS_IMPORT_MAX_BYTES,
  type PosFormatMode,
} from "@/lib/pos-import/parse";
import { posFormatModeSchema } from "@/lib/pos-import/schemas";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { uploadTooLarge } from "@/lib/security/body-size";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(
  status: number,
  code: string,
  message: string,
): Response {
  return Response.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return jsonError(403, "FORBIDDEN_ORIGIN", posImportSr.errorOrigin);
  }

  // + multipart overhead; also refuses chunked bodies with no Content-Length.
  if (uploadTooLarge(request, POS_IMPORT_MAX_BYTES + 64 * 1024)) {
    return jsonError(413, "TOO_LARGE", posImportSr.errorTooLarge);
  }

  const auth = await requireExportUser();
  if ("error" in auth) {
    return jsonError(actionHttpStatus(auth.error), auth.error.code, auth.error.message);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "UNREADABLE", posImportSr.errorUnreadable);
  }

  const workspaceIdRaw = form.get("workspaceId");
  const workspaceId =
    typeof workspaceIdRaw === "string" && workspaceIdRaw.length > 0
      ? workspaceIdRaw
      : undefined;

  const member = await requireWorkspaceMember("chef", workspaceId, auth);
  if ("error" in member) {
    return jsonError(
      actionHttpStatus(member.error),
      member.error.code,
      member.error.message,
    );
  }

  const { data: hasFeature, error: featureError } = await member.supabase.rpc("workspace_has_feature", {
    p_workspace_id: member.workspaceId,
    p_feature: "pos_import",
  });
  if (featureError) throw new Error("Workspace entitlement lookup failed");
  if (!hasFeature) {
    return jsonError(402, "UPGRADE_REQUIRED", posImportSr.errorUpgrade);
  }

  const formatRaw = form.get("format");
  let formatMode: PosFormatMode = "auto";
  if (typeof formatRaw === "string" && formatRaw.length > 0) {
    const parsed = posFormatModeSchema.safeParse(formatRaw);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Neispravan format kase.");
    }
    formatMode = parsed.data;
  }

  const fileEntry = form.get("file");
  if (!fileEntry || typeof fileEntry === "string") {
    return jsonError(400, "VALIDATION_ERROR", posImportSr.errorUnreadable);
  }

  const file = fileEntry as File;
  const fileName = file.name || "upload.csv";

  if (typeof file.size === "number" && file.size > POS_IMPORT_MAX_BYTES) {
    return jsonError(413, "TOO_LARGE", posImportSr.errorTooLarge);
  }

  let bytes: Uint8Array;
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > POS_IMPORT_MAX_BYTES) {
      return jsonError(413, "TOO_LARGE", posImportSr.errorTooLarge);
    }
    bytes = new Uint8Array(buffer);
  } catch {
    return jsonError(400, "UNREADABLE", posImportSr.errorUnreadable);
  }

  // Raw file is never written to disk — only parsed in memory.
  const result = await parsePosFile({
    fileName,
    bytes,
    mimeType: file.type || null,
    formatMode,
  });

  if (isParsePosFileError(result)) {
    const status =
      result.code === "TOO_LARGE"
        ? 413
        : result.code === "XLS_NOT_SUPPORTED" || result.code === "UNSUPPORTED"
          ? 415
          : 400;
    return jsonError(status, result.code, result.message);
  }

  return Response.json(
    {
      fileName: result.fileName,
      sha256: result.sha256,
      rows: result.rows,
      totals: result.totals,
      detectedSaleDate: result.detectedSaleDate,
      meta: result.meta,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export const POST = withApiErrors(handlePOST);
