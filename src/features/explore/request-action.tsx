import { useRef, useState } from "react";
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
import { contactErrors, newSubmissionKey, submitEnquiry } from "@/features/enquiries/api";
import { stayEnquiryPayload } from "./request-payload";
import { contactLink, type SearchValues, type Stay } from "./inventory";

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
  const [contact, setContact] = useState({ name: "", phone: "", consent: false });
  const [attempted, setAttempted] = useState(false);
  const [save, setSave] = useState<{
    status: "idle" | "saving" | "saved" | "error";
    reference: string;
    error: string;
  }>({ status: "idle", reference: "", error: "" });
  const key = useRef("");
  const problems = contactErrors(contact);

  const submit = async () => {
    setAttempted(true);
    if (Object.keys(problems).length || save.status === "saving") return;
    if (!key.current) key.current = newSubmissionKey();
    setSave({ status: "saving", reference: "", error: "" });
    try {
      const { enquiry } = await submitEnquiry(
        stayEnquiryPayload(stay, search, contact, key.current, purpose),
      );
      setSave({ status: "saved", reference: enquiry.id.slice(-6).toUpperCase(), error: "" });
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
        className={className}
        onClick={() => {
          if (error) {
            onInvalid?.();
            return;
          }
          setOpen(true);
        }}
      >
        Request this stay <ArrowRight />
      </Button>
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
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
              noValidate
            >
              <label className="field-label" htmlFor="request-name">
                Your name
              </label>
              <Input
                id="request-name"
                autoComplete="name"
                value={contact.name}
                aria-invalid={attempted && Boolean(problems["name"])}
                onChange={(e) => setContact({ ...contact, name: e.target.value })}
              />
              {attempted && problems["name"] && (
                <p className="validation-error">{problems["name"]}</p>
              )}
              <label className="field-label" htmlFor="request-phone">
                Phone (WhatsApp)
              </label>
              <Input
                id="request-phone"
                type="tel"
                autoComplete="tel"
                value={contact.phone}
                aria-invalid={attempted && Boolean(problems["phone"])}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              />
              {attempted && problems["phone"] && (
                <p className="validation-error">{problems["phone"]}</p>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={contact.consent}
                  onChange={(e) => setContact({ ...contact, consent: e.target.checked })}
                />
                TOLIV may store this request and contact me about it.
              </label>
              {attempted && problems["consent"] && (
                <p className="validation-error">{problems["consent"]}</p>
              )}
              {save.status === "error" && (
                <p role="alert" className="validation-error">
                  Your request wasn’t saved: {save.error} Please try again.
                </p>
              )}
              <Button type="submit" disabled={save.status === "saving"}>
                {save.status === "saving" ? "Submitting…" : "Submit request"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
