import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { 
  TrendingUp, 
  CreditCard, 
  Clock, 
  CheckCircle2, 
  ShieldCheck, 
  ArrowUpRight, 
  Download, 
  DollarSign, 
  Landmark, 
  AlertCircle,
  FileCheck2
} from 'lucide-react';
import { mockDriverProfile, mockPastTrips } from '../../utils/transporterMockData';

export default function TransporterEarnings() {
  const { lang = 'en', t } = useOutletContext() || {};
  const tr = t?.earnings || {};

  const [payoutSuccess, setPayoutSuccess] = useState(false);
  const metrics = mockDriverProfile.metrics;

  const handleRequestPayout = () => {
    setPayoutSuccess(true);
    setTimeout(() => {
      setPayoutSuccess(false);
    }, 4000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* PAGE HEADER */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300">
              {lang === 'hi' ? 'एस्क्रो सुरक्षित बैंक खाता' : 'Escrow Secured Ledger'}
            </span>
            <span className="text-xs text-slate-400 font-bold">
              State Bank of India •••• 4912
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
            {tr.title || 'Earnings & Bank Settlements'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 font-medium">
            {tr.subtitle || 'Transparent trip-by-trip escrow payouts directly linked to completed logistics legs'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRequestPayout}
          disabled={payoutSuccess}
          className="px-5 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs sm:text-sm transition-all shadow-md shadow-emerald-900/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Landmark className="w-4 h-4" />
          <span>{payoutSuccess ? (lang === 'hi' ? 'अनुरोध दर्ज हुआ!' : 'Request Sent!') : (tr.requestPayout || 'Request Immediate Bank Payout')}</span>
        </button>
      </div>

      {/* SUCCESS BANNER */}
      {payoutSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2.5 animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>
            {lang === 'hi'
              ? 'सफलता! ₹4,850 का त्वरित बैंक भुगतान आपके पंजीकृत बैंक खाते (SBI •••• 4912) में संसाधित किया जा रहा है।'
              : 'Success! Payout request of ₹4,850 has been initiated to your registered bank account (SBI •••• 4912).'}
          </span>
        </div>
      )}

      {/* METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Lifetime Earnings */}
        <div className="p-5 rounded-3xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
            {tr.lifetimeEarnings || 'Total Payout Earned'}
          </span>
          <div className="font-mono font-black text-2xl sm:text-3xl text-slate-900">
            ₹{metrics.lifetimeEarnings?.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] font-bold text-emerald-700 mt-2 block flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>+18.4% {lang === 'hi' ? 'पिछले माह की तुलना में' : 'vs last month'}</span>
          </span>
        </div>

        {/* Ready for Bank Transfer */}
        <div className="p-5 rounded-3xl bg-emerald-50/80 border border-emerald-200 shadow-2xs">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 block mb-1">
            {tr.availableForWithdrawal || 'Ready for Bank Transfer'}
          </span>
          <div className="font-mono font-black text-2xl sm:text-3xl text-emerald-900">
            ₹{metrics.pendingPayout?.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] font-bold text-emerald-700 mt-2 block flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? '24 घंटे में ऑटो-क्रेडिट' : 'Auto-credited in 24 hrs'}</span>
          </span>
        </div>

        {/* Completed This Month */}
        <div className="p-5 rounded-3xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
            {tr.processedThisMonth || 'Processed This Month'}
          </span>
          <div className="font-mono font-black text-2xl sm:text-3xl text-slate-900">
            ₹42,800
          </div>
          <span className="text-[11px] text-slate-500 font-semibold mt-2 block">
            {metrics.tripsCompletedThisMonth} {lang === 'hi' ? 'लॉजिस्टिक्स लेग्स पूर्ण' : 'logistics legs verified'}
          </span>
        </div>

        {/* Average per Trip */}
        <div className="p-5 rounded-3xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
            {lang === 'hi' ? 'औसत आय प्रति ट्रिप' : 'Avg. Payout / Leg'}
          </span>
          <div className="font-mono font-black text-2xl sm:text-3xl text-slate-900">
            ₹1,945
          </div>
          <span className="text-[11px] text-slate-500 font-semibold mt-2 block">
            {lang === 'hi' ? 'फर्स्ट व इंटर-हब औसत' : 'First-mile & Inter-hub avg'}
          </span>
        </div>
      </div>

      {/* LEG-BY-LEG PAYOUT AUDIT TABLE */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-emerald-700" />
            <h3 className="font-extrabold text-slate-900 text-base">
              {tr.payoutHistory || 'Leg-by-Leg Payout Audit'}
            </h3>
          </div>

          <span className="text-xs text-slate-400 font-medium">
            {lang === 'hi' ? 'नवीनतम भुगतान' : 'Recent Settlements'}
          </span>
        </div>

        <div className="overflow-x-auto divide-y divide-slate-100">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 uppercase font-extrabold text-[10px] tracking-wider pb-2">
                <th className="py-2.5">{tr.txnId || 'Transaction Ref'}</th>
                <th className="py-2.5">{tr.legType || 'Leg Category'}</th>
                <th className="py-2.5">{lang === 'hi' ? 'मार्ग कॉरिडोर' : 'Route Corridor'}</th>
                <th className="py-2.5">{tr.payoutDate || 'Date'}</th>
                <th className="py-2.5 text-right">{tr.amount || 'Amount'}</th>
                <th className="py-2.5 text-right">{tr.status || 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mockPastTrips.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 font-mono font-bold text-slate-800">
                    {p.payoutTxnId}
                  </td>
                  <td className="py-3">
                    <span className="font-bold text-slate-700">
                      {p.legTypeLabel}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-400">
                      {p.manifestNumber}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600 font-medium">
                    {p.fromCity} ➔ {p.toCity}
                  </td>
                  <td className="py-3 text-slate-500 font-medium">
                    {p.date.split(',')[0]}
                  </td>
                  <td className="py-3 text-right font-mono font-black text-slate-900">
                    ₹{p.payoutAmount?.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 text-right">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{tr.released || 'Released'}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
