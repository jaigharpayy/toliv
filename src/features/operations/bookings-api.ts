import { apiJson } from "@/features/admin/auth-api";
import type { PricingSnapshot } from "./quotes-api";

export type BookingStatus = "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "EXTENDED";

export interface Booking {
  id: string;
  number: string;
  quoteId: string;
  enquiryId: string;
  customerId: string | null;
  propertyId: string;
  unitId: string;
  guestName: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  quantity: number;
  pricing: PricingSnapshot;
  status: BookingStatus;
  statusReason: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  cancelledAt: string | null;
  originalCheckOut: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  propertyName?: string;
  unitName?: string;
  accommodation?: string | null;
}

export function fetchBookings(filters?: { propertyId?: string; status?: string }) {
  const query = new URLSearchParams();
  if (filters?.propertyId) query.set("propertyId", filters.propertyId);
  if (filters?.status) query.set("status", filters.status);
  return apiJson<{ bookings: Booking[] }>(`/api/admin/bookings?${query}`);
}

export function fetchBooking(id: string) {
  return apiJson<{ booking: Booking }>(`/api/admin/bookings/${id}`);
}

export function confirmBooking(quoteId: string) {
  return apiJson<{ booking: Booking }>("/api/admin/bookings/confirm", {
    method: "POST",
    body: JSON.stringify({ quoteId }),
  });
}

export function checkInBooking(id: string) {
  return apiJson<{ booking: Booking }>(`/api/admin/bookings/${id}/check-in`, { method: "POST" });
}

export function checkOutBooking(id: string) {
  return apiJson<{ booking: Booking }>(`/api/admin/bookings/${id}/check-out`, { method: "POST" });
}

export function cancelBooking(id: string, reason: string, expectedUpdatedAt: string) {
  return apiJson<{ booking: Booking }>(`/api/admin/bookings/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason, expectedUpdatedAt }),
  });
}

export function extendBooking(id: string, newCheckOut: string, expectedUpdatedAt: string) {
  return apiJson<{ booking: Booking }>(`/api/admin/bookings/${id}/extend`, {
    method: "POST",
    body: JSON.stringify({ newCheckOut, expectedUpdatedAt }),
  });
}

export function fetchCustomerBookings() {
  return apiJson<{ bookings: Booking[] }>("/api/customer/bookings");
}

export function fetchOwnerBookings() {
  return apiJson<{ bookings: Booking[] }>("/api/owner/bookings");
}
