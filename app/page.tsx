"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  LayoutList,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  auditEligibility,
  type ContextWarRequest,
  type ContextWarResponse,
  type DocumentAnnotation,
  type DocumentItem,
} from "@/lib/contextWarEngine";
import { PRESET_CASES } from "@/lib/presets";

type InputMode = "simple" | "json";

function formatJson(obj: unknown): string {
  return JSON.stringify(obj, null, 2);
}

function getNextDocId(docs: DocumentItem[]): string {
  let maxNum = 0;
  for (const d of docs) {
    const m = d.id.match(/^D(\d+)$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `D${maxNum + 1 || docs.length + 1}`;
}

export default function HomePage() {
  const initialPayload = PRESET_CASES["asha-demo"].payload;

  const [mode, setMode] = useState<InputMode>("simple");

  // Simple Mode state
  const [caseId, setCaseId] = useState<string>(initialPayload.caseId ?? "");
  const [question, setQuestion] = useState<string>(initialPayload.question);
  const [documents, setDocuments] = useState<DocumentItem[]>(
    initialPayload.documents
  );

  // JSON Mode state
  const [jsonInput, setJsonInput] = useState<string>(() =>
    formatJson(initialPayload)
  );

  const [inputError, setInputError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  const [lastAuditedPayload, setLastAuditedPayload] =
    useState<ContextWarRequest>(initialPayload);
  const [verdict, setVerdict] = useState<ContextWarResponse>(() => ({
    decision: "eligible",
    evidence: ["D1", "D3", "D5"],
  }));

  // UI-only annotations derived from the audited payload & strict API verdict
  const annotations: DocumentAnnotation[] = useMemo(() => {
    const analysis = auditEligibility(lastAuditedPayload);
    const citedSet = new Set(verdict.evidence);
    return analysis.annotations.map((ann) => ({
      ...ann,
      cited: citedSet.has(ann.docId),
    }));
  }, [lastAuditedPayload, verdict]);

  const annotationMap = useMemo(() => {
    const map = new Map<string, DocumentAnnotation>();
    for (const a of annotations) {
      map.set(a.docId, a);
    }
    return map;
  }, [annotations]);

  const buildSimplePayload = (): ContextWarRequest => ({
    ...(caseId.trim() ? { caseId: caseId.trim() } : {}),
    question: question.trim(),
    documents: documents.map((d) => ({ id: d.id.trim(), text: d.text })),
  });

  const syncSimpleToJson = (payload?: ContextWarRequest) => {
    const target = payload ?? buildSimplePayload();
    setJsonInput(formatJson(target));
  };

  const parseJsonPayload = (rawText: string): ContextWarRequest | null => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      setInputError(
        err instanceof Error
          ? `Invalid JSON: ${err.message}`
          : "Invalid JSON syntax."
      );
      return null;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      setInputError("JSON root must be an object with { question, documents }.");
      return null;
    }

    const obj = parsed as Record<string, unknown>;
    if (typeof obj.question !== "string" || !obj.question.trim()) {
      setInputError('Field "question" must be a non-empty string.');
      return null;
    }

    if (!Array.isArray(obj.documents) || obj.documents.length === 0) {
      setInputError(
        'Field "documents" must be a non-empty array of { id, text } objects.'
      );
      return null;
    }

    for (let i = 0; i < obj.documents.length; i++) {
      const doc = obj.documents[i] as Record<string, unknown>;
      if (
        !doc ||
        typeof doc !== "object" ||
        typeof doc.id !== "string" ||
        typeof doc.text !== "string"
      ) {
        setInputError(
          `Document at index ${i} must have string "id" and string "text" fields.`
        );
        return null;
      }
    }

    return {
      caseId: typeof obj.caseId === "string" ? obj.caseId : undefined,
      question: obj.question,
      documents: obj.documents as DocumentItem[],
    };
  };

  const handleModeSwitch = (nextMode: InputMode) => {
    if (nextMode === mode) return;
    setInputError(null);
    setApiError(null);

    if (nextMode === "json") {
      syncSimpleToJson();
      setMode("json");
    } else {
      const parsed = parseJsonPayload(jsonInput);
      if (!parsed) {
        // Keep user in JSON mode so they can fix the syntax error without losing edits
        return;
      }
      setCaseId(parsed.caseId ?? "");
      setQuestion(parsed.question);
      setDocuments(parsed.documents);
      setMode("simple");
    }
  };

  const handleLoadPreset = async (
    key: "asha-demo" | "draft-override" | "missing-info"
  ) => {
    const payload = PRESET_CASES[key].payload;
    setCaseId(payload.caseId ?? "");
    setQuestion(payload.question);
    setDocuments(payload.documents);
    setJsonInput(formatJson(payload));
    setInputError(null);
    setApiError(null);
    setSelectedDocId(null);
    await runAudit(payload);
  };

  const runAudit = async (payload: ContextWarRequest) => {
    setIsLoading(true);
    setApiError(null);
    try {
      const res = await fetch("/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data?.error ?? `Request failed with status ${res.status}`);
        return;
      }
      setLastAuditedPayload(payload);
      setVerdict({
        decision: data.decision,
        evidence: data.evidence,
      });
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : "Failed to reach /api/context-war"
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckEligibility = async () => {
    setInputError(null);
    setApiError(null);
    setSelectedDocId(null);

    if (mode === "simple") {
      if (!question.trim()) {
        setInputError("Please enter an eligibility question.");
        return;
      }
      if (documents.length === 0) {
        setInputError("Please add at least one document.");
        return;
      }
      for (let i = 0; i < documents.length; i++) {
        if (!documents[i].id.trim()) {
          setInputError(`Document #${i + 1} needs a Document ID (e.g. D1).`);
          return;
        }
        if (!documents[i].text.trim()) {
          setInputError(
            `Document "${documents[i].id}" cannot be empty. Enter text or remove it.`
          );
          return;
        }
      }
      const payload = buildSimplePayload();
      syncSimpleToJson(payload);
      await runAudit(payload);
    } else {
      const payload = parseJsonPayload(jsonInput);
      if (!payload) return;
      setCaseId(payload.caseId ?? "");
      setQuestion(payload.question);
      setDocuments(payload.documents);
      await runAudit(payload);
    }
  };

  const handleAddDocument = () => {
    const newId = getNextDocId(documents);
    setDocuments((prev) => [...prev, { id: newId, text: "" }]);
  };

  const handleUpdateDocument = (
    index: number,
    field: "id" | "text",
    value: string
  ) => {
    setDocuments((prev) =>
      prev.map((doc, idx) => (idx === index ? { ...doc, [field]: value } : doc))
    );
  };

  const handleRemoveDocument = (index: number) => {
    setDocuments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(verdict, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePillClick = (docId: string) => {
    setSelectedDocId(docId);
    const el = document.getElementById(`doc-card-${docId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const badgeConfig = {
    eligible: {
      label: "ELIGIBLE",
      bg: "bg-emerald-50 border-emerald-200 text-emerald-700",
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
    },
    ineligible: {
      label: "INELIGIBLE",
      bg: "bg-rose-50 border-rose-200 text-rose-700",
      icon: <XCircle className="h-5 w-5 text-rose-600" />,
    },
    insufficient_info: {
      label: "INSUFFICIENT INFO",
      bg: "bg-amber-50 border-amber-200 text-amber-800",
      icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
    },
  }[verdict.decision];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 ring-1 ring-emerald-200">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Context War — Campus Placement Eligibility Auditor
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Audit student placement eligibility with automatic final-policy
              precedence, record correction overrides, and minimal-proof citations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              Object.keys(PRESET_CASES) as Array<keyof typeof PRESET_CASES>
            ).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleLoadPreset(key)}
                disabled={isLoading}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
              >
                {PRESET_CASES[key].label}
              </button>
            ))}
          </div>
        </header>

        {/* Main Single-Screen Dashboard */}
        <main className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Input Panel (Simple Mode / JSON Mode) */}
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Case Input
                </h2>
                <p className="text-xs text-slate-500">
                  {mode === "simple"
                    ? "Type plain text questions and edit document cards."
                    : "Edit raw JSON payload directly."}
                </p>
              </div>

              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Input mode"
                className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "simple"}
                  onClick={() => handleModeSwitch("simple")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === "simple"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  Simple Mode
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "json"}
                  onClick={() => handleModeSwitch("json")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === "json"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  JSON Mode
                </button>
              </div>
            </div>

            {mode === "simple" ? (
              <div className="flex flex-1 flex-col gap-4">
                {/* Question & Optional Case ID */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="simple-question"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Eligibility Question
                    </label>
                    <input
                      id="simple-question"
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="e.g., Is Asha eligible for Nexa?"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="simple-case-id"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Case ID <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="simple-case-id"
                      type="text"
                      value={caseId}
                      onChange={(e) => setCaseId(e.target.value)}
                      placeholder="e.g., case-01"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                </div>

                {/* Document Cards */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-semibold text-slate-700">
                    Documents ({documents.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddDocument}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Document
                  </button>
                </div>

                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {documents.map((doc, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition focus-within:border-emerald-400 focus-within:bg-white"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium text-slate-500">
                            ID
                          </span>
                          <input
                            type="text"
                            value={doc.id}
                            onChange={(e) =>
                              handleUpdateDocument(idx, "id", e.target.value)
                            }
                            aria-label={`Document ${idx + 1} ID`}
                            className="w-20 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDocument(idx)}
                          disabled={documents.length <= 1}
                          title={
                            documents.length <= 1
                              ? "At least one document is required"
                              : "Remove document"
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span className="sr-only">Remove</span>
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={doc.text}
                        onChange={(e) =>
                          handleUpdateDocument(idx, "text", e.target.value)
                        }
                        placeholder="Enter policy rule or student record in plain English..."
                        aria-label={`Document ${doc.id || idx + 1} text`}
                        className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-emerald-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Raw JSON Packet
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    POST /api/context-war
                  </span>
                </div>
                <textarea
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  spellCheck={false}
                  aria-label="Input JSON editor"
                  className="min-h-[420px] flex-1 resize-y rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>
            )}

            {(inputError || apiError) && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {inputError ?? apiError}
              </div>
            )}

            <button
              type="button"
              onClick={handleCheckEligibility}
              disabled={isLoading}
              className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              {isLoading ? "Auditing..." : "Check Eligibility"}
            </button>
          </section>

          {/* Right: Verdict + Document Inspector */}
          <div className="flex flex-col gap-6 lg:col-span-6">
            {/* Verdict Panel */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Audit Verdict
                  </span>
                  <div
                    className={`inline-flex w-fit items-center gap-2.5 rounded-xl border px-4 py-2 text-lg font-bold tracking-wide ${badgeConfig.bg}`}
                  >
                    {badgeConfig.icon}
                    <span>{badgeConfig.label}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 sm:self-center"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied JSON</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Response JSON</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Cited Evidence ({verdict.evidence.length}/5 max):
                  </span>
                  {verdict.evidence.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handlePillClick(id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                        selectedDocId === id
                          ? "border-emerald-500 bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500/20"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Document Inspector */}
            <section className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-slate-500" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Document Inspector
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  {lastAuditedPayload.documents.length} documents
                </span>
              </div>

              <div className="space-y-2.5">
                {lastAuditedPayload.documents.map((doc) => {
                  const ann = annotationMap.get(doc.id);
                  const isCited = ann?.cited ?? verdict.evidence.includes(doc.id);
                  const isSelected = selectedDocId === doc.id;

                  return (
                    <div
                      key={doc.id}
                      id={`doc-card-${doc.id}`}
                      className={`rounded-xl border p-3.5 transition ${
                        isCited
                          ? isSelected
                            ? "border-emerald-500 bg-emerald-50/90 ring-2 ring-emerald-500/20"
                            : "border-emerald-200 bg-emerald-50/60"
                          : "border-slate-200 bg-slate-50/60 opacity-65"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                              isCited
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200/80 text-slate-600"
                            }`}
                          >
                            {doc.id}
                          </span>
                          {isCited ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-300">
                              CITED
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                              {ann?.statusLabel ?? "IGNORED"}
                            </span>
                          )}
                        </div>
                        {ann && (
                          <span
                            className={`text-xs ${
                              isCited ? "text-emerald-700" : "text-slate-500"
                            }`}
                          >
                            {ann.reason}
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-2 text-sm leading-relaxed ${
                          isCited ? "text-slate-900" : "text-slate-600"
                        }`}
                      >
                        {doc.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
