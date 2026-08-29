import React from 'react';
import { PhoneCall, MessageCircle, HelpCircle, X, ShieldCheck } from 'lucide-react';

export default function HelpModal({ isOpen, onClose, t }) {
  if (!isOpen) return null;

  const help = t.helpModal || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden p-6 sm:p-7 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 leading-tight">
              {help.title || 'किसान सहायता केंद्र'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {help.subtitle || 'हम आपकी सहायता के लिए सदैव उपलब्ध हैं'}
            </p>
          </div>
        </div>

        {/* Action Cards */}
        <div className="space-y-3 mb-6">
          {/* Toll-free phone */}
          <a
            href="tel:18001801551"
            className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 hover:bg-emerald-100/70 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-emerald-900">
                  {help.tollFreeTitle || 'टोल-फ्री किसान हेल्पलाइन'}
                </div>
                <div className="text-sm font-bold text-emerald-800 tracking-wide font-mono">
                  {help.tollFreeNumber || '1800-180-1551'}
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold text-emerald-700 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 shadow-2xs group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              कॉल करें
            </span>
          </a>

          {/* WhatsApp Support */}
          <a
            href="https://wa.me/919876543210"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-3.5 rounded-2xl bg-green-50/80 border border-green-200/80 hover:bg-green-100/70 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#25D366] text-white flex items-center justify-center shadow-sm">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  {help.whatsappTitle || 'व्हाट्सएप सहायता'}
                </div>
                <div className="text-xs text-slate-500">
                  {help.whatsappDesc || 'त्वरित मैसेज सहायता'}
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold text-green-800 bg-white px-2.5 py-1 rounded-lg border border-green-200 shadow-2xs group-hover:bg-[#25D366] group-hover:text-white transition-colors">
              चैट करें
            </span>
          </a>
        </div>

        {/* FAQs */}
        <div className="border-t border-slate-100 pt-4 space-y-2.5 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="font-semibold text-slate-800 mb-1">{help.faq1Q}</div>
            <div className="text-slate-600 leading-relaxed">{help.faq1A}</div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="font-semibold text-slate-800 mb-1">{help.faq2Q}</div>
            <div className="text-slate-600 leading-relaxed">{help.faq2A}</div>
          </div>
        </div>

        {/* Close action */}
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
        >
          {help.closeBtn || 'बंद करें'}
        </button>
      </div>
    </div>
  );
}
