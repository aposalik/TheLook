"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Item } from "@/lib/recommend";
import {
  createStudioDocument,
  createStudioDocumentFromLook,
  documentToEditorState,
  duplicateStudioDocument,
  editorStateToDocument,
  parseStudioDocument,
  type OutfitStudioDocument,
  type StudioPlanningMetadata,
} from "@/lib/studio/document";
import {
  deleteStudioDraft,
  listStudioDrafts,
  mergeStudioDocuments,
  saveStudioDraft,
  studioContentKey,
  studioVersion,
} from "@/lib/studio/drafts";
import { addEarlyGarments, type StudioEditorState } from "@/lib/studio/editor";
import { applyStudioTemplate, getStudioTemplate, type StudioTemplate } from "@/lib/studio/templates";
import { manualLookCacheItem } from "@/lib/studio/manual-look-cache";
import { updateSavedLooksFeed } from "./useSavedLooksFeed";

type StudioSyncState = "loading" | "local" | "unsaved" | "saving" | "saved" | "offline" | "conflict" | "error";

type ManualLookResponse = {
  document: OutfitStudioDocument;
  look: { id: string; image: string; previewPath: string | null; outfitDocumentId: string; origin: "manual"; title: string };
  previewUploaded: boolean;
};

type CloudOutfits = {
  documents: OutfitStudioDocument[];
  lookLinks: Array<{ id: string; outfitDocumentId: string }>;
};

const LIST_LIMIT_MS = 10_000;
const DRAFT_LIMIT_MS = 30_000;
const LOOK_LIMIT_MS = 60_000;
const NO_ANSWER = "TheLook did not answer. Check your connection and try again.";

export type StudioLookSeed = {
  items: Item[];
  roles: string[];
  title?: string;
};

type UseStudioPersistenceOptions = {
  userId: string | null;
  isVerifiedAccount: boolean;
  items: Item[];
  itemsLoading: boolean;
  editor: StudioEditorState;
  setEditor: Dispatch<SetStateAction<StudioEditorState>>;
  initialLook?: StudioLookSeed | null;
};

function replaceDocument(list: OutfitStudioDocument[], document: OutfitStudioDocument): OutfitStudioDocument[] {
  return [document, ...list.filter((entry) => entry.id !== document.id)]
    .filter((entry) => entry.status !== "archived")
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

/** The Studio tab and the "Edit in Studio" dialog can be on the page together, and each lists what the other one saves. */
const outfitLists = new Set<Dispatch<SetStateAction<OutfitStudioDocument[]>>>();

function updateLists(change: (list: OutfitStudioDocument[]) => OutfitStudioDocument[]): void {
  outfitLists.forEach((setList) => setList(change));
}

async function responseError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: string };
    return body.error ?? `Request failed (${response.status}).`;
  } catch {
    return `Request failed (${response.status}).`;
  }
}

/** A connection that goes quiet reports no error, so the wait ends after `limitMs`. */
async function fetchInTime(path: string, limitMs: number, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(path, { cache: "no-store", ...init, signal: AbortSignal.timeout(limitMs) });
  } catch {
    throw new Error(NO_ANSWER);
  }
}

async function listCloudOutfits(limitMs: number): Promise<CloudOutfits> {
  const response = await fetchInTime("/api/studio/documents", limitMs);
  if (!response.ok) throw new Error(await responseError(response));
  const body = await response.json() as { documents?: unknown[]; lookLinks?: CloudOutfits["lookLinks"] };
  return { documents: (body.documents ?? []).map(parseStudioDocument), lookLinks: body.lookLinks ?? [] };
}

