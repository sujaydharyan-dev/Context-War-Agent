"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileText,
  LayoutList,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import TutorialModal from "@/components/TutorialModal";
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
  const [activePreset, setActivePreset] = useState<
    "asha-demo" | "draft-override" | "missing-info" | null
  >("asha-demo");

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
  const [auditCount, setAuditCount] = useState<number>(0);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      const seen = window.localStorage.getItem("context-war-tutorial-seen");
      if (!seen) {
        setIsTutorialOpen(true);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const handleCloseTutorial = () => {
    setIsTutorialOpen(false);
    try {
      window.localStorage.setItem("context-war-tutorial-seen", "true");
    } catch {
      // ignore storage access issues
    }
  };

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

  const citedCount = verdict.evidence.length;
  const excludedCount = Math.max(
    0,
    lastAuditedPayload.documents.length - citedCount
  );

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
    setActivePreset(key);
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
      setAuditCount((c) => c + 1);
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
    setActivePreset(null);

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
    setActivePreset(null);
    setDocuments((prev) => [...prev, { id: newId, text: "" }]);
  };

  const handleUpdateDocument = (
    index: number,
    field: "id" | "text",
    value: string
  ) => {
    setActivePreset(null);
    setDocuments((prev) =>
      prev.map((doc, idx) => (idx === index ? { ...doc, [field]: value } : doc))
    );
  };

  const handleRemoveDocument = (index: number) => {
    setActivePreset(null);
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

  const handleDownloadAudit = () => {
    const auditReport = {
      caseId: lastAuditedPayload.caseId ?? "custom-audit",
      question: lastAuditedPayload.question,
      decision: verdict.decision,
      evidence: verdict.evidence,
      auditedAt: new Date().toISOString(),
      documents: lastAuditedPayload.documents.map((doc) => {
        const ann = annotationMap.get(doc.id);
        return {
          id: doc.id,
          text: doc.text,
          cited: ann?.cited ?? verdict.evidence.includes(doc.id),
          status: ann?.statusLabel ?? "IGNORED",
          reason: ann?.reason ?? "",
        };
      }),
    };

    const blob = new Blob([JSON.stringify(auditReport, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeId = (lastAuditedPayload.caseId ?? "audit")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-");
    a.href = url;
    a.download = `context-war-${safeId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
      bg: "bg-emerald-50 border-[#059669]/30 text-[#059669]",
      icon: <CheckCircle2 className="h-5 w-5 text-[#059669]" />,
    },
    ineligible: {
      label: "INELIGIBLE",
      bg: "bg-red-50 border-[#DC2626]/30 text-[#DC2626]",
      icon: <XCircle className="h-5 w-5 text-[#DC2626]" />,
    },
    insufficient_info: {
      label: "INSUFFICIENT INFO",
      bg: "bg-amber-50 border-[#D97706]/30 text-[#D97706]",
      icon: <AlertTriangle className="h-5 w-5 text-[#D97706]" />,
    },
  }[verdict.decision];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="animate-fade-slide mb-6 flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition-all duration-300 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-sm shadow-indigo-500/20 transition-transform duration-300 hover:scale-105">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                  Context War — Campus Placement Eligibility Auditor
                </h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  Deterministic placement audit with final-policy precedence,
                  official record overrides, and minimal-proof citations.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsTutorialOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-100 hover:shadow-xs active:scale-[0.97]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              User Guide
            </button>
            {(
              Object.keys(PRESET_CASES) as Array<keyof typeof PRESET_CASES>
            ).map((key) => {
              const isActive = activePreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleLoadPreset(key)}
                  disabled={isLoading}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] disabled:opacity-50 ${
                    isActive
                      ? "border-[#4F46E5]/40 bg-indigo-50 text-[#4F46E5] shadow-xs"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-slate-700 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-[#FFFFFF] hover:shadow-xs"
                  }`}
                >
                  <Sparkles
                    className={`h-3 w-3 transition-colors ${
                      isActive ? "text-[#4F46E5]" : "text-slate-400"
                    }`}
                  />
                  {PRESET_CASES[key].label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Single-Screen Dashboard */}
        <main className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Input Panel (Simple Mode / JSON Mode) */}
          <section className="animate-fade-slide flex flex-col rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition-all duration-300 lg:col-span-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Case Input
                </h2>
                <p className="text-xs text-slate-500 transition-opacity duration-200">
                  {mode === "simple"
                    ? "Type plain text questions and edit document cards."
                    : "Edit raw JSON payload directly."}
                </p>
              </div>

              {/* Animated Mode Switcher */}
              <div
                role="tablist"
                aria-label="Input mode"
                className="relative inline-grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-[#FFFFFF] shadow-xs ring-1 ring-[#E2E8F0] transition-transform duration-300 ease-out ${
                    mode === "json" ? "translate-x-full" : "translate-x-0"
                  }`}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "simple"}
                  onClick={() => handleModeSwitch("simple")}
                  className={`relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                    mode === "simple"
                      ? "text-[#4F46E5]"
                      : "text-slate-600 hover:text-[#0F172A]"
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
                  className={`relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                    mode === "json"
                      ? "text-[#4F46E5]"
                      : "text-slate-600 hover:text-[#0F172A]"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  JSON Mode
                </button>
              </div>
            </div>

            {mode === "simple" ? (
              <div
                key="simple-mode-panel"
                className="animate-fade-slide flex flex-1 flex-col gap-4"
              >
                {/* Question & Optional Case ID */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="simple-question"
                      className="mb-1 block text-xs font-semibold text-[#0F172A]"
                    >
                      Eligibility Question
                    </label>
                    <input
                      id="simple-question"
                      type="text"
                      value={question}
                      onChange={(e) => {
                        setActivePreset(null);
                        setQuestion(e.target.value);
                      }}
                      placeholder="e.g., Is Asha eligible for Nexa?"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-all duration-200 focus:border-[#4F46E5] focus:bg-[#FFFFFF] focus:ring-4 focus:ring-[#4F46E5]/10"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="simple-case-id"
                      className="mb-1 block text-xs font-semibold text-[#0F172A]"
                    >
                      Case ID{" "}
                      <span className="font-normal text-slate-400">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="simple-case-id"
                      type="text"
                      value={caseId}
                      onChange={(e) => setCaseId(e.target.value)}
                      placeholder="e.g., case-01"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-all duration-200 focus:border-[#4F46E5] focus:bg-[#FFFFFF] focus:ring-4 focus:ring-[#4F46E5]/10"
                    />
                  </div>
                </div>

                {/* Document Cards */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Documents ({documents.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddDocument}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-100 hover:shadow-xs active:scale-[0.97]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Document
                  </button>
                </div>

                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {documents.map((doc, idx) => (
                    <div
                      key={idx}
                      className="animate-fade-slide rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition-all duration-200 hover:border-slate-300 hover:bg-[#FFFFFF] hover:shadow-xs focus-within:border-[#4F46E5] focus-within:bg-[#FFFFFF] focus-within:shadow-xs"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Doc ID
                          </span>
                          <input
                            type="text"
                            value={doc.id}
                            onChange={(e) =>
                              handleUpdateDocument(idx, "id", e.target.value)
                            }
                            aria-label={`Document ${idx + 1} ID`}
                            className="w-20 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-0.5 font-mono text-xs font-semibold text-[#0F172A] outline-none transition-colors focus:border-[#4F46E5]"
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
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 transition-colors duration-200 hover:bg-red-50 hover:text-[#DC2626] disabled:cursor-not-allowed disabled:opacity-40"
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
                        className="w-full resize-y rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-all duration-200 focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/10"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div
                key="json-mode-panel"
                className="animate-fade-slide flex flex-1 flex-col"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Raw JSON Packet
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    POST /api/context-war
                  </span>
                </div>
                <textarea
                  value={jsonInput}
                  onChange={(e) => {
                    setActivePreset(null);
                    setJsonInput(e.target.value);
                  }}
                  spellCheck={false}
                  aria-label="Input JSON editor"
                  className="min-h-[420px] flex-1 resize-y rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 font-mono text-xs leading-relaxed text-[#0F172A] outline-none transition-all duration-200 focus:border-[#4F46E5] focus:bg-[#FFFFFF] focus:ring-4 focus:ring-[#4F46E5]/10"
                />
              </div>
            )}

            {(inputError || apiError) && (
              <div
                role="alert"
                className="animate-fade-slide mt-3 rounded-xl border border-[#DC2626]/30 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
              >
                {inputError ?? apiError}
              </div>
            )}

            <button
              type="button"
              onClick={handleCheckEligibility}
              disabled={isLoading}
              className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#4338CA] hover:shadow-md active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              {isLoading ? "Auditing..." : "Check Eligibility"}
            </button>
          </section>

          {/* Right: Verdict + Document Inspector */}
          <div className="flex flex-col gap-6 lg:col-span-6">
            {/* Verdict Panel */}
            <section className="animate-fade-slide rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition-all duration-300">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Audit Verdict
                  </span>
                  <div
                    key={`${verdict.decision}-${auditCount}`}
                    className={`animate-verdict-pop inline-flex w-fit items-center gap-2.5 rounded-xl border px-4 py-2 text-lg font-bold tracking-wide shadow-xs ${badgeConfig.bg}`}
                  >
                    {badgeConfig.icon}
                    <span>{badgeConfig.label}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={handleDownloadAudit}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-[#4F46E5] transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-100 hover:shadow-xs active:scale-[0.97]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Audit</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-slate-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-[#FFFFFF] hover:shadow-xs active:scale-[0.97]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#059669]" />
                        <span className="text-[#059669]">Copied JSON</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Response JSON</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-4 border-t border-[#E2E8F0] pt-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Cited Evidence ({verdict.evidence.length}/5 max):
                  </span>
                  {verdict.evidence.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handlePillClick(id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] ${
                        selectedDocId === id
                          ? "border-[#059669] bg-emerald-100 text-[#059669] shadow-xs ring-2 ring-[#059669]/20"
                          : "border-[#059669]/30 bg-emerald-50 text-[#059669] hover:bg-emerald-100"
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Document Inspector */}
            <section className="animate-fade-slide flex-1 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition-all duration-300">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-slate-500" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Document Inspector
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-[#059669] ring-1 ring-[#059669]/25">
                    {citedCount} Cited
                  </span>
                  <span className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-slate-600 ring-1 ring-[#E2E8F0]">
                    {excludedCount} Excluded
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {lastAuditedPayload.documents.map((doc, idx) => {
                  const ann = annotationMap.get(doc.id);
                  const isCited =
                    ann?.cited ?? verdict.evidence.includes(doc.id);
                  const isSelected = selectedDocId === doc.id;
                  const isOverriddenDraft =
                    ann?.statusLabel === "OVERRIDDEN DRAFT" ||
                    ann?.statusLabel === "UNVERIFIED DRAFT";

                  return (
                    <div
                      key={`${doc.id}-${auditCount}`}
                      id={`doc-card-${doc.id}`}
                      style={{ animationDelay: `${Math.min(idx * 35, 210)}ms` }}
                      className={`animate-fade-slide rounded-xl border p-3.5 transition-all duration-300 ${
                        isCited
                          ? isSelected
                            ? "animate-highlight-pulse border-[#059669] bg-emerald-50/90 shadow-sm ring-2 ring-[#059669]/20"
                            : "border-[#059669]/30 bg-emerald-50/60 hover:border-[#059669]/50 hover:shadow-xs"
                          : "border-[#E2E8F0] bg-[#F8FAFC] opacity-75 hover:opacity-95"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold transition-colors ${
                              isCited
                                ? "bg-emerald-100 text-[#059669]"
                                : "bg-slate-200/80 text-slate-600"
                            }`}
                          >
                            {doc.id}
                          </span>
                          {isCited ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#059669] ring-1 ring-[#059669]/30">
                              CITED
                            </span>
                          ) : (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                                isOverriddenDraft
                                  ? "bg-amber-50 text-[#D97706] ring-1 ring-[#D97706]/30"
                                  : "bg-slate-200/80 text-slate-600"
                              }`}
                            >
                              {ann?.statusLabel ?? "IGNORED"}
                            </span>
                          )}
                        </div>
                        {ann && (
                          <span
                            className={`text-xs ${
                              isCited
                                ? "text-[#059669]"
                                : isOverriddenDraft
                                ? "text-[#D97706]"
                                : "text-slate-500"
                            }`}
                          >
                            {ann.reason}
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-2 text-sm leading-relaxed ${
                          isCited ? "text-[#0F172A]" : "text-slate-600"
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
      <TutorialModal isOpen={isTutorialOpen} onClose={handleCloseTutorial} />
    </div>
  );
}
