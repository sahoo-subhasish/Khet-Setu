import React, { useState, useMemo, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  Search,
  Store,
  ArrowLeft,
  ShoppingBag,
  MapPin,
  X,
  Plus,
  Minus,
  Check,
  CheckCircle2,
  Package,
  ChevronRight,
  ShieldCheck,
  Warehouse,
  Users,
  ShoppingCart,
  Tag,
  Navigation
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { dealerTranslations } from '../../utils/dealerTranslations';
import { apiClient } from '../../utils/apiClient';
import { resolveSellerName, resolveOriginHub, resolveHubAddress } from '../../utils/sellerHubResolver';

// Helper function: Convert flat MongoDB CropListing documents into multi-seller grouped catalog items
function groupFlatListingsToCatalog(crops) {
  if (!Array.isArray(crops) || crops.length === 0) return [];

  const categoryLabelMap = {
    dairy_poultry: { en: 'Dairy & Poultry', hi: 'डेरी और पोल्ट्री' },
    leafy_vegetables: { en: 'Leafy Greens', hi: 'पत्तेदार सब्जियां' },
    flowers: { en: 'Flowers', hi: 'फूल' },
    vegetables: { en: 'Fresh Veggies', hi: 'सब्ज़ियाँ' },
    fruits: { en: 'Fresh Fruits', hi: 'फल' },
    oilseeds: { en: 'Oilseeds', hi: 'तिलहन' },
    roots_tubers: { en: 'Roots & Tubers', hi: 'जड़ें व कंद' },
    grains: { en: 'Grains & Cereals', hi: 'अनाज' },
    pulses: { en: 'Pulses & Legumes', hi: 'दालें' },
    spices: { en: 'Spices', hi: 'मसाले' },
    cash_crops: { en: 'Cash Crops', hi: 'नकदी फसलें' },
  };

  const categoryDefaultImages = {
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

  const groupedMap = new Map();

  crops.forEach((crop) => {
    if (crop.status === 'sold_out' || (crop.availableQuantity !== undefined && Number(crop.availableQuantity) <= 0)) {
      return;
    }
    const rawName = crop.cropName ? crop.cropName.trim() : 'Crop Listing';
    const key = rawName.toLowerCase();
    const catKey = crop.cropCategory || 'vegetables';
    const catLabel = categoryLabelMap[catKey] ? categoryLabelMap[catKey].en : 'Agricultural Product';
    const catLabelHi = categoryLabelMap[catKey] ? categoryLabelMap[catKey].hi : 'कृषि उत्पाद';

    const fallbackImg = categoryDefaultImages[catKey] || categoryDefaultImages.vegetables;
    const defaultImage =
      Array.isArray(crop.images) && crop.images.length > 0 && crop.images[0] && !crop.images[0].startsWith('blob:')
        ? crop.images[0]
        : fallbackImg;

    const sanitizeText = (val, defaultVal) => {
      if (!val || typeof val !== 'string') return defaultVal;
      const trimmed = val.trim();
      const isRepeated = /^(.)\1+$/i.test(trimmed);
      const isDummy = /^a+$|a{2,}|test|null|undefined|demo|sample/i.test(trimmed);
      if (!trimmed || isRepeated || isDummy || trimmed.length < 2) {
        return defaultVal;
      }
      return trimmed;
    };

    const d1 = sanitizeText(crop.location?.district, null);
    const d2 = sanitizeText(crop.assignedHub?.address?.district, null);
    const districtStr = d1 || d2 || '';

    const s1 = sanitizeText(crop.location?.state, null);
    const s2 = sanitizeText(crop.assignedHub?.address?.state, null);
    const stateStr = s1 || s2 || '';

    const rawSeller = crop.sellerId?.companyName || crop.sellerId?.fullName || crop.sellerId?.name || crop.sellerName;
    const sellerFallback = crop.sellerRole === 'fpo' ? 'Farmer Producer Organization (FPO)' : 'Local Farmer Producer';
    const sellerNameStr = sanitizeText(rawSeller, sellerFallback);

    const rawHub = crop.assignedHub?.hubName || crop.originHub;
    const hubFallback = districtStr ? `${districtStr} Mandi Hub` : 'Assigned Regional Mandi Hub';
    const originHubStr = sanitizeText(rawHub, hubFallback);

    const hubCodeFallback = districtStr ? `HUB-${districtStr.slice(0, 3).toUpperCase()}-AUTO` : 'HUB-AUTO';
    const originHubCodeStr = sanitizeText(crop.assignedHub?.hubCode, hubCodeFallback);

    const varietyStr = sanitizeText(crop.variety, 'Standard Grade');

    const cropUnit = (crop.unit || crop.quantityUnit || 'quintal').toLowerCase() === 'kg' ? 'kg' : 'quintal';

    const sellerObj = {
      sellerListingId: String(crop._id || crop.id || `crop-${Math.random()}`),
      sellerName: sellerNameStr,
      sellerRole: crop.sellerRole || 'farmer',
      sellerPhoto: defaultImage,
      variety: varietyStr,
      assignedHub: crop.assignedHub,
      location: {
        district: districtStr,
        state: stateStr,
      },
      originHub: originHubStr,
      originHubCode: originHubCodeStr,
      pricePerUnit: Number(crop.pricePerUnit) || 1500,
      availableQuantity: Number(crop.availableQuantity) || Number(crop.totalQuantity) || 100,
      unit: cropUnit,
      packingType: crop.packingType || 'Gunny Bag',
      harvestDate: crop.harvestDate ? String(crop.harvestDate).split('T')[0] : null,
      moisturePercentage: crop.moisturePercentage != null ? Number(crop.moisturePercentage) : null,
      availableFrom: crop.availableFrom ? String(crop.availableFrom).split('T')[0] : null,
      availableTo: crop.availableTo ? String(crop.availableTo).split('T')[0] : null,
      certificate: crop.certificate || null,
      certificateFileName: crop.certificateFileName || null,
      minOrderQuantity: Number(crop.minOrderQuantity) || (cropUnit === 'kg' ? 10 : 5),
      qualityGrade: crop.isOrganic ? 'Certified Organic' : 'Grade A Standard',
      perishabilityLevel: crop.perishabilityLevel || 'high',
      maxDeliveryRadiusKm: crop.maxDeliveryRadiusKm || 75,
      calculatedDistanceKm: crop.calculatedDistanceKm,
    };

    if (!groupedMap.has(key)) {
      groupedMap.set(key, {
        id: `live-${key.replace(/\s+/g, '-')}`,
        name: rawName,
        nameHi: rawName,
        category: catKey,
        categoryLabel: catLabel,
        categoryLabelHi: catLabelHi,
        coverImage: defaultImage,
        perishabilityLevel: crop.perishabilityLevel || 'high',
        maxDeliveryRadiusKm: crop.maxDeliveryRadiusKm || 75,
        sellers: [sellerObj],
      });
    } else {
      groupedMap.get(key).sellers.push(sellerObj);
    }
  });

  const catalogList = Array.from(groupedMap.values()).map((product) => {
    product.sellers.sort((a, b) => {
      const distA = a.calculatedDistanceKm != null ? a.calculatedDistanceKm : 9999;
      const distB = b.calculatedDistanceKm != null ? b.calculatedDistanceKm : 9999;
      return distA - distB;
    });
    product.minDistanceKm = product.sellers[0]?.calculatedDistanceKm ?? 9999;
    return product;
  });

  catalogList.sort((a, b) => a.minDistanceKm - b.minDistanceKm);
  return catalogList;
}

// ============================================================================
// COMPREHENSIVE PRODUCT CATALOG WITH MULTI-SELLER LISTINGS & VERIFIED IMAGES
// ============================================================================
const PRODUCT_CATALOG = [
  // 1. FRESH RED TOMATOES (5 Distinct Sellers)
  {
    id: 'fresh-tomato',
    name: 'Fresh Red Tomato',
    nameHi: 'ताज़ा लाल टमाटर',
    category: 'veggies',
    categoryLabel: 'Fresh Veggies',
    categoryLabelHi: 'सब्ज़ियाँ',
    coverImage: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'tom-seller-1',
        sellerName: 'Venkatesh Agro Farms',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
        variety: 'Himsona Deep Red Hybrid',
        location: { district: 'Kolar', state: 'Karnataka' },
        originHub: 'Kolar Agro Terminal Hub',
        originHubCode: 'HUB-KLR-01',
        pricePerUnit: 1650,
        availableQuantity: 280,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Grade A+ Thick Wall'
      },
      {
        sellerListingId: 'tom-seller-2',
        sellerName: 'Lasalgaon Kisan Collective FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1561136594-7f68413baa99?auto=format&fit=crop&w=800&q=80',
        variety: 'Abhinav Semi-Determinate Firm',
        location: { district: 'Nashik', state: 'Maharashtra' },
        originHub: 'Lasalgaon Mandi Hub',
        originHubCode: 'HUB-LSG-01',
        pricePerUnit: 1580,
        availableQuantity: 450,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Grade A Commercial'
      },
      {
        sellerListingId: 'tom-seller-3',
        sellerName: 'Chittoor Progressive Farmers Cluster',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1518977822534-7049a61ee0c2?auto=format&fit=crop&w=800&q=80',
        variety: 'Vaishali Hybrid Rich Red',
        location: { district: 'Chittoor', state: 'Andhra Pradesh' },
        originHub: 'Chittoor Mandi Terminal Hub',
        originHubCode: 'HUB-CTR-02',
        pricePerUnit: 1720,
        availableQuantity: 320,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Export Grade Premium'
      },
      {
        sellerListingId: 'tom-seller-4',
        sellerName: 'Madanapalle Organic Producers',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
        variety: 'Pusa Ruby Open-Pollinated',
        location: { district: 'Annamayya', state: 'Andhra Pradesh' },
        originHub: 'Madanapalle Collection Hub',
        originHubCode: 'HUB-MDP-01',
        pricePerUnit: 1600,
        availableQuantity: 190,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Grade A Juicy Table'
      },
      {
        sellerListingId: 'tom-seller-5',
        sellerName: 'Pune Fresh Agro Cooperative',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=800&q=80',
        variety: 'Roma Processing Grade',
        location: { district: 'Pune', state: 'Maharashtra' },
        originHub: 'Pune Agro Terminal Hub',
        originHubCode: 'HUB-PNE-03',
        pricePerUnit: 1690,
        availableQuantity: 500,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'High Brix Processing'
      }
    ]
  },

  // 2. BASMATI RICE (5 Distinct Sellers)
  {
    id: 'basmati-rice',
    name: 'Basmati Rice 1121',
    nameHi: 'बासमती चावल 1121',
    category: 'grains',
    categoryLabel: 'Grains & Cereals',
    categoryLabelHi: 'अनाज',
    coverImage: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'rice-seller-1',
        sellerName: 'Rameshwar Patidar (Kisan Samriddhi)',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
        variety: 'Basmati 1121 Extra Long Grain',
        location: { district: 'Karnal', state: 'Haryana' },
        originHub: 'Karnal Central Agro Hub',
        originHubCode: 'HUB-KNL-01',
        pricePerUnit: 4850,
        availableQuantity: 450,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'A+ Export Grade Aged'
      },
      {
        sellerListingId: 'rice-seller-2',
        sellerName: 'Kurukshetra Grain Producers FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?auto=format&fit=crop&w=800&q=80',
        variety: 'Pusa Basmati 1509 Premium',
        location: { district: 'Kurukshetra', state: 'Haryana' },
        originHub: 'Kurukshetra Mandi Hub',
        originHubCode: 'HUB-KRK-01',
        pricePerUnit: 4650,
        availableQuantity: 800,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'Grade A Double Polished'
      },
      {
        sellerListingId: 'rice-seller-3',
        sellerName: 'Amritsar Paddy Growers Union',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1516684732162-798a0062be99?auto=format&fit=crop&w=800&q=80',
        variety: 'Traditional Punjab Basmati',
        location: { district: 'Amritsar', state: 'Punjab' },
        originHub: 'Amritsar Agro Terminal',
        originHubCode: 'HUB-ASR-02',
        pricePerUnit: 5100,
        availableQuantity: 620,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'A+ Extra Aromatic'
      },
      {
        sellerListingId: 'rice-seller-4',
        sellerName: 'Dehradun Valley Organics',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
        variety: 'Pusa Basmati 1401 Silky',
        location: { district: 'Dehradun', state: 'Uttarakhand' },
        originHub: 'Dehradun Agro Hub',
        originHubCode: 'HUB-DDN-01',
        pricePerUnit: 4950,
        availableQuantity: 240,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Certified Organic Grade'
      },
      {
        sellerListingId: 'rice-seller-5',
        sellerName: 'Taraori Rice Farmers Cluster',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?auto=format&fit=crop&w=800&q=80',
        variety: 'Sharbati Paddy Milled',
        location: { district: 'Karnal', state: 'Haryana' },
        originHub: 'Taraori Mandi Hub',
        originHubCode: 'HUB-TAR-01',
        pricePerUnit: 4720,
        availableQuantity: 530,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Grade A Sortex Clean'
      }
    ]
  },

  // 3. SHARBATI WHEAT (5 Distinct Sellers)
  {
    id: 'sharbati-wheat',
    name: 'Sharbati Wheat',
    nameHi: 'शरबती गेहूं',
    category: 'grains',
    categoryLabel: 'Grains & Cereals',
    categoryLabelHi: 'अनाज',
    coverImage: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'wheat-seller-1',
        sellerName: 'Sehore Kisan Producer Co. (FPO)',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
        variety: 'C-306 Desi Heavy Gold Grain',
        location: { district: 'Sehore', state: 'Madhya Pradesh' },
        originHub: 'Sehore Regional Mandi Hub',
        originHubCode: 'HUB-SEH-03',
        pricePerUnit: 2980,
        availableQuantity: 1200,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'Heavy Gold Grade A+'
      },
      {
        sellerListingId: 'wheat-seller-2',
        sellerName: 'Vidisha Golden Grain Producers',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80',
        variety: 'Lokwan Bold Grain Premium',
        location: { district: 'Vidisha', state: 'Madhya Pradesh' },
        originHub: 'Vidisha Mandi Hub',
        originHubCode: 'HUB-VDS-01',
        pricePerUnit: 2920,
        availableQuantity: 850,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Grade A High Protein'
      },
      {
        sellerListingId: 'wheat-seller-3',
        sellerName: 'Narmada Valley Farmers Cluster',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
        variety: 'HD-2967 High Yield Certified',
        location: { district: 'Narmadapuram', state: 'Madhya Pradesh' },
        originHub: 'Hoshangabad Agro Terminal',
        originHubCode: 'HUB-HSH-01',
        pricePerUnit: 2850,
        availableQuantity: 600,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Grade A Certified Seed'
      },
      {
        sellerListingId: 'wheat-seller-4',
        sellerName: 'Raisen Organic Wheat Collective',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80',
        variety: 'Khapli Emmer Diabetic Wheat',
        location: { district: 'Raisen', state: 'Madhya Pradesh' },
        originHub: 'Raisen Mandi Hub',
        originHubCode: 'HUB-RSN-02',
        pricePerUnit: 3450,
        availableQuantity: 180,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Ancient Grain Organic'
      },
      {
        sellerListingId: 'wheat-seller-5',
        sellerName: 'Harda Kisan Sangh',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
        variety: 'GW-496 Super Clean',
        location: { district: 'Harda', state: 'Madhya Pradesh' },
        originHub: 'Harda Agro Hub',
        originHubCode: 'HUB-HRD-01',
        pricePerUnit: 2890,
        availableQuantity: 940,
        unit: 'quintal',
        minOrderQuantity: 30,
        qualityGrade: 'Sortex Machine Cleaned'
      }
    ]
  },

  // 4. RED ONIONS (5 Distinct Sellers)
  {
    id: 'red-onion',
    name: 'Red Onion (Nasik)',
    nameHi: 'लाल प्याज (नासिक)',
    category: 'veggies',
    categoryLabel: 'Fresh Veggies',
    categoryLabelHi: 'सब्ज़ियाँ',
    coverImage: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'onion-seller-1',
        sellerName: 'Lasalgaon Onion Farmers Association',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
        variety: 'Pune Fursungi 55mm+ Large',
        location: { district: 'Nashik', state: 'Maharashtra' },
        originHub: 'Lasalgaon Mandi Terminal Hub',
        originHubCode: 'HUB-LSG-01',
        pricePerUnit: 1850,
        availableQuantity: 850,
        unit: 'quintal',
        minOrderQuantity: 30,
        qualityGrade: 'Grade A Cured Big Bulb'
      },
      {
        sellerListingId: 'onion-seller-2',
        sellerName: 'Pimpalgaon Baswant Producers',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1580201092675-a0a6a6cafbb1?auto=format&fit=crop&w=800&q=80',
        variety: 'Bhima Super Rabi Red',
        location: { district: 'Nashik', state: 'Maharashtra' },
        originHub: 'Pimpalgaon Agro Hub',
        originHubCode: 'HUB-PMP-01',
        pricePerUnit: 1780,
        availableQuantity: 1100,
        unit: 'quintal',
        minOrderQuantity: 40,
        qualityGrade: 'Grade A Storage Grade'
      },
      {
        sellerListingId: 'onion-seller-3',
        sellerName: 'Yeola Onion Growers Cluster',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
        variety: 'Nasik Medium Red Round',
        location: { district: 'Nashik', state: 'Maharashtra' },
        originHub: 'Yeola Mandi Hub',
        originHubCode: 'HUB-YLA-01',
        pricePerUnit: 1820,
        availableQuantity: 400,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Uniform Size Graded'
      },
      {
        sellerListingId: 'onion-seller-4',
        sellerName: 'Solapur Red Onion Union',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1580201092675-a0a6a6cafbb1?auto=format&fit=crop&w=800&q=80',
        variety: 'Solapur Deep Pungent Red',
        location: { district: 'Solapur', state: 'Maharashtra' },
        originHub: 'Solapur Agro Hub',
        originHubCode: 'HUB-SLP-01',
        pricePerUnit: 1750,
        availableQuantity: 620,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'High Pungency Grade'
      },
      {
        sellerListingId: 'onion-seller-5',
        sellerName: 'Dindori Agro Cooperative',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
        variety: 'White Dehydration Export Onion',
        location: { district: 'Nashik', state: 'Maharashtra' },
        originHub: 'Dindori Mandi Hub',
        originHubCode: 'HUB-DND-01',
        pricePerUnit: 1950,
        availableQuantity: 280,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Export White Grade'
      }
    ]
  },

  // 5. POTATOES (5 Distinct Sellers)
  {
    id: 'potato',
    name: 'Potato (Aloo)',
    nameHi: 'आलू (Potato)',
    category: 'veggies',
    categoryLabel: 'Fresh Veggies',
    categoryLabelHi: 'सब्ज़ियाँ',
    coverImage: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'pot-seller-1',
        sellerName: 'Agra Cold Chain Hub Cluster',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
        variety: 'Kufri Chipsona-1 Processing Grade',
        location: { district: 'Agra', state: 'Uttar Pradesh' },
        originHub: 'Agra Cold Chain Hub',
        originHubCode: 'HUB-AGR-04',
        pricePerUnit: 1420,
        availableQuantity: 1500,
        unit: 'quintal',
        minOrderQuantity: 50,
        qualityGrade: 'Low Sugar Processing Grade'
      },
      {
        sellerListingId: 'pot-seller-2',
        sellerName: 'Farrukhabad Aloo Mandi Sangh',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
        variety: 'Kufri Pukhraj Early Table',
        location: { district: 'Farrukhabad', state: 'Uttar Pradesh' },
        originHub: 'Farrukhabad Agro Hub',
        originHubCode: 'HUB-FRK-01',
        pricePerUnit: 1350,
        availableQuantity: 2100,
        unit: 'quintal',
        minOrderQuantity: 50,
        qualityGrade: 'Grade A Large Size'
      },
      {
        sellerListingId: 'pot-seller-3',
        sellerName: 'Indore Malwa Potato Producers',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
        variety: 'Lady Rosetta Crisping Grade',
        location: { district: 'Indore', state: 'Madhya Pradesh' },
        originHub: 'Indore Cold Storage Hub',
        originHubCode: 'HUB-IND-02',
        pricePerUnit: 1550,
        availableQuantity: 700,
        unit: 'quintal',
        minOrderQuantity: 30,
        qualityGrade: 'Industrial Crisping Grade'
      },
      {
        sellerListingId: 'pot-seller-4',
        sellerName: 'Doaba Seed & Potato Growers',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
        variety: 'Kufri Jyoti Table Grade',
        location: { district: 'Jalandhar', state: 'Punjab' },
        originHub: 'Jalandhar Agro Hub',
        originHubCode: 'HUB-JAL-01',
        pricePerUnit: 1380,
        availableQuantity: 820,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'Certified Fresh Harvest'
      },
      {
        sellerListingId: 'pot-seller-5',
        sellerName: 'Hassan Hill Potato Cooperative',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
        variety: 'Desi Red Skin Potato (Lal Aloo)',
        location: { district: 'Hassan', state: 'Karnataka' },
        originHub: 'Hassan Agro Hub',
        originHubCode: 'HUB-HSN-01',
        pricePerUnit: 1480,
        availableQuantity: 410,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Red Skin High Taste'
      }
    ]
  },

  // 6. SWEET CORN / MAIZE (4 Distinct Sellers)
  {
    id: 'sweet-corn',
    name: 'Sweet Corn (Maize)',
    nameHi: 'मक्का (Sweet Corn)',
    category: 'grains',
    categoryLabel: 'Grains & Cereals',
    categoryLabelHi: 'अनाज',
    coverImage: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'corn-seller-1',
        sellerName: 'Chhindwara Corn Agro Cluster',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
        variety: 'Sugar-75 Hybrid Sweet Yellow',
        location: { district: 'Chhindwara', state: 'Madhya Pradesh' },
        originHub: 'Chhindwara Corn Hub',
        originHubCode: 'HUB-CHN-01',
        pricePerUnit: 2150,
        availableQuantity: 650,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Grade A Sweet Cob'
      },
      {
        sellerListingId: 'corn-seller-2',
        sellerName: 'Davanagere Maize Producers FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
        variety: 'Pioneer 30V92 Yellow Grain',
        location: { district: 'Davanagere', state: 'Karnataka' },
        originHub: 'Davanagere Mandi Hub',
        originHubCode: 'HUB-DVG-01',
        pricePerUnit: 2080,
        availableQuantity: 920,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'High Starch Feed/Food'
      },
      {
        sellerListingId: 'corn-seller-3',
        sellerName: 'Karimnagar Agro Farmers Collective',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
        variety: 'HQPM-1 Protein Maize',
        location: { district: 'Karimnagar', state: 'Telangana' },
        originHub: 'Karimnagar Agro Hub',
        originHubCode: 'HUB-KRM-01',
        pricePerUnit: 2200,
        availableQuantity: 380,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'High Quality Protein'
      },
      {
        sellerListingId: 'corn-seller-4',
        sellerName: 'Nabarangpur Tribal Maize FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80',
        variety: 'Golden Sweet Cob',
        location: { district: 'Nabarangpur', state: 'Odisha' },
        originHub: 'Nabarangpur Agro Hub',
        originHubCode: 'HUB-NBR-01',
        pricePerUnit: 2050,
        availableQuantity: 510,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Natural Sun-Dried'
      }
    ]
  },

  // 7. YELLOW MUSTARD (4 Distinct Sellers)
  {
    id: 'yellow-mustard',
    name: 'Yellow Mustard (Sarson)',
    nameHi: 'पीली सरसों',
    category: 'oilseeds',
    categoryLabel: 'Oilseeds',
    categoryLabelHi: 'तिलहन',
    coverImage: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'mus-seller-1',
        sellerName: 'Baldev Singh Dhillon',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
        variety: 'Pusa Bold High Oil (42%)',
        location: { district: 'Alwar', state: 'Rajasthan' },
        originHub: 'Alwar Agro Logistics Hub',
        originHubCode: 'HUB-ALW-02',
        pricePerUnit: 5650,
        availableQuantity: 320,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'A+ (42% Oil Content)'
      },
      {
        sellerListingId: 'mus-seller-2',
        sellerName: 'Bharatpur Oilseeds Collective',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
        variety: 'NRCHB-101 Certified',
        location: { district: 'Bharatpur', state: 'Rajasthan' },
        originHub: 'Bharatpur Mandi Hub',
        originHubCode: 'HUB-BHT-01',
        pricePerUnit: 5580,
        availableQuantity: 740,
        unit: 'quintal',
        minOrderQuantity: 25,
        qualityGrade: 'Grade A High Purity'
      },
      {
        sellerListingId: 'mus-seller-3',
        sellerName: 'Chambal Agro Mustard FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
        variety: 'Pusa Jagannath High Pungency',
        location: { district: 'Morena', state: 'Madhya Pradesh' },
        originHub: 'Morena Mandi Hub',
        originHubCode: 'HUB-MRN-01',
        pricePerUnit: 5620,
        availableQuantity: 480,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'High Pungency Oil'
      },
      {
        sellerListingId: 'mus-seller-4',
        sellerName: 'Gwalior Progressive Oil Seeds',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
        variety: 'Yellow Sarson Organic',
        location: { district: 'Gwalior', state: 'Madhya Pradesh' },
        originHub: 'Gwalior Agro Hub',
        originHubCode: 'HUB-GWL-01',
        pricePerUnit: 5790,
        availableQuantity: 180,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Organic Lab Tested'
      }
    ]
  },

  // 8. TOOR DAL / PULSES (4 Distinct Sellers)
  {
    id: 'toor-dal',
    name: 'Yellow Toor Dal (Pigeon Pea)',
    nameHi: 'अरहर / तूर दाल',
    category: 'pulses',
    categoryLabel: 'Pulses & Legumes',
    categoryLabelHi: 'दालें',
    coverImage: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'toor-seller-1',
        sellerName: 'Gulbarga Red Gram Producers',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
        variety: 'GI Tagged Kalaburagi Red Gram',
        location: { district: 'Kalaburagi', state: 'Karnataka' },
        originHub: 'Kalaburagi Mandi Hub',
        originHubCode: 'HUB-KLB-01',
        pricePerUnit: 8200,
        availableQuantity: 340,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'GI Tagged Unpolished'
      },
      {
        sellerListingId: 'toor-seller-2',
        sellerName: 'Latur Dal Mill & Farmers Union',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
        variety: 'Marathwada Bold Fataka Dal',
        location: { district: 'Latur', state: 'Maharashtra' },
        originHub: 'Latur Mandi Hub',
        originHubCode: 'HUB-LTR-01',
        pricePerUnit: 8100,
        availableQuantity: 580,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Grade A Fataka Polished'
      },
      {
        sellerListingId: 'toor-seller-3',
        sellerName: 'Akola Pulse Producers Co.',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
        variety: 'Desi Whole Toor Arhar',
        location: { district: 'Akola', state: 'Maharashtra' },
        originHub: 'Akola Agro Hub',
        originHubCode: 'HUB-AKL-01',
        pricePerUnit: 7950,
        availableQuantity: 420,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Whole Grain Raw'
      },
      {
        sellerListingId: 'toor-seller-4',
        sellerName: 'Tandur Red Gram Collective',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80',
        variety: 'Tandur GI Certified Toor',
        location: { district: 'Vikarabad', state: 'Telangana' },
        originHub: 'Tandur Mandi Hub',
        originHubCode: 'HUB-TND-01',
        pricePerUnit: 8350,
        availableQuantity: 210,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'GI Tagged Premium'
      }
    ]
  },

  // 9. NAGPUR ORANGE (4 Distinct Sellers)
  {
    id: 'nagpur-orange',
    name: 'Nagpur Orange (Santra)',
    nameHi: 'नागपुर संतरा',
    category: 'fruits',
    categoryLabel: 'Fresh Fruits',
    categoryLabelHi: 'फल',
    coverImage: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'org-seller-1',
        sellerName: 'Vidarbha Citrus Growers FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80',
        variety: 'Mridula Sweet Citrus Mandarin',
        location: { district: 'Nagpur', state: 'Maharashtra' },
        originHub: 'Nagpur Central Fruit Terminal',
        originHubCode: 'HUB-NGP-01',
        pricePerUnit: 3400,
        availableQuantity: 420,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Grade A Crated Waxed'
      },
      {
        sellerListingId: 'org-seller-2',
        sellerName: 'Amravati Orange Orchards',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80',
        variety: 'Nagpur Table Mandarin',
        location: { district: 'Amravati', state: 'Maharashtra' },
        originHub: 'Amravati Fruit Hub',
        originHubCode: 'HUB-AMR-01',
        pricePerUnit: 3250,
        availableQuantity: 310,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Juicy Table Grade'
      },
      {
        sellerListingId: 'org-seller-3',
        sellerName: 'Morshi Citrus Producers Association',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80',
        variety: 'Export Packed Mandarin',
        location: { district: 'Amravati', state: 'Maharashtra' },
        originHub: 'Morshi Cold Chain Hub',
        originHubCode: 'HUB-MSH-01',
        pricePerUnit: 3600,
        availableQuantity: 500,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Export Grade 70mm+'
      },
      {
        sellerListingId: 'org-seller-4',
        sellerName: 'Wardha Agro Valley',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80',
        variety: 'Natural Sweet Orange',
        location: { district: 'Wardha', state: 'Maharashtra' },
        originHub: 'Wardha Mandi Hub',
        originHubCode: 'HUB-WRD-01',
        pricePerUnit: 3300,
        availableQuantity: 220,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Fresh Tree Harvest'
      }
    ]
  },

  // 10. KASHMIR APPLE (4 Distinct Sellers)
  {
    id: 'kashmir-apple',
    name: 'Royal Delicious Apple',
    nameHi: 'कश्मीरी सेब (Apple)',
    category: 'fruits',
    categoryLabel: 'Fresh Fruits',
    categoryLabelHi: 'फल',
    coverImage: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'app-seller-1',
        sellerName: 'Sopore Apple Valley FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
        variety: 'Kashmir Royal Delicious A-Grade',
        location: { district: 'Baramulla', state: 'Jammu & Kashmir' },
        originHub: 'Sopore Apple Terminal Hub',
        originHubCode: 'HUB-SPR-01',
        pricePerUnit: 6800,
        availableQuantity: 310,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Grade A Crated Export'
      },
      {
        sellerListingId: 'app-seller-2',
        sellerName: 'Shopian High Altitude Orchards',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
        variety: 'Maharaji Deep Red Sweet',
        location: { district: 'Shopian', state: 'Jammu & Kashmir' },
        originHub: 'Shopian Fruit Hub',
        originHubCode: 'HUB-SHP-01',
        pricePerUnit: 7200,
        availableQuantity: 250,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Extra Sweet Crisp'
      },
      {
        sellerListingId: 'app-seller-3',
        sellerName: 'Kinnaur Apple Growers Collective',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
        variety: 'Kinnauri Golden Delicious',
        location: { district: 'Kinnaur', state: 'Himachal Pradesh' },
        originHub: 'Shimla Cold Chain Hub',
        originHubCode: 'HUB-SML-01',
        pricePerUnit: 6950,
        availableQuantity: 400,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'High Altitude Crisp'
      },
      {
        sellerListingId: 'app-seller-4',
        sellerName: 'Kotgarh Valley Cooperative',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80',
        variety: 'Rich Red American',
        location: { district: 'Shimla', state: 'Himachal Pradesh' },
        originHub: 'Solan Fruit Logistics Hub',
        originHubCode: 'HUB-SLN-01',
        pricePerUnit: 6600,
        availableQuantity: 180,
        unit: 'quintal',
        minOrderQuantity: 10,
        qualityGrade: 'Grade A Uniform Size'
      }
    ]
  },

  // 11. GUNTUR RED CHILLI (4 Distinct Sellers)
  {
    id: 'red-chilli',
    name: 'Dry Red Chilli (Guntur)',
    nameHi: 'सूखी लाल मिर्च (Guntur)',
    category: 'spices',
    categoryLabel: 'Spices',
    categoryLabelHi: 'मसाले',
    coverImage: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'chl-seller-1',
        sellerName: 'Guntur Chilli Growers FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
        variety: 'Teja S17 High Heat Pungent',
        location: { district: 'Guntur', state: 'Andhra Pradesh' },
        originHub: 'Guntur Chilli Yard Hub',
        originHubCode: 'HUB-GNT-01',
        pricePerUnit: 14500,
        availableQuantity: 140,
        unit: 'quintal',
        minOrderQuantity: 5,
        qualityGrade: 'Export Grade High SHU'
      },
      {
        sellerListingId: 'chl-seller-2',
        sellerName: 'Khammam Spice Farmers Union',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
        variety: 'Byadagi Color Rich Mild',
        location: { district: 'Khammam', state: 'Telangana' },
        originHub: 'Khammam Spices Hub',
        originHubCode: 'HUB-KHM-01',
        pricePerUnit: 16200,
        availableQuantity: 95,
        unit: 'quintal',
        minOrderQuantity: 5,
        qualityGrade: 'High Color Extract'
      },
      {
        sellerListingId: 'chl-seller-3',
        sellerName: 'Warangal Progressive Spices',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
        variety: '334 S4 High Pungency',
        location: { district: 'Warangal', state: 'Telangana' },
        originHub: 'Warangal Mandi Hub',
        originHubCode: 'HUB-WRG-01',
        pricePerUnit: 13900,
        availableQuantity: 160,
        unit: 'quintal',
        minOrderQuantity: 5,
        qualityGrade: 'Stemless Cleaned'
      },
      {
        sellerListingId: 'chl-seller-4',
        sellerName: 'Kurnool Chilli Producers',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
        variety: 'Armoor Red Long',
        location: { district: 'Kurnool', state: 'Andhra Pradesh' },
        originHub: 'Kurnool Spices Hub',
        originHubCode: 'HUB-KRN-01',
        pricePerUnit: 14200,
        availableQuantity: 110,
        unit: 'quintal',
        minOrderQuantity: 5,
        qualityGrade: 'Grade A Sun Dried'
      }
    ]
  },

  // 12. RAW COTTON (4 Distinct Sellers)
  {
    id: 'raw-cotton',
    name: 'Raw Cotton (Kapas)',
    nameHi: 'कपास (Raw Cotton)',
    category: 'cash_crops',
    categoryLabel: 'Cash Crops',
    categoryLabelHi: 'नकदी फसलें',
    coverImage: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'cot-seller-1',
        sellerName: 'Saurashtra Cotton FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
        variety: 'Shankar-6 Long Staple (29mm+)',
        location: { district: 'Rajkot', state: 'Gujarat' },
        originHub: 'Rajkot Cotton Yard Hub',
        originHubCode: 'HUB-RJK-01',
        pricePerUnit: 7100,
        availableQuantity: 620,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Shankar-6 Ginning Grade'
      },
      {
        sellerListingId: 'cot-seller-2',
        sellerName: 'Khandesh Cotton Producers',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
        variety: 'BT Cotton 28mm Staple',
        location: { district: 'Jalgaon', state: 'Maharashtra' },
        originHub: 'Jalgaon Mandi Hub',
        originHubCode: 'HUB-JLG-02',
        pricePerUnit: 6950,
        availableQuantity: 850,
        unit: 'quintal',
        minOrderQuantity: 30,
        qualityGrade: 'High Micronaire Clean'
      },
      {
        sellerListingId: 'cot-seller-3',
        sellerName: 'Adilabad Cotton Farmers Union',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
        variety: 'Brahma Extra Long Staple',
        location: { district: 'Adilabad', state: 'Telangana' },
        originHub: 'Adilabad Cotton Yard',
        originHubCode: 'HUB-ADB-01',
        pricePerUnit: 7250,
        availableQuantity: 340,
        unit: 'quintal',
        minOrderQuantity: 15,
        qualityGrade: 'Extra Long Staple'
      },
      {
        sellerListingId: 'cot-seller-4',
        sellerName: 'Abohar Cotton Growers',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80',
        variety: 'American Cotton 29mm',
        location: { district: 'Fazilka', state: 'Punjab' },
        originHub: 'Abohar Mandi Hub',
        originHubCode: 'HUB-ABH-01',
        pricePerUnit: 7050,
        availableQuantity: 490,
        unit: 'quintal',
        minOrderQuantity: 20,
        qualityGrade: 'Grade A Low Moisture'
      }
    ]
  }
];