export function useStudioPersistence({
  userId,
  isVerifiedAccount,
  items,
  itemsLoading,
  editor,
  setEditor,
  initialLook = null,
}: UseStudioPersistenceOptions) {
  const [document, setDocument] = useState<OutfitStudioDocument | null>(null);
  const [documents, setDocuments] = useState<OutfitStudioDocument[]>([]);
  const [lookId, setLookId] = useState<string | null>(null);
  const lookIdRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [syncState, setSyncState] = useState<StudioSyncState>("loading");
  const [message, setMessage] = useState("Preparing local draft…");
  const localTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudInFlightRef = useRef<Promise<unknown> | null>(null);
  const cloudKeysRef = useRef(new Map<string, string>());
  /** Content keys of saves without an answer. They may have reached the cloud all the same. */
  const sentKeysRef = useRef(new Map<string, string>());
  /** The newest content of every outfit opened here. A save can finish after its outfit was edited or left. */
  const latestRef = useRef(new Map<string, OutfitStudioDocument>());
  /** The outfit with edits that are not on this device yet. */
  const unsavedIdRef = useRef<string | null>(null);
  const lookLinksRef = useRef(new Map<string, string>());
  const bootstrappedOwnerRef = useRef<string | null>(null);
  const documentRef = useRef<OutfitStudioDocument | null>(null);
  const editorRef = useRef(editor);
  const itemsRef = useRef(items);
  const syncStateRef = useRef<StudioSyncState>("loading");

  useEffect(() => { editorRef.current = editor; }, [editor]);
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => { documentRef.current = document; }, [document]);
  useEffect(() => { syncStateRef.current = syncState; }, [syncState]);
  useEffect(() => { lookIdRef.current = lookId; }, [lookId]);
  useEffect(() => {
    outfitLists.add(setDocuments);
    return () => { outfitLists.delete(setDocuments); };
  }, []);

  const applyDocument = useCallback((next: OutfitStudioDocument, nextLookId: string | null = null) => {
    documentRef.current = next;
    setDocument(next);
    setEditor(documentToEditorState(next, itemsRef.current));
    lookIdRef.current = nextLookId;
    setLookId(nextLookId);
    setDocuments((current) => replaceDocument(current, next));
  }, [setEditor]);

  useEffect(() => {
    if (!userId || itemsLoading || bootstrappedOwnerRef.current === userId) return;
    let active = true;
    setReady(false);
    setSyncState("loading");
    setMessage("Restoring your latest outfit…");

    void (async () => {
      const drafts = await listStudioDrafts(userId).catch(() => []);
      let cloud: CloudOutfits | null = null;
      // Drafts on this device open without the cloud. With none, opening an empty outfit would look like lost work.
      const tries = drafts.length || initialLook?.items.length ? 1 : 3;
      for (let attempt = 0; isVerifiedAccount && active && !cloud && attempt < tries; attempt += 1) {
        if (attempt) {
          setMessage("Still looking for your outfits…");
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        // Each try waits twice as long, for a connection that is slow and not stuck.
        cloud = await listCloudOutfits(LIST_LIMIT_MS * 2 ** attempt).catch(() => null);
      }

      if (!active) return;
      const cloudDocuments = cloud?.documents ?? [];
      const merged = mergeStudioDocuments(drafts, cloudDocuments);
      const requestedId = new URLSearchParams(window.location.search).get("document");
      const seeded = initialLook?.items.length
        ? createStudioDocumentFromLook({
            ownerId: userId,
            items: initialLook.items,
            roles: initialLook.roles,
            title: initialLook.title,
          })
        : null;
      const selected = seeded
        ?? (requestedId ? merged.find((entry) => entry.id === requestedId) : null)
        ?? merged[0]
        ?? createStudioDocument({ ownerId: userId });
      const cloudVersion = cloudDocuments.find((entry) => entry.id === selected.id);
      cloudKeysRef.current = new Map(cloudDocuments.map((entry) => [entry.id, studioContentKey(entry)]));
      lookLinksRef.current = new Map(
        cloud?.lookLinks.map((look) => [look.outfitDocumentId, look.id]),
      );
      const linkedLook = lookLinksRef.current.get(selected.id) ?? null;

      setDocuments(replaceDocument(merged, selected));
      documentRef.current = selected;
      setDocument(selected);
      const opened = documentToEditorState(selected, itemsRef.current);
      // The wardrobe already works while the first outfit loads, so garments may be waiting on the canvas.
      const isFirst = bootstrappedOwnerRef.current === null;
      setEditor((current) => isFirst ? addEarlyGarments(opened, current.present) : opened);
      lookIdRef.current = linkedLook;
      setLookId(linkedLook);
      setSyncState(isVerifiedAccount ? (cloudVersion ? "saved" : "unsaved") : "local");
      setMessage(isVerifiedAccount ? (cloudVersion ? "Saved to cloud" : "Saved on this device") : "Guest draft · this device only");
      bootstrappedOwnerRef.current = userId;
      setReady(true);
    })();

    return () => { active = false; };
  }, [initialLook, isVerifiedAccount, itemsLoading, setEditor, userId]);

  const snapshot = useCallback(() => {
    const base = documentRef.current;
    if (!base) return null;
    return editorStateToDocument(editorRef.current, base, new Date().toISOString());
  }, []);

  /** Says how a save is going, unless another outfit was opened since. */
  const report = useCallback((id: string, state: StudioSyncState, text: string) => {
    if (documentRef.current?.id !== id) return;
    setSyncState(state);
    setMessage(text);
  }, []);

  /** Cloud changes run one at a time, because each needs the version number the one before it came back with. */
  const inTurn = useCallback(async <T,>(content: OutfitStudioDocument, change: (latest: OutfitStudioDocument) => Promise<T>): Promise<T> => {
    while (cloudInFlightRef.current) await cloudInFlightRef.current.catch(() => null);
    const operation = change({ ...content, ...studioVersion(latestRef.current.get(content.id) ?? content) });
    cloudInFlightRef.current = operation;
    try {
      return await operation;
    } finally {
      if (cloudInFlightRef.current === operation) cloudInFlightRef.current = null;
    }
  }, []);

  const sendSave = useCallback(async <T,>(sent: OutfitStudioDocument, path: string, method: "POST" | "PATCH", extra: object, limitMs: number): Promise<T> => {
    sentKeysRef.current.set(sent.id, studioContentKey(sent));
    let response: Response | null = null;
    try {
      response = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ document: sent, ...extra }),
        signal: AbortSignal.timeout(limitMs),
      });
      if (response.ok) return await response.json() as T;
    } catch {
      report(sent.id, "offline", "Not in the cloud yet · saved on this device");
      throw new Error(NO_ANSWER);
    }
    const error = await responseError(response);
    if (response.status === 409) report(sent.id, "conflict", "Another tab saved a newer version");
    else report(sent.id, response.status >= 500 ? "offline" : "error", error);
    throw new Error(error);
  }, [report]);

  /** Takes over the new version number. What was edited or opened while the save was on its way stays. */
  const acceptSave = useCallback(async (saved: OutfitStudioDocument, sent: OutfitStudioDocument, text: string) => {
    const version = studioVersion(saved);
    cloudKeysRef.current.set(saved.id, studioContentKey(sent));
    sentKeysRef.current.delete(saved.id);
    const next = { ...(latestRef.current.get(saved.id) ?? sent), ...version };
    latestRef.current.set(saved.id, next);
    updateLists((current) => replaceDocument(current, next));
    setDocument((current) => {
      if (current?.id !== saved.id) return current;
      documentRef.current = { ...current, ...version };
      return documentRef.current;
    });
    report(saved.id, "saved", text);
    await saveStudioDraft(next).catch(() => null);
  }, [report]);

  const syncCloud = useCallback(async (candidate: OutfitStudioDocument): Promise<OutfitStudioDocument> => {
    if (!isVerifiedAccount) return candidate;
    return inTurn(candidate, async (latest) => {
      if (studioContentKey(latest) === cloudKeysRef.current.get(latest.id)) return latest;
      report(latest.id, "saving", "Saving to cloud…");
      const isNew = latest.revision === 0;
      const body = await sendSave<{ document: unknown }>(
        latest,
        isNew ? "/api/studio/documents" : `/api/studio/documents/${latest.id}`,
        isNew ? "POST" : "PATCH",
        {},
        DRAFT_LIMIT_MS,
      );
      const saved = parseStudioDocument(body.document);
      await acceptSave(saved, latest, "Saved to cloud");
      return saved;
    });
  }, [acceptSave, inTurn, isVerifiedAccount, report, sendSave]);

  const saveLocal = useCallback(() => {
    const unsaved = unsavedIdRef.current ? latestRef.current.get(unsavedIdRef.current) : null;
    unsavedIdRef.current = null;
    if (!unsaved) return;
    void saveStudioDraft(unsaved, sentKeysRef.current.get(unsaved.id)).then(() => {
      const latest = latestRef.current.get(unsaved.id);
      if (latest) updateLists((current) => replaceDocument(current, latest));
      if (!isVerifiedAccount) {
        setSyncState("local");
        setMessage("Saved on this device");
      }
    }).catch(() => {
      setSyncState("error");
      setMessage("Local draft storage is unavailable");
    });
  }, [isVerifiedAccount]);

  useEffect(() => {
    if (!ready || !document) return;
    const next = editorStateToDocument(editor, document, new Date().toISOString());
    latestRef.current.set(next.id, next);
    unsavedIdRef.current = next.id;

    if (localTimerRef.current) clearTimeout(localTimerRef.current);
    // Soon after the edit, because Safari drops a write that starts while the page is closing.
    localTimerRef.current = setTimeout(saveLocal, 100);

    if (isVerifiedAccount && syncStateRef.current !== "conflict") {
      if (studioContentKey(next) !== cloudKeysRef.current.get(next.id)) {
        if (cloudTimerRef.current) clearTimeout(cloudTimerRef.current);
        setSyncState("unsaved");
        setMessage("Unsaved changes");
        cloudTimerRef.current = setTimeout(() => { void syncCloud(next).catch(() => {}); }, 2500);
      } else if (syncStateRef.current === "unsaved" && !sentKeysRef.current.has(next.id)) {
        // The edit was undone before it was sent.
        setSyncState("saved");
        setMessage("Saved to cloud");
      }
    }

    return () => {
      if (localTimerRef.current) clearTimeout(localTimerRef.current);
      if (cloudTimerRef.current) clearTimeout(cloudTimerRef.current);
    };
  }, [document, editor, isVerifiedAccount, ready, saveLocal, syncCloud]);

  /** Someone who leaves an outfit does not wait for the timers. */
  const leave = useCallback((id: string) => {
    saveLocal();
    const left = latestRef.current.get(id);
    if (left && syncStateRef.current !== "conflict") void syncCloud(left).catch(() => {});
  }, [saveLocal, syncCloud]);

  const openId = document?.id;
  useEffect(() => openId ? () => leave(openId) : undefined, [leave, openId]);

  // A phone may never run the timer again once the page is out of sight.
  useEffect(() => {
    window.addEventListener("pagehide", saveLocal);
    window.document.addEventListener("visibilitychange", saveLocal);
    return () => {
      window.removeEventListener("pagehide", saveLocal);
      window.document.removeEventListener("visibilitychange", saveLocal);
    };
  }, [saveLocal]);

  const renameDocument = useCallback((title: string) => {
    setDocument((current) => {
      if (!current) return current;
      const next = { ...current, title: title.slice(0, 120) };
      documentRef.current = next;
      return next;
    });
  }, []);

  const updatePlanning = useCallback((patch: Partial<StudioPlanningMetadata>) => {
    setDocument((current) => {
      if (!current) return current;
      const next = { ...current, planning: { ...current.planning, ...patch } };
      documentRef.current = next;
      return next;
    });
  }, []);

  const applyTemplate = useCallback((templateId: StudioTemplate["id"]) => {
    const template = getStudioTemplate(templateId);
    setEditor((current) => applyStudioTemplate(current, templateId));
    setDocument((current) => {
      if (!current) return current;
      const next = {
        ...current,
        templateId: template.id,
        aspectRatio: template.aspectRatio,
        background: template.background,
      };
      documentRef.current = next;
      return next;
    });
  }, [setEditor]);

  const openDocument = useCallback((id: string) => {
    const selected = latestRef.current.get(id) ?? documents.find((entry) => entry.id === id);
    if (!selected) return;
    applyDocument(selected, lookLinksRef.current.get(selected.id) ?? null);
    setSyncState(isVerifiedAccount && selected.revision > 0 ? "saved" : "local");
    setMessage(isVerifiedAccount && selected.revision > 0 ? "Saved to cloud" : "Saved on this device");
  }, [applyDocument, documents, isVerifiedAccount]);

  const newDocument = useCallback(() => {
    if (!userId) return;
    const next = createStudioDocument({ ownerId: userId });
    applyDocument(next);
    setSyncState(isVerifiedAccount ? "unsaved" : "local");
    setMessage(isVerifiedAccount ? "New cloud draft" : "Guest draft · this device only");
  }, [applyDocument, isVerifiedAccount, userId]);

  const duplicateCurrent = useCallback(() => {
    const current = snapshot();
    if (!current) return;
    const next = duplicateStudioDocument(current);
    applyDocument(next);
    setSyncState(isVerifiedAccount ? "unsaved" : "local");
    setMessage("Copy created");
  }, [applyDocument, isVerifiedAccount, snapshot]);

  const reloadRemote = useCallback(async () => {
    const current = documentRef.current;
    if (!current || !isVerifiedAccount || current.revision === 0) return;
    const response = await fetchInTime(`/api/studio/documents/${current.id}`, DRAFT_LIMIT_MS);
    if (!response.ok) throw new Error(await responseError(response));
    const body = await response.json() as { document: unknown };
    const remote = parseStudioDocument(body.document);
    cloudKeysRef.current.set(remote.id, studioContentKey(remote));
    sentKeysRef.current.delete(remote.id);
    applyDocument(remote, lookLinksRef.current.get(remote.id) ?? lookId);
    await saveStudioDraft(remote);
    setSyncState("saved");
    setMessage("Reloaded the cloud version");
  }, [applyDocument, isVerifiedAccount, lookId]);

  const saveAsCopy = useCallback(() => {
    duplicateCurrent();
    setSyncState("unsaved");
    setMessage("Conflict copy ready to save");
  }, [duplicateCurrent]);

  const syncNow = useCallback(async () => {
    const current = snapshot();
    if (!current) return null;
    if (cloudTimerRef.current) clearTimeout(cloudTimerRef.current);
    if (!isVerifiedAccount) {
      await saveStudioDraft(current);
      setSyncState("local");
      setMessage("Saved on this device");
      return current;
    }
    return syncCloud(current);
  }, [isVerifiedAccount, snapshot, syncCloud]);

  /** Saves the outfit as it is now, even if another one is opened while its preview is being made. */
  const saveToLooks = useCallback(async (makePreview: () => Promise<string>): Promise<ManualLookResponse> => {
    if (!isVerifiedAccount) throw new Error("Sign in with a permanent account to save Looks across devices.");
    const content = snapshot();
    if (!content) throw new Error("Outfit document is not ready.");
    const lookId = lookIdRef.current ?? crypto.randomUUID();
    const editorItems = editorRef.current.present.nodes
      .slice()
      .sort((a, b) => a.zIndex - b.zIndex)
      .map((node) => node.item);
    const previewDataUrl = await makePreview();
    if (documentRef.current?.id === content.id && cloudTimerRef.current) clearTimeout(cloudTimerRef.current);

    return inTurn(content, async (latest) => {
      report(latest.id, "saving", "Saving to Looks…");
      const body = await sendSave<ManualLookResponse>(
        latest, "/api/studio/looks", "POST", { lookId, previewDataUrl }, LOOK_LIMIT_MS,
      );
      const saved = parseStudioDocument(body.document);
      lookLinksRef.current.set(saved.id, lookId);
      if (documentRef.current?.id === saved.id) {
        lookIdRef.current = lookId;
        setLookId(lookId);
      }
      await acceptSave(saved, latest, body.previewUploaded ? "Saved to Looks" : "Saved to Looks · preview upload pending");
      if (userId) {
        updateSavedLooksFeed(userId, (looks) => {
          const next = manualLookCacheItem({
            document: saved,
            items: editorItems,
            look: body.look,
            previous: looks.find((entry) => entry.id === body.look.id),
          });
          return [next, ...looks.filter((entry) => entry.id !== next.id)];
        });
      }
      return { ...body, document: saved };
    });
  }, [acceptSave, inTurn, isVerifiedAccount, report, sendSave, snapshot, userId]);

  const removeCurrent = useCallback(async () => {
    const current = documentRef.current;
    if (!current || !userId) return;
    if (cloudTimerRef.current) clearTimeout(cloudTimerRef.current);
    await inTurn(current, async ({ id, revision }) => {
      if (revision === 0 || !isVerifiedAccount) return;
      const response = await fetchInTime(`/api/studio/documents/${id}`, DRAFT_LIMIT_MS, { method: "DELETE" });
      // Not found: an earlier try got through, but its answer did not.
      if (!response.ok && response.status !== 404) throw new Error(await responseError(response));
    });
    // Without its content here, leaving the outfit cannot save it again.
    latestRef.current.delete(current.id);
    void deleteStudioDraft(userId, current.id).catch(() => null);
    updateLists((list) => list.filter((entry) => entry.id !== current.id));
    if (documentRef.current?.id !== current.id) return;
    const next = documents.find((entry) => entry.id !== current.id);
    if (next) openDocument(next.id);
    else newDocument();
  }, [documents, inTurn, isVerifiedAccount, newDocument, openDocument, userId]);

  const currentSnapshot = useMemo(() => document ? editorStateToDocument(editor, document, document.updatedAt) : null, [document, editor]);

  return {
    document,
    currentSnapshot,
    documents,
    lookId,
    ready,
    syncState,
    message,
    renameDocument,
    updatePlanning,
    applyTemplate,
    openDocument,
    newDocument,
    duplicateCurrent,
    reloadRemote,
    saveAsCopy,
    syncNow,
    saveToLooks,
    removeCurrent,
  };
}
