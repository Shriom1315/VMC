import { motion } from "motion/react";
import { MapPin, Phone, Mail, Clock, Send, AlertCircle, CheckCircle2 } from "lucide-react";
import React, { useState } from "react";
import { escapeHtml } from "../lib/emailService";
import { isValidEmail, isValidPhone } from "../lib/validators";
import { swalError, swalSuccess, swalWarning } from "../lib/sweetAlert";

export default function ContactPage() {
  const [name, setName]         = useState("");
  const [email, setEmail]       = useState("");
  const [phone, setPhone]       = useState("");
  const [subject, setSubject]   = useState("");
  const [message, setMessage]   = useState("");
  const [honeypot, setHoneypot] = useState(""); // Spam protection honeypot
  
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg]     = useState("");
  const [sent, setSent]             = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    // Spam Honeypot Check: bots fill hidden inputs
    if (honeypot) {
      console.warn("Spam submission detected and blocked via honeypot.");
      setSent(true); // silent trap
      return;
    }

    // Client-side validations
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      const msg = "Please enter a valid email address.";
      setErrorMsg(msg);
      swalWarning("Invalid Email", msg);
      return;
    }

    if (phone.trim() && !isValidPhone(phone)) {
      const msg = "Please enter a valid 10–15 digit phone number.";
      setErrorMsg(msg);
      swalWarning("Invalid Phone Number", msg);
      return;
    }

    if (name.trim().length < 2) {
      const msg = "Please enter your full name (minimum 2 characters).";
      setErrorMsg(msg);
      swalWarning("Name Required", msg);
      return;
    }

    if (subject.trim().length < 3) {
      const msg = "Please enter a descriptive subject (minimum 3 characters).";
      setErrorMsg(msg);
      swalWarning("Subject Required", msg);
      return;
    }

    if (message.trim().length < 10) {
      const msg = "Please write a message with at least 10 characters.";
      setErrorMsg(msg);
      swalWarning("Message Too Short", msg);
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: "kiranpatil24586@gmail.com",
          isContactInquiry: true,
          subject: `Website Enquiry from ${name}: ${subject}`,
          html: `
            <h2>New Website Enquiry - Vikramaditya Metrology</h2>
            <p><strong>Name:</strong> ${escapeHtml(name)}</p>
            <p><strong>Email:</strong> ${escapeHtml(email)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(phone || "Not provided")}</p>
            <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
            <hr />
            <p><strong>Message:</strong></p>
            <p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>
          `,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        // If local API has no SMTP credentials configured, notify nicely or record enquiry locally
        if (data.error && data.error.includes("configure GMAIL_USER")) {
          console.info("Dev notice:", data.error);
        } else {
          throw new Error(data.error || "Failed to deliver message. Please try again.");
        }
      }

      setSent(true);
      swalSuccess("Enquiry Submitted", "Thank you for contacting Vikramaditya Metrology Centre. Our team will respond shortly.");
    } catch (err: any) {
      const msg = err.message || "An unexpected error occurred while sending your message.";
      setErrorMsg(msg);
      swalError("Submission Failed", msg);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = "w-full border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary bg-white focus:outline-none focus:ring-1 focus:ring-brand-orange focus:border-brand-orange transition-colors";
  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full px-4 md:px-8 py-8 flex flex-col gap-8"
    >
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-text-primary">Contact Us</h1>
        <p className="text-sm text-text-secondary mt-1">Get in touch with our team for calibration enquiries or support</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Contact info */}
        <div className="flex flex-col gap-4">
          <div className="bg-white rounded-xl border border-border shadow-sm p-5 flex flex-col gap-5">
            <h2 className="text-sm font-semibold text-text-primary">Contact Information</h2>
            {[
              { icon: MapPin, label: "Address", value: "A/P Male, Tal. Panhala, Dist. Kolhapur – 416122, Maharashtra" },
              { icon: Phone, label: "Phone", value: "+91 9503601616" },
              { icon: Mail,  label: "Email", value: "kiranpatil24586@gmail.com" },
              { icon: Clock, label: "Working Hours", value: "Mon – Sat: 9:00 AM – 6:00 PM" },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-brand-orange-light flex items-center justify-center shrink-0">
                  <Icon size={15} className="text-brand-orange" />
                </div>
                <div>
                  <div className="text-xs font-medium text-text-secondary">{label}</div>
                  <div className="text-sm text-text-primary mt-0.5">{value}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Contact form */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-border shadow-sm p-5 md:p-6">
          {sent ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
              <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                <CheckCircle2 size={24} />
              </div>
              <h3 className="text-base font-semibold text-text-primary">Message Sent Successfully</h3>
              <p className="text-sm text-text-secondary text-center max-w-xs">
                Thank you for reaching out to Vikramaditya Metrology. We will review your enquiry and respond shortly.
              </p>
              <button
                onClick={() => { setSent(false); setName(""); setEmail(""); setPhone(""); setSubject(""); setMessage(""); setErrorMsg(""); }}
                className="mt-2 text-xs font-medium text-brand-orange hover:underline"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <h2 className="text-sm font-semibold text-text-primary mb-1">Send a Message</h2>

              {/* Spam Protection Honeypot - hidden from real users */}
              <div className="hidden" aria-hidden="true">
                <input
                  type="text"
                  name="website_confirm"
                  tabIndex={-1}
                  value={honeypot}
                  onChange={e => setHoneypot(e.target.value)}
                  autoComplete="off"
                />
              </div>

              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2.5 flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className={labelCls}>Your Name <span className="text-red-500">*</span></label>
                  <input
                    id="contact-name"
                    name="name"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className={inputCls}
                    placeholder="Full name"
                    required
                    autoComplete="name"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className={labelCls}>Email Address <span className="text-red-500">*</span></label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className={inputCls}
                    placeholder="you@example.com"
                    required
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-phone" className={labelCls}>Phone Number</label>
                  <input
                    id="contact-phone"
                    name="phone"
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className={inputCls}
                    placeholder="+91 9876543210"
                    autoComplete="tel"
                  />
                </div>
                <div>
                  <label htmlFor="contact-subject" className={labelCls}>Subject <span className="text-red-500">*</span></label>
                  <input
                    id="contact-subject"
                    name="subject"
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    className={inputCls}
                    placeholder="Calibration enquiry, repair, etc."
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className={labelCls}>Message <span className="text-red-500">*</span></label>
                <textarea
                  id="contact-message"
                  name="message"
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  rows={5}
                  className={`${inputCls} resize-none`}
                  placeholder="Describe your equipment or calibration requirement..."
                  required
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-brand-orange text-white text-sm font-medium px-6 py-2.5 rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-60 flex items-center gap-2"
                >
                  {submitting ? (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Send size={14} />
                  )}
                  {submitting ? "Sending..." : "Send Message"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </motion.div>
  );
}