export default function DealerProducts() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || dealerTranslations[lang] || dealerTranslations.en;
  const navigate = useNavigate();

  // User Profile
  let profileData = null;
  try {
    const raw = localStorage.getItem('khetsetu_user_profile');
    if (raw) profileData = JSON.parse(raw);
  } catch (e) {
    console.warn(e);
  }

  // Navigation Drill-Down State: null = Catalog Grid; Object = Specific Product's Sellers View
  const [selectedProduct, setSelectedProduct] = useState(null);

  // Catalog Filter & Search States (Exclusively populated from backend live MongoDB listings)
  const [catalog, setCatalog] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');

  // Fetch live crop listings from MongoDB Atlas and dynamically group flat listings into catalog cards
  useEffect(() => {
    let isMounted = true;
    const fetchLiveCropListings = async () => {
      try {
        let endpoint = '/api/crops';
        const getBuyerCoords = () => {
          try {
            const raw = localStorage.getItem('khetsetu_user_profile');
            if (raw) {
              const p = JSON.parse(raw);
              const candidates = [
                p?.roleProfile?.address?.location?.coordinates,
                p?.profileData?.address?.location?.coordinates,
                p?.address?.location?.coordinates,
                p?.user?.address?.location?.coordinates,
                profileData?.roleProfile?.address?.location?.coordinates,
                profileData?.profileData?.address?.location?.coordinates,
              ];
              for (const c of candidates) {
                if (Array.isArray(c) && c.length === 2 && !isNaN(Number(c[0])) && !isNaN(Number(c[1]))) {
                  return [Number(c[0]), Number(c[1])];
                }
              }
            }
          } catch (e) {}
          return [85.8245, 20.2961];
        };
        const coords = getBuyerCoords();
        endpoint += `?lng=${coords[0]}&lat=${coords[1]}`;
        const res = await apiClient.get(endpoint);
        if (isMounted && res && res.success && Array.isArray(res.crops)) {
          const liveGroupedCatalog = groupFlatListingsToCatalog(res.crops);
          setCatalog(liveGroupedCatalog); // Only live database crops!
        }
      } catch (err) {
        console.warn('Live crops fetch warning:', err);
      }
    };
    fetchLiveCropListings();
    return () => { isMounted = false; };
  }, []);

  // Specific Seller Listing Order / Buy Modal State
  const [selectedSellerListing, setSelectedSellerListing] = useState(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderQuantity, setOrderQuantity] = useState(20);
  const [deliveryAddressType, setDeliveryAddressType] = useState('profile');
  const [customAddress, setCustomAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [orderError, setOrderError] = useState(null);

  // Filter Type Options for Main Catalog with Backend-Standardized Enum Keys
  const typeFilterOptions = [
    { id: 'all', label: lang === 'hi' ? 'सभी उत्पाद' : 'All Products' },
    { id: 'dairy_poultry', label: lang === 'hi' ? '🔴 डेरी और पोल्ट्री (50km)' : '🔴 Dairy & Poultry (50km)' },
    { id: 'leafy_vegetables', label: lang === 'hi' ? '🔴 पत्तेदार सब्जियां (50km)' : '🔴 Leafy Greens (50km)' },
    { id: 'flowers', label: lang === 'hi' ? '🔴 फूल (50km)' : '🔴 Flowers (50km)' },
    { id: 'vegetables', label: lang === 'hi' ? '🔴 ताज़ा सब्ज़ियाँ (75km)' : '🔴 Fresh Veggies (75km)' },
    { id: 'fruits', label: lang === 'hi' ? '🔴 ताज़ा फल (100km)' : '🔴 Fresh Fruits (100km)' },
    { id: 'oilseeds', label: lang === 'hi' ? '🟡 तिलहन (250km)' : '🟡 Oilseeds (250km)' },
    { id: 'roots_tubers', label: lang === 'hi' ? '🟡 जड़ें व कंद (350km)' : '🟡 Roots & Tubers (350km)' },
    { id: 'grains', label: lang === 'hi' ? '🟢 अनाज (500km)' : '🟢 Grains & Cereals (500km)' },
    { id: 'pulses', label: lang === 'hi' ? '🟢 दालें (500km)' : '🟢 Pulses & Legumes (500km)' },
    { id: 'spices', label: lang === 'hi' ? '🟢 मसाले (500km)' : '🟢 Spices (500km)' },
    { id: 'cash_crops', label: lang === 'hi' ? '🟢 नकदी फसलें (500km)' : '🟢 Cash Crops (500km)' },
  ];

  // Filtered Catalog using exact backend category enum matches
  const filteredCatalog = useMemo(() => {
    return catalog.filter((prod) => {
      if (selectedType !== 'all') {
        const matchesCategory =
          prod.category === selectedType ||
          (selectedType === 'vegetables' && (prod.category === 'veggies' || prod.category === 'vegetables')) ||
          (selectedType === 'roots_tubers' && (prod.category === 'tubers' || prod.category === 'roots_tubers')) ||
          (selectedType === 'leafy_vegetables' && (prod.category === 'leafy_greens' || prod.category === 'leafy_vegetables'));
        if (!matchesCategory) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (prod.name || '').toLowerCase().includes(q);
        const matchesNameHi = (prod.nameHi || '').toLowerCase().includes(q);
        const matchesCat = (prod.categoryLabel || '').toLowerCase().includes(q);
        if (!matchesName && !matchesNameHi && !matchesCat) {
          return false;
        }
      }
      return true;
    });
  }, [catalog, searchQuery, selectedType]);

  // Open Order Modal for a Specific Seller Listing
  const handleOpenOrder = (product, seller) => {
    setSelectedSellerListing({ ...seller, productName: product.name, productNameHi: product.nameHi, productCategory: product.category });
    setOrderQuantity(seller.minOrderQuantity || 1);
    setOrderSuccess(false);
    setOrderError(null);
    setOrderModalOpen(true);
  };

  // Add Specific Seller Produce to Cart
  const handleAddToCart = (product, seller) => {
    const minQty = seller.minOrderQuantity || 1;
    const targetCropId = seller.sellerListingId || seller._id || seller.id;
    if (context.addToCart) {
      context.addToCart({
        id: targetCropId,
        sellerListingId: targetCropId,
        cropListingId: targetCropId,
        cropName: `${product.name} (${seller.variety})`,
        cropNameHi: `${product.nameHi || product.name} (${seller.variety})`,
        image: seller.sellerPhoto || seller.coverImage,
        coverImage: seller.sellerPhoto || seller.coverImage,
        category: product.category,
        pricePerUnit: seller.pricePerUnit,
        sellerId: seller.sellerId || seller.userId || targetCropId,
        sellerName: seller.sellerName,
        sellerRole: seller.sellerRole || 'farmer',
        originHub: seller.originHub,
        originHubCode: seller.originHubCode,
        originHubId: seller.assignedHub || seller.originHubId,
        assignedHub: seller.assignedHub,
        unit: seller.unit || 'quintal',
        minOrderQuantity: minQty,
        availableQuantity: seller.availableQuantity,
        quantity: minQty
      }, minQty);
    }
  };

  // Direct Buy Now Handler (Automatically adds item to cart and navigates to checkout)
  const handleBuyNow = (product, seller) => {
    const minQty = seller.minOrderQuantity || 1;
    handleAddToCart(product, seller);
    navigate('/dealer/checkout', {
      state: {
        isDirectBuy: true,
        product,
        seller,
        orderQuantity: minQty
      }
    });
  };

  // Live Cost Calculations (Unit-Normalized Hub & Logistics Fees: ₹0.35/kg vs ₹35/Qtl)
  const calculatedCropSubtotal = selectedSellerListing ? (orderQuantity * selectedSellerListing.pricePerUnit) : 0;
  const calculatedHubFee = selectedSellerListing ? Math.round(orderQuantity * (selectedSellerListing.unit === 'kg' ? 0.35 : 35)) : 0;
  const calculatedLogistics = selectedSellerListing ? Math.round(orderQuantity * (selectedSellerListing.unit === 'kg' ? 0.95 : 95)) : 0;
  const calculatedTax = Math.round(calculatedCropSubtotal * 0.025);
  const calculatedTotal = calculatedCropSubtotal + calculatedHubFee + calculatedLogistics + calculatedTax;

  // Submit Order Process
  const handlePlaceOrder = async () => {
    if (!selectedSellerListing) return;
    setIsSubmittingOrder(true);

    const generatedOrderId = `ORD-KS-${Date.now().toString().slice(-6)}`;
    const registeredAddress = profileData?.profileData?.address;
    const resolvedAddress = deliveryAddressType === 'profile' && registeredAddress?.addressLine
      ? `${registeredAddress.addressLine}, ${registeredAddress.village || ''}, ${registeredAddress.district || ''}, ${registeredAddress.state || ''} - ${registeredAddress.pincode || ''}`
      : customAddress || 'Primary Mandi Warehouse Delivery Point';

    const orderItem = {
      cropListingId: selectedSellerListing.sellerListingId,
      cropId: selectedSellerListing.sellerListingId,
      cropName: `${selectedSellerListing.productName} - ${selectedSellerListing.variety}`,
      cropNameHi: `${selectedSellerListing.productNameHi || selectedSellerListing.productName} - ${selectedSellerListing.variety}`,
      variety: selectedSellerListing.variety,
      image: selectedSellerListing.sellerPhoto,
      coverImage: selectedSellerListing.sellerPhoto,
      category: selectedSellerListing.productCategory,
      quantity: orderQuantity,
      unit: selectedSellerListing.unit || 'quintal',
      pricePerUnit: selectedSellerListing.pricePerUnit,
      listedPricePerUnit: selectedSellerListing.pricePerUnit,
      cropSubtotal: calculatedCropSubtotal,
      qualityGrade: selectedSellerListing.qualityGrade || 'Grade A',
      itemStatus: 'placed',
      sellerId: selectedSellerListing.sellerId || selectedSellerListing.userId,
      sellerName: selectedSellerListing.sellerName,
      sellerRole: selectedSellerListing.sellerRole || 'farmer',
      originHub: selectedSellerListing.originHub,
      originHubCode: selectedSellerListing.originHubCode,
    };

    // Post to backend API so database records order for real seller and origin hub
    setOrderError(null);
    let apiRes = null;
    try {
      apiRes = await apiClient.post('/api/orders', {
        items: [orderItem],
        cropListingId: selectedSellerListing.sellerListingId || selectedSellerListing._id,
        quantity: orderQuantity,
        unit: selectedSellerListing.unit || 'quintal',
        sellerId: selectedSellerListing.sellerId || selectedSellerListing.userId,
        sellerName: selectedSellerListing.sellerName,
        sellerRole: selectedSellerListing.sellerRole || 'farmer',
        originHub: selectedSellerListing.originHub,
        pricePerUnit: selectedSellerListing.pricePerUnit,
        deliveryAddress: { addressLine: resolvedAddress },
        paymentMethod: 'escrow',
      });
    } catch (apiErr) {
      console.warn('Backend order placement notice:', apiErr.message);
    }

    // 🛑 Check for Backend API Failure
    if (!apiRes || !apiRes.success || !apiRes.order) {
      setIsSubmittingOrder(false);
      const errorMsg = apiRes?.message || 'Order placement failed. Please check your delivery details and try again.';
      setOrderError(errorMsg);
      return; // STOP execution! Do not show success screen.
    }

    const backendOrder = apiRes.order;
    const finalOrderId = backendOrder.orderId || generatedOrderId;

    const newOrder = {
      orderId: finalOrderId,
      _id: backendOrder._id,
      createdAt: new Date().toISOString(),
      status: 'placed',
      orderStatus: 'placed',
      statusLabel: 'Order Placed (Pending Farmer Confirmation)',
      statusLabelHi: 'ऑर्डर दर्ज (किसान पुष्टि प्रतीक्षित)',
      seller: {
        name: selectedSellerListing.sellerName,
        role: selectedSellerListing.sellerRole,
        originHub: selectedSellerListing.originHub,
        originHubCode: selectedSellerListing.originHubCode,
        location: selectedSellerListing.location
      },
      buyer: {
        name: profileData?.profileData?.companyName || profileData?.profileData?.fullName || 'Registered Buyer',
        phone: profileData?.phone || '9876543210',
        deliveryAddress: resolvedAddress,
        notes: deliveryNotes
      },
      items: [orderItem],
      item: orderItem,
      costs: {
        cropSubtotal: calculatedCropSubtotal,
        hubHandlingFee: calculatedHubFee,
        logisticsFee: calculatedLogistics,
        tax: calculatedTax,
        totalAmount: calculatedTotal
      },
      trackingTimeline: [
        {
          step: 'placed',
          title: t.ordersPage?.timeline?.placed || 'Order Placed',
          desc: t.ordersPage?.timeline?.placedDesc || 'Order registered on KhetSetu network',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          completed: true,
          current: true
        },
        {
          step: 'seller_accepted',
          title: t.ordersPage?.timeline?.sellerAccepted || 'Farmer Confirmed',
          desc: t.ordersPage?.timeline?.sellerAcceptedDesc || 'Expected within 2 hrs',
          timestamp: 'Expected within 2 hrs',
          completed: false,
          current: false
        },
        {
          step: 'origin_hub_received',
          title: t.ordersPage?.timeline?.originHubReceived || 'Origin Hub Received',
          desc: t.ordersPage?.timeline?.originHubReceivedDesc || 'Scheduled today',
          timestamp: 'Scheduled today',
          completed: false,
          current: false
        },
        {
          step: 'quality_approved',
          title: t.ordersPage?.timeline?.qualityApproved || 'Quality Approved',
          desc: t.ordersPage?.timeline?.qualityApprovedDesc || 'Pending testing',
          timestamp: 'Pending testing',
          completed: false,
          current: false
        },
        {
          step: 'in_transit',
          title: t.ordersPage?.timeline?.inTransit || 'In Transit',
          desc: t.ordersPage?.timeline?.inTransitDesc || 'Pending dispatch',
          timestamp: 'Pending dispatch',
          completed: false,
          current: false
        },
        {
          step: 'delivered',
          title: t.ordersPage?.timeline?.delivered || 'Delivered',
          desc: t.ordersPage?.timeline?.deliveredDesc || 'Estimated 24-48 hrs',
          timestamp: 'Estimated 24-48 hrs',
          completed: false,
          current: false
        }
      ]
    };

    setTimeout(() => {
      try {
        const existingRaw = localStorage.getItem('khetsetu_dealer_orders');
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        localStorage.setItem('khetsetu_dealer_orders', JSON.stringify([newOrder, ...existing]));
      } catch (err) {
        console.warn('Orders storage error:', err);
      }

      setIsSubmittingOrder(false);
      setOrderSuccess(true);
      setLastPlacedOrder(newOrder);
    }, 500);
  };

  return (
    <div className="space-y-6 pb-12 font-sans text-slate-800">
      {/* ========================================================================= */}
      {/* SCENARIO A: SPECIFIC PRODUCT DRILL-DOWN (LISTING OF DIFFERENT SELLERS)    */}
      {/* ========================================================================= */}
      {selectedProduct ? (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Back Navigation Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-emerald-800 font-bold text-xs sm:text-sm shadow-2xs transition-all cursor-pointer group"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
              <span>{t.productsPage?.backToProducts || 'Back to All Products'}</span>
            </button>

            <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-900 text-xs font-bold">
              {selectedProduct.sellers.length} {t.productsPage?.sellersCount || 'Sellers Available'}
            </span>
          </div>

          {/* Product Header Banner */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-center sm:items-start gap-5">
            <img
              src={selectedProduct.coverImage}
              alt={selectedProduct.name}
              onError={(e) => {
                e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
              }}
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-slate-200 shrink-0 shadow-xs"
            />
            <div className="space-y-2 text-center sm:text-left flex-1 min-w-0">
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold border border-emerald-200/70">
                  {lang === 'hi' ? selectedProduct.categoryLabelHi : selectedProduct.categoryLabel}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                  {selectedProduct.sellers.length} {lang === 'hi' ? 'सत्यापित विक्रेता' : 'Verified Sellers'}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
                {lang === 'hi' ? selectedProduct.nameHi : selectedProduct.name}
              </h2>
              <div className="flex items-center justify-center sm:justify-start gap-4 text-xs text-slate-500 font-medium flex-wrap">
                <span className="flex items-center gap-1">
                  <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {lang === 'hi' ? 'कुल उपलब्ध:' : 'Total Mandi Stock:'}{' '}
                    <strong className="text-slate-800">
                      {selectedProduct.sellers.reduce((acc, s) => acc + s.availableQuantity, 0).toLocaleString()} {selectedProduct.sellers[0]?.unit === 'kg' ? 'kg' : 'Qtl'}
                    </strong>
                  </span>
                </span>
                {(() => {
                  const cheapestSeller = selectedProduct.sellers.reduce((lowest, current) => {
                    const currentPricePerKg = current.unit === 'kg' ? current.pricePerUnit : (current.pricePerUnit / 100);
                    const lowestPricePerKg = lowest.unit === 'kg' ? lowest.pricePerUnit : (lowest.pricePerUnit / 100);
                    return currentPricePerKg < lowestPricePerKg ? current : lowest;
                  }, selectedProduct.sellers[0]);

                  return (
                    <span className="flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        {lang === 'hi' ? 'न्यूनतम भाव:' : 'Best Mandi Price:'}{' '}
                        <strong className="text-emerald-700">
                          ₹{cheapestSeller.pricePerUnit.toLocaleString('en-IN')}/{cheapestSeller.unit === 'kg' ? 'kg' : 'Qtl'}
                        </strong>
                        {cheapestSeller.unit !== 'kg' && (
                          <span className="text-[11px] font-bold text-slate-500 ml-1">
                            (₹{(cheapestSeller.pricePerUnit / 100).toFixed(1)}/kg)
                          </span>
                        )}
                      </span>
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* GRID OF SELLERS' LISTING CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5">
            {selectedProduct.sellers.map((seller) => (
              <div
                key={seller.sellerListingId}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-400/80 shadow-2xs hover:shadow-sm transition-all duration-200 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* Seller Photo / Crop Batch */}
                  <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden shrink-0">
                    <img
                      src={seller.sellerPhoto}
                      alt={seller.sellerName}
                      onError={(e) => {
                        e.currentTarget.src = selectedProduct.coverImage;
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/95 backdrop-blur-md text-emerald-950 border border-white/60 shadow-2xs flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>{seller.sellerRole === 'fpo' ? 'Registered FPO' : 'Verified Farmer'}</span>
                      </span>
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/85 backdrop-blur-md text-white shadow-2xs">
                        {seller.availableQuantity} {seller.unit === 'kg' ? 'kg' : 'Qtl'} in Stock
                      </span>
                    </div>
                  </div>

                  {/* Card Content Body */}
                  <div className="p-4 space-y-3">
                    <div>
                      <h3 className="font-bold text-base text-slate-900 leading-snug truncate">
                        {seller.sellerName}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5 flex items-center gap-1 truncate">
                        <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{seller.variety}</span>
                      </p>
                    </div>

                    {/* Origin Hub, Location & Distance Badge */}
                    <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/70 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-slate-700 font-medium truncate">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <Warehouse className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate font-bold text-slate-800">{seller.originHub}</span>
                        </div>

                        {/* Dynamic Distance Badge */}
                        {(() => {
                          const idStr = String(seller.sellerListingId || '1');
                          const seedDist = (idStr.charCodeAt(0) * 13 + idStr.charCodeAt(idStr.length - 1) * 7) % 180 + 12;
                          const distKm = seller.calculatedDistanceKm || seller.distanceKm || seller.distance || seedDist;
                          return (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 flex items-center gap-1 border ${
                                distKm <= 50
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                  : distKm <= 200
                                  ? 'bg-blue-100 text-blue-900 border-blue-300'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                              }`}
                              title={lang === 'hi' ? `आपके स्थान से ${distKm} किमी दूर` : `${distKm} km from your destination hub`}
                            >
                              <Navigation className="w-2.5 h-2.5 shrink-0" />
                              <span>{distKm} km</span>
                            </span>
                          );
                        })()}
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-500 text-[11px] truncate">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{seller.location.district}, {seller.location.state}</span>
                      </div>
                    </div>

                    {/* Quality Grade & Minimum Order */}
                    <div className="flex items-center justify-between text-[11px] text-slate-600 font-medium pt-1">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 font-bold border border-emerald-200/60">
                        {seller.qualityGrade}
                      </span>
                      <span className="text-slate-500">
                        Min: <strong>{seller.minOrderQuantity} {seller.unit === 'kg' ? 'kg' : 'Qtl'}</strong>
                      </span>
                    </div>

                    {/* Additional Farmer Listing Metadata */}
                    <div className="grid grid-cols-2 gap-1.5 pt-2 text-[10px] text-slate-500 font-medium border-t border-slate-100">
                      <div>
                        <span>Packing: </span>
                        <strong className="text-slate-700">{seller.packingType || 'Gunny Bag'}</strong>
                      </div>
                      {seller.harvestDate && (
                        <div>
                          <span>Harvested: </span>
                          <strong className="text-slate-700">{seller.harvestDate}</strong>
                        </div>
                      )}
                      {seller.moisturePercentage != null && (
                        <div>
                          <span>Moisture: </span>
                          <strong className="text-slate-700">{seller.moisturePercentage}%</strong>
                        </div>
                      )}
                      {seller.certificateFileName && (
                        <div className="col-span-2 flex items-center gap-1 text-emerald-700 font-bold mt-0.5">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span className="truncate">Cert: {seller.certificateFileName}</span>
                        </div>
                      )}
                    </div>

                    {/* Price Block */}
                    <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
                      <div>
                        <div className="flex items-baseline gap-0.5 text-emerald-800">
                          <span className="text-base font-bold">₹</span>
                          <span className="text-2xl font-black">{seller.pricePerUnit.toLocaleString('en-IN')}</span>
                          <span className="text-xs font-bold text-slate-500">/{seller.unit === 'kg' ? 'kg' : 'Qtl'}</span>
                        </div>
                        {seller.unit !== 'kg' && (
                          <span className="text-[11px] text-slate-400 block font-medium">
                            (₹{(seller.pricePerUnit / 100).toFixed(1)}/kg)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddToCart(selectedProduct, seller)}
                    className="flex-1 py-2 px-3 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 font-bold text-xs transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{lang === 'hi' ? 'कार्ट में जोड़ें' : 'Add to Cart'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleBuyNow(selectedProduct, seller)}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'सीधा खरीदें' : 'Buy Now'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* SCENARIO B: MAIN PRODUCTS CATALOG (CLEAN COMMODITY CARDS)                 */
        /* ========================================================================= */
        <div className="space-y-5">
          {/* FILTER & SEARCH CONTROLS (CLEAN SEARCH BAR & MATCHING HEIGHT CATEGORY BOXES IN SAME LINE) */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'hi' ? 'उत्पाद खोजें (उदा. टमाटर, बासमती, गेहूं, प्याज)...' : 'Search products by name (e.g. Tomato, Basmati, Wheat, Onion)...'}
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
              {typeFilterOptions.map((opt) => {
                const isSelected = selectedType === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSelectedType(opt.id)}
                    className={`h-10 px-3.5 rounded-xl transition-all whitespace-nowrap cursor-pointer text-xs flex items-center justify-center ${
                      isSelected
                        ? 'bg-emerald-700 text-white shadow-xs font-bold'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SUBHEADER WITH ACTIVE FILTER INFO */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                {lang === 'hi' ? 'उपलब्ध कृषि उत्पाद' : 'Available Produce Catalog'}
              </h2>
              <span className="text-xs text-slate-500 font-medium">
                ({filteredCatalog.length} {filteredCatalog.length === 1 ? 'commodity' : 'commodities'})
              </span>
            </div>

            {(searchQuery || selectedType !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedType('all');
                }}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                {lang === 'hi' ? 'सभी फ़िल्टर साफ़ करें' : 'Reset filters'}
              </button>
            )}
          </div>

          {/* MAIN PRODUCT CARDS GRID */}
          {filteredCatalog.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center max-w-md mx-auto space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                <Store className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? 'कोई उत्पाद नहीं मिला' : 'No products found'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'hi' ? 'कृपया अपनी खोज या श्रेणी बदल कर देखें।' : 'Try changing your search term or select another category.'}
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedType('all');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'सभी फ़िल्टर रीसेट करें' : 'Reset All Filters'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {filteredCatalog.map((product) => {
                const cheapestSeller = product.sellers.reduce((lowest, current) => {
                  const currentPricePerKg = current.unit === 'kg' ? current.pricePerUnit : (current.pricePerUnit / 100);
                  const lowestPricePerKg = lowest.unit === 'kg' ? lowest.pricePerUnit : (lowest.pricePerUnit / 100);
                  return currentPricePerKg < lowestPricePerKg ? current : lowest;
                }, product.sellers[0]);

                const minPrice = cheapestSeller ? cheapestSeller.pricePerUnit : 0;
                const minUnit = cheapestSeller ? (cheapestSeller.unit === 'kg' ? 'kg' : 'Qtl') : 'Qtl';
                const totalStock = product.sellers.reduce((acc, s) => acc + s.availableQuantity, 0);
                const uniqueHubs = [...new Set(product.sellers.map((s) => s.originHub.split(' ')[0]))].slice(0, 2).join(', ');

                return (
                  <div
                    key={product.id}
                    onClick={() => setSelectedProduct(product)}
                    className="group bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-400/80 shadow-2xs hover:shadow-sm transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden"
                  >
                    <div>
                      {/* Product Photo */}
                      <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden shrink-0">
                        <img
                          src={product.coverImage}
                          alt={product.name}
                          onError={(e) => {
                            e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                          }}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute top-2.5 left-2.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/95 backdrop-blur-md text-emerald-950 border border-white/60 shadow-2xs">
                            {lang === 'hi' ? product.categoryLabelHi : product.categoryLabel}
                          </span>
                        </div>

                        <div className="absolute top-2.5 right-2.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/85 backdrop-blur-md text-white shadow-2xs flex items-center gap-1">
                            <Users className="w-3 h-3 text-emerald-400" />
                            <span>{product.sellers.length} {lang === 'hi' ? 'विक्रेता' : 'Sellers'}</span>
                          </span>
                        </div>
                      </div>

                      {/* Product Details Body */}
                      <div className="p-3.5 space-y-2.5">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug truncate">
                          {lang === 'hi' ? product.nameHi : product.name}
                        </h3>

                        {/* Mandi Volume & Origin Hubs */}
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium pt-1">
                          <span className="inline-flex items-center gap-1">
                            <Package className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{totalStock.toLocaleString()} {cheapestSeller?.unit === 'kg' ? 'kg' : 'Qtl'} available</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-400 truncate max-w-[120px]">
                            <Warehouse className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{uniqueHubs}</span>
                          </span>
                        </div>

                        {/* Starting Price */}
                        <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                              {lang === 'hi' ? 'न्यूनतम भाव' : 'Starting From'}
                            </span>
                            <div className="flex items-baseline gap-0.5 text-emerald-800">
                              <span className="text-base font-black">₹{minPrice.toLocaleString('en-IN')}</span>
                              <span className="text-[10px] font-bold text-slate-500">/{minUnit}</span>
                            </div>
                          </div>
                          {cheapestSeller?.unit !== 'kg' && minPrice > 0 && (
                            <span className="text-[10px] font-bold text-slate-400">
                              (₹{(minPrice / 100).toFixed(1)}/kg)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer CTA */}
                    <div className="px-3.5 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-800 group-hover:text-emerald-900">
                      <span>{lang === 'hi' ? `${product.sellers.length} विक्रेता देखें` : `Explore ${product.sellers.length} Sellers`}</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SPECIFIC SELLER BUY / PROCUREMENT ORDER MODAL                             */}
      {/* ========================================================================= */}
      {orderModalOpen && selectedSellerListing && (
        <div 
          onClick={() => setOrderModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 cursor-default"
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {orderSuccess ? (lang === 'hi' ? 'ऑर्डर सफलतापूर्वक दर्ज हुआ!' : 'Order Placed Successfully!') : (lang === 'hi' ? 'फसल खरीद अनुरोध' : 'Procurement Order Request')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === 'hi' ? selectedSellerListing.productNameHi : selectedSellerListing.productName} • {selectedSellerListing.variety}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setOrderModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            {orderSuccess ? (
              <div className="p-6 text-center space-y-4 animate-in fade-in duration-200">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xl font-black text-slate-900">
                    {lang === 'hi' ? 'ऑर्डर सफलतापूर्वक दर्ज हुआ!' : 'Order Placed Successfully!'}
                  </h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                    {lang === 'hi'
                      ? `आपका ऑर्डर ${selectedSellerListing.sellerName} को पुष्टि और हब प्रेषण के लिए भेज दिया गया है।`
                      : `Your procurement order has been sent to ${selectedSellerListing.sellerName} for confirmation and origin-hub dispatch.`}
                  </p>
                </div>

                {/* Order Summary Box */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left text-xs space-y-2 max-w-md mx-auto">
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.ordersPage?.card?.orderId || 'Order ID'}:</span>
                    <span className="font-mono font-bold text-slate-900">{lastPlacedOrder?.orderId}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.ordersPage?.card?.seller || 'Farmer / Owner'}:</span>
                    <span className="font-bold text-slate-900">{resolveSellerName(selectedSellerListing.sellerName, selectedSellerListing.productName)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.ordersPage?.card?.originHub || 'Assigned Origin Hub'}:</span>
                    <span className="font-extrabold text-purple-900">{resolveOriginHub(selectedSellerListing.originHub, selectedSellerListing.productName)}</span>
                  </div>
                  <div className="flex justify-between items-start text-slate-500 pt-1 border-t border-slate-200/60">
                    <span>{lang === 'hi' ? 'हब पता' : 'Assigned Hub Address'}:</span>
                    <span className="font-medium text-slate-700 text-right max-w-[210px] text-[11px]">{resolveHubAddress(selectedSellerListing.originHub, selectedSellerListing.productName, selectedSellerListing.assignedHub)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{lang === 'hi' ? 'मात्रा' : 'Quantity'}:</span>
                    <span className="font-bold text-slate-800">{orderQuantity} {selectedSellerListing.unit === 'kg' ? 'kg' : 'Quintals'}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.productsPage?.orderModal?.totalPayable || 'Total Payable'}:</span>
                    <span className="font-black text-emerald-800 text-sm">₹{calculatedTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 flex flex-col sm:flex-row gap-2 justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderModalOpen(false);
                      navigate('/dealer/orders');
                    }}
                    className="py-3 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{t.productsPage?.orderModal?.viewOrdersBtn || 'View Orders'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderModalOpen(false)}
                    className="py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    <span>{t.productsPage?.orderModal?.continueShopping || 'Continue Shopping'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 space-y-5">
                {/* Specific Seller Photo & Price Header */}
                <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200">
                  <img
                    src={selectedSellerListing.sellerPhoto}
                    alt={selectedSellerListing.sellerName}
                    onError={(e) => {
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                    }}
                    className="w-16 h-16 rounded-xl object-cover border border-emerald-300"
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <h4 className="font-extrabold text-slate-900 text-sm truncate">
                      {lang === 'hi' ? selectedSellerListing.productNameHi : selectedSellerListing.productName} ({selectedSellerListing.variety})
                    </h4>
                    <p className="text-xs text-slate-600 truncate">
                      Owner: <strong className="text-slate-900">{resolveSellerName(selectedSellerListing.sellerName, selectedSellerListing.productName)}</strong> • Hub: <strong className="text-purple-900">{resolveOriginHub(selectedSellerListing.originHub, selectedSellerListing.productName)}</strong>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate flex items-center gap-1 font-medium pt-0.5">
                      <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>{resolveHubAddress(selectedSellerListing.originHub, selectedSellerListing.productName, selectedSellerListing.assignedHub)}</span>
                    </p>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium flex-wrap pt-0.5">
                      <span className="px-1.5 py-0.5 bg-emerald-100/70 text-emerald-900 font-bold rounded">
                        Packing: {selectedSellerListing.packingType || 'Gunny Bag'}
                      </span>
                      {selectedSellerListing.harvestDate && (
                        <span>Harvest: <strong>{selectedSellerListing.harvestDate}</strong></span>
                      )}
                      {selectedSellerListing.moisturePercentage != null && (
                        <span>Moisture: <strong>{selectedSellerListing.moisturePercentage}%</strong></span>
                      )}
                      {selectedSellerListing.certificateFileName && (
                        <span className="text-emerald-700 font-bold flex items-center gap-0.5">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Cert Verified</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-emerald-800 pt-0.5">
                      ₹{selectedSellerListing.pricePerUnit.toLocaleString('en-IN')} / {selectedSellerListing.unit === 'kg' ? 'kg' : 'Quintal'}
                    </p>
                  </div>
                </div>

                {/* Quantity Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-extrabold text-slate-800">
                      {t.productsPage?.orderModal?.quantityLabel || `Procurement Quantity (${selectedSellerListing.unit === 'kg' ? 'kg' : 'Quintals'})`}
                    </label>
                    <span className="text-slate-500">
                      Min: <strong>{selectedSellerListing.minOrderQuantity} {selectedSellerListing.unit === 'kg' ? 'kg' : 'Qtl'}</strong> | Max: <strong>{selectedSellerListing.availableQuantity} {selectedSellerListing.unit === 'kg' ? 'kg' : 'Qtl'}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOrderQuantity((prev) => Math.max(selectedSellerListing.minOrderQuantity || 1, prev - 1))}
                      className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    <input
                      type="number"
                      min={selectedSellerListing.minOrderQuantity || 1}
                      max={selectedSellerListing.availableQuantity}
                      value={orderQuantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setOrderQuantity(Math.min(selectedSellerListing.availableQuantity, Math.max(selectedSellerListing.minOrderQuantity || 1, val)));
                      }}
                      className="flex-1 text-center py-2.5 px-4 rounded-xl border-2 border-emerald-600 bg-white font-black text-lg text-slate-900 outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => setOrderQuantity((prev) => Math.min(selectedSellerListing.availableQuantity, prev + 1))}
                      className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Delivery Address Selector */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="font-extrabold text-slate-800 text-xs">
                    {t.productsPage?.orderModal?.deliveryAddress || 'Delivery Destination Address'}
                  </label>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setDeliveryAddressType('profile')}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        deliveryAddressType === 'profile'
                          ? 'border-emerald-600 bg-emerald-50/70 font-bold text-emerald-950'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      <span>{t.productsPage?.orderModal?.useProfileAddress || 'Use Profile Address'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryAddressType('custom')}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        deliveryAddressType === 'custom'
                          ? 'border-emerald-600 bg-emerald-50/70 font-bold text-emerald-950'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      <span>{t.productsPage?.orderModal?.customAddress || 'Custom Address'}</span>
                    </button>
                  </div>

                  {deliveryAddressType === 'custom' && (
                    <textarea
                      rows={2}
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      placeholder={t.productsPage?.orderModal?.addressPlaceholder || 'Enter delivery address...'}
                      className="w-full p-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none"
                    />
                  )}
                </div>

                {/* Price Breakdown */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                  <p className="font-extrabold text-slate-900 mb-1">{t.productsPage?.orderModal?.priceBreakdown || 'Price Breakdown'}</p>
                  
                  <div className="flex justify-between text-slate-600">
                    <span>{t.productsPage?.orderModal?.cropSubtotal || 'Produce Subtotal'} ({orderQuantity} {selectedSellerListing.unit === 'kg' ? 'kg' : 'Qtl'} × ₹{selectedSellerListing.pricePerUnit}):</span>
                    <span className="font-semibold text-slate-800">₹{calculatedCropSubtotal.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="flex justify-between text-slate-600">
                    <span>{t.productsPage?.orderModal?.hubHandlingFee || 'Hub Inspection'} + Transport:</span>
                    <span className="font-semibold text-slate-800">₹{(calculatedHubFee + calculatedLogistics).toLocaleString('en-IN')}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-black text-slate-900">
                    <span>{t.productsPage?.orderModal?.totalPayable || 'Total Payable'}:</span>
                    <span className="text-emerald-800 text-base">₹{calculatedTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* API Order Error Notice */}
                {orderError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 space-y-2 animate-in fade-in duration-200">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <p className="text-xs font-bold leading-relaxed">{typeof orderError === 'string' ? orderError : (orderError.message || 'Order placement failed')}</p>
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleAddToCart(selectedProduct, selectedSellerListing);
                      setOrderModalOpen(false);
                    }}
                    className="w-full sm:w-1/2 py-3 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4 text-emerald-700" />
                    <span>{lang === 'hi' ? 'कार्ट में जोड़ें' : 'Add to Cart'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmittingOrder || orderQuantity < selectedSellerListing.minOrderQuantity}
                    onClick={handlePlaceOrder}
                    className="w-full sm:w-1/2 py-3 px-4 rounded-xl bg-[#2e7d32] hover:bg-[#256628] active:scale-98 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isSubmittingOrder ? (
                      <span>{t.productsPage.orderModal.processing}</span>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'सीधा ऑर्डर करें' : 'Buy / Order Now'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
