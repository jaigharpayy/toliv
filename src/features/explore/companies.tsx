import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Users,
  ClipboardCheck,
  Moon,
  IndianRupee,
  WalletCards,
} from "lucide-react";
import { OptionSelect } from "./zone-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addNights, dateError, money, buildWhatsAppUrl, stayConfig } from "./inventory";
export function CompaniesPage() {
  const [from, setFrom] = useState("");
  const [duration, setDuration] = useState(14);
  const [allowance, setAllowance] = useState("");
  const [funding, setFunding] = useState("Employer sponsored");
  const [ready, setReady] = useState(false);
  const to = from ? addNights(from, duration) : "";
  const error = from ? dateError(from, to) : "";
  const href = buildWhatsAppUrl({
    from,
    to,
    nights: duration,
    journey: `Company relocation · ${funding}`,
    ...(allowance ? { budget: allowance } : {}),
  });
  const allowanceError =
    allowance !== "" && (!Number.isFinite(Number(allowance)) || Number(allowance) < 0);
  const validation =
    dateError(from, to) ||
    (Number.isInteger(duration) ? "" : "Choose 5–28 whole nights.") ||
    (allowanceError ? "Enter a valid non-negative total budget." : "");
  return (
    <>
      <section className="company-hero page-width">
        <div>
          <span className="eyebrow">
            <Building2 /> TOLIV FOR HR & PEOPLE OPS
          </span>
          <h1>Give every new joiner a softer landing.</h1>
          <p>
            Propose a 14-night starting point, an allowance and an employee-led choice of location
            and dates. Room arrangements and sponsorship need approval before anyone commits.
          </p>
          <div className="hero-actions">
            <Button size="lg" asChild>
              <Link to="/relocate">
                Plan the employee journey <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
        <div className="company-value">
          <article>
            <Users />
            <h2>Employee-led choices</h2>
            <p>Explore public properties or localities and collect requirements for a quote.</p>
          </article>
          <article>
            <CalendarDays />
            <h2>Proposed arrival dates</h2>
            <p>
              Start with 14 nights. Public PG pages advertise 1–12 months, so shorter requests
              require confirmation.
            </p>
          </article>
          <article>
            <ClipboardCheck />
            <h2>Approval before commitment</h2>
            <p>
              Confirm the exact quote, deposit and sponsorship with TOLIV and your employer. No
              automatic approvals.
            </p>
          </article>
        </div>
      </section>
      <section className="company-config page-width">
        <div>
          <span className="eyebrow">PROPOSED COMPANY PLAN</span>
          <h2>Set the starting point.</h2>
          <p>
            This local outline does not create a company account, policy, invite or submission. No
            employee names or contact details are collected.
          </p>
        </div>
        <div className="cohort-form framed-tool modern-form">
          <label className="field-label">
            Proposed arrival
            <span className="input-icon">
              <CalendarDays aria-hidden />
              <Input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setReady(false);
                }}
              />
            </span>
          </label>
          <label className="field-label">
            Duration (nights)
            <span className="input-icon">
              <Moon aria-hidden />
              <Input
                type="number"
                min="5"
                max="28"
                step="1"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
            </span>
            <span className="fine-print">1 month = 28 nights</span>
          </label>
          <OptionSelect
            label="Proposed funding"
            icon={WalletCards}
            options={["Employer sponsored", "Relocation allowance", "Employee pays"]}
            value={funding}
            onChange={(next) => {
              setFunding(next);
              setReady(false);
            }}
          />
          <label className="field-label">
            Proposed allowance, if applicable (₹)
            <span className="input-icon">
              <IndianRupee aria-hidden />
              <Input
                type="number"
                min="0"
                placeholder="To be agreed"
                value={allowance}
                onChange={(e) => {
                  setAllowance(e.target.value);
                  setReady(false);
                }}
              />
            </span>
          </label>
          {ready && validation && (
            <p className="validation-error" role="alert">
              {validation}
            </p>
          )}
          <Button variant="cta" asChild className="w-full">
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                setReady(true);
                if (validation) e.preventDefault();
              }}
            >
              Discuss with TOLIV <ArrowRight />
            </a>
          </Button>
        </div>
      </section>
      <section className="company-bottom page-width mt-10">
        <div>
          <h2>See what your new joiner sees.</h2>
          <p>
            Location and date choice, proposed funding and an optional arrival checklist. No
            payments or reservations.
          </p>
        </div>
        <Button asChild>
          <Link to="/relocate">
            Open employee planner <ArrowRight />
          </Link>
        </Button>
      </section>
    </>
  );
}
