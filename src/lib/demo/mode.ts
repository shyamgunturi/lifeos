/** Demo mode is tied to the /demo address, so a signed-in account can never see demo data. */
export const DEMO_USER_ID = "00000000-0000-4000-8000-00000000d3e0";

export function isDemo() {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/demo");
}
