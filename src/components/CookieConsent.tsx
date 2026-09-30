import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Cookie, X, Check, Shield } from "lucide-react";
import { Link } from "react-router-dom";

export default function CookieConsent() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem("vmc_cookie_consent");
    if (!consent) {
      // Show consent banner after small delay
      const timer = setTimeout(() => setIsVisible(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleConsent = (choice: "accepted" | "rejected") => {
    localStorage.setItem("vmc_cookie_consent", choice);
    setIsVisible(false);
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.3 }}
          className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md bg-white border border-border shadow-xl rounded-xl p-4 md:p-5 z-50 flex flex-col gap-3"
          role="dialog"
          aria-label="Cookie consent banner"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Cookie className="text-brand-orange shrink-0" size={18} />
              <span>Cookie & Privacy Preferences</span>
            </div>
            <button
              onClick={() => handleConsent("rejected")}
              className="text-text-muted hover:text-text-primary p-0.5 rounded transition-colors"
              aria-label="Dismiss cookie banner"
            >
              <X size={16} />
            </button>
          </div>

          <p className="text-xs text-text-secondary leading-relaxed">
            We use essential local storage to save your session state and preferences. We respect your privacy and do not use non-essential tracking cookies. Read our{" "}
            <Link to="/privacy" className="text-brand-orange underline hover:text-orange-700">
              Privacy Policy
            </Link>{" "}
            for details.
          </p>

          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => handleConsent("accepted")}
              className="flex-1 inline-flex items-center justify-center gap-1.5 bg-brand-orange text-white text-xs font-medium py-2 px-3 rounded-lg hover:bg-orange-700 transition-colors"
            >
              <Check size={14} /> Accept Essential
            </button>
            <button
              onClick={() => handleConsent("rejected")}
              className="inline-flex items-center justify-center gap-1.5 border border-border text-text-secondary text-xs font-medium py-2 px-3 rounded-lg hover:bg-surface-muted hover:text-text-primary transition-colors"
            >
              Decline
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
