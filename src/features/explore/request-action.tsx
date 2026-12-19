import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  contactErrors,
  enquiryReference,
  newSubmissionKey,
  submitEnquiry,
} from "@/features/enquiries/api";
import { fetchSession } from "@/features/auth/api";
import { stayEnquiryPayload } from "./request-payload";
import { contactLink, type SearchValues, type Stay } from "./inventory";

/**
 * Authentic WhatsApp mark — speech bubble + telephone glyph, monochrome white,
 * transparent background (no coloured badge/circle). Inline SVG, no dependency.
 * fill=currentColor so it inherits the button's white text colour.
 */
function WhatsAppMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      style={{ width: 20, height: 20 }}
    >
      <path d="M.057 24l1.687-6.163a11.867 11.867 0 0 1-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 0 1 8.413 3.488 11.824 11.824 0 0 1 3.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 0 1-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 0 0 1.511 5.26l-.999 3.648 3.776-.99zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.876 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
    </svg>
  );
}

export function RequestAction({
  stay,
  search,
  error = "",
  onInvalid,
  className = "",
  purpose = "",
  funding = "",
  allowance,
}: {
  stay?: Stay;
  search?: SearchValues;
  error?: string;
  onInvalid?: () => void;
  className?: string;
  purpose?: string;
  funding?: string;
  allowance?: number;
}) {
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState({ name: "", phone: "", consent: true });
  const [attempted, setAttempted] = useState(false);
  const [save, setSave] = useState<{
    status: "idle" | "saving" | "saved" | "error";
    reference: string;
    error: string;
  }>({ status: "idle", reference: "", error: "" });
  const key = useRef("");
  const problems = contactErrors(contact);
  // Signed-in users request with their account details so enquiries never
  // diverge from the profile; fields the account lacks stay editable.
  const [account, setAccount] = useState<{ name: string; phone: string } | null>(null);
  useEffect(() => {
    let live = true;
    void fetchSession().then((s) => {
      if (!live || s.status !== "authenticated") return;
      setAccount({ name: s.user.name?.trim() ?? "", phone: s.user.phone?.trim() ?? "" });
    });
    return () => {
      live = false;
    };
  }, []);
  const accountComplete =
    account !== null &&
    Object.keys(contactErrors({ ...account, consent: true })).length === 0;
  const [inline, setInline] = useState(false);

  const submit = async (override?: { name: string; phone: string; consent: boolean }) => {
    const details = override ?? contact;
    setAttempted(true);
    if (Object.keys(contactErrors(details)).length || save.status === "saving") return;
    if (!key.current) key.current = newSubmissionKey();
    setSave({ status: "saving", reference: "", error: "" });
    try {
      const { enquiry } = await submitEnquiry(
        stayEnquiryPayload(stay, search, details, key.current, purpose),
      );
      setSave({ status: "saved", reference: enquiryReference(enquiry), error: "" });
    } catch (err) {
      setSave({
        status: "error",
        reference: "",
        error: err instanceof Error ? err.message : "Something went wrong.",
      });
    }
  };

  const onOpenChange = (value: boolean) => {
    setOpen(value);
    // A request reopened after saving is a new request.
    if (!value && save.status === "saved") {
      key.current = "";
      setSave({ status: "idle", reference: "", error: "" });
      setAttempted(false);
    }
  };

  return (
    <>
      <Button
        variant="cta"
        className={className}
        onClick={() => {
          if (error) {
            onInvalid?.();
            return;
          }
          if (accountComplete && account) {
            if (save.status === "saved") {
              key.current = "";
            }
            setInline(true);
            void submit({ ...account, consent: true });
            return;
          }
          if (account) {
            setContact((c) => ({
              ...c,
              name: account.name || c.name,
              phone: account.phone || c.phone,
            }));
          }
          setOpen(true);
        }}
        disabled={inline && save.status === "saving"}
      >
        {inline && save.status === "saving" ? "Submitting…" : "Request this stay"}{" "}
        <WhatsAppMark />
      </Button>
      {inline && save.status === "saved" && (
        <div className="grid gap-2 pt-2">
          <p role="status" className="flex items-center gap-2 text-sm">
            <Check aria-hidden className="h-4 w-4" />
            Request received · reference <strong>{save.reference}</strong>
          </p>
          <Button variant="outline" asChild>
            <a
              href={contactLink(stay, search, purpose, funding, allowance)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Continue on WhatsApp (optional) <ArrowRight />
            </a>
          </Button>
        </div>
      )}
      {inline && save.status === "error" && (
        <p role="alert" className="validation-error pt-2">
          Your request wasn’t saved: {save.error} Please try again.
        </p>
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{stay ? `Request ${stay.name}` : "Request a stay"}</DialogTitle>
            <DialogDescription>
              We store your request so our team can follow up. Rates and availability are confirmed
              for your dates; this is not a booking.
            </DialogDescription>
          </DialogHeader>
          {save.status === "saved" ? (
            <div className="grid gap-3">
              <p role="status" className="flex items-center gap-2">
                <Check aria-hidden className="h-4 w-4" />
                Request received · reference <strong>{save.reference}</strong>
              </p>
              <Button variant="outline" asChild>
                <a
                  href={contactLink(stay, search, purpose, funding, allowance)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Continue on WhatsApp (optional) <ArrowRight />
                </a>
              </Button>
            </div>
          ) : (
            <form
              className="grid gap-4 pt-1"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
              noValidate
            >
              <div className="grid gap-1.5">
                <label className="text-sm font-medium leading-none" htmlFor="request-name">
                  Your name
                </label>
                <Input
                  id="request-name"
                  autoComplete="name"
                  value={contact.name}
                  readOnly={Boolean(account?.name)}
                  aria-invalid={attempted && Boolean(problems["name"])}
                  onChange={(e) => setContact({ ...contact, name: e.target.value })}
                />
                {attempted && problems["name"] && (
                  <p className="validation-error">{problems["name"]}</p>
                )}
              </div>
              <div className="grid gap-1.5">
                <label className="text-sm font-medium leading-none" htmlFor="request-phone">
                  Phone (WhatsApp)
                </label>
                <Input
                  id="request-phone"
                  type="tel"
                  autoComplete="tel"
                  value={contact.phone}
                  readOnly={Boolean(account?.phone)}
                  aria-invalid={attempted && Boolean(problems["phone"])}
                  onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                />
                {attempted && problems["phone"] && (
                  <p className="validation-error">{problems["phone"]}</p>
                )}
              </div>
              <div className="grid gap-2.5 pt-1">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  By submitting, TOLIV may store this request and contact you about it.
                </p>
                {save.status === "error" && (
                  <p role="alert" className="validation-error">
                    Your request wasn’t saved: {save.error} Please try again.
                  </p>
                )}
                <Button type="submit" disabled={save.status === "saving"}>
                  {save.status === "saving" ? "Submitting…" : "Submit request"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
