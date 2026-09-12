import React, { useState, useMemo } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Legend
} from 'recharts';
import { 
  BarChart3, 
  Layers, 
  Scale, 
  Award, 
  CheckCircle2, 
  ArrowUpRight,
  Calendar
} from 'lucide-react';
import IndianRupee from '../icons/IndianRupee';

// Color Palette for agricultural crops
const CROP_COLORS = {
  wheat: { stroke: '#10b981', fill: '#10b981', bg: 'bg-emerald-500', lightBg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  soybean: { stroke: '#6366f1', fill: '#6366f1', bg: 'bg-indigo-500', lightBg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  mustard: { stroke: '#f59e0b', fill: '#f59e0b', bg: 'bg-amber-500', lightBg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  rice: { stroke: '#06b6d4', fill: '#06b6d4', bg: 'bg-cyan-500', lightBg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
  chana: { stroke: '#ec4899', fill: '#ec4899', bg: 'bg-pink-500', lightBg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200' },
};

// Dynamically aggregate sales data from real seller orders
function buildRealSalesData(orders = [], timeframe = '7d') {
  const daysCount = timeframe === '7d' ? 7 : 30;
  const now = new Date();
  
  const timeBuckets = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    
    const dateKey = d.toISOString().split('T')[0];
    const day = d.getDate().toString().padStart(2, '0');
    const monthIndex = d.getMonth();
    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthsHi = ['जन', 'फर', 'मार्च', 'प्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'];
    
    timeBuckets.push({
      dateKey,
      dateEn: `${day} ${monthsEn[monthIndex]}`,
      dateHi: `${day} ${monthsHi[monthIndex]}`,
      wheat: 0,
      soybean: 0,
      mustard: 0,
      rice: 0,
      chana: 0,
      totalQtl: 0,
      revenue: 0
    });
  }

  const bucketMap = {};
  timeBuckets.forEach(b => { bucketMap[b.dateKey] = b; });

  let hasAnyRealSales = false;

  (orders || []).forEach(order => {
    if (!order) return;
    const createdAtStr = order.createdAt ? new Date(order.createdAt).toISOString().split('T')[0] : '';
    const targetBucket = bucketMap[createdAtStr];
    
    const items = Array.isArray(order.items) && order.items.length > 0
      ? order.items
      : (order.item ? [order.item] : []);

    items.forEach(item => {
      if (!item || item.itemStatus === 'declined_by_seller') return;

      let qtl = Number(item.quantity) || 0;
      const unit = (item.unit || 'quintal').toLowerCase();
      if (unit === 'kg') qtl = qtl / 100;

      const price = Number(item.pricePerUnit || item.listedPricePerUnit) || 0;
      const rev = Number(item.cropSubtotal) || (qtl * price);

      const name = (item.cropName || item.cropCategory || '').toLowerCase();
      let cropKey = 'wheat';
      if (name.includes('wheat') || name.includes('gehu') || name.includes('gehun')) cropKey = 'wheat';
      else if (name.includes('soybean') || name.includes('soya')) cropKey = 'soybean';
      else if (name.includes('mustard') || name.includes('sarson')) cropKey = 'mustard';
      else if (name.includes('rice') || name.includes('chawal') || name.includes('paddy') || name.includes('dhan')) cropKey = 'rice';
      else if (name.includes('chana') || name.includes('gram') || name.includes('pulse') || name.includes('dal')) cropKey = 'chana';
      else {
        if (name.includes('tomato') || name.includes('vegetable')) cropKey = 'wheat';
        else if (name.includes('onion') || name.includes('root')) cropKey = 'soybean';
        else if (name.includes('apple') || name.includes('fruit')) cropKey = 'mustard';
        else cropKey = 'wheat';
      }

      if (qtl > 0 || rev > 0) {
        hasAnyRealSales = true;
      }

      if (targetBucket) {
        targetBucket[cropKey] += Math.round(qtl * 10) / 10;
        targetBucket.totalQtl += Math.round(qtl * 10) / 10;
        targetBucket.revenue += Math.round(rev);
      }
    });
  });

  return { activeRawData: timeBuckets, hasAnyRealSales };
}

export default function SoldProductsChart({ orders = [], totalOrders = 0, lang = 'en', t = {} }) {
  const [timeframe, setTimeframe] = useState('7d');
  const [metric, setMetric] = useState('volume');

  const safeT = t || {};
  const chartLang = safeT.salesChart || {};
  const isHindi = lang === 'hi';

  const { activeRawData, hasAnyRealSales } = useMemo(() => {
    return buildRealSalesData(orders, timeframe);
  }, [orders, timeframe]);

  const stats = useMemo(() => {
    let totalVolume = 0;
    let totalRevenue = 0;
    let cropVolumes = { wheat: 0, soybean: 0, mustard: 0, rice: 0, chana: 0 };
    let cropRevenues = { wheat: 0, soybean: 0, mustard: 0, rice: 0, chana: 0 };

    (activeRawData || []).forEach((item) => {
      if (!item) return;
      const qtl = Number(item.totalQtl) || 0;
      const rev = Number(item.revenue) || 0;
      totalVolume += qtl;
      totalRevenue += rev;

      cropVolumes.wheat += Number(item.wheat) || 0;
      cropVolumes.soybean += Number(item.soybean) || 0;
      cropVolumes.mustard += Number(item.mustard) || 0;
      cropVolumes.rice += Number(item.rice) || 0;
      cropVolumes.chana += Number(item.chana) || 0;
    });

    Object.keys(cropVolumes).forEach(k => {
      if (totalVolume > 0 && cropVolumes[k] > 0) {
        cropRevenues[k] = Math.round((cropVolumes[k] / totalVolume) * totalRevenue);
      }
    });

    let topCropKey = 'wheat';
    let maxVol = 0;
    Object.keys(cropVolumes).forEach((key) => {
      if (cropVolumes[key] > maxVol) {
        maxVol = cropVolumes[key];
        topCropKey = key;
      }
    });

    const avgPricePerQtl = totalVolume > 0 ? Math.round(totalRevenue / totalVolume) : 0;
    const topCropShare = totalVolume > 0 ? Math.round((maxVol / totalVolume) * 100) : 0;

    return {
      totalVolume: (Number(totalVolume) || 0).toFixed(1),
      totalRevenue: (Number(totalRevenue) || 0).toLocaleString('en-IN'),
      avgPricePerQtl: (Number(avgPricePerQtl) || 0).toLocaleString('en-IN'),
      topCropKey,
      topCropShare,
      cropVolumes,
      cropRevenues
    };
  }, [activeRawData]);

  const cropNames = {
    wheat: chartLang.crops?.wheat || (isHindi ? 'गेहूं / खाद्यान्न' : 'Wheat & Grains'),
    soybean: chartLang.crops?.soybean || (isHindi ? 'सोयाबीन' : 'Soybean'),
    mustard: chartLang.crops?.mustard || (isHindi ? 'सरसों / तिलहन' : 'Mustard & Oilseeds'),
    rice: chartLang.crops?.rice || (isHindi ? 'चावल / धान' : 'Rice & Paddy'),
    chana: chartLang.crops?.chana || (isHindi ? 'चना / दालें' : 'Gram & Pulses')
  };

  // Authentic Empty state when no real products/orders sold yet
  if (totalOrders === 0 || !hasAnyRealSales || parseFloat(stats.totalVolume) === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-12 shadow-xs text-center animate-in fade-in duration-200">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center mx-auto mb-3.5 shadow-2xs">
          <BarChart3 className="w-7 h-7" />
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
          {isHindi ? 'अभी तक कोई बिक्री या ऑर्डर इतिहास नहीं' : 'No Sales or Order History Yet'}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1.5 font-medium leading-relaxed">
          {isHindi
            ? 'जब खरीदार आपकी फसल की खरीदारी करेंगे और ऑर्डर पूरा होगा, तब आपकी दैनिक और मासिक उत्पाद बिक्री विश्लेषण यहाँ स्वचालित रूप से दिखाई देगी।'
            : 'When buyers purchase your listed crops and orders are fulfilled, your real-time daily sales volume and revenue analytics will automatically appear here.'}
        </p>
      </div>
    );
  }

  // Custom Glassmorphic Tooltip
  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length && payload[0] && payload[0].payload) {
      const dataPoint = payload[0].payload;
      const displayDate = isHindi ? dataPoint.dateHi : dataPoint.dateEn;
      const isRev = metric === 'revenue';
      const revVal = Number(dataPoint.revenue) || 0;
      const qtlVal = Number(dataPoint.totalQtl) || 0;

      return (
        <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl shadow-xl border border-slate-700/60 min-w-[190px] text-xs z-50">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-700/80">
            <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              {displayDate}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold text-[10px]">
              {isRev ? `₹${revVal.toLocaleString('en-IN')}` : `${qtlVal} Qtl`}
            </span>
          </div>

          <div className="space-y-1">
            {Object.keys(CROP_COLORS).map((cropKey) => {
              const val = Number(dataPoint[cropKey]) || 0;
              if (val === 0) return null;
              const colorInfo = CROP_COLORS[cropKey] || { bg: 'bg-emerald-500' };
              return (
                <div key={cropKey} className="flex items-center justify-between text-[11px] gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${colorInfo.bg}`} />
                    <span className="text-slate-300">{cropNames[cropKey] || cropKey}</span>
                  </div>
                  <span className="font-semibold text-white">
                    {isRev 
                      ? `₹${Math.round((val / (qtlVal || 1)) * revVal).toLocaleString('en-IN')}`
                      : `${val} Qtl`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5 shadow-xs">
      {/* CARD HEADER & INTERACTIVE FILTERS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
            <BarChart3 className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            {chartLang.sectionTitle || (isHindi ? 'उत्पाद बिक्री विश्लेषण' : 'Products Sold Analytics')}
          </h2>
        </div>

        {/* CONTROLS: 7 DAYS / 30 DAYS TOGGLE + METRIC TOGGLE */}
        <div className="flex items-center gap-2">
          {/* 7 DAYS / 30 DAYS BUTTONS */}
          <div className="inline-flex p-0.5 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              id="filter-7-days-btn"
              onClick={() => setTimeframe('7d')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeframe === '7d'
                  ? 'bg-white text-emerald-950 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {chartLang.last7Days || (isHindi ? 'पिछले 7 दिन' : 'Last 7 Days')}
            </button>
            <button
              id="filter-30-days-btn"
              onClick={() => setTimeframe('30d')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                timeframe === '30d'
                  ? 'bg-white text-emerald-950 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {chartLang.last30Days || (isHindi ? 'पिछले 30 दिन' : 'Last 30 Days')}
            </button>
          </div>

          {/* METRIC TOGGLE (Volume vs Revenue) */}
          <div className="inline-flex p-0.5 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              id="metric-volume-btn"
              onClick={() => setMetric('volume')}
              title={isHindi ? 'क्विंटल मात्रा' : 'Volume in Quintals'}
              className={`p-1 sm:px-2 sm:py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                metric === 'volume'
                  ? 'bg-white text-emerald-800 shadow-xs font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{chartLang.quintalUnit || (isHindi ? 'क्विंटल' : 'Quintals')}</span>
            </button>
            <button
              id="metric-revenue-btn"
              onClick={() => setMetric('revenue')}
              title={isHindi ? 'राजस्व (₹)' : 'Revenue in ₹'}
              className={`p-1 sm:px-2 sm:py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                metric === 'revenue'
                  ? 'bg-white text-emerald-800 shadow-xs font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isHindi ? 'आय' : 'Revenue'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 SUMMARY MICRO-KPI CARDS FOR ACTIVE TIMEFRAME */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Metric 1: Total Sold in Duration */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {chartLang.totalSold || (isHindi ? 'कुल बेची गई उपज' : 'Total Sold')}
            </span>
            <Scale className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              {stats.totalVolume}
            </span>
            <span className="text-xs font-bold text-emerald-700">
              {chartLang.quintalUnit || 'Qtl'}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            <span>{timeframe === '7d' ? (isHindi ? '7 दिनों में' : 'in 7 days') : (isHindi ? '30 दिनों में' : 'in 30 days')}</span>
          </div>
        </div>

        {/* Metric 2: Total Revenue in Duration */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {chartLang.totalRevenue || (isHindi ? 'कुल राजस्व' : 'Total Revenue')}
            </span>
            <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              ₹{stats.totalRevenue}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-emerald-600">
            <ArrowUpRight className="w-3 h-3 text-emerald-500" />
            <span>Real-time settled</span>
          </div>
        </div>

        {/* Metric 3: Top Selling Crop */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {chartLang.topProduct || (isHindi ? 'शीर्ष फसल' : 'Top Crop')}
            </span>
            <Award className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="mt-1">
            <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight block truncate">
              {cropNames[stats.topCropKey]}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-emerald-700">
            <span>{stats.topCropShare}% {isHindi ? 'कुल बिक्री हिस्सा' : 'of total sales'}</span>
          </div>
        </div>

        {/* Metric 4: Average Realized Rate */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {chartLang.avgPrice || (isHindi ? 'औसत मूल्य' : 'Avg Rate')}
            </span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              ₹{stats.avgPricePerQtl}
            </span>
            <span className="text-[10px] text-slate-400">
              {chartLang.perQuintal || '/ Qtl'}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-emerald-700 font-medium">
            <span>{chartLang.liveMandiSettled || (isHindi ? 'एस्क्रो सुरक्षित' : 'Escrow Settled')}</span>
          </div>
        </div>
      </div>

      {/* COMPACT BAR CHART AREA */}
      <div className="bg-slate-50/50 p-3 sm:p-4 rounded-xl border border-slate-200/60">
        <div className="flex items-center justify-between mb-2 text-xs text-slate-500 font-semibold">
          <span className="font-bold text-slate-800 text-[11px]">
            {metric === 'revenue' 
              ? (isHindi ? 'दैनिक आय प्रवाह (₹ INR)' : 'Daily Revenue Inflow (₹ INR)')
              : (isHindi ? 'दैनिक बेची गई मात्रा (क्विंटल)' : 'Daily Sold Volume (Quintals)')}
          </span>
          <span className="text-[10px] text-slate-400">
            {timeframe === '7d' ? (isHindi ? 'विगत 7 दिन' : 'Past 7 Days') : (isHindi ? 'विगत 30 दिन' : 'Past 30 Days')}
          </span>
        </div>

        <div className="w-full h-[210px] sm:h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart 
              data={activeRawData} 
              margin={{ top: 8, right: 10, left: -20, bottom: 0 }}
              barCategoryGap={timeframe === '30d' ? '15%' : '25%'}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis 
                dataKey={isHindi ? "dateHi" : "dateEn"} 
                stroke="#94a3b8" 
                fontSize={10} 
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
                interval={timeframe === '30d' ? 3 : 0}
              />
              <YAxis 
                stroke="#94a3b8" 
                fontSize={10} 
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => metric === 'revenue' ? `₹${(val / 1000).toFixed(0)}k` : `${val}Q`}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                verticalAlign="top" 
                height={30} 
                formatter={(value) => <span className="text-[11px] font-medium text-slate-600">{cropNames[value] || value}</span>}
              />
              <Bar dataKey="wheat" name="wheat" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={36} />
              <Bar dataKey="soybean" name="soybean" stackId="a" fill="#6366f1" radius={[0, 0, 0, 0]} maxBarSize={36} />
              <Bar dataKey="mustard" name="mustard" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} maxBarSize={36} />
              <Bar dataKey="rice" name="rice" stackId="a" fill="#06b6d4" radius={[0, 0, 0, 0]} maxBarSize={36} />
              <Bar dataKey="chana" name="chana" stackId="a" fill="#ec4899" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CROP-WISE BREAKDOWN TILES */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700">
          <span className="flex items-center gap-1.5 text-[11px]">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            {isHindi ? 'फसलवार बिक्री योगदान' : 'Crop-wise Sales Contribution'}
          </span>
          <span className="text-slate-400 font-medium text-[10px]">
            {isHindi ? 'कुल: ' : 'Total: '} {stats.totalVolume} Qtl
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {Object.keys(CROP_COLORS).map((cropKey) => {
            const vol = stats.cropVolumes[cropKey];
            const rev = stats.cropRevenues[cropKey];
            const percentage = parseFloat(stats.totalVolume) > 0 
              ? Math.round((vol / parseFloat(stats.totalVolume)) * 100) 
              : 0;
            const colorInfo = CROP_COLORS[cropKey];

            return (
              <div 
                key={cropKey}
                className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-200/70 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className={`w-2 h-2 rounded-full ${colorInfo.bg} shrink-0`} />
                    <span className="text-[11px] font-bold text-slate-800 truncate">
                      {cropNames[cropKey]}
                    </span>
                  </div>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${colorInfo.lightBg} ${colorInfo.text}`}>
                    {percentage}%
                  </span>
                </div>

                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-xs font-extrabold text-slate-900">
                    {vol.toFixed(1)} <span className="text-[9px] font-normal text-slate-400">Qtl</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">
                    ₹{rev > 1000 ? `${(rev/1000).toFixed(1)}k` : rev}
                  </span>
                </div>

                <div className="mt-1.5 w-full bg-slate-200/70 h-1 rounded-full overflow-hidden">
                  <div 
                    className={`h-full ${colorInfo.bg} rounded-full`} 
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
