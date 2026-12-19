"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileSearch,
  LayoutList,
  Sparkles,
  X,
} from "lucide-react";

interface TutorialStep {
  title: string;
  subtitle: string;
  description: string;
  tip: string;
  icon: React.ReactNode;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: "Welcome to Context War",
    subtitle: "Campus Placement Eligibility Auditor",
    description:
      "Context War evaluates whether a student qualifies for a company drive using strict, deterministic rules—automatically resolving conflicting policies and record updates.",
    tip: "Final/official policies always override drafts, and official corrections override older student records.",
    icon: <BookOpen className="h-6 w-6 text-emerald-600" />,
  },
  {
    title: "Try Built-In Demo Presets",
    subtitle: "One-Click Scenarios in the Header",
    description:
      "Use the preset buttons at the top right—Asha (Nexa) Demo, Draft Override, and Missing Info—to load realistic placement cases and see the auditor in action immediately.",
    tip: "Presets populate both Simple Mode cards and JSON Mode simultaneously.",
    icon: <Sparkles className="h-6 w-6 text-emerald-600" />,
  },
  {
    title: "Simple Mode & JSON Mode",
    subtitle: "Edit Plain Text or Raw JSON",
    description:
      "Stay in Simple Mode to type a plain-English question and add, edit, or remove document cards. Need raw API payloads? Switch to JSON Mode anytime with the animated toggle.",
    tip: "Your edits stay synced when switching between Simple Mode and JSON Mode.",
    icon: <LayoutList className="h-6 w-6 text-emerald-600" />,
  },
  {
    title: "Audit Verdict & Document Inspector",
    subtitle: "Minimal-Proof Evidence Citations",
    description:
      "Click Check Eligibility to get an ELIGIBLE, INELIGIBLE, or INSUFFICIENT INFO verdict. Click any cited evidence pill (e.g. D1, D3) to jump directly to that document.",
    tip: "Ignored drafts, other students, and superseded records are dimmed with a clear reason label.",
    icon: <FileSearch className="h-6 w-6 text-emerald-600" />,
  },
];

interface TutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function TutorialModal({ isOpen, onClose }: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setStepIndex(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        setStepIndex((prev) =>
          prev < TUTORIAL_STEPS.length - 1 ? prev + 1 : prev
        );
      } else if (e.key === "ArrowLeft") {
        setStepIndex((prev) => (prev > 0 ? prev - 1 : prev));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const step = TUTORIAL_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs transition-opacity duration-300"
    >
      <div className="animate-verdict-pop relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Top Progress Bar */}
        <div className="h-1.5 w-full bg-slate-100">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300 ease-out"
            style={{
              width: `${((stepIndex + 1) / TUTORIAL_STEPS.length) * 100}%`,
            }}
          />
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tutorial"
          className="absolute top-4 right-4 cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Step Content (keyed for smooth transition per step) */}
        <div key={stepIndex} className="animate-fade-slide p-6 pt-7">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 ring-1 ring-emerald-200">
              {step.icon}
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
              </span>
              <h3
                id="tutorial-title"
                className="text-lg font-bold text-slate-900"
              >
                {step.title}
              </h3>
              <p className="text-xs font-medium text-slate-500">
                {step.subtitle}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-700">
            {step.description}
          </p>

          <div className="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <span className="font-semibold">Tip: </span>
            {step.tip}
          </div>
        </div>

        {/* Footer Navigation with Arrows */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-xs font-semibold text-slate-500 transition-colors hover:text-slate-800"
          >
            Skip Guide
          </button>

          {/* Step Dots */}
          <div className="flex items-center gap-1.5">
            {TUTORIAL_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-2 cursor-pointer rounded-full transition-all duration-300 ${
                  idx === stepIndex
                    ? "w-6 bg-emerald-600"
                    : "w-2 bg-slate-300 hover:bg-slate-400"
                }`}
              />
            ))}
          </div>

          {/* Prev / Next Arrows */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              disabled={isFirst}
              aria-label="Previous step"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition-all duration-200 hover:bg-slate-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-200 hover:bg-emerald-700 active:scale-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                Get Started
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) =>
                    Math.min(TUTORIAL_STEPS.length - 1, i + 1)
                  )
                }
                aria-label="Next step"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-200 hover:bg-emerald-700 active:scale-95"
              >
                Next
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
