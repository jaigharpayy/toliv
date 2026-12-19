import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, ShieldCheck } from "lucide-react";
import { isValid, parseISO, startOfDay } from "date-fns";
import {
  allAmenities,
  cycleAmenity,
  depositText,
  mealPreferences,
  type AmenitySelection,
} from "@/features/explore/amenities";
import { dailyBudgetText, estimatedTotal } from "@/features/explore/budget";
import { BudgetFields } from "@/features/explore/budget-fields";
import { iso, stayConfig } from "@/features/explore/inventory";
import { personas } from "@/features/explore/personas";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BrandLogo } from "@/components/brand-logo";
import { contactErrors, enquiryReference, newSubmissionKey, submitEnquiry } from "@/features/enquiries/api";
import {
  accommodationTypes,
  areaGroups,
  blankRequirement,
  buildRequirementMessage,
  buildRequirementUrl,
  essentials,
  extraPurposes,
  formatCheckoutText,
  formatDisplayDate,
  markFunnel,
  parseDisplayDate,
  requirementErrors,
  segments,
  stayCategories,
  stepErrors,
  type Requirement,
  requirementEnquiryPayload,
} from "./requirement";

export const requestPurposes: { slug: string; label: string }[] = [
  ...personas.map((p) => ({ slug: p.slug, label: p.name })),
  ...extraPurposes.map(([slug, label]) => ({ slug, label })),
  { slug: "other", label: "Something else" },
];

type Step = 1 | 2 | 3 | 4;
const STEPS: Step[] = [1, 2, 3, 4];

const STEP_META: Record<Step, { title: string }> = {
  1: { title: "Where and when" },
  2: { title: "Who and why" },
  3: { title: "Budget and extras" },
  4: { title: "Review and send" },
};

/* Radix Select forbids an empty-string item value, so the optional "no preference"
   choice (which maps to an empty string in form state) uses this sentinel at the UI
   boundary only. Form state and the submission payload keep the original '' value. */
const SR_OPTIONAL_NONE = "__sr_none";

