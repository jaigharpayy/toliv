import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { RequestStayButton } from "./request-stay-button";
import { CityTypingLabel } from "./city-typing-label";
import {
  ArrowRight,
  Heart,
  Search,
  BriefcaseBusiness,
  MapPin,
  MessageCircle,
  X,
  ArrowLeftRight,
  Building2,
  Minus,
  Plus,
  CalendarDays,
  Compass,
  ShieldCheck,
  HousePlus,
  Route,
  UsersRound,
  UserRound,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { fetchSession, signOut, type SessionUser } from "@/features/auth/api";
import { ROLE_TO_PORTAL, PORTALS } from "@/features/auth/portals";
import { RequestAction } from "./request-action";
import { useDemo } from "./demo-state";
import { money, contactLink, type Stay, type SearchValues, searchDefaults } from "./inventory";

function useExploreSession() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checked, setChecked] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    void fetchSession().then((s) => {
      setUser(s.status === "authenticated" ? s.user : null);
      setChecked(true);
    });
  }, []);
  const logout = useCallback(async () => {
    await signOut();
    setUser(null);
    void navigate({ to: "/login", replace: true });
  }, [navigate]);
  return { user, checked, logout };
}

export function ExploreShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { state, storageError } = useDemo();
  const { user: sessionUser, checked: sessionChecked, logout } = useExploreSession();
  const [menu, setMenu] = useState(false);
  const [support, setSupport] = useState(false);
  // Close the mobile navigation Sheet on route change. The Sheet itself handles
  // focus-trapping, Escape, scroll-locking and focus restoration.
  useEffect(() => {
    setMenu(false);
  }, [path]);
  // Also close it if the viewport grows to desktop while it is open.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 961px)");
    const onDesktop = () => {
      if (desktop.matches) setMenu(false);
    };
    desktop.addEventListener("change", onDesktop);
    return () => desktop.removeEventListener("change", onDesktop);
  }, []);
  return (
    <>
      <div className="demo-banner">A home for everything life brings next.</div>
      <header className="site-header">
        <div className="page-width header-inner">
          <Link to="/" className="brand-link" aria-label="TOLIV home">
            <BrandLogo />
          </Link>
          <nav className="desktop-nav" aria-label="Main navigation">
            <Button asChild variant="ghost" className={path === "/explore" ? "nav-active" : ""}>
              <Link to="/explore">
                <Compass size={18} /> Discover stays
              </Link>
            </Button>
            <Button asChild variant="ghost" className={path === "/relocate" ? "nav-active" : ""}>
              <Link to="/relocate">
                <CalendarDays size={18} /> Your first 14 days
              </Link>
            </Button>
            <Button asChild variant="ghost" className={path === "/companies" ? "nav-active" : ""}>
              <Link to="/companies">
                <Building2 size={18} /> For companies
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/explore/for-owners">
                <HousePlus size={18} /> List your space <ArrowRight />
              </Link>
            </Button>
          </nav>
          <div className="header-actions">
            <span className="city-label">
              <MapPin size={14} /> <CityTypingLabel />
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="desktop-only"
              asChild
              title="Saved stays"
            >
              <Link to="/explore/saved" aria-label={`Saved stays (${state.saved.length})`}>
                <Heart />
              </Link>
            </Button>
            {sessionChecked && sessionUser ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="desktop-only">
                    <UserRound /> My account <ChevronDown className="h-3 w-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to="/account" search={{ view: "profile" }}>
                      My Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/account" search={{ view: "password" }}>
                      Change Password
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/account" search={{ view: "preferences" }}>
                      Stay Preferences
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/account" search={{ view: "requests" }}>
                      My Stay Requests
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/explore/trips">My Trips</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/explore/saved">Saved Properties</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => void logout()}>
                    <LogOut className="h-4 w-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : sessionChecked ? (
              <Button variant="ghost" className="desktop-only" asChild>
                <Link to="/login" aria-label="Sign in or open your account">
                  <UserRound /> Sign in
                </Link>
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              className="menu-trigger"
              onClick={() => setMenu((open) => !open)}
              aria-label={menu ? "Close navigation" : "Open navigation"}
              aria-expanded={menu}
            >
              <span className="menu-toggle" aria-hidden="true">
                <span id="bar1" className="bars" />
                <span id="bar2" className="bars" />
                <span id="bar3" className="bars" />
              </span>
            </Button>
          </div>
          <Sheet open={menu} onOpenChange={setMenu}>
            <SheetContent
              side="right"
              className="site-menu-sheet"
              overlayClassName="site-menu-overlay"
            >
              <SheetHeader>
                <SheetTitle className="sr-only">Menu</SheetTitle>
              </SheetHeader>
              <nav id="mobile-menu" className="mobile-menu-links" aria-label="Menu">
                <Link
                  to="/explore"
                  className="mobile-menu-link"
                  data-active={path === "/explore"}
                  aria-current={path === "/explore" ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <Compass aria-hidden="true" />
                  <span>Discover stays</span>
                </Link>
                <Link
                  to="/explore/search"
                  search={searchDefaults}
                  className="mobile-menu-link"
                  data-active={path === "/explore/search"}
                  aria-current={path === "/explore/search" ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <Search aria-hidden="true" />
                  <span>Search stays</span>
                </Link>
                <Link
                  to="/journeys/$slug"
                  params={{ slug: "relocating-employee" }}
                  className="mobile-menu-link"
                  data-active={path.startsWith("/journeys/")}
                  aria-current={path.startsWith("/journeys/") ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <Route aria-hidden="true" />
                  <span>Relocation journey</span>
                </Link>
                <Link
                  to="/relocate"
                  className="mobile-menu-link"
                  data-active={path === "/relocate"}
                  aria-current={path === "/relocate" ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <CalendarDays aria-hidden="true" />
                  <span>Your first 14 days</span>
                </Link>
                <Link
                  to="/companies"
                  className="mobile-menu-link"
                  data-active={path === "/companies"}
                  aria-current={path === "/companies" ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <Building2 aria-hidden="true" />
                  <span>For companies</span>
                </Link>
                <Link
                  to="/explore/for-owners"
                  className="mobile-menu-link"
                  data-active={path === "/explore/for-owners"}
                  aria-current={path === "/explore/for-owners" ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <HousePlus aria-hidden="true" />
                  <span>List your space</span>
                </Link>
                {sessionUser ? (
                  <>
                    <Link
                      to="/account"
                      search={{ view: "profile" }}
                      className="mobile-menu-link"
                      data-active={path === "/account"}
                      aria-current={path === "/account" ? "page" : undefined}
                      onClick={() => setMenu(false)}
                    >
                      <UserRound aria-hidden="true" />
                      <span>My account</span>
                    </Link>
                    <Link
                      to="/explore/trips"
                      className="mobile-menu-link"
                      data-active={path.includes("/trips")}
                      aria-current={path.includes("/trips") ? "page" : undefined}
                      onClick={() => setMenu(false)}
                    >
                      <BriefcaseBusiness aria-hidden="true" />
                      <span>My trips</span>
                    </Link>
                    <button
                      type="button"
                      className="mobile-menu-link"
                      onClick={() => {
                        setMenu(false);
                        void logout();
                      }}
                    >
                      <LogOut aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    className="mobile-menu-link"
                    data-active={path === "/login"}
                    aria-current={path === "/login" ? "page" : undefined}
                    onClick={() => setMenu(false)}
                  >
                    <UserRound aria-hidden="true" />
                    <span>Sign in</span>
                  </Link>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </header>
      {storageError && (
        <p className="page-width notice" role="status">
          Your browser can’t save your plan. Selections will last only while this page stays open.
        </p>
      )}
      <main>{children}</main>
      <footer className="footer page-width">
        <div>
          <Link to="/" className="brand-link" aria-label="TOLIV home">
            <BrandLogo size="sm" />
          </Link>
          <p>A home for everything life brings next.</p>
        </div>
        <div className="footer-links">
          <Button variant="link" asChild>
            <a
              href={contactLink(undefined, undefined, "Support enquiry")}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={16} aria-hidden="true" /> Help & messages
            </a>
          </Button>
          <Button asChild variant="link">
            <Link to="/relocate">
              <Route size={16} aria-hidden="true" /> Relocation
            </Link>
          </Button>
          <Button asChild variant="link">
            <Link to="/companies">
              <Building2 size={16} aria-hidden="true" /> For companies
            </Link>
          </Button>
          <Button asChild variant="link">
            <Link to="/explore/corporate">
              <UsersRound size={16} aria-hidden="true" /> Project teams
            </Link>
          </Button>
          <Button asChild variant="link">
            <Link to="/explore/for-owners">
              <HousePlus size={16} aria-hidden="true" /> For owners
            </Link>
          </Button>
        </div>
        <p className="fine-print">
          Rates and availability confirmed for your dates. Public monthly PG guidance is not an
          exact TOLIV quote. Plans saved here are not sent to TOLIV.
        </p>
      </footer>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        <Link to="/explore" data-active={path === "/explore"}>
          <span className="nav-icon">
            <Search />
          </span>
          <span>TOLIV</span>
        </Link>
        <Link to="/explore/saved" data-active={path.includes("/saved")}>
          <span className="nav-icon">
            <Heart />
          </span>
          <span>Saved</span>
        </Link>
        {sessionUser ? (
          <Link to="/explore/trips" data-active={path.includes("/trips")}>
            <span className="nav-icon">
              <BriefcaseBusiness />
            </span>
            <span>Trips</span>
          </Link>
        ) : null}
        <Link
          to={sessionUser ? "/account" : "/login"}
          search={sessionUser ? { view: "profile" as const } : {}}
          data-active={path === "/account" || path === "/login"}
        >
          <span className="nav-icon">
            <UserRound />
          </span>
          <span>{sessionUser ? "Account" : "Sign in"}</span>
        </Link>
      </nav>
      <SupportDialog open={support} onOpenChange={setSupport} />
    </>
  );
}
export function SupportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Talk to TOLIV</DialogTitle>
          <DialogDescription>
            Confirm your dates, room requirements, quote and written terms directly with TOLIV.
          </DialogDescription>
        </DialogHeader>
        <p className="notice">
          Opening a contact link does not send a request. Review and send your message yourself in
          WhatsApp.
        </p>
        <Button asChild>
          <a href={contactLink(undefined)} target="_blank" rel="noopener noreferrer">
            Continue on WhatsApp <ArrowRight />
          </a>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
export function PropertyPhoto({
  stay,
  className = "",
  loading = "lazy",
}: {
  stay: Stay;
  className?: string;
  loading?: "lazy" | "eager";
}) {
  const photo = stay.images[0];
  const photoUrl = photo?.url;
  const [failed, setFailed] = useState(!photoUrl);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setFailed(!photoUrl);
    const img = imgRef.current;
    if (img && img.complete) {
      if (img.naturalWidth === 0) setFailed(true);
      else img.classList.add("is-loaded"); // already cached/decoded: no fade needed
    }
  }, [photoUrl]);
  return photoUrl && !failed ? (
    <img
      ref={imgRef}
      className={`${className} tl-img-fade`.trim()}
      src={photoUrl}
      alt={`${stay.name} — photo published by TOLIV`}
      loading={loading}
      decoding="async"
      onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
      onError={() => setFailed(true)}
    />
  ) : (
    <div className={`no-photo ${className}`}>
      <Building2 />
      <span>Photo unavailable</span>
    </div>
  );
}
export function StayCard({
  stay,
  search = searchDefaults,
  compare = false,
  onRequest,
}: {
  stay: Stay;
  search?: SearchValues;
  /** Show the compare toggle. Hidden by default on customer cards; pass true to reactivate. */
  compare?: boolean;
  /** When given, "Request this stay" runs this in-page action instead of opening the WhatsApp link. */
  onRequest?: () => void;
}) {
  const { state, toggleSaved, toggleCompare } = useDemo();
  const saved = state.saved.includes(stay.id),
    compared = state.compare.includes(stay.id);
  const monthlyPrice =
    stay.monthlyBand && stay.monthlyBand.every((price) => Number.isFinite(price) && price >= 0)
      ? { min: stay.monthlyBand[0], max: stay.monthlyBand[1] }
      : null;
  return (
    <article className="stay-card">
      <div className="stay-photo">
        <Link
          to="/explore/stay/$id"
          params={{ id: stay.id }}
          search={search}
          aria-label={`View ${stay.name}`}
        >
          <PropertyPhoto stay={stay} />
        </Link>
        <Button
          variant="secondary"
          size="icon"
          className={`save-button ${saved ? "is-saved" : ""}`}
          aria-label={`${saved ? "Unsave" : "Save"} ${stay.name}`}
          onClick={() => toggleSaved(stay.id)}
        >
          <Heart fill={saved ? "currentColor" : "none"} />
        </Button>
      </div>
      <div className="stay-card-body">
        <div className="stay-card-content">
          <Link
            className="stay-title"
            to="/explore/stay/$id"
            params={{ id: stay.id }}
            search={search}
          >
            {stay.name}
          </Link>
          <div className="stay-location">
            <MapPin size={12} />
            {stay.locality}
          </div>
          <div className="card-price">
            {monthlyPrice ? (
              <>
                <strong>
                  {monthlyPrice.min === monthlyPrice.max
                    ? money(monthlyPrice.min)
                    : `${money(monthlyPrice.min)}–${money(monthlyPrice.max)}`}
                </strong>
                <span>/ month</span>
              </>
            ) : (
              <strong>Price on request</strong>
            )}
          </div>
        </div>
        <div className={compare ? "card-actions" : "card-actions is-centered"}>
          {onRequest ? (
            <RequestStayButton onClick={onRequest} />
          ) : (
            <RequestStayButton href={contactLink(stay, search)} />
          )}
          {compare && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`${compared ? "Remove from" : "Add to"} compare ${stay.name}`}
              title="Compare stay"
              disabled={state.compare.length >= 3 && !compared}
              onClick={() => toggleCompare(stay.id)}
              className={`compare-button ${compared ? "text-primary border-primary" : ""}`}
            >
              <ArrowLeftRight />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
export function PriceBreakdown({ stay, count }: { stay: Stay; count: number }) {
  return (
    <div className="price-breakdown">
      {stay.monthlyBand && (
        <div>
          <span>{stay.monthlyTier} monthly PG tier</span>
          <span>
            {money(stay.monthlyBand[0])}–{money(stay.monthlyBand[1])}
          </span>
        </div>
      )}
      <div>
        <span>{count > 0 ? `${count}-night TOLIV quote` : "Exact TOLIV quote"}</span>
        <span>Confirm with TOLIV</span>
      </div>
      <div>
        <span>Deposit & inclusions</span>
        <span>Confirm with TOLIV</span>
      </div>
      <p className="fine-print">
        {stay.publishedStayMonths
          ? "The public location page advertises 1–12 month stays. Shorter stays are proposed requests, not confirmed options."
          : "Room options, duration and pricing need confirmation with TOLIV."}{" "}
        Monthly PG guidance is not converted into nightly pricing. Rates and availability confirmed
        for your dates.
      </p>
      <p className="fine-print">Official TOLIV listing · Retrieved {stay.retrievedAt}</p>
    </div>
  );
}
export function EmptyState({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <Search size={32} />
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function GuestSelector({
  value,
  onChange,
  icon,
}: {
  value: number;
  onChange: (n: number) => void;
  icon?: ReactNode;
}) {
  return (
    <div className="guest-stepper">
      <span>
        {icon}Guests <small>Room capacity to confirm</small>
      </span>
      <Button
        variant="outline"
        size="icon"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        aria-label="Remove guest"
      >
        <Minus />
      </Button>
      <strong aria-live="polite">{value}</strong>
      <Button
        variant="outline"
        size="icon"
        disabled={value >= 6}
        onClick={() => onChange(value + 1)}
        aria-label="Add guest"
      >
        <Plus />
      </Button>
    </div>
  );
}
export function Terms({ minimum = 5 }: { minimum?: number }) {
  return (
    <div className="terms-grid">
      <div>
        <h3>
          <CalendarDays />
          Dates & duration
        </h3>
        <p>
          TOLIV requests start at {minimum} nights. This is a planning minimum, not a guarantee of
          short-stay availability. Arrival and departure times need confirmation.
        </p>
      </div>
      <div>
        <h3>
          <ShieldCheck />
          Room suitability
        </h3>
        <p>
          Confirm occupancy, private/shared room, guest policies and your required amenities before
          committing.
        </p>
      </div>
      <div>
        <h3>
          <X />
          Deposit & cancellation
        </h3>
        <p>
          Ask for the exact quote, deposit, refund and cancellation terms in writing. No universal
          policy or payment is offered here.
        </p>
      </div>
      <div>
        <h3>
          <CalendarDays />
          Extensions
        </h3>
        <p>
          Extra nights need a fresh availability check, quote and approval. Your local plan is not a
          reservation.
        </p>
      </div>
    </div>
  );
}
