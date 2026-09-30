import { motion } from "motion/react";
import { FileCheck, Shield, AlertCircle, Scale, Mail } from "lucide-react";
import { Link } from "react-router-dom";

export default function TermsPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full px-4 md:px-8 py-8 max-w-4xl mx-auto flex flex-col gap-8"
    >
      <div>
        <div className="inline-flex items-center gap-2 bg-brand-orange-light text-brand-orange text-xs font-medium px-3 py-1 rounded-full mb-3">
          <FileCheck size={14} /> Legal & Terms
        </div>
        <h1 className="text-2xl md:text-3xl font-bold text-text-primary">Terms & Conditions</h1>
        <p className="text-sm text-text-secondary mt-1">
          Last updated: September 30, 2026 · Vikramaditya Metrology Center
        </p>
      </div>

      <div className="bg-white rounded-xl border border-border shadow-sm p-6 md:p-8 flex flex-col gap-6 text-sm text-text-secondary leading-relaxed">
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Scale size={18} className="text-brand-orange" /> 1. Acceptance of Terms
          </h2>
          <p>
            By accessing or using the website and online services of Vikramaditya Metrology Center ("VMC"), you agree to be bound by these Terms & Conditions. If you do not agree with any part of these terms, you should refrain from using our digital services.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Shield size={18} className="text-brand-orange" /> 2. Calibration Services & Content
          </h2>
          <p>
            VMC provides ISO 17025 accredited calibration, testing, and instrument repair services. Content provided on this website—including calibration procedures, standards references, and technical specifications—is provided for informational and business workflow purposes.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary">3. User Responsibilities & Account Security</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Authorized users of the VMC portal must maintain the confidentiality of their account credentials.</li>
            <li>Users agree not to submit fraudulent equipment records, invalid tax IDs, or unauthorized material inward entries.</li>
            <li>Any attempt to compromise site infrastructure, gain unauthorized access, or bypass role permissions is strictly prohibited.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary">4. Intellectual Property</h2>
          <p>
            All logos, brand names, calibration certificate formats, raw datasheet designs, and site code remain the exclusive intellectual property of Vikramaditya Metrology Center. Reproduction or unauthorized redistribution without prior written consent is strictly prohibited.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <AlertCircle size={18} className="text-brand-orange" /> 5. Limitation of Liability
          </h2>
          <p>
            While VMC makes every effort to ensure the accuracy of system information, website availability, and status tracking, VMC shall not be liable for any indirect, incidental, or consequential damages resulting from website downtime or unauthorized access beyond reasonable technical control. Official calibration certificates issued by our laboratory govern all physical measurement compliance.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary">6. Changes to Terms</h2>
          <p>
            VMC reserves the right to modify or update these Terms & Conditions at any time. Continued use of the website following published updates constitutes acceptance of the modified terms.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-border pt-5">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <Mail size={18} className="text-brand-orange" /> 7. Contact Us
          </h2>
          <p>
            For legal or administrative enquiries regarding these Terms & Conditions, please contact us at <a href="mailto:kiranpatil24586@gmail.com" className="text-brand-orange hover:underline">kiranpatil24586@gmail.com</a> or call +91 9503601616.
          </p>
        </section>
      </div>

      <div className="flex justify-between items-center text-xs text-text-secondary px-1">
        <Link to="/" className="hover:text-brand-orange transition-colors">← Return to Homepage</Link>
        <Link to="/privacy" className="hover:text-brand-orange transition-colors">View Privacy Policy →</Link>
      </div>
    </motion.div>
  );
}
