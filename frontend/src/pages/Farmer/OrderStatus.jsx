import React from 'react';
import { useOutletContext } from 'react-router-dom';
import { farmerTranslations } from '../../utils/farmerTranslations';

export default function OrderStatus() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;

  return (
    <div className="p-6">
      <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
        {lang === 'hi' ? 'ऑर्डर की स्थिति' : 'Order Status'}
      </h1>
    </div>
  );
}
