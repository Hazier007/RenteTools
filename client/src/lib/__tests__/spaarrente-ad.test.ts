import { expect, test, vi } from "vitest";
import { observeSpaarrenteAdConsent, hasSpaarrenteAdConsent, spaarrenteAdMode, SPAARRENTE_AD_PATH, SPAARRENTE_AD_SLOT } from "../spaarrente-ad";

const path = SPAARRENTE_AD_PATH;

test("manual ads only ever apply on the two spellings of the exact pilot route", () => {
  expect(spaarrenteAdMode("interesten.be", path, SPAARRENTE_AD_SLOT, "1")).toBe("live");
  expect(spaarrenteAdMode("www.interesten.be", path + "/", SPAARRENTE_AD_SLOT, undefined)).toBe("live");
  expect(spaarrenteAdMode("interesten.be", path, undefined, "1")).toBe("off");
  expect(spaarrenteAdMode("interesten.be", path, "not-a-slot", "1")).toBe("off");
  expect(spaarrenteAdMode("preview.vercel.app", path, SPAARRENTE_AD_SLOT, "1")).toBe("placeholder");
  expect(spaarrenteAdMode("preview.vercel.app", path, SPAARRENTE_AD_SLOT, undefined)).toBe("off");
  expect(spaarrenteAdMode("interesten.be", "/lenen/wettelijke-rentevoet-belgie", SPAARRENTE_AD_SLOT, "1")).toBe("off");
  expect(spaarrenteAdMode("interesten.be", path + "/ander", SPAARRENTE_AD_SLOT, "1")).toBe("off");
});

test("no provisional, unsuccessful, refused, or incomplete TCF signal can enable the slot", () => {
  const accept = {
    tcString: "synthetisch-test-signaal", gdprApplies: true, eventStatus: "useractioncomplete",
    purpose: { consents: { 1: true, 3: true, 4: true } }, vendor: { consents: { 755: true } },
  };
  expect(hasSpaarrenteAdConsent(accept, true)).toBe(true);
  expect(hasSpaarrenteAdConsent({ ...accept, eventStatus: "tcloaded" }, true)).toBe(true);
  expect(hasSpaarrenteAdConsent(accept, false)).toBe(false);
  expect(hasSpaarrenteAdConsent(undefined, true)).toBe(false);
  expect(hasSpaarrenteAdConsent({ ...accept, tcString: "" }, true)).toBe(false);
  expect(hasSpaarrenteAdConsent({ ...accept, gdprApplies: false }, true)).toBe(false);
  expect(hasSpaarrenteAdConsent({ ...accept, gdprApplies: undefined }, true)).toBe(false);
  expect(hasSpaarrenteAdConsent({ ...accept, eventStatus: "cmpuishown" }, true)).toBe(false);
  expect(hasSpaarrenteAdConsent({ ...accept, vendor: { consents: { 755: false } } }, true)).toBe(false);
  expect(hasSpaarrenteAdConsent({ ...accept, purpose: { consents: { 1: true, 3: true, 4: false } } }, true)).toBe(false);
});

test("late CMP startup, revocation and cleanup only use this slot's listener", () => {
  vi.useFakeTimers();
  let callback: ((data: any, ok: boolean) => void) | undefined;
  const remove = vi.fn();
  const windowStub: Pick<Window, "__tcfapi" | "setInterval" | "clearInterval"> = {
    setInterval: globalThis.setInterval as unknown as Window["setInterval"],
    clearInterval: globalThis.clearInterval as unknown as Window["clearInterval"],
  };
  vi.stubGlobal("window", windowStub);
  try {
    const apply = vi.fn();
    const stop = observeSpaarrenteAdConsent(apply);
    expect(apply).not.toHaveBeenCalled();
    windowStub.__tcfapi = (command, _version, cb, arg) => {
      if (command === "addEventListener") callback = cb;
      if (command === "removeEventListener") remove(arg);
    };
    vi.advanceTimersByTime(250);
    const accept = {
      listenerId: 7, tcString: "synthetisch", eventStatus: "tcloaded", gdprApplies: true,
      purpose: { consents: { 1: true, 3: true, 4: true } }, vendor: { consents: { 755: true } },
    };
    callback?.(accept,true);
    callback?.({ ...accept, eventStatus: "cmpuishown" },true);
    callback?.({ ...accept, eventStatus: "useractioncomplete", vendor: { consents: {} } },true);
    expect(apply.mock.calls).toEqual([[true],[false]]);
    stop();
    expect(remove).toHaveBeenCalledWith(7);
    callback?.(accept,true);
    expect(apply).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
