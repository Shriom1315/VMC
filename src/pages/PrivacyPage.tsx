import { motion } from "motion/react";
import { ShieldCheck, Mail, Lock, Eye, FileText, Database } from "lucide-react";
import { Link } from "react-router-dom";

export default function PrivacyPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full px-4 md:px-8 py-8 max-w-4xl mx-auto flex flex-col gap-8"
    >
      <div>
        <div className="inline-flex items-center gap-2 bg-brand-orange-light text-brand-orange text-xs font-medium px-3 py-1 rounded-full mb-3">
          <ShieldCheck size={14} /> Legal & Privacy
        </div>
        <h1 className="text-2xl md:text-3xl font-bold text-text-primary">Privacy Policy</h1>
        <p className="text-sm text-text-secondary mt-1">
          Last updated: September 30, 2026 · Vikramaditya Metrology Center
        </p>
      </div>

      <div className="bg-white rounded-xl border border-border shadow-sm p-6 md:p-8 flex flex-col gap-6 text-sm text-text-secondary leading-relaxed">
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <FileText size={18} className="text-brand-orange" /> 1. Overview
          </h2>
          <p>
            Vikramaditya Metrology Center ("VMC", "we", "us", or "our") respects your privacy and is committed to protecting the personal data and calibration information collected through our website and digital services. This Privacy Policy explains how we collect, use, store, and protect your information.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Database size={18} className="text-brand-orange" /> 2. Information We Collect
          </h2>
          <p>We may collect personal and technical information when you interact with our services:</p>
          <ul className="list-disc pl-5 space-y-1.5 mt-1">
            <li><strong className="text-text-primary">Contact & Enquiry Information:</strong> Your name, email address, phone number, company name, and enquiry message submitted via contact forms or quotation requests.</li>
            <li><strong className="text-text-primary">Account Credentials:</strong> Email address, name, and role permissions when authorized personnel sign in to our admin portal.</li>
            <li><strong className="text-text-primary">Calibration & Equipment Data:</strong> Equipment serial numbers, calibration histories, certificates, and party billing details required to perform metrology services.</li>
            <li><strong className="text-text-primary">Technical Usage Data:</strong> Browser type, operating system, IP address, and interaction data used for site security and performance monitoring.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Eye size={18} className="text-brand-orange" /> 3. Cookies and Local Storage
          </h2>
          <p>
            We use essential local storage mechanisms to persist authenticated user sessions and preserve your site preferences (such as cookie consent choices). We do not use non-essential advertising cookies or invasive cross-site tracking scripts.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Lock size={18} className="text-brand-orange" /> 4. How Information Is Used
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>To respond to calibration enquiries, quotation requests, and support communications.</li>
            <li>To fulfill ISO 17025 accredited calibration, repair, and certification services.</li>
            <li>To manage client accounts, inward material records, and dispatch tracking.</li>
            <li>To maintain website security, prevent fraud, and ensure system uptime.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary">5. Third-Party Services & Data Retention</h2>
          <p>
            We store data securely using industry-standard cloud database infrastructure (Supabase) and process transactional notification emails via secure SMTP services. We retain calibration records for compliance with ISO 17025 documentation standards. We do not sell or rent personal information to third parties.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary">6. Your Data Rights</h2>
          <p>
            You have the right to request access to, correction of, or deletion of your personal contact information stored in our systems. Authorized party representatives may request updated equipment records by contacting our laboratory.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Mail size={18} className="text-brand-orange" /> 7. Contact Information & Policy Updates
          </h2>
          <p>
            If you have questions regarding this Privacy Policy or your data, please contact us at:
          </p>
          <div className="bg-surface-subtle p-4 rounded-lg border border-border mt-1">
            <div className="font-semibold text-text-primary">Vikramaditya Metrology Center</div>
            <div>A/P Male, Tal. Panhala, Dist. Kolhapur – 416122, Maharashtra, India</div>
            <div>Email: <a href="mailto:kiranpatil24586@gmail.com" className="text-brand-orange hover:underline">kiranpatil24586@gmail.com</a></div>
            <div>Phone: +91 9503601616</div>
          </div>
        </section>
      </div>

      <div className="flex justify-between items-center text-xs text-text-secondary px-1">
        <Link to="/" className="hover:text-brand-orange transition-colors">← Return to Homepage</Link>
        <Link to="/terms" className="hover:text-brand-orange transition-colors">View Terms & Conditions →</Link>
      </div>
    </motion.div>
  );
}
