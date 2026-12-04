/**
 * "Keep me signed in".
 *
 * Supabase keeps sessions in long-lived cookies, so by default users stay
 * signed in for weeks. When someone signs in WITHOUT "keep me signed in"
 * (for example on a shared computer), we remember that choice and sign them
 * out the next time the browser is opened.
 */

const PREF_KEY = "lifeos:session-only"; // localStorage: survives browser restarts
const ALIVE_KEY = "lifeos:session-alive"; // sessionStorage: cleared when the browser closes

export function rememberSessionChoice(keepSignedIn: boolean) {
  try {
    if (keepSignedIn) {
      window.localStorage.removeItem(PREF_KEY);
    } else {
      window.localStorage.setItem(PREF_KEY, "1");
    }
    window.sessionStorage.setItem(ALIVE_KEY, "1");
  } catch {
    /* storage unavailable: fall back to Supabase's default (stay signed in) */
  }
}

/** True when the user chose a one-time session and the browser has since been closed. */
export function sessionShouldEnd() {
  try {
    return (
      window.localStorage.getItem(PREF_KEY) === "1" &&
      window.sessionStorage.getItem(ALIVE_KEY) !== "1"
    );
  } catch {
    return false;
  }
}

export function clearSessionChoice() {
  try {
    window.localStorage.removeItem(PREF_KEY);
    window.sessionStorage.removeItem(ALIVE_KEY);
  } catch {
    /* ignore */
  }
}
