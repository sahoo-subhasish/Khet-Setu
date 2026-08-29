import React from 'react';

export default function KhetSetuLogo({ 
  className = '', 
  iconSize = 'w-10 h-10', 
  titleSize = 'text-2xl', 
  taglineSize = 'text-xs',
  theme = 'dark', // 'dark' (green text on light bg) or 'light' (white text on green bg)
  showTagline = true,
  tagline = 'किसान से बाजार तक, एक मजबूत सेतु'
}) {
  const isLight = theme === 'light';
  
  return (
    <div className={`inline-flex flex-col items-center select-none ${className}`}>
      {/* Brand Icon Badge */}
      <div className="relative mb-2 flex items-center justify-center">
        <div className={`p-2.5 rounded-2xl ${isLight ? 'bg-white/15 backdrop-blur-md shadow-inner border border-white/20' : 'bg-emerald-50 shadow-sm border border-emerald-100'}`}>
          <svg 
            className={`${iconSize} transition-transform duration-300 hover:scale-105`} 
            viewBox="0 0 48 48" 
            fill="none" 
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Arched Bridge & Tilled Furrows */}
            <path 
              d="M6 34C14 26 34 26 42 34" 
              stroke="#2e7d32" 
              strokeWidth="3.5" 
              strokeLinecap="round" 
            />
            <path 
              d="M10 39C16 33 32 33 38 39" 
              stroke="#388e3c" 
              strokeWidth="3" 
              strokeLinecap="round" 
            />
            <path 
              d="M15 44C19 40 29 40 33 44" 
              stroke="#4caf50" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
            />

            {/* Central Sprout Stem */}
            <path 
              d="M24 28V15" 
              stroke="#2e7d32" 
              strokeWidth="3" 
              strokeLinecap="round" 
            />

            {/* Left Leaf */}
            <path 
              d="M24 20C17 19 14 11 20 9C26 7 24 18 24 20Z" 
              fill="#43a047" 
            />

            {/* Right Leaf */}
            <path 
              d="M24 15C29 12 36 14 34 8C31 2 24 11 24 15Z" 
              fill="#2e7d32" 
            />

            {/* Small Sun Ray / Spark */}
            <circle cx="24" cy="4" r="1.5" fill="#f59e0b" />
          </svg>
        </div>
      </div>

      {/* Brand Title */}
      <h1 className={`font-bold tracking-tight ${titleSize} ${isLight ? 'text-white' : 'text-[#1e3a1e]'} font-sans flex items-center gap-1`}>
        <span>Khet</span>
        <span className={isLight ? 'text-emerald-300' : 'text-[#2e7d32]'}>Setu</span>
      </h1>

      {/* Tagline */}
      {showTagline && (
        <p className={`font-medium tracking-wide mt-0.5 text-center ${taglineSize} ${isLight ? 'text-emerald-100/90' : 'text-[#2e7d32]/90'}`}>
          {tagline}
        </p>
      )}
    </div>
  );
}
