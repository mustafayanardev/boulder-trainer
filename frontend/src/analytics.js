const GA4_MEASUREMENT_ID = import.meta.env.VITE_GA4_MEASUREMENT_ID || "";

export function initGA4() {
  if (!GA4_MEASUREMENT_ID || typeof window === "undefined") {
    return;
  }

  const existingScript = document.querySelector(
    `script[src*="googletagmanager.com/gtag/js"]`
  );
  if (!existingScript) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
      GA4_MEASUREMENT_ID
    )}`;
    document.head.appendChild(script);
  }

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = window.gtag || gtag;
  window.gtag("js", new Date());
  window.gtag("config", GA4_MEASUREMENT_ID);
}

export function trackBoulderSend({ grade, style, has_photo }) {
  if (typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", "log_boulder_send", {
      grade,
      style,
      has_photo: Boolean(has_photo),
    });
  }
}

