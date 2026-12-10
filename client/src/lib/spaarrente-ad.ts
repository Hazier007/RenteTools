import { beslissingUitTcData, type TcDataLike } from "./consent-bridge";

export const SPAARRENTE_AD_PATH = "/sparen/hoogste-spaarrente-belgie";
export const SPAARRENTE_AD_CLIENT = "ca-pub-1772283634325864";
export const SPAARRENTE_AD_SLOT = "3906577997";

export function spaarrenteAdMode(hostname: string, pathname: string, slot: unknown, preview: unknown) {
  if (pathname !== SPAARRENTE_AD_PATH && pathname !== SPAARRENTE_AD_PATH + "/") return "off";
  if (hostname === "interesten.be" || hostname === "www.interesten.be") {
    return typeof slot === "string" && /^\d{10}$/.test(slot) ? "live" : "off";
  }
  return preview === "1" ? "placeholder" : "off";
}

interface AdTcData extends TcDataLike {
  tcString?: string;
}

/** Missing, synthetic legacy storage, and unknown jurisdiction never enable this pilot. */
export function hasSpaarrenteAdConsent(tc: AdTcData | undefined, success: boolean) {
  return success && tc?.gdprApplies === true && typeof tc.tcString === "string"
    && tc.tcString.length > 0 && beslissingUitTcData(tc)?.advertising === true;
}

export function observeSpaarrenteAdConsent(apply: (allowed: boolean) => void): () => void {
  let stopped = false;
  let attached: Window["__tcfapi"];
  let listenerId: number | undefined;
  let attempts = 0;
  let timer: number | undefined;

  const onTcData = (tc: AdTcData | undefined, ok: boolean) => {
    if (stopped) return;
    if (typeof tc?.listenerId === "number") listenerId = tc.listenerId;
    // Opening preferences is not a new choice; use the next settled decision.
    if (ok && tc?.eventStatus === "cmpuishown") return;
    apply(hasSpaarrenteAdConsent(tc, ok));
  };

  function tryAttach() {
    if (stopped || attached) return;
    attempts++;
    const api = window.__tcfapi;
    if (typeof api === "function") {
      try {
        attached = api;
        api("addEventListener", 2, onTcData);
        if (timer !== undefined) window.clearInterval(timer);
      } catch {
        attached = undefined;
        apply(false);
      }
    }
    if (attempts >= 120 && timer !== undefined) window.clearInterval(timer);
  }
  timer = window.setInterval(tryAttach, 250);
  tryAttach();

  return () => {
    stopped = true;
    if (timer !== undefined) window.clearInterval(timer);
    if (attached && listenerId !== undefined) {
      try { attached("removeEventListener", 2, () => {}, listenerId); } catch { /* CMP gone. */ }
    }
  };
}
