/** Formats canonical HH:mm tokens in policy copy without changing stored text. */
export function formatPolicyTime(value: string): string {
  return value.replace(
    /\b(0?\d|1\d|2[0-3]):([0-5]\d)\b(?!\s*(?:AM|PM)\b)/gi,
    (_match, hourText: string, minute: string) => {
      const hour = Number(hourText);
      const suffix = hour >= 12 ? "PM" : "AM";
      const displayHour = hour % 12 || 12;
      return `${displayHour}:${minute} ${suffix}`;
    },
  );
}