function parseHashStep(hash: string): Step | null {
  const m = hash.match(/^#step-([1-4])$/);
  return m ? (Number(m[1]) as Step) : null;
}

function formatDateInput(nextRaw: string, prevRaw: string): string {
  const cleaned = nextRaw.replace(/[^\d/]/g, "");
  if (cleaned.length < prevRaw.length) return cleaned.slice(0, 10);
  const digits = cleaned.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2)
    return digits.length === 2 && cleaned.endsWith("/") ? `${digits}/` : digits;
  if (digits.length <= 4)
    return `${digits.slice(0, 2)}/${digits.slice(2)}${digits.length === 4 && cleaned.endsWith("/") ? "/" : ""}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function SelectedAmenityGroups({
  amenities,
  onRemove,
}: {
  amenities: AmenitySelection;
  onRemove?: (id: string) => void;
}) {
  const [expandedMust, setExpandedMust] = useState(false);
  const [expandedNice, setExpandedNice] = useState(false);

  const mustItems = allAmenities.filter((a) => amenities[a.id] === "must");
  const niceItems = allAmenities.filter((a) => amenities[a.id] === "nice");

  if (mustItems.length === 0 && niceItems.length === 0) {
    return <p className="sr-amenity-empty">No amenities selected</p>;
  }

  const renderGroup = (
    label: string,
    priority: "must" | "nice",
    items: typeof allAmenities,
    expanded: boolean,
    setExpanded: (v: boolean) => void,
  ) => {
    if (items.length === 0) return null;
    const hasMore = items.length > 8;
    const visible = hasMore && !expanded ? items.slice(0, 8) : items;
    return (
      <div className="sr-amenity-group-block">
        <p className="sr-amenity-group-label">{label}</p>
        <ul className="sr-selected-chips" aria-label={label}>
          {visible.map((a) => (
            <li key={a.id} className="sr-selected-chip" data-priority={priority}>
              <span>{a.label}</span>
              {onRemove && (
                <button
                  type="button"
                  className="sr-chip-remove"
                  aria-label={`Remove ${a.label}`}
                  onClick={() => onRemove(a.id)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
          {hasMore && (
            <li>
              <button type="button" className="sr-chip-more" onClick={() => setExpanded(!expanded)}>
                {expanded ? "Show less" : `+${items.length - 8} more`}
              </button>
            </li>
          )}
        </ul>
      </div>
    );
  };

  return (
    <div className="sr-selected-amenities" aria-live="polite">
      {renderGroup("Must have", "must", mustItems, expandedMust, setExpandedMust)}
      {renderGroup("Nice to have", "nice", niceItems, expandedNice, setExpandedNice)}
    </div>
  );
}

export function StayRequestPage({
  utm,
  initialArea = "",
  initialPurpose = "",
}: {
  utm: Record<string, string>;
  initialArea?: string;
  initialPurpose?: string;
}) {
  const [r, setR] = useState<Requirement>(() => ({
    ...blankRequirement(),
    area: initialArea,
    purpose: requestPurposes.some((p) => p.slug === initialPurpose) ? initialPurpose : "",
    nights: 14,
  }));
  const [step, setStep] = useState<Step>(1);
  const [returnToReview, setReturnToReview] = useState(false);
  const [attemptedSteps, setAttemptedSteps] = useState<Partial<Record<Step, boolean>>>({});
  const [customNights, setCustomNights] = useState(false);
  const [arrivalText, setArrivalText] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [copied, setCopied] = useState<"idle" | "copied" | "fallback">("idle");
  const [contact, setContact] = useState({ name: "", phone: "", consent: false });
  const [contactAttempted, setContactAttempted] = useState(false);
  const [save, setSave] = useState<{
    status: "idle" | "saving" | "saved" | "error";
    reference: string;
    error: string;
  }>({ status: "idle", reference: "", error: "" });
  const submissionKey = useRef("");

  const started = useRef(false);
  const prevStepRef = useRef<Step>(1);
  const formRef = useRef<HTMLFormElement>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const nightsInputRef = useRef<HTMLInputElement>(null);
  const fallbackCopyRef = useRef<HTMLTextAreaElement>(null);

  const today = iso(new Date());
  const purposeLabel = requestPurposes.find((p) => p.slug === r.purpose)?.label ?? "";
  const messageText = useMemo(
    () => buildRequirementMessage(r, purposeLabel, utm),
    [r, purposeLabel, utm],
  );
  const url = useMemo(() => buildRequirementUrl(r, purposeLabel, utm), [r, purposeLabel, utm]);

  const currentStepErrors = step < 4 ? stepErrors(step as 1 | 2 | 3, r, today, arrivalText) : {};
  const allErrors = requirementErrors(r, today, arrivalText);
  const valid = Object.keys(allErrors).length === 0;

  const typedDateComplete = /^\d{2}\/\d{2}\/\d{4}$/.test(arrivalText.trim());
  const immediateFromError =
    !r.flexibleDates && typedDateComplete
      ? stepErrors(1, r, today, arrivalText)["from"]
      : undefined;
  const showFromError =
    !r.flexibleDates &&
    (Boolean(immediateFromError) || Boolean(attemptedSteps[1] && currentStepErrors["from"]));
  const fromErrorMessage =
    immediateFromError || (attemptedSteps[1] ? currentStepErrors["from"] : undefined);

  const set = (next: Partial<Requirement>) => {
    if (!started.current) {
      started.current = true;
      markFunnel("form_start");
    }
    setR((prev) => ({ ...prev, ...next }));
  };

  useEffect(() => {
    const initialHashStep = parseHashStep(window.location.hash);
    if (initialHashStep && initialHashStep > 1) {
      const s1Ok = Object.keys(stepErrors(1, r, today, arrivalText)).length === 0;
      const s2Ok = Object.keys(stepErrors(2, r, today, arrivalText)).length === 0;
      if (initialHashStep === 2 && s1Ok) setStep(2);
      else if (initialHashStep >= 3 && s1Ok && s2Ok) setStep(initialHashStep);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (prevStepRef.current !== step) {
      prevStepRef.current = step;
      formRef.current?.scrollTo({ top: 0 });
      stepHeadingRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash;
      if (h === "" || h === "#step-1") {
        setStep(1);
        setReturnToReview(false);
        return;
      }
      const next = parseHashStep(h);
      if (!next) return;
      if (next > 1 && Object.keys(stepErrors(1, r, today, arrivalText)).length > 0) {
        setStep(1);
        return;
      }
      if (next > 2 && Object.keys(stepErrors(2, r, today, arrivalText)).length > 0) {
        setStep(2);
        return;
      }
      setStep(next);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [r, today, arrivalText]);

  const navigateStep = (next: Step) => {
    const targetHash = `#step-${next}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(
        null,
        "",
        `${window.location.pathname}${window.location.search}${targetHash}`,
      );
    }
    setStep(next);
  };

  const focusFirstInvalid = (errs: Record<string, string>) => {
    const firstKey = Object.keys(errs)[0];
    if (!firstKey) return;
    if (firstKey === "budget" && r.budget.band === "custom") {
      formRef.current?.querySelector<HTMLElement>('[data-field="budget-custom"]')?.focus();
      return;
    }
    const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${firstKey}"]`);
    if (el) {
      el.focus();
    } else if (firstKey === "nights") {
      formRef.current?.querySelector<HTMLElement>(".sr-segmented button")?.focus();
    }
  };

  const handleContinue = () => {
    if (step === 4) return;
    const s = step as 1 | 2 | 3;
    const errs = stepErrors(s, r, today, arrivalText);
    if (Object.keys(errs).length > 0) {
      setAttemptedSteps((prev) => ({ ...prev, [s]: true }));
      focusFirstInvalid(errs);
      return;
    }
    setAttemptedSteps((prev) => ({ ...prev, [s]: false }));
    if (returnToReview) {
      setReturnToReview(false);
      navigateStep(4);
      return;
    }
    navigateStep((s + 1) as Step);
  };

  const handleBack = () => {
    if (step === 1) return;
    if (returnToReview && step < 4) {
      setReturnToReview(false);
      navigateStep(4);
      return;
    }
    navigateStep((step - 1) as Step);
  };

  const editFromReview = (target: 1 | 2 | 3) => {
    setReturnToReview(true);
    navigateStep(target);
  };

  const handleArrivalTextChange = (raw: string) => {
    const formatted = formatDateInput(raw, arrivalText);
    setArrivalText(formatted);
    if (formatted.trim() === "") {
      set({ from: "" });
      return;
    }
    const isoValue = parseDisplayDate(formatted);
    if (isoValue && isoValue >= today) {
      set({ from: isoValue });
    } else {
      set({ from: "" });
    }
  };

  const handleCalendarSelect = (d: Date | undefined) => {
    if (!d) return;
    const nextIso = iso(d);
    if (nextIso < today) return;
    setArrivalText(formatDisplayDate(nextIso));
    set({ from: nextIso });
    setCalendarOpen(false);
  };

  // Any change after saving makes it a new request with a new idempotency key.
  useEffect(() => {
    submissionKey.current = "";
    setSave((prev) =>
      prev.status === "saved" || prev.status === "error"
        ? { status: "idle", reference: "", error: "" }
        : prev,
    );
  }, [messageText]);

  const contactProblems = contactErrors(contact);

  const handleSaveRequest = async () => {
    if (!ensureValid()) return;
    setContactAttempted(true);
    if (Object.keys(contactProblems).length || save.status === "saving") return;
    if (!submissionKey.current) submissionKey.current = newSubmissionKey();
    setSave({ status: "saving", reference: "", error: "" });
    try {
      const { enquiry } = await submitEnquiry(
        requirementEnquiryPayload(r, contact, purposeLabel, submissionKey.current, messageText),
      );
      markFunnel("form_valid");
      setSave({ status: "saved", reference: enquiryReference(enquiry), error: "" });
    } catch (error) {
      setSave({
        status: "error",
        reference: "",
        error: error instanceof Error ? error.message : "Something went wrong.",
      });
    }
  };

  const handleWhatsAppSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // WhatsApp is a follow-up channel only: the request must be stored first.
    if (!ensureValid() || save.status !== "saved") return;
    markFunnel("whatsapp_click");
    window.open(url, "_blank", "noopener,noreferrer");
  };

  function ensureValid() {
    if (!valid) {
      const s1Errs = stepErrors(1, r, today, arrivalText);
      const s2Errs = stepErrors(2, r, today, arrivalText);
      const s3Errs = stepErrors(3, r, today, arrivalText);
      if (Object.keys(s1Errs).length) {
        setAttemptedSteps((prev) => ({ ...prev, 1: true }));
        navigateStep(1);
        focusFirstInvalid(s1Errs);
      } else if (Object.keys(s2Errs).length) {
        setAttemptedSteps((prev) => ({ ...prev, 2: true }));
        navigateStep(2);
        focusFirstInvalid(s2Errs);
      } else {
        setAttemptedSteps((prev) => ({ ...prev, 3: true }));
        navigateStep(3);
        focusFirstInvalid(s3Errs);
      }
      return false;
    }
    return true;
  }

  const copyRequest = async () => {
    if (!valid) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(messageText);
        setCopied("copied");
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = messageText;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        setCopied("copied");
        return;
      }
    } catch {
      // Reveal selectable textarea fallback
    }
    setCopied("fallback");
    setTimeout(() => fallbackCopyRef.current?.select(), 0);
  };

  const toggleEssential = (item: string) =>
    set({
      essentials: r.essentials.includes(item)
        ? r.essentials.filter((x) => x !== item)
        : [...r.essentials, item],
    });

  const scrollBehavior = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  const scrollToForm = () => {
    document
      .getElementById("find-my-stay")
      ?.closest("section")
      ?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  };

  const removeAmenity = (id: string) => {
    const next = { ...r.amenities };
    delete next[id];
    set({ amenities: next });
  };

  const scrollToAmenities = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    document
      .getElementById("amenities")
      ?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    document.getElementById("amenities-h")?.focus({ preventScroll: true });
  };

  const checkoutText = formatCheckoutText(r.from, r.nights);
  const unitsNum = Number(r.units);
  const validUnits = Number.isInteger(unitsNum) && unitsNum > 0 ? unitsNum : undefined;
  const estTotal =
    r.budget.band && r.budget.band !== "flexible"
      ? estimatedTotal(r.budget, r.nights, validUnits)
      : null;
  const dailyBudgetSummary = dailyBudgetText({ ...r.budget, flexible: false });
  const depositSummary = depositText({ low: r.lowDeposit, max: r.maxDeposit });
  const selectedCalendarDate = r.from && isValid(parseISO(r.from)) ? parseISO(r.from) : undefined;

  const stepErr = (k: string) =>
    attemptedSteps[step] && currentStepErrors[k] ? (
      <p className="validation-error" id={`err-${k}`} role="alert">
        {currentStepErrors[k]}
      </p>
    ) : null;

  const describedBy = (k: string) =>
    attemptedSteps[step] && currentStepErrors[k] ? `err-${k}` : undefined;

  return (
    <div className="sr-page">
      <header className="sr-header page-width">
        <a href="/stay-request" className="brand-link" aria-label="TOLIV">
          <BrandLogo />
        </a>
        <nav aria-label="Help">
          <a href="#how">How it works</a>
          <a href="#privacy">Privacy</a>
        </nav>
      </header>

      <main>
        <section className="sr-hero page-width">
          <div className="sr-hero-copy">
            <span className="hero-kicker">BENGALURU · 5–28 NIGHTS</span>
            <h1>
              A place to stay. <em>Whatever brings you to Bengaluru.</em>
            </h1>
            <p>
              Furnished stays for 5–28 nights. Tell us what you need. We’ll help you find the right
              fit.
            </p>
            <ul className="sr-points">
              <li>
                <Check aria-hidden />
                No login, no payment
              </li>
              <li>
                <Check aria-hidden />
                Options curated by the TOLIV team
              </li>
              <li>
                <Check aria-hidden />
                Availability and complete price confirmed with you
              </li>
            </ul>
            <ol className="sr-steplist" aria-label="Form progress">
              {STEPS.map((s) => {
                const state =
                  s === step ? "current" : s < step || returnToReview ? "done" : "upcoming";
                return (
                  <li key={s} data-state={state} aria-current={s === step ? "step" : undefined}>
                    <span>{STEP_META[s].title}</span>
                    {state === "done" && <Check aria-hidden className="sr-steplist-check" />}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="sr-form-card" id="find-my-stay">
            <div className="sr-card-head">
              <h2
                id="sr-step-heading"
                ref={stepHeadingRef}
                tabIndex={-1}
                className="sr-step-heading"
                aria-live="polite"
              >
                {STEP_META[step].title}
              </h2>
            </div>
            <form
              id="sr-step-form"
              ref={formRef}
              className="sr-form sr-card-body"
              noValidate
              aria-labelledby="sr-step-heading"
              onSubmit={(e) => {
                e.preventDefault();
                if (step < 4) handleContinue();
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  e.target instanceof HTMLElement &&
                  e.target.tagName !== "TEXTAREA" &&
                  e.target.tagName !== "BUTTON"
                ) {
                  if (step < 4) {
                    e.preventDefault();
                    handleContinue();
                  }
                }
              }}
            >
              {step === 1 && (
                <div className="sr-fields">
                  <div className="sr-field">
                    <label className="field-label" htmlFor="sr-area">
                      Area or landmark <span className="sr-req">*</span>
                    </label>
                    <Select value={r.area} onValueChange={(v) => set({ area: v })}>
                      <SelectTrigger
                        id="sr-area"
                        data-field="area"
                        className="sr-select-trigger"
                        aria-invalid={Boolean(attemptedSteps[1] && currentStepErrors["area"])}
                        aria-describedby={describedBy("area")}
                      >
                        <SelectValue placeholder="Select one" />
                      </SelectTrigger>
                      <SelectContent className="cust-select-menu">
                        <SelectItem value="Other / not sure">Other / not sure</SelectItem>
                        {areaGroups.map((l) => (
                          <SelectGroup key={l.name}>
                            <SelectLabel>{l.name}</SelectLabel>
                            <SelectItem value={l.name}>{l.name} (anywhere)</SelectItem>
                            {l.landmarks.map((m) => (
                              <SelectItem key={m} value={`${l.name} · near ${m}`}>
                                Near {m}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                    {stepErr("area")}
                  </div>

                  <div className="sr-field">
                    <label className="field-label" htmlFor="sr-from">
                      Arrival date
                      {r.flexibleDates ? null : (
                        <>
                          {" "}
                          <span className="sr-req">*</span>
                        </>
                      )}
                    </label>
                    <div className="sr-date-row">
                      <Input
                        id="sr-from"
                        data-field="from"
                        type="text"
                        inputMode="numeric"
                        placeholder="dd/mm/yyyy"
                        aria-label="Arrival date"
                        disabled={r.flexibleDates}
                        aria-invalid={showFromError}
                        aria-describedby={showFromError ? "err-from" : undefined}
                        value={r.flexibleDates ? "" : arrivalText}
                        onChange={(e) => handleArrivalTextChange(e.target.value)}
                      />
                      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="sr-cal-btn"
                            disabled={r.flexibleDates}
                            aria-label="Choose arrival date from calendar"
                          >
                            <CalendarDays aria-hidden />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-auto p-3 sr-cal-popover">
                          <Calendar
                            mode="single"
                            selected={selectedCalendarDate}
                            onSelect={handleCalendarSelect}
                            disabled={{ before: startOfDay(new Date()) }}
                            defaultMonth={selectedCalendarDate ?? new Date()}
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={r.flexibleDates}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          if (checked) {
                            setArrivalText("");
                            set({ flexibleDates: true, from: "" });
                          } else {
                            set({ flexibleDates: false });
                          }
                        }}
                      />
                      My dates are flexible
                    </label>
                    {showFromError && fromErrorMessage && (
                      <p className="validation-error" id="err-from" role="alert">
                        {fromErrorMessage}
                      </p>
                    )}
                  </div>

                  <div className="sr-field sr-field--full">
                    <span className="field-label">
                      Nights ({stayConfig.minimumNights}–{stayConfig.maximumNights}, inclusive){" "}
                      <span className="sr-req">*</span>
                    </span>
                    <div className="sr-segmented" role="group" aria-label="Duration presets">
                      {stayConfig.presets.map((n) => {
                        const pressed = !customNights && r.nights === n;
                        return (
                          <button
                            type="button"
                            key={n}
                            aria-pressed={pressed}
                            onClick={() => {
                              setCustomNights(false);
                              set({ nights: n });
                            }}
                          >
                            {n === 28 ? "1 month" : `${n}`}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        aria-pressed={customNights}
                        onClick={() => {
                          setCustomNights(true);
                          setTimeout(() => nightsInputRef.current?.focus(), 0);
                        }}
                      >
                        Other
                      </button>
                    </div>
                    {customNights && (
                      <div className="sr-nights-other">
                        <label className="field-label" htmlFor="sr-nights">
                          Nights ({stayConfig.minimumNights}–{stayConfig.maximumNights}, inclusive){" "}
                          <span className="sr-req">*</span>
                        </label>
                        <Input
                          ref={nightsInputRef}
                          id="sr-nights"
                          data-field="nights"
                          type="number"
                          inputMode="numeric"
                          min={stayConfig.minimumNights}
                          max={stayConfig.maximumNights}
                          step={1}
                          aria-invalid={Boolean(attemptedSteps[1] && currentStepErrors["nights"])}
                          aria-describedby={describedBy("nights")}
                          value={Number.isFinite(r.nights) ? r.nights : ""}
                          onChange={(e) =>
                            set({ nights: e.target.value === "" ? NaN : Number(e.target.value) })
                          }
                        />
                      </div>
                    )}
                    <div className="sr-nights-meta">
                      <p className="fine-print">1 month = 28 nights</p>
                      {!r.flexibleDates && checkoutText && (
                        <p className="sr-checkout" aria-live="polite">
                          Checkout: {checkoutText}
                        </p>
                      )}
                    </div>
                    {stepErr("nights")}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="sr-fields">
                  <div className="sr-field">
                    <label className="field-label" htmlFor="sr-guests">
                      Guests <span className="sr-req">*</span>
                    </label>
                    <Input
                      id="sr-guests"
                      data-field="guests"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={12}
                      step={1}
                      aria-invalid={Boolean(attemptedSteps[2] && currentStepErrors["guests"])}
                      aria-describedby={describedBy("guests")}
                      value={Number.isFinite(r.guests) ? r.guests : ""}
                      onChange={(e) =>
                        set({ guests: e.target.value === "" ? NaN : Number(e.target.value) })
                      }
                    />
                    {stepErr("guests")}
                  </div>

                  <div className="sr-field">
                    <label className="field-label" htmlFor="sr-purpose">
                      What brings you here? <span className="sr-req">*</span>
                    </label>
                    <Select value={r.purpose} onValueChange={(v) => set({ purpose: v })}>
                      <SelectTrigger
                        id="sr-purpose"
                        data-field="purpose"
                        className="sr-select-trigger"
                        aria-invalid={Boolean(attemptedSteps[2] && currentStepErrors["purpose"])}
                        aria-describedby={describedBy("purpose")}
                      >
                        <SelectValue placeholder="Select one" />
                      </SelectTrigger>
                      <SelectContent className="cust-select-menu">
                        {requestPurposes.map((p) => (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {stepErr("purpose")}
                  </div>

                  <div className="sr-row">
                    <div className="sr-field">
                      <label className="field-label" htmlFor="sr-stay">
                        Stay type <span className="sr-req">*</span>
                      </label>
                      <Select value={r.category} onValueChange={(v) => set({ category: v })}>
                        <SelectTrigger
                          id="sr-stay"
                          data-field="stay"
                          className="sr-select-trigger"
                          aria-invalid={Boolean(attemptedSteps[2] && currentStepErrors["stay"])}
                          aria-describedby={describedBy("stay")}
                        >
                          <SelectValue placeholder="Select one" />
                        </SelectTrigger>
                        <SelectContent className="cust-select-menu">
                          {stayCategories.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="sr-field">
                      <label className="field-label" htmlFor="sr-accommodation">
                        Accommodation
                      </label>
                      <Select
                        value={r.accommodation}
                        onValueChange={(v) => set({ accommodation: v })}
                      >
                        <SelectTrigger
                          id="sr-accommodation"
                          data-field="accommodation"
                          className="sr-select-trigger"
                        >
                          <SelectValue placeholder="Select one" />
                        </SelectTrigger>
                        <SelectContent className="cust-select-menu">
                          {accommodationTypes.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {stepErr("stay")}
                </div>
              )}

              {step === 3 && (
                <div className="sr-fields sr-fields--stack">
                  <div data-field="budget" tabIndex={-1}>
                    <BudgetFields
                      idPrefix="sr-budget"
                      value={r.budget}
                      nights={Number.isInteger(r.nights) ? r.nights : undefined}
                      guests={Number.isInteger(r.guests) ? r.guests : 1}
                      units={validUnits}
                      onChange={(budget) => set({ budget })}
                      showTotal={false}
                      showError={Boolean(attemptedSteps[3])}
                    />
                  </div>
                  {stepErr("budget")}

                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={r.lowDeposit}
                      onChange={(e) => set({ lowDeposit: e.target.checked })}
                    />
                    I’d prefer low-deposit options
                  </label>

                  <div className="sr-amenity-box">
                    <div className="sr-amenity-box-head">
                      <span className="field-label">Amenities</span>
                      <a href="#amenities" className="sr-edit-link" onClick={scrollToAmenities}>
                        Edit
                      </a>
                    </div>
                    <SelectedAmenityGroups amenities={r.amenities} onRemove={removeAmenity} />
                  </div>

                  <details className="sr-more">
                    <summary>More details (optional)</summary>

                    <fieldset className="sr-more-group">
                      <legend>Budget & deposit</legend>
                      <label className="field-label" htmlFor="sr-max-deposit">
                        Maximum refundable deposit (₹, optional)
                        <Input
                          id="sr-max-deposit"
                          data-field="deposit"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          aria-invalid={Boolean(attemptedSteps[3] && currentStepErrors["deposit"])}
                          aria-describedby={describedBy("deposit")}
                          value={r.maxDeposit}
                          onChange={(e) => set({ maxDeposit: e.target.value })}
                        />
                      </label>
                      {stepErr("deposit")}
                      <div className="sr-row">
                        <label className="field-label" htmlFor="sr-total-budget">
                          Total budget for the stay (₹, optional)
                          <Input
                            id="sr-total-budget"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={r.budget.total}
                            onChange={(e) =>
                              set({ budget: { ...r.budget, total: e.target.value } })
                            }
                          />
                        </label>
                        <label className="field-label" htmlFor="sr-units">
                          Rooms / beds needed (optional)
                          <Input
                            id="sr-units"
                            data-field="units"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            aria-invalid={Boolean(attemptedSteps[3] && currentStepErrors["units"])}
                            aria-describedby={describedBy("units")}
                            value={r.units}
                            onChange={(e) => set({ units: e.target.value })}
                          />
                        </label>
                      </div>
                      {stepErr("units")}
                    </fieldset>

                    <fieldset className="sr-more-group">
                      <legend>Meals & other needs</legend>
                      <label className="field-label" htmlFor="sr-meal">
                        Meals
                        <Select
                          value={r.meal || SR_OPTIONAL_NONE}
                          onValueChange={(v) => set({ meal: v === SR_OPTIONAL_NONE ? "" : v })}
                        >
                          <SelectTrigger id="sr-meal" className="sr-select-trigger">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="cust-select-menu">
                            <SelectItem value={SR_OPTIONAL_NONE}>No preference</SelectItem>
                            {mealPreferences.map((x) => (
                              <SelectItem key={x} value={x}>
                                {x}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>
                      <fieldset>
                        <legend className="field-label">Other needs</legend>
                        <div className="sr-essentials-grid">
                          {essentials.map((x) => (
                            <label key={x} className="checkbox-label">
                              <input
                                type="checkbox"
                                checked={r.essentials.includes(x)}
                                onChange={() => toggleEssential(x)}
                              />
                              {x}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    </fieldset>

                    <fieldset className="sr-more-group">
                      <legend>Arrival & notes</legend>
                      <div className="sr-row">
                        <label className="field-label" htmlFor="sr-segment">
                          I am a
                          <Select
                            value={r.segment || SR_OPTIONAL_NONE}
                            onValueChange={(v) => set({ segment: v === SR_OPTIONAL_NONE ? "" : v })}
                          >
                            <SelectTrigger id="sr-segment" className="sr-select-trigger">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="cust-select-menu">
                              <SelectItem value={SR_OPTIONAL_NONE}>Prefer not to say</SelectItem>
                              {segments.map((s) => (
                                <SelectItem key={s} value={s}>
                                  {s}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </label>
                        <label className="field-label" htmlFor="sr-arrival-time">
                          Expected arrival time
                          <Input
                            id="sr-arrival-time"
                            type="time"
                            value={r.arrival}
                            onChange={(e) => set({ arrival: e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="field-label" htmlFor="sr-landmark">
                        Workplace, college or landmark
                        <Input
                          id="sr-landmark"
                          maxLength={80}
                          value={r.landmark}
                          onChange={(e) => set({ landmark: e.target.value })}
                        />
                      </label>
                      <label className="field-label" htmlFor="sr-notes">
                        Notes
                        <Textarea
                          id="sr-notes"
                          maxLength={300}
                          value={r.notes}
                          onChange={(e) => set({ notes: e.target.value })}
                          placeholder="Anything that helps us shortlist"
                        />
                      </label>
                      <p className="fine-print">
                        Please don’t share medical, financial or other sensitive details here.
                      </p>
                    </fieldset>
                  </details>
                </div>
              )}

              {step === 4 && (
                <div className="sr-review">
                  <section className="sr-review-group" aria-labelledby="rev-1">
                    <div className="sr-review-head">
                      <h3 id="rev-1">Where and when</h3>
                      <button
                        type="button"
                        className="sr-edit-link"
                        aria-label="Edit Where and when"
                        onClick={() => editFromReview(1)}
                      >
                        Edit
                      </button>
                    </div>
                    <dl>
                      <div>
                        <dt>Area</dt>
                        <dd>{r.area || "—"}</dd>
                      </div>
                      <div>
                        <dt>Arrival date</dt>
                        <dd>
                          {r.flexibleDates
                            ? "My dates are flexible"
                            : formatDisplayDate(r.from) || "—"}
                        </dd>
                      </div>
                      {!r.flexibleDates && checkoutText && (
                        <div>
                          <dt>Checkout</dt>
                          <dd>{checkoutText}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Nights</dt>
                        <dd>
                          {r.nights} nights{r.nights === 28 ? " (1 month)" : ""}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <section className="sr-review-group" aria-labelledby="rev-2">
                    <div className="sr-review-head">
                      <h3 id="rev-2">Who and why</h3>
                      <button
                        type="button"
                        className="sr-edit-link"
                        aria-label="Edit Who and why"
                        onClick={() => editFromReview(2)}
                      >
                        Edit
                      </button>
                    </div>
                    <dl>
                      <div>
                        <dt>Guests</dt>
                        <dd>{r.guests}</dd>
                      </div>
                      <div>
                        <dt>Purpose</dt>
                        <dd>{purposeLabel || "—"}</dd>
                      </div>
                      <div>
                        <dt>Stay type</dt>
                        <dd>{[r.category, r.accommodation].filter(Boolean).join(" · ") || "—"}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="sr-review-group" aria-labelledby="rev-3">
                    <div className="sr-review-head">
                      <h3 id="rev-3">Budget and extras</h3>
                      <button
                        type="button"
                        className="sr-edit-link"
                        aria-label="Edit Budget and extras"
                        onClick={() => editFromReview(3)}
                      >
                        Edit
                      </button>
                    </div>
                    <dl>
                      <div>
                        <dt>Budget</dt>
                        <dd>{dailyBudgetSummary || "No preference"}</dd>
                      </div>
                      {depositSummary && (
                        <div>
                          <dt>Deposit</dt>
                          <dd>{depositSummary}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Amenities</dt>
                        <dd>
                          <SelectedAmenityGroups amenities={r.amenities} />
                        </dd>
                      </div>
                      {(r.meal ||
                        r.essentials.length > 0 ||
                        r.segment ||
                        r.landmark ||
                        r.notes ||
                        r.budget.total ||
                        r.units ||
                        r.arrival) && (
                        <div>
                          <dt>More details</dt>
                          <dd>
                            {[
                              r.meal,
                              r.essentials.join(", "),
                              r.segment,
                              r.units ? `${r.units} room/bed(s)` : "",
                              r.budget.total
                                ? `Total ₹${Number(r.budget.total).toLocaleString("en-IN")}`
                                : "",
                              r.arrival ? `Arrive ${r.arrival}` : "",
                              r.landmark,
                              r.notes,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </section>
                </div>
              )}

              {step === 4 && copied === "fallback" && (
                <div className="sr-copy-fallback" role="region" aria-label="Copy request text">
                  <p className="fine-print">Copy unavailable — use WhatsApp</p>
                  <Textarea
                    ref={fallbackCopyRef}
                    readOnly
                    rows={4}
                    value={messageText}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
              )}
            </form>

            <div className="sr-card-foot" data-step={step}>
              {step < 4 ? (
                <Fragment key="step-actions">
                  {(step > 1 || returnToReview) && (
                    <button type="button" className="sr-btn-text" onClick={handleBack}>
                      Back
                    </button>
                  )}
                  <button type="submit" form="sr-step-form" className="sr-btn-primary">
                    {returnToReview ? "Continue to review" : "Continue"}
                  </button>
                </Fragment>
              ) : (
                <Fragment key="send-actions">
                  <div className="sr-estimate-box">
                    {estTotal ? (
                      <p className="sr-estimate-amount">
                        Estimated total: <strong>{estTotal.label}</strong>
                      </p>
                    ) : (
                      <p className="sr-estimate-amount">
                        Estimated total:{" "}
                        <strong>
                          {r.budget.band === "flexible" ? "Flexible / not sure" : "No preference"}
                        </strong>
                      </p>
                    )}
                    <p className="sr-disclaimer">
                      A preference only — not a quote, price or availability.
                    </p>
                  </div>
                  <button type="button" className="sr-btn-text" onClick={handleBack}>
                    Back
                  </button>
                  <button type="button" className="sr-btn-link" onClick={copyRequest}>
                    {copied === "copied" ? "Copied" : "Copy my request"}
                  </button>
                  {save.status !== "saved" ? (
                    <div className="sr-contact">
                      <label className="field-label" htmlFor="sr-contact-name">
                        Your name
                      </label>
                      <Input
                        id="sr-contact-name"
                        autoComplete="name"
                        value={contact.name}
                        aria-invalid={contactAttempted && Boolean(contactProblems["name"])}
                        aria-describedby={
                          contactAttempted && contactProblems["name"]
                            ? "sr-contact-name-error"
                            : undefined
                        }
                        onChange={(e) => setContact({ ...contact, name: e.target.value })}
                      />
                      {contactAttempted && contactProblems["name"] && (
                        <p id="sr-contact-name-error" className="validation-error">
                          {contactProblems["name"]}
                        </p>
                      )}
                      <label className="field-label" htmlFor="sr-contact-phone">
                        Phone (WhatsApp)
                      </label>
                      <Input
                        id="sr-contact-phone"
                        type="tel"
                        autoComplete="tel"
                        inputMode="tel"
                        value={contact.phone}
                        aria-invalid={contactAttempted && Boolean(contactProblems["phone"])}
                        aria-describedby={
                          contactAttempted && contactProblems["phone"]
                            ? "sr-contact-phone-error"
                            : undefined
                        }
                        onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                      />
                      {contactAttempted && contactProblems["phone"] && (
                        <p id="sr-contact-phone-error" className="validation-error">
                          {contactProblems["phone"]}
                        </p>
                      )}
                      <label className="sr-consent">
                        <input
                          type="checkbox"
                          checked={contact.consent}
                          onChange={(e) => setContact({ ...contact, consent: e.target.checked })}
                        />
                        <span>TOLIV may store this request and contact me about it.</span>
                      </label>
                      {contactAttempted && contactProblems["consent"] && (
                        <p className="validation-error">{contactProblems["consent"]}</p>
                      )}
                      {save.status === "error" && (
                        <p role="alert" className="validation-error">
                          Your request wasn’t saved: {save.error} Please try again.
                        </p>
                      )}
                      <button
                        type="button"
                        className="sr-btn-primary sr-send"
                        onClick={() => void handleSaveRequest()}
                        disabled={save.status === "saving"}
                      >
                        {save.status === "saving" ? "Submitting…" : "Submit request"}
                      </button>
                    </div>
                  ) : (
                    <Fragment>
                      <p role="status" className="sr-saved">
                        <Check aria-hidden /> Request received · reference{" "}
                        <strong>{save.reference}</strong>. Our team will follow up.
                      </p>
                      <form
                        id="sr-wa-form"
                        className="sr-wa-form"
                        action="https://wa.me/918307396042"
                        method="get"
                        target="_blank"
                        onSubmit={handleWhatsAppSubmit}
                      >
                        <input type="hidden" name="text" value={messageText} />
                        <button type="submit" className="sr-btn-primary sr-send">
                          Continue on WhatsApp
                        </button>
                      </form>
                      <p className="fine-print sr-send-note" aria-live="polite">
                        Optional: opens WhatsApp with your request written out. Nothing is sent
                        until you press send there.
                      </p>
                    </Fragment>
                  )}
                </Fragment>
              )}
            </div>
          </div>
        </section>

        <section className="page-width sr-section" aria-labelledby="who">
          <span className="eyebrow">WHO IT’S FOR</span>
          <h2 id="who">Whatever the reason, there’s a stay for it.</h2>
          <ul className="sr-chips">
            {requestPurposes
              .filter((p) => p.slug !== "other")
              .map((p) => (
                <li key={p.slug}>
                  <button
                    type="button"
                    aria-pressed={r.purpose === p.slug}
                    onClick={() => {
                      set({ purpose: p.slug });
                      scrollToForm();
                    }}
                  >
                    {p.label}
                  </button>
                </li>
              ))}
          </ul>
        </section>

        <section className="page-width sr-section sr-deposit" aria-labelledby="deposit-h">
          <span className="eyebrow">LOW-DEPOSIT OPTIONS</span>
          <h2 id="deposit-h">Move in with less. Live with more.</h2>
          <div className="sr-deposit-grid">
            <p>
              Moving for a few weeks shouldn’t mean locking up a big deposit. Tell us you’d prefer a
              low deposit — and the most you’re comfortable with — and the team will look for
              options that fit.
            </p>
            <ul>
              <li>
                <Check aria-hidden />
                Low-deposit options are available at selected properties, depending on the property
                and your dates.
              </li>
              <li>
                <Check aria-hidden />
                Any deposit amount is stated in your written quote before you decide — we don’t
                promise a fixed or zero deposit.
              </li>
              <li>
                <Check aria-hidden />
                Refund terms for any refundable deposit are confirmed with you separately, in
                writing.
              </li>
            </ul>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                set({ lowDeposit: true });
                scrollToForm();
              }}
            >
              Ask for low-deposit options <ArrowRight aria-hidden />
            </Button>
          </div>
        </section>

        <section className="page-width sr-section" id="amenities" aria-labelledby="amenities-h">
          <span className="eyebrow">AMENITIES</span>
          <h2 id="amenities-h" tabIndex={-1}>
            Everything you need for everyday life.
          </h2>
          <p className="sr-lede sr-amenity-instruction">
            Tap what matters to you: once for <strong>Must have</strong>, again for{" "}
            <strong>Nice to have</strong>, again to clear. These are your preferences — what each
            property actually includes is confirmed with you before you book.
          </p>
          <ul className="sr-amenity-legend" aria-label="Amenity chip states">
            <li>
              <span className="sr-amenity-chip" data-priority="none">
                <span>Tap</span>
              </span>
            </li>
            <li>
              <span className="sr-amenity-chip" data-priority="must">
                <span>Tap once</span>
                <em className="sr-chip-badge">Must have</em>
              </span>
            </li>
            <li>
              <span className="sr-amenity-chip" data-priority="nice">
                <span>Tap twice</span>
                <em className="sr-chip-badge">Nice to have</em>
              </span>
            </li>
          </ul>
          <ul className="sr-amenity-chips">
            {allAmenities.map((a) => {
              const pr = r.amenities[a.id];
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    className="sr-amenity-chip"
                    data-priority={pr ?? "none"}
                    aria-pressed={Boolean(pr)}
                    aria-label={`${a.label}${pr === "must" ? ", must have" : pr === "nice" ? ", nice to have" : ""}`}
                    onClick={() => set({ amenities: cycleAmenity(r.amenities, a.id) })}
                  >
                    <span>{a.label}</span>
                    {pr && (
                      <em className="sr-chip-badge">
                        {pr === "must" ? "Must have" : "Nice to have"}
                      </em>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="fine-print sr-amenity-note">
            Available at selected properties. No amenity is included everywhere. Selected amenities
            go into your WhatsApp request so the team can shortlist accordingly.
          </p>
        </section>

        <section className="page-width sr-section" aria-labelledby="types">
          <span className="eyebrow">TYPES OF STAY</span>
          <h2 id="types">Tell us how you like to live.</h2>
          <div className="sr-types">
            <div>
              <h3>Stay type</h3>
              <p>{stayCategories.slice(0, 3).join(" · ")}</p>
            </div>
            <div>
              <h3>Accommodation</h3>
              <p>{accommodationTypes.slice(0, 8).join(" · ")}</p>
            </div>
            <div>
              <h3>Family-friendly</h3>
              <p>
                Share it as a preference. Suitability is confirmed by the team; it is not a promise
                that one is available.
              </p>
            </div>
          </div>
        </section>

        <section className="page-width sr-section" id="how" aria-labelledby="how-h">
          <span className="eyebrow">HOW IT WORKS</span>
          <h2 id="how-h">Three simple steps.</h2>
          <ol className="sr-steps">
            <li>
              <strong>1</strong>
              <h3>Tell us your needs</h3>
              <p>Area, dates, guests, purpose and budget — a minute or two.</p>
            </li>
            <li>
              <strong>2</strong>
              <h3>Our team curates options</h3>
              <p>People, not an algorithm, shortlist stays that could fit.</p>
            </li>
            <li>
              <strong>3</strong>
              <h3>Confirm availability and quote</h3>
              <p>You get the complete price and terms before deciding anything.</p>
            </li>
          </ol>
        </section>

        <section className="page-width sr-section sr-privacy" id="privacy">
          <ShieldCheck aria-hidden />
          <div>
            <h2>Your details stay with you.</h2>
            <p>
              This page doesn’t ask for your name, phone or login, and keeps nothing about you in
              its address. Your request only reaches TOLIV if you send it from WhatsApp yourself.
              Budgets are preferences, not quotes; availability and prices are always confirmed by
              the team.
            </p>
          </div>
        </section>
      </main>

      <footer className="page-width sr-footer">
        <span className="brand-row">
          <BrandLogo size="sm" />
          <span>· Bengaluru</span>
        </span>
        <a href="#privacy">Privacy</a>
      </footer>
    </div>
  );
}
