import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, Check, Search } from 'lucide-react';
import { languages } from '../utils/translations';

export default function LanguageSelect({ currentLang, onSelectLanguage, variant = 'light' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);

  const selectedLanguage = languages.find((l) => l.id === currentLang) || languages[0];

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredLanguages = languages.filter(
    (l) =>
      l.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.label.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const isDarkVariant = variant === 'dark';

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* Dropdown Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`group flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 shadow-sm border ${
          isDarkVariant
            ? 'bg-emerald-950/40 text-emerald-100 border-emerald-700/50 hover:bg-emerald-900/60 backdrop-blur-md'
            : 'bg-white/95 text-slate-700 border-slate-200 hover:border-emerald-500 hover:text-emerald-700 hover:shadow-md'
        } focus:outline-none focus:ring-2 focus:ring-emerald-500/40`}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <div className="flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 text-xs font-bold">
          {selectedLanguage.script}
        </div>
        <span className="font-semibold">{selectedLanguage.name}</span>
        <span className="text-xs opacity-70 hidden sm:inline">({selectedLanguage.label})</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-emerald-600' : 'text-slate-400 group-hover:text-slate-600'
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 origin-top-right rounded-2xl bg-white shadow-2xl ring-1 ring-black/10 border border-slate-100 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          {/* Header & Search */}
          <div className="p-2 border-b border-slate-100 mb-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>भाषा चुनें / Select Language</span>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="खोजें / Search language..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all text-slate-800 placeholder-slate-400"
                autoFocus
              />
            </div>
          </div>

          {/* Languages Grid / List */}
          <div className="max-h-64 overflow-y-auto custom-scrollbar space-y-1 pr-1">
            {filteredLanguages.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400">
                कोई भाषा नहीं मिली / No language found
              </div>
            ) : (
              filteredLanguages.map((lang) => {
                const isSelected = lang.id === currentLang;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      onSelectLanguage(lang.id);
                      setIsOpen(false);
                      setSearchTerm('');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm transition-all duration-150 ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/80 shadow-xs'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-emerald-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                          isSelected
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {lang.script}
                      </div>
                      <div>
                        <div className="font-semibold leading-tight text-sm text-slate-900">
                          {lang.name}
                        </div>
                        <div className="text-xs text-slate-500">{lang.label}</div>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
