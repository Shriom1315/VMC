import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X, LogIn } from "lucide-react";
import { Link, Routes, Route, Navigate } from "react-router-dom";
import NavLink from "../components/NavLink";
import FooterSection from "../components/FooterSection";
import CookieConsent from "../components/CookieConsent";
import ProtectedRoute from "../components/ProtectedRoute";
import HomePage from "../pages/HomePage";
import AboutPage from "../pages/AboutPage";
import ContactPage from "../pages/ContactPage";
import LoginPage from "../pages/LoginPage";
import PrivacyPage from "../pages/PrivacyPage";
import TermsPage from "../pages/TermsPage";
import NotFoundPage from "../pages/NotFoundPage";

export default function MainLayout() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const navItems = [
    { label: "Home",       to: "/" },
    { label: "About Us",   to: "/about" },
    { label: "Contact Us", to: "/contact" },
  ];

  return (
    <div className="min-h-screen flex flex-col font-sans relative overflow-x-hidden bg-surface-subtle selection:bg-brand-orange selection:text-white">
      {/* Header */}
      <header className="bg-white border-b border-border sticky top-0 flex justify-between items-center w-full h-16 px-4 md:px-8 z-50 shadow-xs">
        <div className="flex items-center gap-8 overflow-hidden min-w-0">
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-8 h-8 rounded-lg bg-brand-orange text-white font-bold text-sm flex items-center justify-center shadow-xs group-hover:bg-orange-600 transition-colors">
              VM
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold text-text-primary tracking-tight group-hover:text-brand-orange transition-colors leading-none">
                Vikramaditya Metrology
              </span>
              <span className="text-[10px] text-text-secondary tracking-wide uppercase font-medium mt-1">
                ISO 17025 Accredited Laboratory
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center h-full border-l border-border pl-6 gap-1">
            {navItems.map(item => (
              <NavLink key={item.to} label={item.label} to={item.to} />
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          <Link
            to="/login"
            className="hidden sm:inline-flex items-center gap-1.5 bg-brand-orange text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-orange-600 transition-colors shadow-xs"
          >
            <LogIn size={13} /> Login
          </Link>
          <button
            className="md:hidden text-text-secondary hover:text-text-primary p-2 rounded-lg hover:bg-surface-muted transition-colors"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label="Toggle navigation menu"
          >
            {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="md:hidden fixed top-16 left-0 w-full bg-white border-b border-border z-40 py-3 flex flex-col shadow-lg"
          >
            {navItems.map(({ label, to }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setIsMenuOpen(false)}
                className="px-5 py-3 text-sm font-medium text-text-primary hover:bg-surface-muted transition-colors border-b border-border last:border-0"
              >
                {label}
              </Link>
            ))}
            <div className="p-4 flex flex-col gap-2 bg-surface-subtle border-t border-border mt-1">
              <Link
                to="/login"
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full bg-brand-orange text-white py-2.5 text-sm font-semibold rounded-lg shadow-xs"
              >
                <LogIn size={14} /> Staff Login
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-grow">
        <Routes>
          <Route path="/"          element={<HomePage />} />
          <Route path="/about"     element={<AboutPage />} />
          <Route path="/contact"   element={<ContactPage />} />
          <Route path="/login"     element={<LoginPage />} />
          <Route path="/privacy"   element={<PrivacyPage />} />
          <Route path="/terms"     element={<TermsPage />} />
          <Route path="/quotation" element={<ProtectedRoute permission="quotation:read"><Navigate to="/admin/transactions/quotation" replace /></ProtectedRoute>} />
          <Route path="/po"        element={<ProtectedRoute permission="po:read"><Navigate to="/admin/transactions/purchase-order" replace /></ProtectedRoute>} />
          <Route path="/inward"    element={<ProtectedRoute permission="inward:read"><Navigate to="/admin/transactions/inward" replace /></ProtectedRoute>} />
          <Route path="*"          element={<NotFoundPage />} />
        </Routes>
      </main>

      {/* Cookie Consent Banner */}
      <CookieConsent />

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 text-sm border-t border-gray-800 mt-16">
        <div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Column 1: Brand */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-brand-orange text-white font-bold text-xs flex items-center justify-center">VM</div>
              <div className="text-white font-semibold text-sm">Vikramaditya Metrology</div>
            </div>
            <p className="text-gray-400 text-xs leading-relaxed mt-1">
              ISO 17025 Accredited Calibration Laboratory delivering precision measurement, gauge verification, and repair services for engineering industries.
            </p>
          </div>

          {/* Column 2: Navigation Links */}
          <FooterSection title="Quick Links">
            <Link to="/about"   className="text-xs hover:text-white transition-colors">About Us</Link>
            <Link to="/contact" className="text-xs hover:text-white transition-colors">Contact Us</Link>
            <Link to="/privacy" className="text-xs hover:text-white transition-colors">Privacy Policy</Link>
            <Link to="/terms"   className="text-xs hover:text-white transition-colors">Terms & Conditions</Link>
          </FooterSection>

          {/* Column 3: Services */}
          <FooterSection title="Core Services">
            <Link to="/about" className="text-xs hover:text-white transition-colors">Dimensional Calibration</Link>
            <Link to="/about" className="text-xs hover:text-white transition-colors">Thread & Plug Gauging</Link>
            <Link to="/about" className="text-xs hover:text-white transition-colors">CMM 3D Inspection</Link>
            <Link to="/about" className="text-xs hover:text-white transition-colors">Instrument Repair & Servicing</Link>
          </FooterSection>

          {/* Column 4: Contact Info */}
          <FooterSection title="Laboratory Contact">
            <div className="text-gray-400 text-xs space-y-1.5 leading-relaxed">
              <p className="text-white font-medium">Vikramaditya Metrology Center</p>
              <p>A/P Male, Tal. Panhala, Dist. Kolhapur – 416122, Maharashtra, India</p>
              <p className="pt-1">Phone: <a href="tel:+919503601616" className="text-gray-300 hover:text-white">+91 9503601616</a></p>
              <p>Email: <a href="mailto:kiranpatil24586@gmail.com" className="text-gray-300 hover:text-white">kiranpatil24586@gmail.com</a></p>
              <p className="text-gray-500 pt-1">Working Hours: Mon – Sat: 9am – 6pm</p>
            </div>
          </FooterSection>
        </div>

        {/* Bottom copyright bar */}
        <div className="border-t border-gray-800 bg-gray-950 py-4 px-4 md:px-8 text-xs text-gray-500 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div>
            © 2026 Vikramaditya Metrology Center. ISO 17025 Accredited.
          </div>
          <div className="flex items-center gap-4 text-xs">
            <Link to="/privacy" className="hover:text-gray-300 transition-colors">Privacy Policy</Link>
            <span>•</span>
            <Link to="/terms" className="hover:text-gray-300 transition-colors">Terms of Service</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
