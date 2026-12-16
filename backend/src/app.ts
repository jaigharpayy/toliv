import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { getEnv } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { adminAuthRouter } from "./routes/admin-auth.routes.js";
import { adminAmenitiesRouter, publicAmenitiesRouter } from "./routes/amenities.routes.js";
import { adminEnquiriesRouter, publicEnquiriesRouter } from "./routes/enquiries.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import { adminInventoryRouter } from "./routes/inventory.routes.js";
import { adminPropertiesRouter, publicPropertiesRouter } from "./routes/properties.routes.js";
import { adminUnitsRouter } from "./routes/units.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { ownerRouter } from "./routes/owner.routes.js";
import { adminUsersRouter } from "./routes/users.routes.js";
import { adminQuotesRouter, customerQuotesRouter } from "./routes/quotes.routes.js";
import {
  adminBookingsRouter,
  customerBookingsRouter,
  ownerBookingsRouter,
} from "./routes/bookings.routes.js";
import {
  adminInvoicesRouter,
  customerInvoicesRouter,
  ownerInvoicesRouter,
} from "./routes/invoices.routes.js";
import { adminDashboardRouter, ownerDashboardRouter } from "./routes/dashboard.routes.js";
import { adminReportsRouter } from "./routes/reports.routes.js";
import { adminPricingRouter } from "./routes/pricing.routes.js";
import { adminOwnerEnquiriesRouter, publicOwnerEnquiriesRouter } from "./routes/owner-enquiries.routes.js";

export function createApp() {
  const env = getEnv();
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN.split(",").map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "16mb" }));
  app.use(cookieParser());

  app.use("/api/health", healthRouter);
  app.use("/api/amenities", publicAmenitiesRouter);
  app.use("/api/properties", publicPropertiesRouter);
  app.use("/api/enquiries", publicEnquiriesRouter);
  app.use("/api/owner-enquiries", publicOwnerEnquiriesRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/owner", ownerRouter);
  app.use("/api/admin/auth", adminAuthRouter);
  app.use("/api/admin/users", adminUsersRouter);
  app.use("/api/admin/amenities", adminAmenitiesRouter);
  app.use("/api/admin/properties", adminPropertiesRouter);
  app.use("/api/admin/units", adminUnitsRouter);
  app.use("/api/admin/inventory", adminInventoryRouter);
  app.use("/api/admin/enquiries", adminEnquiriesRouter);
  app.use("/api/admin/owner-enquiries", adminOwnerEnquiriesRouter);
  app.use("/api/admin/quotes", adminQuotesRouter);
  app.use("/api/admin/bookings", adminBookingsRouter);
  app.use("/api/admin/invoices", adminInvoicesRouter);
  app.use("/api/admin/pricing", adminPricingRouter);
  app.use("/api/admin/dashboard", adminDashboardRouter);
  app.use("/api/admin/reports", adminReportsRouter);
  app.use("/api/customer/quotes", customerQuotesRouter);
  app.use("/api/customer/bookings", customerBookingsRouter);
  app.use("/api/customer/invoices", customerInvoicesRouter);
  app.use("/api/owner/bookings", ownerBookingsRouter);
  app.use("/api/owner/dashboard", ownerDashboardRouter);
  app.use("/api/owner/invoices", ownerInvoicesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
