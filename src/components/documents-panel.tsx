"use client";

import { PLAN_LIMITS } from "@/lib/plans";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Download,
  File,
  FileImage,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type DocumentRecord = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  category: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  created_at: string;
};

const BUCKET = "lifeos-documents";
const MAX_FILE_SIZE = PLAN_LIMITS.free.fileMb * 1024 * 1024;

const CATEGORIES = [
  "Personal",
  "Education",
  "Work",
  "Finance",
  "Health",
  "Projects",
  "Other",
];

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getFileIcon(type: string | null) {
  if (type?.startsWith("image/")) return FileImage;
  if (type?.includes("pdf") || type?.includes("text")) return FileText;
  return File;
}

export default function DocumentsPanel({
  userId,
  startWith,
}: {
  userId: string;
  startWith?: "upload";
}) {
  const supabase = useMemo(() => createClient(), []);
  const fileInput = useRef<HTMLInputElement>(null);

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [selectedCategory, setSelectedCategory] = useState("Personal");
  const [description, setDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("lifeos_documents")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setDocuments([]);
    } else {
      setDocuments((data ?? []) as DocumentRecord[]);
    }

    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    // Load after the first paint (avoids a synchronous state update inside the effect).
    const id = window.setTimeout(() => void loadDocuments(), 0);
    return () => window.clearTimeout(id);
  }, [loadDocuments]);

  const filteredDocuments = useMemo(() => {
    const term = search.trim().toLowerCase();

    return documents.filter((doc) => {
      const matchesSearch =
        !term ||
        doc.name.toLowerCase().includes(term) ||
        (doc.description ?? "").toLowerCase().includes(term) ||
        doc.category.toLowerCase().includes(term);

      const matchesCategory =
        category === "All" || doc.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [documents, search, category]);

  const totalSize = documents.reduce(
    (total, document) => total + (document.file_size || 0),
    0
  );

  async function uploadDocument() {
    if (!selectedFile) {
      setError("Choose a file before uploading.");
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError(`This file is larger than the ${PLAN_LIMITS.free.fileMb} MB upload limit.`);
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${userId}/${crypto.randomUUID()}-${safeName}`;

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, selectedFile, {
        contentType: selectedFile.type || "application/octet-stream",
        upsert: false,
      });

    if (storageError) {
      setError(
        /row-level security|policy/i.test(storageError.message)
          ? `You've reached your plan's document limit (${PLAN_LIMITS.free.docs} on Free). Delete a document to make room, or see Pricing.`
          : /exceed|too large|size/i.test(storageError.message)
            ? `This file is larger than the ${PLAN_LIMITS.free.fileMb} MB upload limit.`
            : `Upload failed: ${storageError.message}`
      );
      setUploading(false);
      return;
    }

    const { error: databaseError } = await supabase
      .from("lifeos_documents")
      .insert({
        user_id: userId,
        name: selectedFile.name,
        description: description.trim(),
        category: selectedCategory,
        file_path: filePath,
        file_size: selectedFile.size,
        mime_type: selectedFile.type || null,
      });

    if (databaseError) {
      await supabase.storage.from(BUCKET).remove([filePath]);
      setError(`Could not save document details: ${databaseError.message}`);
      setUploading(false);
      return;
    }

    setSelectedFile(null);
    setDescription("");
    setSelectedCategory("Personal");
    setShowUpload(false);
    if (fileInput.current) fileInput.current.value = "";

    setMessage("Document uploaded successfully.");
    setUploading(false);
    await loadDocuments();
  }


  // Quick actions can open this module straight into its "new" form.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!startWith || loading || autoStarted.current) return;
    autoStarted.current = true;
    const id = window.setTimeout(() => setShowUpload(true), 0);
    return () => window.clearTimeout(id);
  }, [startWith, loading]);

  async function openDocument(document: DocumentRecord) {
    setOpeningId(document.id);
    setError("");

    const { data, error: signedUrlError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(document.file_path, 60);

    if (signedUrlError || !data?.signedUrl) {
      setError(signedUrlError?.message ?? "Could not open this document.");
      setOpeningId(null);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    setOpeningId(null);
  }

  async function deleteDocument(document: DocumentRecord) {
    const confirmed = window.confirm(
      `Delete "${document.name}" permanently?`
    );
    if (!confirmed) return;

    setDeletingId(document.id);
    setError("");
    setMessage("");

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([document.file_path]);

    if (storageError) {
      setError(`Could not delete the stored file: ${storageError.message}`);
      setDeletingId(null);
      return;
    }

    const { error: databaseError } = await supabase
      .from("lifeos_documents")
      .delete()
      .eq("id", document.id)
      .eq("user_id", userId);

    if (databaseError) {
      setError(`File removed, but its record could not be deleted: ${databaseError.message}`);
      setDeletingId(null);
      await loadDocuments();
      return;
    }

    setDocuments((current) =>
      current.filter((item) => item.id !== document.id)
    );
    setMessage("Document deleted.");
    setDeletingId(null);
  }

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FolderOpen className="h-6 w-6 text-violet-400" />
            <h1 className="text-2xl font-bold">Documents</h1>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Keep your important files organised in one private place.
          </p>
        </div>

        <button
          onClick={() => {
            setError("");
            setMessage("");
            setShowUpload(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl nova-solid px-4 py-2.5 text-sm font-semibold hover:brightness-110"
        >
          <FileUp size={17} />
          Upload document
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-3xl home-card p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <Archive size={17} />
            <span className="text-sm">Total documents</span>
          </div>
          <p className="mt-3 text-2xl font-bold">{documents.length}</p>
        </div>

        <div className="rounded-3xl home-card p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <FolderOpen size={17} />
            <span className="text-sm">Categories used</span>
          </div>
          <p className="mt-3 text-2xl font-bold">
            {new Set(documents.map((doc) => doc.category)).size}
          </p>
        </div>

        <div className="rounded-3xl home-card p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <File size={17} />
            <span className="text-sm">Storage used</span>
          </div>
          <p className="mt-3 text-2xl font-bold">{formatBytes(totalSize)}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-300">
        <ShieldCheck size={18} />
        Your documents are private and accessible only through your account. Free plan: {PLAN_LIMITS.free.docs} documents, up to {PLAN_LIMITS.free.fileMb} MB each.
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      {showUpload && (
        <div className="rounded-3xl home-ai p-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold">Upload a document</h2>
            <button
              onClick={() => setShowUpload(false)}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close upload form"
            >
              <X size={18} />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm text-slate-300">
                Choose file (maximum 20 MB)
              </label>
              <input
                ref={fileInput}
                type="file"
                onChange={(event) =>
                  setSelectedFile(event.target.files?.[0] ?? null)
                }
                className="block w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-500 file:px-3 file:py-2 file:text-[#1A1206]"
              />
              {selectedFile && (
                <p className="mt-2 text-xs text-slate-400">
                  {selectedFile.name} · {formatBytes(selectedFile.size)}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={(event) => setSelectedCategory(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm"
                >
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Description (optional)
                </label>
                <input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What is this document?"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm outline-none focus:border-cyan-300/60"
                />
              </div>
            </div>

            <button
              onClick={uploadDocument}
              disabled={uploading || !selectedFile}
              className="inline-flex items-center gap-2 rounded-xl nova-solid px-5 py-3 text-sm font-semibold hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="animate-spin" size={17} />
              ) : (
                <FileUp size={17} />
              )}
              {uploading ? "Uploading..." : "Upload file"}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search documents..."
            className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-3 pl-10 pr-4 text-sm outline-none focus:border-cyan-300/60"
          />
        </div>

        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-3 text-sm"
        >
          <option value="All">All categories</option>
          {CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-slate-400">
          <Loader2 className="animate-spin" size={20} />
          Loading your documents...
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-16 text-center">
          <FolderOpen className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-4 font-semibold">
            {documents.length === 0
              ? "No documents yet"
              : "No matching documents"}
          </h3>
          <p className="mt-2 text-sm text-slate-400">
            {documents.length === 0
              ? "Upload your first file to start building your document library."
              : "Try a different search or category."}
          </p>
          {documents.length === 0 && (
            <button
              onClick={() => setShowUpload(true)}
              className="mt-5 rounded-xl nova-solid px-4 py-2.5 text-sm font-semibold hover:brightness-110"
            >
              Upload your first document
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredDocuments.map((document) => {
            const Icon = getFileIcon(document.mime_type);

            return (
              <div
                key={document.id}
                className="flex min-w-0 items-start gap-3 rounded-3xl home-card p-4 transition hover:border-violet-500/40"
              >
                <div className="rounded-xl bg-violet-500/10 p-3 text-violet-300">
                  <Icon size={22} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold" title={document.name}>
                    {document.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {document.category} · {formatBytes(document.file_size)}
                  </p>
                  {document.description && (
                    <p className="mt-2 line-clamp-2 text-sm text-slate-400">
                      {document.description}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-400">
                    Added {formatDate(document.created_at)}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => void openDocument(document)}
                      disabled={openingId === document.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600/20 px-3 py-2 text-xs font-medium text-violet-200 hover:bg-violet-600/40 disabled:opacity-50"
                    >
                      {openingId === document.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Download size={14} />
                      )}
                      Open / Download
                    </button>

                    <button
                      onClick={() => void deleteDocument(document)}
                      disabled={deletingId === document.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {deletingId === document.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}