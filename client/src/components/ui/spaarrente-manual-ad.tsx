import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { observeSpaarrenteAdConsent, spaarrenteAdMode, SPAARRENTE_AD_CLIENT, SPAARRENTE_AD_SLOT } from "@/lib/spaarrente-ad";

type AdWindow = Window & { adsbygoogle?: { push: (request: Record<string, never>) => unknown } };

const slot = SPAARRENTE_AD_SLOT;
const preview = import.meta.env.VITE_SPAARRENTE_AD_PREVIEW;

function ResponsiveAd({ requested, onEmpty }: {
  requested: MutableRefObject<boolean>;
  onEmpty: (empty: true) => void;
}) {
  const ad = useRef<HTMLModElement>(null);

  useEffect(() => {
    const node = ad.current;
    if (!node) return;
    const queueOnce = () => {
      if (requested.current || !node.isConnected || node.getBoundingClientRect().width <= 0) return;
      requested.current = true;
      const adWindow = window as AdWindow;
      try {
        (adWindow.adsbygoogle ??= ([] as Record<string, never>[])).push({});
      } catch {
        onEmpty(true);
      }
    };
    const collapseIfUnfilled = () => {
      if (node.getAttribute("data-ad-status") === "unfilled") onEmpty(true);
    };
    const fillStatus = new MutationObserver(collapseIfUnfilled);
    fillStatus.observe(node, { attributes: true, attributeFilter: ["data-ad-status"] });
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(queueOnce);
    queueOnce();
    collapseIfUnfilled();
    if (!requested.current) resize?.observe(node);
    return () => {
      fillStatus.disconnect();
      resize?.disconnect();
    };
  }, [requested, onEmpty]);

  return <ins ref={ad} className="adsbygoogle" style={{ display: "block" }}
    data-ad-client={SPAARRENTE_AD_CLIENT} data-ad-slot={slot}
    data-ad-format="auto" data-full-width-responsive="false" />;
}

export default function SpaarrenteManualAd() {
  const requested = useRef(false);
  const [mode, setMode] = useState<ReturnType<typeof spaarrenteAdMode>>("off");
  const [allowed, setAllowed] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const nextMode = spaarrenteAdMode(window.location.hostname, window.location.pathname, slot, preview);
    setMode(nextMode);
    if (nextMode === "live") {
      return observeSpaarrenteAdConsent((consented) => {
        if (!consented && requested.current) setCollapsed(true);
        setAllowed(consented);
      });
    }
  }, []);

  if (mode === "off" || (mode === "live" && (!allowed || collapsed))) return null;
  return (
    <aside aria-label="Advertentie" data-testid="spaarrente-manual-ad"
      className="w-full min-w-0 max-w-full rounded-md border border-border px-3 py-4 sm:px-5">
      <p className="mb-2 text-xs text-muted-foreground">Advertentie</p>
      {mode === "placeholder"
        ? <p className="grid min-h-[150px] place-items-center text-center text-sm text-muted-foreground">Voorbeeld: responsief advertentieblok</p>
        : <ResponsiveAd requested={requested} onEmpty={setCollapsed} />}
    </aside>
  );
}
