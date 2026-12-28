import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { deleteFromStorage, signedUrl, uploadToStorage } from "@/lib/storage";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";
import { analyzeManualLook } from "@/lib/studio/analysis";
import { parseOwnedStudioDocument } from "@/lib/studio/server-document";
import { noteLearningEvent } from "@/lib/studio/server-learning";
import { saveManualStudioLook, StudioPersistenceError } from "@/lib/studio/server-persistence";
import { studioApiError } from "@/lib/studio/server-response";
import { normalizeStudioPreview, StudioPreviewError } from "@/lib/studio/preview";

export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  let uploadedPath: string | null = null;
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const body = await request.json() as { document?: unknown; lookId?: unknown; previewDataUrl?: unknown };
    const document = parseOwnedStudioDocument(body.document, user.id);
    if (!document.nodes.length) throw new StudioPersistenceError("Add at least one garment before saving.", "invalid");
    if (typeof body.lookId !== "string" || !UUID_RE.test(body.lookId)) {
      throw new StudioPersistenceError("Look id must be a UUID.", "invalid");
    }
    let preview: Buffer | null;
    try {
      preview = await normalizeStudioPreview(body.previewDataUrl);
    } catch (error) {
      if (error instanceof StudioPreviewError) throw new StudioPersistenceError(error.message, "invalid");
      throw error;
    }

    const { data: existingLook, error: existingError } = await supabase
      .from("saved_looks")
      .select("preview_path")
      .eq("id", body.lookId)
      .maybeSingle();
    if (existingError) throw new StudioPersistenceError(existingError.message);
    const previousPath = existingLook?.preview_path as string | null | undefined;
    let previewPath = previousPath ?? null;
    let previewUploaded = false;

    if (preview) {
      uploadedPath = `${user.id}/${body.lookId}-${randomUUID()}.webp`;
      try {
        await uploadToStorage("look-previews", uploadedPath, preview, "image/webp");
        previewPath = uploadedPath;
        previewUploaded = true;
      } catch {
        uploadedPath = null;
      }
    }

    let savedDocument;
    try {
      savedDocument = await saveManualStudioLook(supabase, document, body.lookId, previewPath);
    } catch (error) {
      if (uploadedPath) await deleteFromStorage("look-previews", uploadedPath).catch(() => {});
      throw error;
    }

    if (uploadedPath && previousPath && previousPath !== uploadedPath) {
      await deleteFromStorage("look-previews", previousPath).catch(() => {});
    }

    let image = "";
    if (previewPath) image = await signedUrl("look-previews", previewPath).catch(() => "");

    const analysis = analyzeManualLook(savedDocument);
    const orderedNodes = savedDocument.nodes.slice().sort((a, b) => a.zIndex - b.zIndex);
    const isLayered = orderedNodes.some((node) => node.wearingRole === "mid" || node.wearingRole === "outer");
    const itemIds = orderedNodes.map((node) => node.itemId);
    const roles = orderedNodes.map((node) => {
      if (node.wearingRole === "base") return isLayered ? "base" : "top";
      if (node.wearingRole === "mid") return "overshirt";
      if (node.wearingRole === "shoe") return "shoes";
      return node.wearingRole;
    });
    const learningRecorded = await noteLearningEvent(supabase, user.id, {
      id: body.lookId,
      type: "manual_saved",
      itemIds,
      roles,
      hardValid: analysis.hardValid,
    });
    if (!analysis.hardValid) {
      await noteLearningEvent(supabase, user.id, {
        id: savedDocument.id,
        type: "warning_accepted",
        itemIds,
        roles,
        hardValid: false,
      });
    }

    return NextResponse.json({
      document: savedDocument,
      look: {
        id: body.lookId,
        image,
        previewPath,
        outfitDocumentId: savedDocument.id,
        origin: "manual",
        title: savedDocument.title,
      },
      previewUploaded,
      learningRecorded,
    });
  } catch (error) {
    return studioApiError(error);
  }
}
