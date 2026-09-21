import React, { useState, useRef, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  Sprout,
  Plus,
  Edit3,
  Trash2,
  Search,
  CheckCircle2,
  X,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Package,
  TrendingUp,
  Image as ImageIcon,
  Calendar,
  Percent,
  ShieldCheck,
  Check,
  ChevronDown,
  FileCheck,
  Upload,
  Leaf,
  Tag,
  Loader2,
  Star,
  MessageSquare
} from 'lucide-react';
import { farmerTranslations } from '../../utils/farmerTranslations';
import { apiFetch } from '../../utils/apiClient';

// Category Default Images Map (Ensures every crop category gets its accurate default image)
const CATEGORY_DEFAULT_IMAGES = {
  dairy_poultry: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80',
  leafy_vegetables: 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=800&q=80',
  flowers: 'https://images.unsplash.com/photo-1561181286-d3fee7d55364?auto=format&fit=crop&w=800&q=80',
  vegetables: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
  veggies: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
  fruits: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
  oilseeds: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
  roots_tubers: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
  tubers: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
  grains: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
  pulses: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
  spices: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
  cash_crops: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
};

// ============================================================================
// 1. CROPS & DYNAMIC VARIETIES DATABASE
// ============================================================================
const CROPS_DATABASE = [
  {
    name: 'Rice',
    nameHi: 'धान / चावल (Rice)',
    category: 'grains',
    image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Basmati 1121 (Extra Long Grain)',
      'Pusa Basmati 1509',
      'Pusa Basmati 1401',
      'Sona Masoori Premium',
      'IR64 Raw / Parboiled',
      'Gobindobhog Aromatic',
      'Swarna Medium Grain',
      'Samba Mahsuri (BPT 5204)',
      'Katarni Fragrant Rice',
      'Desi Organic Paddy'
    ]
  },
  {
    name: 'Wheat',
    nameHi: 'गेहूं (Wheat)',
    category: 'grains',
    image: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'MP Sharbati Gold',
      'Lokwan Heavy Grain',
      'HD-2967 High Yield',
      'HD-3086 (Pusa Gautami)',
      'PBW-343 Certified',
      'C-306 Desi Premium',
      'Khapli / Emmer Wheat (Diabetic Friendly)',
      'GW-496 Super Quality'
    ]
  },
  {
    name: 'Maize',
    nameHi: 'मक्का (Maize / Sweet Corn)',
    category: 'grains',
    image: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Golden Sweet Hybrid F1',
      'HQPM-1 (Quality Protein Maize)',
      'African Tall Fodder/Grain',
      'Ganga-5 Yellow',
      'Sweet Corn Sugar-75',
      'Pioneer 30V92 Yellow Hybrid'
    ]
  },
  {
    name: 'Potato',
    nameHi: 'आलू (Potato)',
    category: 'roots_tubers',
    image: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Kufri Jyoti (Table & Storage)',
      'Kufri Pukhraj Early',
      'Kufri Bahar (Medium White)',
      'Kufri Chipsona-1 (Processing)',
      'Lady Rosetta (Crisping)',
      'Desi Red Potato (Lal Aloo)'
    ]
  },
  {
    name: 'Tomato',
    nameHi: 'टमाटर (Tomato)',
    category: 'vegetables',
    image: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Desi Hybrid Himsona',
      'Pusa Ruby Open Pollinated',
      'Vaishali Deep Red Hybrid',
      'Abhinav Semi-Determinate',
      'Roma Plum Processing',
      'Cherry Tomato Sweet Red'
    ]
  },
  {
    name: 'Onion',
    nameHi: 'प्याज (Onion)',
    category: 'vegetables',
    image: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Nasik Red Medium-Large',
      'Pune Fursungi (Long Shelf-Life)',
      'Bhima Super Rabi Red',
      'White Onion (Export Dehydration)',
      'Sambhar Small Shallot',
      'Bellary Red Giant'
    ]
  },
  {
    name: 'Garlic',
    nameHi: 'लहसुन (Garlic)',
    category: 'vegetables',
    image: 'https://images.unsplash.com/photo-1540148426945-6cf22a6b2383?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Yamuna Safed (G-1)',
      'Agrifound Parvati Bold',
      'Bhima Purple Ooty',
      'Desi Lehsun High Pungency'
    ]
  },
  {
    name: 'Ginger',
    nameHi: 'अदरक (Ginger)',
    category: 'spices',
    image: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Maran Grade A',
      'Nadia Bold Low Fiber',
      'Rio-de-Janeiro Juicy',
      'Varada High Yield',
      'Desi Fresh Pahadi Ginger'
    ]
  },
  {
    name: 'Mustard',
    nameHi: 'सरसों (Mustard)',
    category: 'oilseeds',
    image: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Pusa Bold High Oil',
      'Kranti Black Mustard',
      'Giriraj (DRMRIJ-31)',
      'Varuna (T-59)',
      'Pili Sarson (Yellow Mustard 42% Oil)',
      'RH-749 Northern'
    ]
  },
  {
    name: 'Soybean',
    nameHi: 'सोयाबीन (Soybean)',
    category: 'oilseeds',
    image: 'https://images.unsplash.com/photo-1599940824399-b87987ceb72a?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'JS-335 Yellow Standard',
      'JS-9560 Early Maturing',
      'NRC-37 (Ahilya-4)',
      'JS-20-29 High Yield Bold',
      'DS-228 Phule Kalyani'
    ]
  },
  {
    name: 'Chickpea (Chana)',
    nameHi: 'चना (Chickpea / Bengal Gram)',
    category: 'pulses',
    image: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Desi Brown Chana',
      'Dollar / Kabuli Chana (12mm)',
      'JG-11 Wilt Resistant',
      'Pusa-362 Bold Grain',
      'Vishal Maharashtra'
    ]
  },
  {
    name: 'Pigeon Pea (Tur / Arhar)',
    nameHi: 'अरहर / तुअर दाल (Pigeon Pea)',
    category: 'pulses',
    image: 'https://images.unsplash.com/photo-1585994192701-f1a505c8574a?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Asha (ICPL 87119)',
      'Maruti (ICP 8863)',
      'BDN-2 Marathwada Red',
      'Pusa-992 Early'
    ]
  },
  {
    name: 'Moong (Green Gram)',
    nameHi: 'मूंग दाल (Green Gram)',
    category: 'pulses',
    image: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Samrat Lustrous Green',
      'Pusa Vishal Bold Pods',
      'IPM 02-3 Yellow Mosaic Tolerant',
      'Virat Summer Crop'
    ]
  },
  {
    name: 'Apple',
    nameHi: 'सेब (Apple)',
    category: 'fruits',
    image: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Royal Delicious (Kinnaur/Shimla)',
      'Red Delicious Royal Crisp',
      'Golden Delicious Sweet',
      'Gala Premium',
      'Fuji Crisp Crunchy'
    ]
  },
  {
    name: 'Mango',
    nameHi: 'आम (Mango)',
    category: 'fruits',
    image: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Ratnagiri Alphonso (Hapus)',
      'Gir Kesar (Saffron Aroma)',
      'Dasheri Lucknow Special',
      'Langra Banarasi Green',
      'Banganapalli (Benishan)',
      'Totapuri Processing Grade'
    ]
  },
  {
    name: 'Banana',
    nameHi: 'केला (Banana)',
    category: 'fruits',
    image: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Grand Naine (G9 Commercial)',
      'Robusta Semi-Tall',
      'Nendran Kerala Chips Grade',
      'Red Banana (Lal Kela)',
      'Yellaki / Elaichi Sweet'
    ]
  },
  {
    name: 'Chilli',
    nameHi: 'मिर्च (Chilli)',
    category: 'spices',
    image: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Guntur Sannam S4 (High Heat)',
      'Byadgi Deep Red (Rich Color)',
      'Teja Stemless Hot',
      'Kashmiri Mirch (Mild Red)',
      'Pusa Jwala Green Market'
    ]
  },
  {
    name: 'Turmeric',
    nameHi: 'हल्दी (Turmeric)',
    category: 'spices',
    image: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Salem Supreme (High Curcumin)',
      'Nizamabad Polished Finger',
      'Rajapuri Bold Maharashtra',
      'Waigaon GI Tagged Organic',
      'Pragati High Essential Oil'
    ]
  },
  {
    name: 'Cotton',
    nameHi: 'कपास (Cotton)',
    category: 'cash_crops',
    image: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'BT Cotton Hybrid Grade A',
      'Shankar-6 Long Staple',
      'Bunny BT Super White',
      'DCH-32 Extra Long Staple'
    ]
  },
  {
    name: 'Sugarcane',
    nameHi: 'गन्ना (Sugarcane)',
    category: 'cash_crops',
    image: 'https://images.unsplash.com/photo-1527842891421-42eec6e703ea?auto=format&fit=crop&w=800&q=80',
    varieties: [
      'Co 0238 (High Sugar Recovery)',
      'Co 86032 Early Maturing',
      'Co 0118 Drought Tolerant',
      'CoJ 64 High Sugar Cane'
    ]
  },
  {
    name: 'Other',
    nameHi: 'अन्य (अपनी फसल का नाम लिखें)',
    category: 'vegetables',
    image: '',
    varieties: [
      'Standard Quality',
      'Local Desi Variety',
      'Organic Certified',
      'Hybrid Premium',
      'Custom Variety'
    ]
  }
];

