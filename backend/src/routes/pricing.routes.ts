import { Router } from "express";
import { z } from "zod";
import { requireOperations } from "../middleware/auth.js";
import { calculatePrice } from "../services/pricing.js";
import { objectIdSchema } from "../utils/slug.js";

export const adminPricingRouter = Router();
adminPricingRouter.use(...requireOperations("quotes"));

const calcSchema = z.object({
  unitId: objectIdSchema,
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantity: z.number().int().min(1).default(1),
});

adminPricingRouter.post("/calculate", async (req, res) => {
  const input = calcSchema.parse(req.body);
  const result = await calculatePrice(input);
  res.json(result);
});
