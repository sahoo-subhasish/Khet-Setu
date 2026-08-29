import React, { useState, useEffect } from 'react';
import { Truck, Wheat, Store, Users, ShieldCheck, Sparkles } from 'lucide-react';
import heroImage from '../assets/khet_setu_hero.jpg';

export default function HeroIllustration({ t, currentLang }) {
  const [activeSlide, setActiveSlide] = useState(0);

  const slides = t.slides || [];

  // Auto rotate slides every 5 seconds
  useEffect(() => {
    if (!slides.length) return;
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [slides.length]);

  const currentSlideData = slides[activeSlide] || slides[0];

  return (
    <div className="relative w-full h-full min-h-full flex flex-col justify-between bg-gradient-to-b from-[#1b4320] via-[#16381a] to-[#0d2310] text-white p-6 lg:p-10 xl:p-14 select-none overflow-hidden">
      {/* Background Graphic & Photographic Blend */}
      <div className="absolute inset-0 z-0">
        <img
          src={heroImage}
          alt="KhetSetu Indian Agriculture"
          className="w-full h-full object-cover object-center opacity-40 mix-blend-luminosity scale-105 transition-transform duration-1000 ease-out hover:scale-100"
          onError={(e) => {
            e.target.style.display = 'none';
          }}
        />
        {/* Lush Green Gradients overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0c2210] via-[#143d1a]/85 to-[#1a4a22]/70" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(74,222,128,0.2),transparent_70%)]" />
      </div>

      {/* Top Bar / Trust Badge */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-400/30 text-emerald-200 text-xs font-semibold tracking-wide shadow-sm">
          <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span>{currentSlideData?.badge || 'KhetSetu Digital Mandi'}</span>
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs text-emerald-200/90 font-medium bg-black/30 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>100% सुरक्षित एवं सत्यापित</span>
        </div>
      </div>

      {/* Center Circular Agritech Constellation / Orbit UI (matching user screenshot) */}
      <div className="relative z-10 my-auto py-8 flex items-center justify-center">
        <div className="relative w-72 h-72 sm:w-80 sm:h-80 xl:w-96 xl:h-96 flex items-center justify-center">
          {/* Outer Dashed Orbit Line */}
          <div className="absolute inset-0 rounded-full border border-emerald-400/30 border-dashed animate-spin-slow" />
          
          {/* Subtle Glow Ring */}
          <div className="absolute inset-8 rounded-full bg-emerald-500/10 backdrop-blur-sm border border-emerald-300/20 shadow-[0_0_60px_rgba(52,211,153,0.3)]" />

          {/* Central Sprout Medallion Badge */}
          <div className="relative z-20 w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-gradient-to-b from-[#e8f5e9] to-[#c8e6c9] p-2 shadow-2xl border-4 border-white/90 flex flex-col items-center justify-center transform hover:scale-105 transition-transform duration-300">
            <div className="w-full h-full rounded-full bg-emerald-50 flex flex-col items-center justify-center overflow-hidden relative shadow-inner">
              <div className="w-16 h-16 flex items-center justify-center text-emerald-700">
                <svg viewBox="0 0 48 48" fill="none" className="w-full h-full">
                  <path d="M8 32C16 26 32 26 40 32" stroke="#2e7d32" strokeWidth="3" strokeLinecap="round" />
                  <path d="M12 37C18 32 30 32 36 37" stroke="#388e3c" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M24 28V16" stroke="#2e7d32" strokeWidth="3" strokeLinecap="round" />
                  <path d="M24 20C18 19 15 12 20 10C25 8 24 18 24 20Z" fill="#43a047" />
                  <path d="M24 16C28 13 34 15 33 10C30 5 24 13 24 16Z" fill="#2e7d32" />
                </svg>
              </div>
            </div>
          </div>

          {/* Connected Orbital Nodes (Wheat, Truck, Store, Farmers) */}
          
          {/* Top Node: Logistics Truck */}
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 group">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white text-emerald-800 shadow-xl border-2 border-emerald-300 flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white cursor-pointer">
              <Truck className="w-6 h-6" />
            </div>
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/85 backdrop-blur-md px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap text-white shadow-lg">
              {t.features?.logistics || 'Logistics'}
            </div>
          </div>

          {/* Right Node: Mandi / Store */}
          <div className="absolute top-1/2 -right-4 -translate-y-1/2 group">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white text-emerald-800 shadow-xl border-2 border-emerald-300 flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white cursor-pointer">
              <Store className="w-6 h-6" />
            </div>
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/85 backdrop-blur-md px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap text-white shadow-lg">
              {t.features?.market || 'Market'}
            </div>
          </div>

          {/* Bottom Node: Farmers Community */}
          <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 group">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white text-emerald-800 shadow-xl border-2 border-emerald-300 flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white cursor-pointer">
              <Users className="w-6 h-6" />
            </div>
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/85 backdrop-blur-md px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap text-white shadow-lg">
              {t.features?.community || 'Community'}
            </div>
          </div>

          {/* Left Node: Wheat / Harvest */}
          <div className="absolute top-1/2 -left-4 -translate-y-1/2 group">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white text-emerald-800 shadow-xl border-2 border-emerald-300 flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white cursor-pointer">
              <Wheat className="w-6 h-6" />
            </div>
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/85 backdrop-blur-md px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap text-white shadow-lg">
              {t.features?.crops || 'Crops'}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Text & Content matching user screenshot */}
      <div className="relative z-10 mt-auto">
        <div className="transition-all duration-500 ease-in-out">
          <h2 className="text-2xl sm:text-3xl xl:text-4xl font-extrabold tracking-tight text-white flex items-center gap-2">
            <span>{currentSlideData?.title}</span>
          </h2>
          <p className="text-emerald-200/95 text-base sm:text-lg font-medium mt-1.5">
            {currentSlideData?.subtitle}
          </p>

          <div className="w-14 h-1.5 bg-emerald-400 rounded-full my-4" />

          <p className="text-emerald-100/90 text-sm sm:text-base leading-relaxed max-w-xl">
            {currentSlideData?.desc}
          </p>
        </div>

        {/* Carousel Pagination Dots */}
        <div className="flex items-center gap-2.5 mt-8">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveSlide(idx)}
              className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                activeSlide === idx
                  ? 'w-8 bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]'
                  : 'w-2.5 bg-white/40 hover:bg-white/70'
              }`}
              aria-label={`Slide ${idx + 1}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
