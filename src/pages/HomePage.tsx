import { motion } from "motion/react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Mail,
  Phone,
  ArrowRight,
  Sliders,
  Wrench,
  Disc,
  Compass,
  Zap,
  Building2,
  Award,
  CheckCircle2,
  Clock,
  Layers
} from "lucide-react";
import StatCard from "../components/StatCard";

export default function HomePage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="w-full px-4 md:px-8 py-8 md:py-12 flex flex-col gap-10 md:gap-14"
    >
      {/* Hero Section */}
      <section className="rounded-2xl overflow-hidden shadow-md relative min-h-[360px] md:min-h-[420px] flex items-center bg-gray-950">
        <img
          src="https://res.cloudinary.com/dvzlqsgwq/image/upload/f_auto,q_auto,w_1400/v1777904206/copy_of_a0900813525f4965e7de00627873efb1_mpqpdx_51bac6.jpg"
          alt="Precision Metrology Instrument Calibration"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
          referrerPolicy="no-referrer"
          loading="eager"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-gray-950 via-gray-900/90 to-gray-900/40" />
        <div className="absolute inset-0 blueprint-grid opacity-15" />

        <div className="relative z-10 px-6 md:px-12 py-10 md:py-14 flex flex-col gap-6 max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md text-white text-xs font-semibold px-3.5 py-1.5 rounded-full w-fit border border-white/20">
            <span className="w-2 h-2 rounded-full bg-brand-orange animate-pulse" />
            ISO 17025 Accredited Calibration Laboratory
          </div>

          <div>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-white leading-tight tracking-tight">
              Vikramaditya<br />
              <span className="text-brand-orange">Metrology Center</span>
            </h1>
            <p className="mt-3.5 text-sm md:text-base text-gray-300 leading-relaxed">
              Precision calibration, thread gauging, CMM 3D inspection, and certified instrument repair services for manufacturing, foundry, and engineering industries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 bg-brand-orange text-white text-sm font-semibold px-6 py-3 rounded-lg hover:bg-orange-600 transition-colors shadow-lg"
            >
              <Mail size={16} /> Contact Us / Enquire
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/30 text-white text-sm font-medium px-5 py-3 rounded-lg hover:bg-white/20 transition-colors"
            >
              <span>About Our Lab</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* Lab Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Accreditation" value="ISO 17025" delta="Certified Quality System" />
        <StatCard label="Industry Clients" value="500+" delta="Across Maharashtra" />
        <StatCard label="Lab Uncertainty" value="< 1 µm" delta="NPL Traceable Standards" />
        <StatCard label="Industry Experience" value="20+ Years" delta="Established Lab Excellence" />
      </div>

      {/* Core Services Overview */}
      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-2 border-b border-border pb-3">
          <div>
            <span className="text-xs font-semibold text-brand-orange uppercase tracking-wider">Metrology Services</span>
            <h2 className="text-xl md:text-2xl font-bold text-text-primary mt-0.5">Our Calibration Capabilities</h2>
          </div>
          <Link to="/about" className="text-xs font-medium text-brand-orange hover:underline flex items-center gap-1">
            <span>Learn more about services</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: Sliders,
              title: "Dimensional Calibration",
              desc: "Vernier calipers, micrometers, height gauges, depth gauges, and internal bore gauges.",
              tag: "Micron Precision",
            },
            {
              icon: Disc,
              title: "Thread & Limit Gauges",
              desc: "Plain plug gauges, ring gauges, taper thread plug & ring gauges (NPT, BSP, Metric).",
              tag: "IS / BS Standards",
            },
            {
              icon: Compass,
              title: "CMM 3D Verification",
              desc: "Coordinate Measuring Machine 3D inspection, profile accuracy, and surface plate verification.",
              tag: "3D Inspection",
            },
            {
              icon: Wrench,
              title: "Instrument Repair",
              desc: "Complete mechanical servicing, zero setting, anvil replacement, and recalibration of worn tools.",
              tag: "Tool Restoration",
            },
            {
              icon: Zap,
              title: "Dial Indicator Testing",
              desc: "Plunger dial gauges, lever test indicators, digital dial gauges, and comparator stands.",
              tag: "Plunger & Lever",
            },
            {
              icon: Building2,
              title: "On-Site Field Calibration",
              desc: "Mobile technician calibration team for granite surface plates, CMMs, and heavy machine tools.",
              tag: "On-Site Support",
            },
          ].map((s) => (
            <div
              key={s.title}
              className="bg-white rounded-xl border border-border shadow-xs p-5 flex flex-col justify-between hover:shadow-md hover:border-border-strong transition-all group"
            >
              <div>
                <div className="w-9 h-9 rounded-lg bg-brand-orange-light text-brand-orange flex items-center justify-center mb-3">
                  <s.icon size={18} />
                </div>
                <h3 className="text-sm font-semibold text-text-primary group-hover:text-brand-orange transition-colors">
                  {s.title}
                </h3>
                <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                  {s.desc}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
                <span className="text-[10px] font-medium bg-surface-muted text-text-secondary px-2 py-0.5 rounded">
                  {s.tag}
                </span>
                <Link to="/contact" className="text-xs font-medium text-brand-orange hover:underline flex items-center gap-0.5">
                  <span>Enquire</span>
                  <ArrowRight size={12} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quality Standards & Environment */}
      <div className="bg-white rounded-2xl border border-border p-6 md:p-8 shadow-xs">
        <div className="max-w-2xl mb-6">
          <span className="text-xs font-semibold text-brand-orange uppercase tracking-wider">Quality Systems</span>
          <h2 className="text-xl md:text-2xl font-bold text-text-primary mt-0.5">
            ISO 17025 Accredited Facility & Standards
          </h2>
          <p className="text-xs md:text-sm text-text-secondary mt-1 leading-relaxed">
            Our laboratory is built and operated strictly in compliance with international metrology standards for full audit acceptance.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: ShieldCheck,
              title: "ISO 17025 Accredited",
              desc: "Full accreditation ensuring complete acceptance by Tier-1 OEMs and ISO auditors.",
            },
            {
              icon: Layers,
              title: "Environmentally Controlled",
              desc: "Maintained at 20°C ± 1°C and 40–60% RH to eliminate thermal expansion measurement errors.",
            },
            {
              icon: CheckCircle2,
              title: "NPL Traceable Masters",
              desc: "All master equipment directly traceable to National Physical Laboratory measurement standards.",
            },
          ].map((item) => (
            <div key={item.title} className="bg-surface-subtle p-5 rounded-xl border border-border flex flex-col gap-2">
              <item.icon size={20} className="text-brand-orange" />
              <h3 className="text-sm font-semibold text-text-primary">{item.title}</h3>
              <p className="text-xs text-text-secondary leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Contact CTA Banner */}
      <div className="bg-gray-900 text-white rounded-2xl p-6 md:p-10 border border-gray-800 flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg">
        <div className="flex flex-col gap-1 text-center md:text-left">
          <div className="inline-flex items-center justify-center md:justify-start gap-1.5 text-brand-orange text-xs font-semibold uppercase tracking-wider">
            <Award size={14} /> Calibration Enquiry
          </div>
          <h3 className="text-xl md:text-2xl font-bold text-white tracking-tight">
            Need Precision Instrument Calibration?
          </h3>
          <p className="text-xs md:text-sm text-gray-400 max-w-lg mt-0.5">
            Contact our metrology team to request a quote or discuss your calibration and repair requirements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/contact"
            className="bg-brand-orange text-white text-xs md:text-sm font-semibold px-5 py-2.5 rounded-lg hover:bg-orange-600 transition-colors shadow-md flex items-center gap-2"
          >
            <Mail size={15} /> Send Enquiry
          </Link>
          <a
            href="tel:+919503601616"
            className="border border-gray-700 bg-gray-800 text-white text-xs md:text-sm font-medium px-4 py-2.5 rounded-lg hover:bg-gray-700 transition-colors flex items-center gap-2"
          >
            <Phone size={15} className="text-brand-orange" /> +91 9503601616
          </a>
        </div>
      </div>
    </motion.div>
  );
}
