import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { Home, AlertTriangle, ArrowLeft } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md bg-white rounded-xl border border-border shadow-sm p-8 text-center flex flex-col items-center gap-5"
      >
        <div className="w-14 h-14 rounded-full bg-orange-100 text-brand-orange flex items-center justify-center">
          <AlertTriangle size={28} />
        </div>

        <div>
          <span className="text-xs font-semibold text-brand-orange uppercase tracking-wider">Error 404</span>
          <h1 className="text-2xl font-bold text-text-primary mt-1">Page Not Found</h1>
          <p className="text-sm text-text-secondary mt-2 leading-relaxed">
            The page or record you are looking for does not exist or may have been moved.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 w-full pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 bg-brand-orange text-white text-xs font-medium px-5 py-2.5 rounded-lg hover:bg-orange-700 transition-colors w-full sm:w-auto"
          >
            <Home size={14} /> Back to Homepage
          </Link>
          <button
            onClick={() => window.history.back()}
            className="inline-flex items-center justify-center gap-2 border border-border text-text-primary text-xs font-medium px-4 py-2.5 rounded-lg hover:bg-surface-muted transition-colors w-full sm:w-auto"
          >
            <ArrowLeft size={14} /> Go Back
          </button>
        </div>
      </motion.div>
    </div>
  );
}