const DEFAULT_VARIETIES = [
  'Standard Hybrid F1',
  'Local Desi Traditional',
  'Certified Seed Variety',
  'Grade A High Yield',
  'Organic Heirloom Selection',
  'Export Quality Special'
];

const CATEGORY_OPTIONS = [
  'leafy_vegetables',
  'dairy_poultry',
  'flowers',
  'vegetables',
  'fruits',
  'oilseeds',
  'roots_tubers',
  'grains',
  'pulses',
  'spices',
  'cash_crops'
];

export const formatCategoryLabel = (cat) => {
  if (!cat || cat === 'All') return cat;
  return cat
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const QUANTITY_UNITS = [
  'quintal',
  'kg'
];

const PACKING_TYPES = [
  'Gunny Bag',
  'PP Bag',
  'Jute Bag',
  'Box',
  'Crate',
  'Loose',
  'Other'
];

// Initial default crops
const INITIAL_DEFAULT_CROPS = [
  {
    id: 1,
    name: 'Sweet Corn',
    nameHi: 'स्वीट कॉर्न (मक्का)',
    category: 'grains',
    variety: 'Golden Sweet Hybrid F1',
    isOrganic: true,
    availableFrom: '2026-08-15',
    availableTo: '2026-09-30',
    initialQuantity: 150,
    totalQuantity: 150,
    availableQuantity: 120,
    quantityUnit: 'quintal',
    packingType: 'Gunny Bag',
    pricePerUnit: 3200,
    harvestDate: '2026-08-10',
    moisturePercentage: 11.5,
    image: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
    certificateFileName: 'npof_organic_cert_2026.pdf',
    grade: 'Grade A Export'
  },
  {
    id: 2,
    name: 'Wheat',
    nameHi: 'शरबती गेहूं (Wheat)',
    category: 'grains',
    variety: 'MP Sharbati Gold',
    isOrganic: false,
    availableFrom: '2026-07-01',
    availableTo: '2026-10-31',
    initialQuantity: 400,
    totalQuantity: 400,
    availableQuantity: 350,
    quantityUnit: 'quintal',
    packingType: 'Jute Bag',
    pricePerUnit: 2850,
    harvestDate: '2026-06-25',
    moisturePercentage: 10.2,
    image: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
    certificateFileName: '',
    grade: 'Premium Grade A+'
  },
  {
    id: 3,
    name: 'Tomato',
    nameHi: 'ऑर्गेनिक देसी टमाटर',
    category: 'vegetables',
    variety: 'Desi Hybrid Himsona',
    isOrganic: true,
    availableFrom: '2026-08-20',
    availableTo: '2026-09-10',
    initialQuantity: 100,
    totalQuantity: 100,
    availableQuantity: 75,
    quantityUnit: 'kg',
    packingType: 'Crate',
    pricePerUnit: 1450,
    harvestDate: '2026-08-18',
    moisturePercentage: 88.0,
    image: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
    certificateFileName: 'apeda_inspection_verified.png',
    grade: 'Grade A Fresh'
  },
  {
    id: 4,
    name: 'Mustard',
    nameHi: 'पीली सरसों (Mustard)',
    category: 'oilseeds',
    variety: 'Pusa Bold Yellow',
    isOrganic: true,
    availableFrom: '2026-08-01',
    availableTo: '2026-11-15',
    initialQuantity: 120,
    totalQuantity: 120,
    availableQuantity: 95,
    quantityUnit: 'quintal',
    packingType: 'Gunny Bag',
    pricePerUnit: 5800,
    harvestDate: '2026-07-28',
    moisturePercentage: 8.5,
    image: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
    certificateFileName: 'oilseed_board_quality.pdf',
    grade: 'Export Grade A'
  }
];

// ============================================================================
// SEARCHABLE DROPDOWN REUSABLE COMPONENT
// ============================================================================
function SearchableSelect({
  label,
  questionNum,
  value,
  onChange,
  options = [],
  placeholder = 'Select or search...',
  allowCustom = true,
  helperText = '',
  required = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = options.filter((opt) => {
    const text = typeof opt === 'string' ? opt : opt.name || '';
    return text.toLowerCase().includes(query.toLowerCase());
  });

  const handleSelect = (selectedVal) => {
    onChange(selectedVal);
    setIsOpen(false);
    setQuery('');
  };

  const handleCustomAdd = () => {
    if (query.trim()) {
      onChange(query.trim());
      setIsOpen(false);
      setQuery('');
    }
  };

  return (
    <div className="space-y-1 relative" ref={containerRef}>
      <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
        <span className="flex items-center gap-1.5">
          {questionNum && (
            <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
              {questionNum}
            </span>
          )}
          <span>{label}</span>
          {required && <span className="text-rose-500">*</span>}
        </span>
        <span className="text-[9px] text-slate-400 font-normal">Searchable</span>
      </label>

      <div
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between px-3 py-2 bg-white border rounded-xl cursor-pointer transition-all text-xs ${isOpen
            ? 'border-emerald-600 ring-2 ring-emerald-500/20 shadow-xs'
            : 'border-slate-200 hover:border-slate-300'
          }`}
      >
        <span className={`font-semibold truncate ${value ? 'text-slate-900' : 'text-slate-400'}`}>
          {value || placeholder}
        </span>
        <div className="flex items-center gap-1 text-slate-400">
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 hover:text-slate-600 rounded"
              title="Clear"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-600' : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="p-1.5 border-b border-slate-100 bg-slate-50">
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type to filter..."
                className="w-full pl-7 pr-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 text-slate-800"
              />
            </div>
          </div>

          <div className="max-h-48 overflow-y-auto p-1 space-y-0.5 custom-scrollbar">
            {filtered.length > 0 ? (
              filtered.map((item, idx) => {
                const itemVal = typeof item === 'string' ? item : item.name;
                const itemSub = typeof item === 'object' && item.nameHi ? item.nameHi : '';
                const isSelected = value === itemVal;

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelect(itemVal)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${isSelected
                        ? 'bg-emerald-50 text-emerald-800 font-bold'
                        : 'text-slate-700 hover:bg-slate-100'
                      }`}
                  >
                    <div className="truncate">
                      <span>{itemVal}</span>
                      {itemSub && <span className="text-[10px] text-slate-400 ml-1 font-normal">({itemSub})</span>}
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>
                );
              })
            ) : (
              <div className="p-2.5 text-center text-xs text-slate-400">
                <span>No matches found</span>
              </div>
            )}

            {allowCustom && query.trim() && !options.some(opt => (typeof opt === 'string' ? opt : opt.name).toLowerCase() === query.trim().toLowerCase()) && (
              <button
                type="button"
                onClick={handleCustomAdd}
                className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-left text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold border border-dashed border-emerald-300 mt-1 cursor-pointer"
              >
                <Plus className="w-3 h-3 text-emerald-700" />
                <span>Use custom: "{query.trim()}"</span>
              </button>
            )}
          </div>
        </div>
      )}

      {helperText && (
        <p className="text-[9px] text-slate-400">{helperText}</p>
      )}
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================
export default function MyCrops() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const navigate = useNavigate();

  // Live Backend Profile State
  const [liveProfile, setLiveProfile] = useState(() => {
    try {
      const raw = localStorage.getItem('khetsetu_user_profile');
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn(e);
    }
    return null;
  });

  const farmName =
    liveProfile?.profileData?.farmName ||
    liveProfile?.profileData?.fpoName ||
    liveProfile?.profileData?.fullName ||
    liveProfile?.user?.name ||
    (lang === 'hi' ? 'मेरी फ़सलें' : 'My Agriculture Farm');

  // Live Crops State with LocalStorage Persistence & API Hydration
  const [crops, setCrops] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_farmer_crops');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to load crops from localStorage:', e);
    }
    return [];
  });

  // Fetch real-time profile and my crops from MongoDB backend on mount
  useEffect(() => {
    const fetchProfileAndCrops = async () => {
      try {
        const profRes = await apiFetch('/api/profile/me');
        if (profRes.ok) {
          const profJson = await profRes.json();
          if (profJson.roleProfile || profJson.user) {
            setLiveProfile((prev) => ({
              ...prev,
              user: profJson.user,
              profileData: profJson.roleProfile || prev?.profileData,
            }));
          }
        }
      } catch (err) {
        console.warn('Backend profile fetch notice:', err.message);
      }

      try {
        const cropRes = await apiFetch('/api/crops/my');
        if (cropRes.ok) {
          const cropJson = await cropRes.json();
          if (cropJson.success && Array.isArray(cropJson.crops)) {
            const mapped = cropJson.crops.map((c) => {
              const initQty = c.totalQuantity || c.availableQuantity || 0;
              const availQty = c.availableQuantity !== undefined ? c.availableQuantity : initQty;
              const soldQty = Math.max(0, initQty - availQty);

              return {
                id: c._id || c.id,
                name: c.cropName || c.name,
                category: c.cropCategory || c.category || 'grains',
                variety: c.variety || 'Standard Quality',
                isOrganic: Boolean(c.isOrganic),
                initialQuantity: initQty,
                totalQuantity: initQty,
                availableQuantity: availQty,
                soldQuantity: soldQty,
                quantityUnit: c.unit || c.quantityUnit || 'quintal',
                pricePerUnit: c.pricePerUnit || 0,
                harvestDate: c.harvestDate ? c.harvestDate.split('T')[0] : '',
                image: (c.images && c.images[0]) || c.image || 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
                status: c.status || 'active',

                perishabilityLevel: c.perishabilityLevel,
                maxDeliveryRadiusKm: c.maxDeliveryRadiusKm,
              };
            });
            setCrops(mapped);
          }
        }
      } catch (err) {
        console.warn('Backend my crops fetch notice:', err.message);
      }
    };

    fetchProfileAndCrops();
  }, []);

  // Save to LocalStorage whenever crops change
  useEffect(() => {
    try {
      localStorage.setItem('khetsetu_farmer_crops', JSON.stringify(crops));
    } catch (e) {
      console.warn('Failed to save crops to localStorage:', e);
    }
  }, [crops]);

  // Filters and search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Modal / Overlay State for Add / Create Crop & Profile Incomplete Warning
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [deleteTargetCrop, setDeleteTargetCrop] = useState(null); // { id, name }
  const [modalMode, setModalMode] = useState('add'); // 'add' | 'edit'
  const [editingCropId, setEditingCropId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  // Check if farmer/fpo profile has been completed
  const isProfileComplete = Boolean(
    liveProfile && (
      liveProfile.isProfileComplete ||
      liveProfile.profileData?.farmName ||
      liveProfile.profileData?.fullName ||
      liveProfile.profileData?.fpoName ||
      liveProfile.profileData?.address?.district ||
      liveProfile.profileData?.address?.state ||
      liveProfile.profileData?.district ||
      liveProfile.profileData?.state ||
      liveProfile.user?.name
    )
  );

  // File input refs
  const imageInputRef = useRef(null);
  const certInputRef = useRef(null);
  const [isImageDragging, setIsImageDragging] = useState(false);
  const [isCertDragging, setIsCertDragging] = useState(false);

  // Initial Form Data corresponding to the 13 questions
  const initialFormData = {
    cropName: '',
    customCropName: '',
    cropCategory: 'grains',
    variety: '',
    isOrganic: 'No',
    availableFrom: '',
    availableTo: '',
    totalQuantity: '',
    quantityUnit: 'quintal',
    packingType: 'Gunny Bag',
    pricePerUnit: '',
    harvestDate: '',
    moisturePercentage: '',
    image: '',
    imageFileName: '',
    certificate: '',
    certificateFileName: '',
    certificateFileSize: ''
  };

  const [formData, setFormData] = useState(initialFormData);

  // Toast State
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const triggerToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: '', type: 'success' });
    }, 3500);
  };

  // Written Crop Listing Reviews Modal State
  const [cropReviewModalListing, setCropReviewModalListing] = useState(null);
  const [cropReviewsList, setCropReviewsList] = useState([]);
  const [cropReviewsStats, setCropReviewsStats] = useState({ averageRating: 0, numReviews: 0 });
  const [cropReviewsLoading, setCropReviewsLoading] = useState(false);

  const handleOpenCropReviews = async (cropListing) => {
    if (!cropListing) return;
    setCropReviewModalListing(cropListing);
    setCropReviewsLoading(true);

    const listingId = cropListing._id || cropListing.id;

    try {
      let res = await apiFetch(`/api/reviews/crop/${listingId}`);
      let data = await res.json().catch(() => ({}));
      if (data && data.success && Array.isArray(data.reviews) && data.reviews.length > 0) {
        setCropReviewsList(data.reviews);
        setCropReviewsStats(data.stats || { averageRating: cropListing.averageRating || 5, numReviews: data.reviews.length });
      } else {
        setCropReviewsList([]);
        setCropReviewsStats({ averageRating: cropListing.averageRating || 0, numReviews: cropListing.numReviews || 0 });
      }
    } catch (err) {
      console.warn('⚠️ Fetching written crop reviews notice:', err.message);
      setCropReviewsList([]);
      setCropReviewsStats({ averageRating: cropListing.averageRating || 0, numReviews: cropListing.numReviews || 0 });
    } finally {
      setCropReviewsLoading(false);
    }
  };

  // Dynamic variety options based on selected Crop Name
  const currentCropObj = CROPS_DATABASE.find(
    (c) => c.name.toLowerCase() === (formData.cropName || '').toLowerCase()
  );
  const dynamicVarietyOptions = currentCropObj ? currentCropObj.varieties : DEFAULT_VARIETIES;

  // Handle Crop Name selection
  const handleCropNameChange = (newCropName) => {
    const matched = CROPS_DATABASE.find(
      (c) => c.name.toLowerCase() === newCropName.toLowerCase()
    );

    setFormData((prev) => ({
      ...prev,
      cropName: newCropName,
      customCropName: newCropName === 'Other' ? prev.customCropName : '',
      cropCategory: matched && matched.category ? matched.category : prev.cropCategory,
      variety: matched && matched.varieties.length > 0 ? matched.varieties[0] : '',
      image: prev.image && prev.imageFileName ? prev.image : (matched?.image || prev.image)
    }));
  };

  // Open modal for Adding New Crop (Requires Completed Profile)
  const handleOpenAddModal = () => {
    if (!isProfileComplete) {
      setShowWarningModal(true);
      triggerToast(
        lang === 'hi' 
          ? 'फसल बेचने के लिए प्रोफ़ाइल विवरण पूरा करें!' 
          : 'Please complete your profile details before listing a crop for sale.',
        'info'
      );
      return;
    }
    setModalMode('add');
    setEditingCropId(null);
    setFormData(initialFormData);
    setModalError('');
    setIsModalOpen(true);
  };

  // Open modal for Editing Crop
  const handleOpenEditModal = (crop) => {
    if (!crop) return;
    setModalMode('edit');
    setEditingCropId(crop.id);
    setModalError('');
    const isBuiltIn = CROPS_DATABASE.some(c => c.name.toLowerCase() === (crop.name || '').toLowerCase());
    setFormData({
      cropName: isBuiltIn ? (crop.name || '') : 'Other',
      customCropName: isBuiltIn ? '' : (crop.name || ''),
      cropCategory: crop.category || 'grains',
      variety: crop.variety || '',
      isOrganic: crop.isOrganic ? 'Yes' : 'No',
      availableFrom: crop.availableFrom || '',
      availableTo: crop.availableTo || '',
      totalQuantity: crop.totalQuantity != null ? String(crop.totalQuantity) : (crop.stock != null ? String(crop.stock) : ''),
      quantityUnit: crop.quantityUnit || 'quintal',
      packingType: crop.packingType || 'Gunny Bag',
      pricePerUnit: crop.pricePerUnit != null ? String(crop.pricePerUnit) : (crop.price != null ? String(crop.price) : ''),
      harvestDate: crop.harvestDate || '',
      moisturePercentage: crop.moisturePercentage != null ? String(crop.moisturePercentage) : '',
      image: crop.image || '',
      imageFileName: crop.image ? (crop.imageFileName || 'Attached Photo') : '',
      certificate: crop.certificate || '',
      certificateFileName: crop.certificateFileName || '',
      certificateFileSize: crop.certificateFileSize || ''
    });
    setIsModalOpen(true);
  };

  // Seamless Delete Crop from MongoDB Database & Local Cache
  const handleConfirmDeleteCrop = async (cropId, cropName) => {
    setDeletingId(cropId);
    try {
      try {
        const response = await apiFetch(`/api/crops/${cropId}`, { method: 'DELETE' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok && response.status !== 404) {
          throw new Error(data.message || 'Failed to delete crop from database');
        }
      } catch (apiErr) {
        console.warn('Backend API crop delete notice:', apiErr.message);
      }

      // Filter out deleted crop seamlessly across state and localStorage
      const updatedCrops = crops.filter(
        (item) => String(item.id) !== String(cropId) && String(item._id) !== String(cropId)
      );
      setCrops(updatedCrops);

      try {
        localStorage.setItem('khetsetu_farmer_crops', JSON.stringify(updatedCrops));
      } catch (storageErr) {
        console.warn(storageErr);
      }

      triggerToast(
        lang === 'hi' 
          ? `"${cropName}" को डेटाबेस और पोर्टल से सफलतापूर्वक हटाया गया` 
          : `"${cropName}" removed seamlessly from your crop listings and database`,
        'success'
      );
    } catch (err) {
      console.error('Delete crop error:', err);
      triggerToast(err.message || 'Failed to delete crop listing', 'info');
    } finally {
      setDeletingId(null);
      setDeleteTargetCrop(null);
    }
  };

  // Image Upload Handler
  // Image Upload Handler - Uploads directly to Cloudinary (like FileUploadSection)
  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  };

  const processImageFile = async (file) => {
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      alert('Please upload a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert('Image size exceeds 10MB limit.');
      return;
    }

    triggerToast('Uploading crop photo...', 'info');

    try {
      const uploadData = new FormData();
      uploadData.append('document', file);

      const response = await apiFetch('/api/upload/document', {
        method: 'POST',
        body: uploadData,
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok && data.docUrl) {
        setFormData((prev) => ({
          ...prev,
          image: data.docUrl,
          imageFileName: file.name
        }));
        triggerToast('Crop photo uploaded to Cloudinary!');
      } else {
        throw new Error(data.message || 'Upload failed');
      }
    } catch (err) {
      console.warn('Cloudinary upload fallback:', err);
      const fallbackUrl = URL.createObjectURL(file);
      setFormData((prev) => ({
        ...prev,
        image: fallbackUrl,
        imageFileName: file.name
      }));
      triggerToast('Crop photo attached!');
    }
  };

  const handleRemoveImage = (e) => {
    e.stopPropagation();
    setFormData((prev) => ({
      ...prev,
      image: '',
      imageFileName: ''
    }));
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  // Quality Certificate Upload Handler - Uploads directly to Cloudinary
  const handleCertFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processCertFile(file);
  };

  const processCertFile = async (file) => {
    const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(file.type) && !file.name.endsWith('.pdf')) {
      alert('Please upload a valid certificate file (PDF, JPG, or PNG).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      alert('Certificate file size exceeds 15MB limit.');
      return;
    }

    const formattedSize = file.size > 1024 * 1024
      ? (file.size / (1024 * 1024)).toFixed(2) + ' MB'
      : (file.size / 1024).toFixed(0) + ' KB';

    triggerToast('Uploading certificate...', 'info');

    try {
      const uploadData = new FormData();
      uploadData.append('document', file);

      const response = await apiFetch('/api/upload/document', {
        method: 'POST',
        body: uploadData,
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok && data.docUrl) {
        setFormData((prev) => ({
          ...prev,
          certificate: data.docUrl,
          certificateFileName: file.name,
          certificateFileSize: formattedSize
        }));
        triggerToast('Quality certificate uploaded to Cloudinary!');
      } else {
        throw new Error(data.message || 'Upload failed');
      }
    } catch (err) {
      console.warn('Cloudinary upload fallback:', err);
      const fallbackUrl = URL.createObjectURL(file);
      setFormData((prev) => ({
        ...prev,
        certificate: fallbackUrl,
        certificateFileName: file.name,
        certificateFileSize: formattedSize
      }));
      triggerToast('Quality certificate attached!');
    }
  };

  const handleRemoveCert = (e) => {
    e.stopPropagation();
    setFormData((prev) => ({
      ...prev,
      certificate: '',
      certificateFileName: '',
      certificateFileSize: ''
    }));
    if (certInputRef.current) certInputRef.current.value = '';
  };

  // Submit Handler: Adds new crop to the box model grid or updates existing via REST API
  const handleSaveProduct = async (e) => {
    e.preventDefault();

    const isCustom = formData.cropName === 'Other';
    const effectiveCropName = isCustom ? formData.customCropName.trim() : formData.cropName.trim();

    if (!effectiveCropName) {
      setModalError(
        isCustom
          ? (lang === 'hi' ? 'कृपया अपनी फसल का नाम दर्ज करें।' : 'Please enter your custom Crop Name.')
          : (lang === 'hi' ? 'कृपया फसल का नाम दर्ज या चयन करें।' : 'Please enter or select a Crop Name.')
      );
      return;
    }
    if (!formData.image || !formData.image.trim()) {
      setModalError(
        lang === 'hi'
          ? 'फसल की फोटो अपलोड करना अनिवार्य है। कृपया अपनी फसल की फोटो जोड़ें।'
          : 'Crop photo is compulsory. Please attach or upload a photo of your crop before saving.'
      );
      return;
    }
    if (!formData.totalQuantity || parseFloat(formData.totalQuantity) <= 0) {
      setModalError(lang === 'hi' ? 'कृपया मान्य कुल मात्रा दर्ज करें।' : 'Please enter a valid Total Available Quantity.');
      return;
    }
    if (!formData.pricePerUnit || parseFloat(formData.pricePerUnit) <= 0) {
      setModalError(lang === 'hi' ? 'कृपया प्रति इकाई मान्य मूल्य दर्ज करें।' : 'Please enter a valid Price Per Unit.');
      return;
    }
    if (!formData.harvestDate) {
      setModalError(lang === 'hi' ? 'फसल की कटाई की तारीख आवश्यक है।' : 'Harvest Date is required before saving.');
      return;
    }

    setIsSubmitting(true);
    setModalError('');

    const priceNum = parseFloat(formData.pricePerUnit) || 0;
    const qtyNum = parseFloat(formData.totalQuantity) || 0;
    const moistureNum = formData.moisturePercentage ? parseFloat(formData.moisturePercentage) : null;
    const isOrganicBool = formData.isOrganic === 'Yes';

    const finalImage = formData.image.trim();

    const apiPayload = {
      cropName: effectiveCropName,
      cropCategory: formData.cropCategory,
      variety: formData.variety || 'Standard Quality',
      isOrganic: isOrganicBool,
      totalQuantity: qtyNum,
      availableQuantity: qtyNum,
      unit: formData.quantityUnit || 'quintal',
      packingType: formData.packingType || 'Gunny Bag',
      pricePerUnit: priceNum,
      availableFrom: formData.availableFrom || undefined,
      availableTo: formData.availableTo || undefined,
      harvestDate: formData.harvestDate || undefined,
      moisturePercentage: moistureNum != null && !isNaN(moistureNum) ? moistureNum : undefined,
      images: [finalImage],
      certificate: formData.certificate || undefined,
      certificateFileName: formData.certificateFileName || undefined,
    };

    try {
      if (modalMode === 'add') {
        let savedCropDoc = null;
        try {
          const res = await apiFetch('/api/crops', {
            method: 'POST',
            body: JSON.stringify(apiPayload),
          });
          const json = await res.json();
          if (res.ok && json.crop) {
            savedCropDoc = json.crop;
          }
        } catch (apiErr) {
          console.warn('Backend crop save notice:', apiErr.message);
        }

        const newCropItem = {
          id: savedCropDoc?._id || Date.now(),
          name: effectiveCropName,
          nameHi: effectiveCropName,
          category: formData.cropCategory,
          variety: formData.variety || 'Standard Quality',
          isOrganic: isOrganicBool,
          availableFrom: formData.availableFrom,
          availableTo: formData.availableTo,
          totalQuantity: qtyNum,
          quantityUnit: formData.quantityUnit,
          packingType: formData.packingType,
          pricePerUnit: priceNum,
          harvestDate: formData.harvestDate,
          moisturePercentage: moistureNum,
          image: finalImage,
          certificateFileName: formData.certificateFileName,
          grade: isOrganicBool ? '100% Organic Grade' : 'Grade A Standard',

          perishabilityLevel: savedCropDoc?.perishabilityLevel,
          maxDeliveryRadiusKm: savedCropDoc?.maxDeliveryRadiusKm,
        };

        setCrops((prev) => [newCropItem, ...prev]);
        setIsModalOpen(false);
        triggerToast(
          lang === 'hi' ? 'नई फसल का बॉक्स सफलतापूर्वक जोड़ा गया!' : 'New crop box added to your dashboard!',
          'success'
        );
      } else {
        let updatedCropDoc = null;
        try {
          const res = await apiFetch(`/api/crops/${editingCropId}`, {
            method: 'PUT',
            body: JSON.stringify(apiPayload),
          });
          const json = await res.json();
          if (res.ok && json.crop) {
            updatedCropDoc = json.crop;
          }
        } catch (apiErr) {
          console.warn('Backend crop update notice:', apiErr.message);
        }

        setCrops((prev) =>
          prev.map((item) =>
            String(item.id) === String(editingCropId)
              ? {
                ...item,
                name: effectiveCropName,
                nameHi: effectiveCropName,
                category: formData.cropCategory,
                variety: formData.variety || item.variety || 'Standard Quality',
                isOrganic: isOrganicBool,
                availableFrom: formData.availableFrom,
                availableTo: formData.availableTo,
                totalQuantity: qtyNum,
                quantityUnit: formData.quantityUnit,
                packingType: formData.packingType,
                pricePerUnit: priceNum,
                harvestDate: formData.harvestDate,
                moisturePercentage: moistureNum,
                image: finalImage,
                certificateFileName: formData.certificateFileName || item.certificateFileName,

              }
              : item
          )
        );
        setIsModalOpen(false);
        triggerToast(
          lang === 'hi' ? 'फसल विवरण अपडेट हुआ!' : 'Crop box details updated!',
          'success'
        );
      }
    } catch (err) {
      setModalError(err.message || 'Failed to save crop details');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter crops
  const filteredCrops = crops.filter((crop) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      crop.name.toLowerCase().includes(q) ||
      (crop.nameHi && crop.nameHi.toLowerCase().includes(q)) ||
      crop.category.toLowerCase().includes(q) ||
      (crop.variety && crop.variety.toLowerCase().includes(q)) ||
      (crop.packingType && crop.packingType.toLowerCase().includes(q));

    const matchesCategory = selectedCategory === 'All' || crop.category === selectedCategory;

    const availQty = crop.availableQuantity !== undefined ? crop.availableQuantity : (crop.totalQuantity || 0);
    const hasAvailableStock = crop.status !== 'sold_out' && Number(availQty) > 0;

    return matchesSearch && matchesCategory && hasAvailableStock;
  });

  // Dynamic stats
  const totalStockItems = crops.reduce((acc, curr) => acc + (curr.totalQuantity || curr.stock || 0), 0);
  const estimatedInventoryValue = crops.reduce((acc, curr) => {
    const price = curr.pricePerUnit || curr.price || 0;
    const qty = curr.totalQuantity || curr.stock || 0;
    return acc + (price * qty);
  }, 0);

  const text = {
    en: {
      pageTitle: 'My Crops',
      pageGreeting: `Good day, ${farmName}`,
      yourProductsCount: `Your Crop Boxes (${crops.length})`,
      addNewCropBtn: 'Add New Crop',
      searchPlaceholder: 'Search crops by name, category, variety...',
      allCategory: 'All Categories',
      categories: ['All', 'leafy_vegetables', 'dairy_poultry', 'flowers', 'vegetables', 'fruits', 'oilseeds', 'roots_tubers', 'grains', 'pulses', 'spices', 'cash_crops'],
      eachPerUnit: 'per',
      inStockBadge: 'available',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      emptyTitle: 'No crops found',
      emptySub: 'Click "+ Add New Crop" to list your first harvest batch.',
      summaryTotalStock: 'Total Listed Stock',
      summaryEstValue: 'Est. Mandi Value'
    },
    hi: {
      pageTitle: 'मेरी फसलें (My Crops)',
      pageGreeting: `नमस्कार, ${farmName}`,
      yourProductsCount: `आपकी फसलें (${crops.length})`,
      addNewCropBtn: 'नई फसल जोड़ें',
      searchPlaceholder: 'फसल का नाम, श्रेणी, किस्म खोजें...',
      allCategory: 'सभी श्रेणियां',
      categories: ['All', 'leafy_vegetables', 'dairy_poultry', 'flowers', 'vegetables', 'fruits', 'oilseeds', 'roots_tubers', 'grains', 'pulses', 'spices', 'cash_crops'],
      eachPerUnit: 'प्रति',
      inStockBadge: 'उपलब्ध',
      editBtn: 'संपादित करें',
      deleteBtn: 'हटाएं',
      emptyTitle: 'कोई फसल नहीं मिली',
      emptySub: 'नई फसल जोड़ने के लिए "+ नई फसल जोड़ें" पर क्लिक करें।',
      summaryTotalStock: 'कुल सूचीबद्ध स्टॉक',
      summaryEstValue: 'अनुमानित मंडी मूल्य'
    }
  };

  const curText = text[lang] || text.en;

  return (
    <div className="space-y-6 pb-12 font-sans text-slate-800">
      {/* SUCCESS / INFO TOAST NOTIFICATION */}
      {toast.show && (
        <div className={`fixed top-20 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md animate-in fade-in slide-in-from-top-4 duration-300 ${toast.type === 'info'
            ? 'bg-slate-900/90 text-white border-slate-700'
            : 'bg-emerald-900/90 text-white border-emerald-400/40'
          }`}>
          <div className={`p-1 rounded-full text-white ${toast.type === 'info' ? 'bg-slate-600' : 'bg-emerald-500'}`}>
            {toast.type === 'info' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          </div>
          <p className="text-xs font-bold">{toast.message}</p>
          <button
            onClick={() => setToast({ show: false, message: '', type: 'success' })}
            className="ml-2 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP HEADER SECTION WITH ADD NEW CROP BUTTON */}
      <div className="bg-white/80 backdrop-blur-sm p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span>{curText.pageTitle}</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200/60">
                13 Field Standard
              </span>
            </h1>
            <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500 font-medium">
              <span>🚜</span>
              <span>{curText.pageGreeting}</span>
            </div>
          </div>

          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-semibold text-xs sm:text-sm shadow-md shadow-emerald-700/20 hover:shadow-lg transition-all cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{curText.addNewCropBtn}</span>
          </button>
        </div>

        {/* METRICS MINI-BAR */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-slate-100">
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
            <span className="text-[10px] font-medium text-slate-500 block">{curText.yourProductsCount}</span>
            <span className="text-base font-bold text-slate-800">{crops.length} {lang === 'hi' ? 'फसलें' : 'Crops Active'}</span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
            <span className="text-[10px] font-medium text-slate-500 block">{curText.summaryTotalStock}</span>
            <span className="text-base font-bold text-emerald-700">{(Number(totalStockItems) || 0).toLocaleString()} Units</span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/60 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-medium text-slate-500 block">{curText.summaryEstValue}</span>
            <span className="text-base font-bold text-slate-800">₹{(Number(estimatedInventoryValue) || 0).toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* FILTER & SEARCH CONTROLS (DEALER SECTION MATCHING STYLE) */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={curText.searchPlaceholder}
            className="w-full pl-9 pr-8 h-10 text-xs bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 placeholder:text-slate-400 shadow-2xs font-medium"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full text-xs font-semibold custom-scrollbar">
          {curText.categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`h-10 px-3.5 rounded-xl transition-all whitespace-nowrap cursor-pointer text-xs flex items-center justify-center ${isSelected
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
              >
                {cat === 'All' ? curText.allCategory : formatCategoryLabel(cat)}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUBHEADER */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-bold text-slate-900">
          {curText.yourProductsCount}
        </h2>
        <span className="text-xs text-slate-500 font-medium">
          {filteredCrops.length} {filteredCrops.length === 1 ? 'crop box' : 'crop boxes'}
        </span>
      </div>

      {/* ==================================================================== */}
      {/* COMPACT, APPEALING CROP BOXES GRID (RESPONSIVE 3/4 COLUMNS)          */}
      {/* ==================================================================== */}
      {filteredCrops.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200/90 shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
            <Sprout className="w-6 h-6 stroke-[1.75]" />
          </div>
          <div className="max-w-md mx-auto">
            <h3 className="text-sm font-bold text-slate-800">{curText.emptyTitle}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{curText.emptySub}</p>
          </div>
          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{curText.addNewCropBtn}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredCrops.map((crop) => {
            const displayUnit = crop.quantityUnit || 'quintal';
            const remainingQty = crop.availableQuantity !== undefined ? crop.availableQuantity : (crop.totalQuantity || crop.stock || 0);
            const initialQty = crop.initialQuantity || crop.totalQuantity || remainingQty;
            const soldQty = Math.max(0, initialQty - remainingQty);
            const displayPrice = crop.pricePerUnit !== undefined ? crop.pricePerUnit : crop.price;

            return (
              <div
                key={crop.id}
                className="crop-box-card group flex flex-col justify-between bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-emerald-300 transition-all duration-200 overflow-hidden"
              >
                <div>
                  {/* COMPACT CROP IMAGE CONTAINER */}
                  <div className="relative w-full aspect-[16/10] bg-slate-100 overflow-hidden">
                    <img
                      src={crop.image}
                      alt={crop.name}
                      onError={(e) => {
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Image Top Overlay Badges */}
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1 pointer-events-none">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/95 backdrop-blur-md text-emerald-900 border border-white/50 shadow-2xs">
                        {crop.category}
                      </span>
                      {crop.isOrganic && (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-emerald-600 text-white flex items-center gap-0.5 shadow-2xs">
                          <Leaf className="w-2.5 h-2.5" />
                          <span>Organic</span>
                        </span>
                      )}
                    </div>

                    {/* Packaging Badge */}
                    {crop.packingType && (
                      <div className="absolute top-2.5 right-2.5 pointer-events-none">
                        <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-slate-900/80 backdrop-blur-md text-white shadow-2xs flex items-center gap-1">
                          <Package className="w-2.5 h-2.5 text-amber-400" />
                          <span>{crop.packingType}</span>
                        </span>
                      </div>
                    )}

                    {/* Certificate attached badge */}
                    {crop.certificateFileName && (
                      <div className="absolute bottom-2 left-2 pointer-events-none">
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-900/90 text-emerald-200 backdrop-blur-md flex items-center gap-0.5">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-400" />
                          <span>Certified</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* COMPACT CROP DETAILS */}
                  <div className="p-3.5 pb-2">
                    {/* Crop Name & Variety + Rating Average & Written Reviews Button */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-slate-900 tracking-tight group-hover:text-emerald-700 transition-colors truncate">
                          {lang === 'hi' && crop.nameHi ? crop.nameHi : crop.name}
                        </h3>

                        {crop.variety && (
                          <p className="text-[11px] text-slate-500 font-medium mt-0.5 flex items-center gap-1 truncate">
                            <Tag className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                            <span className="truncate">{crop.variety}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenCropReviews(crop)}
                        title={lang === 'hi' ? 'खरीदारों की लिखित समीक्षाएं देखें' : 'View buyer written reviews'}
                        className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300/80 text-amber-950 flex items-center gap-1 transition-all shadow-2xs cursor-pointer shrink-0"
                      >
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        <span className="font-mono font-bold text-[11px]">
                          {crop.averageRating > 0 ? crop.averageRating : (crop.numReviews > 0 ? crop.averageRating : 'New')}
                        </span>
                        {crop.numReviews > 0 && (
                          <span className="text-[9px] text-amber-700 font-medium">({crop.numReviews})</span>
                        )}
                        <MessageSquare className="w-2.5 h-2.5 text-amber-700 ml-0.5" />
                      </button>
                    </div>

                    {/* Mini Specs (Moisture & Harvest) */}
                    {(crop.moisturePercentage || crop.harvestDate) && (
                      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                        {crop.moisturePercentage && (
                          <span className="flex items-center gap-0.5 text-slate-600 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200/50">
                            <Percent className="w-2.5 h-2.5 text-cyan-600" />
                            <span>{crop.moisturePercentage}%</span>
                          </span>
                        )}
                        {crop.harvestDate && (
                          <span className="flex items-center gap-1 text-slate-700 font-medium bg-amber-50/80 text-amber-900 px-2 py-0.5 rounded-md border border-amber-200/70 truncate">
                            <Calendar className="w-3 h-3 text-amber-600 shrink-0" />
                            <span className="truncate">
                              <span className="font-bold text-amber-950">{lang === 'hi' ? 'कटाई तिथि: ' : 'Harvest Date: '}</span>
                              {crop.harvestDate}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Price & Harvest Stock Breakdown (Initial Batch, Sold Batch & Stock Left) */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          {lang === 'hi' ? 'मूल्य:' : 'Mandi Price:'}
                        </span>
                        <div className="flex items-baseline gap-0.5">
                          <span className="text-base font-black text-emerald-700 tracking-tight">
                            ₹{typeof displayPrice === 'number' ? displayPrice.toLocaleString() : displayPrice}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            /{displayUnit === 'kg' ? 'kg' : 'Qtl'}
                          </span>
                        </div>
                      </div>

                      {/* Harvest Stock Breakdown Box: Had vs Sold vs Left */}
                      <div className="p-2 rounded-xl bg-slate-50/90 border border-slate-200/80 text-[11px] space-y-1">
                        <div className="flex items-center justify-between text-slate-600 font-medium">
                          <span>{lang === 'hi' ? 'प्रारंभिक कुल उपज (Had):' : 'Initial Batch (Had):'}</span>
                          <strong className="text-slate-800 font-bold">{(Number(initialQty) || 0).toLocaleString()} {displayUnit === 'kg' ? 'kg' : 'Qtl'}</strong>
                        </div>

                        {Number(soldQty) > 0 && (
                          <div className="flex items-center justify-between text-amber-800 font-semibold">
                            <span>{lang === 'hi' ? 'बिक्री हुई फसल (Sold):' : 'Sold & Dispatched:'}</span>
                            <span className="font-black text-amber-900">-{(Number(soldQty) || 0).toLocaleString()} {displayUnit === 'kg' ? 'kg' : 'Qtl'}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 font-black text-emerald-900">
                          <span>{lang === 'hi' ? 'बिक्री के बाद शेष (Left):' : 'Stock Left:'}</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-950 border border-emerald-300 font-black text-xs">
                            {(Number(remainingQty) || 0).toLocaleString()} {displayUnit === 'kg' ? 'kg' : 'Qtl'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* COMPACT CARD FOOTER ACTIONS */}
                <div className="px-3 py-2 border-t border-slate-100 flex items-center justify-between bg-slate-50/60">
                  <button
                    type="button"
                    onClick={() => handleOpenCropReviews(crop)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:text-amber-900 px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200/80 transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3 text-amber-600" />
                    <span>{lang === 'hi' ? 'समीक्षाएं' : 'Buyer Reviews'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(crop)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-emerald-50 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3 stroke-[2]" />
                      <span>{curText.editBtn}</span>
                    </button>

                    <button
                      onClick={() => setDeleteTargetCrop({ id: crop.id, name: lang === 'hi' && crop.nameHi ? crop.nameHi : crop.name })}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:text-rose-700 px-2 py-1 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3 stroke-[2]" />
                      <span>{curText.deleteBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 13-QUESTIONS OVERLAY MODAL                                           */}
      {/* ==================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-[#f8fafc] w-full max-w-3xl rounded-3xl border border-slate-200/90 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col my-auto animate-in zoom-in-95 duration-150">

            {/* Modal Top Header */}
            <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Sprout className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 tracking-tight">
                    {modalMode === 'add' ? 'Add New Crop Product' : 'Edit Crop Listing'}
                  </h2>
                  <p className="text-[11px] text-slate-400 font-medium">
                    13-field product details for marketplace buyers.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form Scrollable Body */}
            <form onSubmit={handleSaveProduct} className="overflow-y-auto p-4 sm:p-5 custom-scrollbar flex-1 space-y-4">

              {modalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* SECTION 1: CROP IDENTITY (Q1, Q2, Q3, Q4) */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3.5">
                <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
                  <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center justify-center">
                    1
                  </span>
                  <h3 className="text-xs font-bold text-slate-900">
                    Crop Identity & Classification
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Q1: Crop Name (Searchable Dropdown) */}
                  <div>
                    <SearchableSelect
                      label="Crop Name"
                      questionNum="1"
                      required={true}
                      value={formData.cropName}
                      onChange={handleCropNameChange}
                      options={CROPS_DATABASE}
                      placeholder="e.g. Rice, Wheat, or select Other..."
                      helperText="Select or choose Other to type custom crop name"
                    />
                  </div>

                  {formData.cropName === 'Other' && (
                    <div className="space-y-1">
                      <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                        <span className="flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                            1B
                          </span>
                          <span>Type Custom Crop Name</span>
                          <span className="text-rose-500 font-bold">*</span>
                        </span>
                      </label>
                      <input
                        type="text"
                        autoFocus
                        required
                        placeholder="e.g. Organic Dragonfruit, Moringa..."
                        value={formData.customCropName}
                        onChange={(e) => setFormData({ ...formData, customCropName: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800"
                      />
                    </div>
                  )}

                  {/* Q2: Crop Category (Dropdown) */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          2
                        </span>
                        <span>Crop Category</span>
                        <span className="text-rose-500">*</span>
                      </span>
                      <span className="text-[9px] text-slate-400">Dropdown</span>
                    </label>
                    <select
                      value={formData.cropCategory}
                      onChange={(e) => setFormData({ ...formData, cropCategory: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800 transition-all cursor-pointer"
                    >
                      {CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {formatCategoryLabel(cat)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Q3: Variety (Searchable Dropdown) */}
                  <div>
                    <SearchableSelect
                      label="Variety"
                      questionNum="3"
                      value={formData.variety}
                      onChange={(val) => setFormData({ ...formData, variety: val })}
                      options={dynamicVarietyOptions}
                      placeholder={formData.cropName ? `Select ${formData.cropName} variety...` : 'Select crop first...'}
                      helperText={formData.cropName ? `For ${formData.cropName}` : 'Select crop first'}
                    />
                  </div>
                </div>

                {/* Q4: Is Organic? (Radio Button) */}
                <div className="pt-2 border-t border-slate-100">
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                        4
                      </span>
                      <span>Is Organic?</span>
                    </span>
                    <span className="text-[9px] text-slate-400">Radio Button</span>
                  </label>

                  <div className="grid grid-cols-2 gap-2.5 max-w-sm">
                    <label
                      onClick={() => setFormData({ ...formData, isOrganic: 'Yes' })}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all text-xs ${formData.isOrganic === 'Yes'
                          ? 'border-emerald-500 bg-emerald-50/70 text-emerald-900 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="isOrganic"
                          value="Yes"
                          checked={formData.isOrganic === 'Yes'}
                          onChange={() => setFormData({ ...formData, isOrganic: 'Yes' })}
                          className="w-3.5 h-3.5 text-emerald-600"
                        />
                        <span className="font-bold flex items-center gap-1">
                          <Leaf className="w-3 h-3 text-emerald-600" />
                          <span>Yes (Organic)</span>
                        </span>
                      </div>
                      {formData.isOrganic === 'Yes' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    </label>

                    <label
                      onClick={() => setFormData({ ...formData, isOrganic: 'No' })}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all text-xs ${formData.isOrganic === 'No'
                          ? 'border-slate-800 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="isOrganic"
                          value="No"
                          checked={formData.isOrganic === 'No'}
                          onChange={() => setFormData({ ...formData, isOrganic: 'No' })}
                          className="w-3.5 h-3.5 text-slate-900"
                        />
                        <span className="font-bold">No (Conventional)</span>
                      </div>
                      {formData.isOrganic === 'No' && <Check className="w-3.5 h-3.5 text-slate-200" />}
                    </label>
                  </div>
                </div>
              </div>

              {/* SECTION 2: INVENTORY & PRICING (Q7, Q8, Q9) */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3.5">
                <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
                  <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center justify-center">
                    2
                  </span>
                  <h3 className="text-xs font-bold text-slate-900">
                    Stock, Packaging & Pricing
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Q7: Total Available Quantity */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          7
                        </span>
                        <span>Available Quantity</span>
                        <span className="text-rose-500">*</span>
                      </span>
                      <span className="text-[9px] text-slate-400">Qty + Unit</span>
                    </label>

                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 bg-white overflow-hidden text-xs">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        placeholder="e.g. 500"
                        value={formData.totalQuantity}
                        onChange={(e) => setFormData({ ...formData, totalQuantity: e.target.value })}
                        className="w-full px-3 py-2 font-semibold text-slate-900 focus:outline-none placeholder:text-slate-400"
                      />
                      <select
                        value={formData.quantityUnit}
                        onChange={(e) => setFormData({ ...formData, quantityUnit: e.target.value })}
                        className="bg-slate-50 border-l border-slate-200 px-2 py-2 font-bold text-slate-700 focus:outline-none cursor-pointer"
                      >
                        {QUANTITY_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Q8: Packing Type */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          8
                        </span>
                        <span>Packing Type</span>
                        <span className="text-rose-500">*</span>
                      </span>
                      <span className="text-[9px] text-slate-400">Dropdown</span>
                    </label>
                    <select
                      value={formData.packingType}
                      onChange={(e) => setFormData({ ...formData, packingType: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800 transition-all cursor-pointer"
                    >
                      {PACKING_TYPES.map((pack) => (
                        <option key={pack} value={pack}>
                          {pack}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Q9: Price Per Unit */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          9
                        </span>
                        <span>Price Per Unit</span>
                        <span className="text-rose-500">*</span>
                      </span>
                      <span className="text-[9px] text-slate-400">Number</span>
                    </label>

                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 bg-white overflow-hidden text-xs">
                      <span className="pl-3 pr-1 text-slate-400 font-bold">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        placeholder="e.g. 2400"
                        value={formData.pricePerUnit}
                        onChange={(e) => setFormData({ ...formData, pricePerUnit: e.target.value })}
                        className="w-full px-2 py-2 font-semibold text-slate-900 focus:outline-none placeholder:text-slate-400"
                      />
                      <span className="bg-slate-50 border-l border-slate-200 px-2.5 py-2 text-[10px] font-bold text-slate-600 shrink-0">
                        /{formData.quantityUnit}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 3: DATES & QUALITY (Q5, Q6, Q10, Q11) */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3.5">
                <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
                  <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center justify-center">
                    3
                  </span>
                  <h3 className="text-xs font-bold text-slate-900">
                    Schedules & Quality Metrics
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Q5: Available From */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          5
                        </span>
                        <span>Available From</span>
                      </span>
                    </label>
                    <input
                      type="date"
                      value={formData.availableFrom}
                      onChange={(e) => setFormData({ ...formData, availableFrom: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800 cursor-pointer"
                    />
                  </div>

                  {/* Q6: Available To */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          6
                        </span>
                        <span>Available To</span>
                      </span>
                    </label>
                    <input
                      type="date"
                      value={formData.availableTo}
                      onChange={(e) => setFormData({ ...formData, availableTo: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800 cursor-pointer"
                    />
                  </div>

                  {/* Q10: Harvest Date */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          10
                        </span>
                        <span>Harvest Date</span>
                        <span className="text-rose-500 font-bold ml-0.5">*</span>
                      </span>
                    </label>
                    <input
                      type="date"
                      value={formData.harvestDate}
                      onChange={(e) => setFormData({ ...formData, harvestDate: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800 cursor-pointer"
                    />
                  </div>

                  {/* Q11: Moisture % */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          11
                        </span>
                        <span>Moisture %</span>
                      </span>
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 bg-white overflow-hidden text-xs">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        placeholder="e.g. 12.5"
                        value={formData.moisturePercentage}
                        onChange={(e) => setFormData({ ...formData, moisturePercentage: e.target.value })}
                        className="w-full px-2.5 py-2 font-semibold text-slate-900 focus:outline-none placeholder:text-slate-400"
                      />
                      <span className="bg-slate-50 border-l border-slate-200 px-2.5 py-2 text-xs font-bold text-slate-500">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 4: MEDIA & QUALITY CERTIFICATE (Q12 & Q13) */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3.5">
                <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
                  <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center justify-center">
                    4
                  </span>
                  <h3 className="text-xs font-bold text-slate-900">
                    Product Image & Quality Certificate
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Q12: Image Upload */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          12
                        </span>
                        <span>Crop Image</span>
                        <span className="text-rose-500 font-extrabold ml-0.5">* Compulsory</span>
                      </span>
                      <span className="text-[9px] text-slate-400">JPG/PNG/WebP</span>
                    </label>

                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/jpeg, image/png, image/webp, image/jpg"
                      onChange={handleImageFileChange}
                      className="hidden"
                    />

                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsImageDragging(true); }}
                      onDragLeave={(e) => { e.preventDefault(); setIsImageDragging(false); }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsImageDragging(false);
                        const f = e.dataTransfer.files?.[0];
                        if (f) processImageFile(f);
                      }}
                      onClick={() => imageInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-xl p-3.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${isImageDragging
                          ? 'border-emerald-500 bg-emerald-50/50'
                          : 'border-slate-200 hover:border-emerald-400/80 bg-slate-50/40 hover:bg-emerald-50/20'
                        }`}
                    >
                      {formData.image ? (
                        <div className="w-full flex items-center gap-2.5 p-1.5 bg-white rounded-lg border border-slate-200">
                          <img
                            src={formData.image}
                            alt="Crop Preview"
                            className="w-10 h-10 rounded-md object-cover border border-slate-100 shrink-0"
                          />
                          <div className="text-left flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {formData.imageFileName || `${formData.cropName || 'Crop'} Image`}
                            </p>
                            <p className="text-[10px] text-emerald-600 font-medium">Ready to display</p>
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="p-1 text-slate-400 hover:text-rose-500 rounded"
                            title="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <ImageIcon className="w-6 h-6 text-emerald-600 mb-1" />
                          <p className="text-xs font-bold text-slate-700">
                            Upload crop photo
                          </p>
                          <p className="text-[9px] text-slate-400">
                            JPG, PNG or WebP
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Q13: Quality Certificate */}
                  <div className="space-y-1">
                    <label className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black inline-flex items-center justify-center">
                          13
                        </span>
                        <span>Quality Certificate</span>
                      </span>
                      <span className="text-[9px] text-slate-400">PDF/JPG/PNG</span>
                    </label>

                    <input
                      ref={certInputRef}
                      type="file"
                      accept="application/pdf, image/jpeg, image/png, image/jpg"
                      onChange={handleCertFileChange}
                      className="hidden"
                    />

                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsCertDragging(true); }}
                      onDragLeave={(e) => { e.preventDefault(); setIsCertDragging(false); }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsCertDragging(false);
                        const f = e.dataTransfer.files?.[0];
                        if (f) processCertFile(f);
                      }}
                      onClick={() => certInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-xl p-3.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${isCertDragging
                          ? 'border-indigo-500 bg-indigo-50/50'
                          : 'border-slate-200 hover:border-indigo-400/80 bg-slate-50/40 hover:bg-indigo-50/20'
                        }`}
                    >
                      {formData.certificateFileName ? (
                        <div className="w-full flex items-center gap-2.5 p-1.5 bg-white rounded-lg border border-slate-200">
                          <div className="w-9 h-9 rounded-md bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                            <FileCheck className="w-5 h-5" />
                          </div>
                          <div className="text-left flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {formData.certificateFileName}
                            </p>
                            <p className="text-[10px] text-indigo-600 font-medium">
                              {formData.certificateFileSize || 'Attached'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveCert}
                            className="p-1 text-slate-400 hover:text-rose-500 rounded"
                            title="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <Upload className="w-6 h-6 text-indigo-600 mb-1" />
                          <p className="text-xs font-bold text-slate-700">
                            Upload Certificate
                          </p>
                          <p className="text-[9px] text-slate-400">
                            PDF, JPG or PNG
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Actions Footer */}
              <div className="pt-2 flex items-center justify-end gap-2.5 sticky bottom-0 bg-[#f8fafc] py-2.5 -mx-4 -mb-4 px-4 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs shadow-md shadow-emerald-700/20 transition-all cursor-pointer flex items-center gap-1.5 ${isSubmitting ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{modalMode === 'add' ? 'Saving...' : 'Updating...'}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{modalMode === 'add' ? 'Add Crop Box' : 'Save Changes'}</span>
                    </>
                  )}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* PROFILE INCOMPLETE WARNING MODAL OVERLAY                            */}
      {/* ==================================================================== */}
      {showWarningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white max-w-md w-full rounded-3xl p-6 border border-amber-200 shadow-2xl text-center space-y-4 animate-in zoom-in-95 duration-150">
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center border border-amber-200">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {lang === 'hi' ? 'प्रोफ़ाइल विवरण अधूरा है' : 'Profile Completion Required'}
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {lang === 'hi'
                  ? 'फसल बेचने के लिए जोड़ने से पहले कृपया अपनी प्रोफ़ाइल (खेत का पता व स्थान) पूरी करें ताकि खरीदार आपको सही स्थान पर ढूंढ सकें।'
                  : 'You must complete your Farmer/FPO profile details (farm address & location) before you can list crops for sale so buyers can locate your harvest.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowWarningModal(false)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-100 transition-all cursor-pointer"
              >
                {lang === 'hi' ? 'बाद में' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowWarningModal(false);
                  navigate('/profilecompletion');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-amber-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>{lang === 'hi' ? 'प्रोफ़ाइल पूरी करें' : 'Complete Profile Now'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM REACT DELETE CONFIRMATION MODAL (Replaces browser native alert) */}
      {deleteTargetCrop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white max-w-md w-full rounded-3xl p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 shadow-2xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                  {lang === 'hi' ? 'फसल सूची हटाने की पुष्टि करें' : 'Are you sure you want to delete this crop?'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-medium leading-relaxed">
                  {lang === 'hi'
                    ? `"${deleteTargetCrop.name}" को आपकी फसल सूची से हमेशा के लिए हटा दिया जाएगा।`
                    : `"${deleteTargetCrop.name}" will be permanently removed from your active crop listings.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetCrop(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer"
              >
                {lang === 'hi' ? 'रद्द करें (Cancel)' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => handleConfirmDeleteCrop(deleteTargetCrop.id, deleteTargetCrop.name)}
                className="px-4.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-rose-900/20 transition-all cursor-pointer flex items-center gap-1.5"
              >
                {deletingId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{lang === 'hi' ? 'हटाया जा रहा है...' : 'Deleting...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'हाँ, हटाएं (Delete)' : 'Yes, Delete Crop'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: WRITTEN BUYER REVIEWS FOR FARMER CROP LISTING                     */}
      {/* ========================================================================= */}
      {cropReviewModalListing && (
        <div
          onClick={() => setCropReviewModalListing(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[85vh] overflow-y-auto custom-scrollbar shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 cursor-default"
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Star className="w-5 h-5 fill-amber-400 text-amber-600" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-base text-slate-900 truncate">
                    {cropReviewModalListing.cropName || cropReviewModalListing.name || 'Crop Listing'} — {lang === 'hi' ? 'समीक्षाएं' : 'Buyer Reviews'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    {lang === 'hi' ? 'किस्म: ' : 'Variety: '}
                    <strong className="text-slate-800">{cropReviewModalListing.variety || 'Standard Grade'}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCropReviewModalListing(null)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4">
              {/* Rating Summary Bar */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-emerald-500/10 border border-amber-300/60 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 block">
                    {lang === 'hi' ? 'फसल की औसत रेटिंग' : 'Crop Listing Average Rating'}
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-3xl font-black text-amber-950 font-mono">
                      {cropReviewsStats.averageRating || cropReviewModalListing.averageRating || 'New'}
                    </span>
                    <span className="text-xs font-bold text-amber-800">/ 5.0</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="px-3 py-1 rounded-xl bg-amber-200/90 text-amber-950 font-extrabold text-xs inline-block shadow-2xs">
                    {cropReviewsStats.numReviews || cropReviewsList.length} {lang === 'hi' ? 'सत्यापित समीक्षाएं' : 'Buyer Reviews'}
                  </span>
                </div>
              </div>

              {/* Reviews List */}
              {cropReviewsLoading ? (
                <div className="py-10 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">
                    {lang === 'hi' ? 'समीक्षाएं लोड हो रही हैं...' : 'Loading buyer written reviews...'}
                  </p>
                </div>
              ) : cropReviewsList.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                  <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">
                    {lang === 'hi' ? 'आपकी इस फसल के लिए अभी तक कोई लिखित समीक्षा नहीं है' : 'No buyer written reviews for this crop listing yet'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {lang === 'hi'
                      ? 'डीलर द्वारा आपकी फसल प्राप्त करने के बाद दी गई रेटिंग व समीक्षाएं यहाँ स्वतः प्रदर्शित होगी।'
                      : 'Ratings and written feedback submitted by buyers upon delivery will appear here automatically.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cropReviewsList.map((rev, idx) => (
                    <div key={rev._id || idx} className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/90 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs shadow-2xs">
                            {rev.buyerName ? rev.buyerName.charAt(0).toUpperCase() : 'B'}
                          </div>
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-900">{rev.buyerName || 'Verified Buyer'}</h5>
                            <span className="text-[10px] text-slate-400 font-medium block">
                              {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 bg-amber-100/90 border border-amber-300/80 px-2.5 py-0.5 rounded-lg text-xs font-bold text-amber-950 shadow-2xs">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span>{rev.rating} / 5</span>
                        </div>
                      </div>

                      {rev.comment ? (
                        <p className="text-xs text-slate-800 font-medium leading-relaxed bg-white p-3 rounded-xl border border-slate-200/80">
                          "{rev.comment}"
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">
                          {lang === 'hi' ? 'केवल स्टार रेटिंग दर्ज की गई' : 'Star rating submitted without written text.'}
                        </p>
                      )}

                      {rev.qualityAspects && (
                        <div className="flex items-center gap-3 text-[10px] text-slate-500 font-bold pt-1 flex-wrap border-t border-slate-200/50">
                          <span>Freshness: <strong className="text-emerald-700">{rev.qualityAspects.freshness || 5}/5</strong></span>
                          <span>•</span>
                          <span>Packaging: <strong className="text-emerald-700">{rev.qualityAspects.packaging || 5}/5</strong></span>
                          <span>•</span>
                          <span>Delivery: <strong className="text-emerald-700">{rev.qualityAspects.deliverySpeed || 5}/5</strong></span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
