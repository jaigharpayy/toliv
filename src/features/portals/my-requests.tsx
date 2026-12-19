import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ROOM_OPTION_LABELS } from "@/features/admin/properties-api";
import { enquiryReference, fetchMyEnquiries, STAGE_LABELS } from "@/features/enquiries/api";

/** The signed-in customer's own stored stay requests (the API returns nothing else). */
export function MyRequests() {
  const query = useQuery({ queryKey: ["my-enquiries"], queryFn: fetchMyEnquiries });
  return (
    <section className="page-width account-page" aria-labelledby="my-requests">
      <h2 id="my-requests">My stay requests</h2>
      {query.isPending ? (
        <p role="status">Loading your requests…</p>
      ) : query.isError ? (
        <div role="alert">
          <p>We couldn’t load your requests. {query.error.message}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : query.data.enquiries.length === 0 ? (
        <p className="muted-copy">
          No requests yet. Requests you submit while signed in appear here.{" "}
          <Link to="/stay-request">Tell us what you need</Link>.
        </p>
      ) : (
        <ul className="grid gap-3">
          {query.data.enquiries.map((enquiry) => (
            <li key={enquiry.id} className="framed-tool">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong>{enquiry.property?.name ?? enquiry.preferredArea ?? "Stay request"}</strong>
                <span className="eyebrow">{STAGE_LABELS[enquiry.stage]}</span>
              </div>
              <p className="fine-print">
                Reference {enquiryReference(enquiry)} · submitted{" "}
                {new Date(enquiry.createdAt).toLocaleDateString("en-IN")}
                {enquiry.checkIn && enquiry.checkOut
                  ? ` · ${enquiry.checkIn} → ${enquiry.checkOut}`
                  : " · dates flexible"}
                {` · ${enquiry.guests} guest(s)`}
                {enquiry.roomOption ? ` · ${ROOM_OPTION_LABELS[enquiry.roomOption]}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
