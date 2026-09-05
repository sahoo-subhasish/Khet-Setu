import React, { useState, useEffect, useMemo } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  Search,
  Store,
  Filter,
  ArrowLeft,
  ArrowUpDown,
  ShoppingBag,
  Sparkles,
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
  Truck,
  Users,
  Sprout
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { dealerTranslations } from '../../utils/dealerTranslations';

// ============================================================================
// COMPREHENSIVE PRODUCT CATALOG WITH MULTI-SELLER LISTINGS
// ============================================================================
const PRODUCT_CATALOG = [
  // 🍅 1. FRESH RED TOMATOES (5 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1561136594-7f68413baa99?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1518977822534-7049a61ee0c2?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1582284540020-8acbe03f4924?auto=format&fit=crop&w=800&q=80',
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

  // 🌾 2. BASMATI RICE (5 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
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

  // 🌾 3. SHARBATI WHEAT (5 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1535914254981-b5012eebbd15?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1627735483794-55444cf8d80c?auto=format&fit=crop&w=800&q=80',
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

  // 🧅 4. RED ONIONS (5 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1518977822534-7049a61ee0c2?auto=format&fit=crop&w=800&q=80',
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

  // 🥔 5. POTATOES (5 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1508313880080-c4bef0730395?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1592394533824-9440e5d68530?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80',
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

  // 🌽 6. SWEET CORN / MAIZE (4 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1627735483794-55444cf8d80c?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1535914254981-b5012eebbd15?auto=format&fit=crop&w=800&q=80',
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

  // 🌻 7. YELLOW MUSTARD (4 Distinct Sellers)
  {
    id: 'yellow-mustard',
    name: 'Yellow Mustard (Sarson)',
    nameHi: 'पीली सरसों',
    category: 'oilseeds',
    categoryLabel: 'Oilseeds',
    categoryLabelHi: 'तिलहन',
    coverImage: 'https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'mus-seller-1',
        sellerName: 'Baldev Singh Dhillon',
        sellerRole: 'farmer',
        sellerPhoto: 'https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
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

  // 🥣 8. TOOR DAL / PULSES (4 Distinct Sellers)
  {
    id: 'toor-dal',
    name: 'Yellow Toor Dal (Pigeon Pea)',
    nameHi: 'अरहर / तूर दाल',
    category: 'pulses',
    categoryLabel: 'Pulses & Legumes',
    categoryLabelHi: 'दालें',
    coverImage: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'toor-seller-1',
        sellerName: 'Gulbarga Red Gram Producers',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=800&q=80',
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

  // 🍊 9. NAGPUR ORANGE (4 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=800&q=80',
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

  // 🍎 10. KASHMIR APPLE (4 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1576179635662-9d1983e97e1e?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1567306226416-28f0efdc88ce?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1570913149827-d2ac84ab3f9a?auto=format&fit=crop&w=800&q=80',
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

  // 🌶️ 11. GUNTUR RED CHILLI (4 Distinct Sellers)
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
        sellerPhoto: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80',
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

  // 🌿 12. RAW COTTON (4 Distinct Sellers)
  {
    id: 'raw-cotton',
    name: 'Raw Cotton (Kapas)',
    nameHi: 'कपास (Raw Cotton)',
    category: 'cash_crops',
    categoryLabel: 'Cash Crops',
    categoryLabelHi: 'नकदी फसलें',
    coverImage: 'https://images.unsplash.com/photo-1594297120760-49658ca0bc49?auto=format&fit=crop&w=800&q=80',
    sellers: [
      {
        sellerListingId: 'cot-seller-1',
        sellerName: 'Saurashtra Cotton FPO',
        sellerRole: 'fpo',
        sellerPhoto: 'https://images.unsplash.com/photo-1594297120760-49658ca0bc49?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1594297120760-49658ca0bc49?auto=format&fit=crop&w=800&q=80',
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
        sellerPhoto: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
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

  // Catalog Filter & Search States
  const [catalog, setCatalog] = useState(PRODUCT_CATALOG);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');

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

  // Filter Type Options for Main Catalog
  const typeFilterOptions = [
    { id: 'all', label: lang === 'hi' ? 'सभी उत्पाद (All)' : 'All Products' },
    { id: 'grains', label: lang === 'hi' ? 'अनाज (Grains & Cereals)' : 'Grains & Cereals' },
    { id: 'veggies', label: lang === 'hi' ? 'सब्ज़ियाँ (Fresh Veggies)' : 'Fresh Veggies' },
    { id: 'pulses', label: lang === 'hi' ? 'दालें (Pulses & Legumes)' : 'Pulses & Legumes' },
    { id: 'fruits', label: lang === 'hi' ? 'फल (Fruits)' : 'Fresh Fruits' },
    { id: 'oilseeds', label: lang === 'hi' ? 'तिलहन (Oilseeds)' : 'Oilseeds' },
    { id: 'spices', label: lang === 'hi' ? 'मसाले (Spices)' : 'Spices' },
    { id: 'cash_crops', label: lang === 'hi' ? 'नकदी फसलें (Cash Crops)' : 'Cash Crops' },
  ];

  // Filtered Catalog
  const filteredCatalog = useMemo(() => {
    return catalog.filter((prod) => {
      if (selectedType !== 'all' && prod.category !== selectedType) {
        return false;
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
    setOrderQuantity(Math.max(seller.minOrderQuantity, 20));
    setOrderSuccess(false);
    setOrderModalOpen(true);
  };

  // Add Specific Seller Produce to Cart
  const handleAddToCart = (product, seller) => {
    if (context.addToCart) {
      context.addToCart({
        id: seller.sellerListingId,
        cropName: `${product.name} (${seller.variety})`,
        cropNameHi: `${product.nameHi} (${seller.variety})`,
        image: seller.sellerPhoto,
        category: product.category,
        pricePerUnit: seller.pricePerUnit,
        sellerName: seller.sellerName,
        sellerRole: seller.sellerRole,
        originHub: seller.originHub,
        originHubCode: seller.originHubCode,
        unit: seller.unit || 'quintal',
        quantity: Math.max(seller.minOrderQuantity, 20)
      }, Math.max(seller.minOrderQuantity, 20));
    }
  };

  // Live Cost Calculations
  const calculatedCropSubtotal = selectedSellerListing ? (orderQuantity * selectedSellerListing.pricePerUnit) : 0;
  const calculatedHubFee = selectedSellerListing ? (orderQuantity * 35) : 0;
  const calculatedLogistics = selectedSellerListing ? (orderQuantity * 95) : 0;
  const calculatedTax = Math.round(calculatedCropSubtotal * 0.025);
  const calculatedTotal = calculatedCropSubtotal + calculatedHubFee + calculatedLogistics + calculatedTax;

  // Submit Order Process for this specific seller
  const handlePlaceOrder = () => {
    if (!selectedSellerListing) return;
    setIsSubmittingOrder(true);

    const generatedOrderId = `ORD-KS-${Date.now().toString().slice(-6)}`;
    const registeredAddress = profileData?.profileData?.address;
    const resolvedAddress = deliveryAddressType === 'profile' && registeredAddress?.addressLine
      ? `${registeredAddress.addressLine}, ${registeredAddress.village || ''}, ${registeredAddress.district || ''}, ${registeredAddress.state || ''} - ${registeredAddress.pincode || ''}`
      : customAddress || 'Primary Mandi Warehouse Delivery Point';

    const newOrder = {
      orderId: generatedOrderId,
      createdAt: new Date().toISOString(),
      status: 'placed',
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
      item: {
        cropId: selectedSellerListing.sellerListingId,
        cropName: `${selectedSellerListing.productName} - ${selectedSellerListing.variety}`,
        cropNameHi: `${selectedSellerListing.productNameHi} - ${selectedSellerListing.variety}`,
        image: selectedSellerListing.sellerPhoto,
        category: selectedSellerListing.productCategory,
        quantity: orderQuantity,
        unit: selectedSellerListing.unit || 'quintal',
        pricePerUnit: selectedSellerListing.pricePerUnit,
        cropSubtotal: calculatedCropSubtotal,
        qualityGrade: selectedSellerListing.qualityGrade
      },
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
          title: t.ordersPage.timeline.placed,
          desc: t.ordersPage.timeline.placedDesc,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          completed: true,
          current: true
        },
        {
          step: 'seller_accepted',
          title: t.ordersPage.timeline.sellerAccepted,
          desc: t.ordersPage.timeline.sellerAcceptedDesc,
          timestamp: 'Expected within 2 hrs',
          completed: false,
          current: false
        },
        {
          step: 'origin_hub_received',
          title: t.ordersPage.timeline.originHubReceived,
          desc: t.ordersPage.timeline.originHubReceivedDesc,
          timestamp: 'Scheduled today',
          completed: false,
          current: false
        },
        {
          step: 'quality_approved',
          title: t.ordersPage.timeline.qualityApproved,
          desc: t.ordersPage.timeline.qualityApprovedDesc,
          timestamp: 'Pending testing',
          completed: false,
          current: false
        },
        {
          step: 'in_transit',
          title: t.ordersPage.timeline.inTransit,
          desc: t.ordersPage.timeline.inTransitDesc,
          timestamp: 'Pending dispatch',
          completed: false,
          current: false
        },
        {
          step: 'delivered',
          title: t.ordersPage.timeline.delivered,
          desc: t.ordersPage.timeline.deliveredDesc,
          timestamp: 'Estimated 24-48 hrs',
          completed: false,
          current: false
        }
      ]
    };

    // Save to localStorage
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
    <div className="space-y-6 pb-12">
      {/* ========================================================================= */}
      {/* SCENARIO A: SPECIFIC PRODUCT DRILL-DOWN (LISTING OF DIFFERENT SELLERS) */}
      {/* ========================================================================= */}
      {selectedProduct ? (
        <div className="space-y-6 animate-in fade-in slide-in-from-left-2 duration-200">
          {/* Back Navigation Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-emerald-800 font-bold text-xs sm:text-sm shadow-2xs transition-all cursor-pointer group"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
              <span>{t.productsPage.backToProducts || 'Back to All Products'}</span>
            </button>

            <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
              {selectedProduct.sellers.length} {t.productsPage.sellersCount || 'Sellers Available'}
            </span>
          </div>

          {/* Product Header Banner */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs flex flex-col sm:flex-row items-center gap-5">
            <img
              src={selectedProduct.coverImage}
              alt={selectedProduct.name}
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-slate-200 shrink-0 shadow-xs"
            />
            <div className="space-y-1.5 text-center sm:text-left flex-1 min-w-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wider border border-emerald-200/60">
                {lang === 'hi' ? selectedProduct.categoryLabelHi : selectedProduct.categoryLabel}
              </span>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                {lang === 'hi' ? selectedProduct.nameHi : selectedProduct.name}
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                {lang === 'hi' ? 'विभिन्न विक्रेताओं से उपलब्ध' : 'Available from multiple verified sellers'}
              </p>
            </div>
          </div>

          {/* GRID OF SELLERS' BOXES (ONLY PHOTO, PRODUCT NAME, SELLER NAME, AND PRICE) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {selectedProduct.sellers.map((seller) => (
              <div
                key={seller.sellerListingId}
                onClick={() => navigate('/dealer/product-detail', { state: { product: selectedProduct, seller } })}
                className="bg-white rounded-3xl border border-slate-200 hover:border-emerald-500 shadow-2xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between cursor-pointer group"
              >
                {/* Seller Uploaded Photo */}
                <div className="relative aspect-4/3 w-full bg-slate-100 overflow-hidden shrink-0">
                  <img
                    src={seller.sellerPhoto}
                    alt={seller.sellerName}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>

                {/* Card Content (Product Name, Seller Name, Price Only) */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    {/* Product Name */}
                    <h3 className="font-extrabold text-sm sm:text-base text-slate-900 leading-snug">
                      {lang === 'hi' ? selectedProduct.nameHi : selectedProduct.name}
                    </h3>

                    {/* Seller Name */}
                    <p className="text-xs font-semibold text-slate-600 truncate">
                      {seller.sellerName}
                    </p>
                  </div>

                  {/* Price */}
                  <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
                    <div>
                      <div className="flex items-baseline gap-0.5 text-emerald-900">
                        <span className="text-xs font-bold">₹</span>
                        <span className="text-xl font-black">{seller.pricePerUnit.toLocaleString('en-IN')}</span>
                        <span className="text-[11px] font-semibold text-slate-500">/Qtl</span>
                      </div>
                      <span className="text-[10px] text-slate-400 block font-medium">
                        (₹{(seller.pricePerUnit / 100).toFixed(1)}/kg)
                      </span>
                    </div>
                  </div>


                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* SCENARIO B: MAIN PRODUCTS CATALOG (CLEAN PHOTO + NAME CARDS) */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Header Area */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {t.productsPage.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                {lang === 'hi' ? 'फसल पर क्लिक करके सभी सत्यापित विक्रेताओं की तुलना करें' : 'Click on any crop to explore all verified sellers and origin hubs'}
              </p>
            </div>

            {/* Counter Badge */}
            <div className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-1.5">
              <Store className="w-4 h-4 text-emerald-600" />
              <span>{filteredCatalog.length} {lang === 'hi' ? 'उत्पाद श्रेणियां' : 'Produce Items'}</span>
            </div>
          </div>

          {/* SEARCH BAR & TYPE FILTER */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3.5">
            <div className="flex flex-col md:flex-row items-center gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={lang === 'hi' ? 'उत्पाद का नाम खोजें (उदा. टमाटर, बासमती, गेहूं, प्याज)...' : 'Search products by name (e.g. Tomato, Basmati, Wheat, Onion)...'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 text-xs sm:text-sm font-medium text-slate-800 transition-all outline-none"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Type Filter Dropdown */}
              <div className="relative shrink-0 w-full sm:w-auto">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1">
                  <Filter className="w-4 h-4 text-emerald-700 shrink-0" />
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    aria-label="Filter by Product Type"
                    className="w-full sm:w-auto py-1.5 pr-2 bg-transparent text-xs sm:text-sm font-bold text-slate-700 outline-none cursor-pointer"
                  >
                    {typeFilterOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Filter Type Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
              {typeFilterOptions.map((opt) => {
                const isSelected = selectedType === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSelectedType(opt.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* MAIN PRODUCT CARDS (PHOTO + NAME ONLY) */}
          {filteredCatalog.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-4">
                <Store className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {lang === 'hi' ? 'कोई उत्पाद नहीं मिला' : 'No products found'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'hi' ? 'कृपया अपनी खोज या फ़िल्टर बदल कर देखें।' : 'Try changing your search term or select another category.'}
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedType('all');
                }}
                className="mt-4 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'सभी फ़िल्टर रीसेट करें' : 'Reset All Filters'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
              {filteredCatalog.map((product) => (
                <div
                  key={product.id}
                  onClick={() => setSelectedProduct(product)}
                  className="group bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-500 shadow-2xs hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col overflow-hidden select-none"
                >
                  {/* Product Photo */}
                  <div className="relative aspect-square w-full bg-slate-100 overflow-hidden shrink-0">
                    <img
                      src={product.coverImage}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/80 backdrop-blur-xs text-white text-[9px] font-bold">
                      {product.sellers.length} {lang === 'hi' ? 'विक्रेता' : 'Sellers'}
                    </div>
                  </div>

                  {/* Product Name Only */}
                  <div className="p-3 text-center flex-1 flex flex-col justify-center bg-white">
                    <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-800 transition-colors leading-snug line-clamp-2">
                      {lang === 'hi' ? product.nameHi : product.name}
                    </h3>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SPECIFIC SELLER BUY / PROCUREMENT ORDER MODAL */}
      {/* ========================================================================= */}
      {orderModalOpen && selectedSellerListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200">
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
                    <span>{t.ordersPage.card.orderId}:</span>
                    <span className="font-mono font-bold text-slate-900">{lastPlacedOrder?.orderId}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.ordersPage.card.seller}:</span>
                    <span className="font-bold text-slate-800">{selectedSellerListing.sellerName}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.ordersPage.card.originHub}:</span>
                    <span className="font-semibold text-emerald-800">{selectedSellerListing.originHub}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{lang === 'hi' ? 'मात्रा' : 'Quantity'}:</span>
                    <span className="font-bold text-slate-800">{orderQuantity} Quintals</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>{t.productsPage.orderModal.totalPayable}:</span>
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
                    <span>{t.productsPage.orderModal.viewOrdersBtn}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderModalOpen(false)}
                    className="py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    <span>{t.productsPage.orderModal.continueShopping}</span>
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
                    className="w-16 h-16 rounded-xl object-cover border border-emerald-300"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="font-extrabold text-slate-900 text-sm truncate">
                      {lang === 'hi' ? selectedSellerListing.productNameHi : selectedSellerListing.productName} ({selectedSellerListing.variety})
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {selectedSellerListing.sellerName} • {selectedSellerListing.originHub}
                    </p>
                    <p className="text-xs font-bold text-emerald-800 mt-1">
                      ₹{selectedSellerListing.pricePerUnit.toLocaleString('en-IN')} / Quintal
                    </p>
                  </div>
                </div>

                {/* Quantity Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-extrabold text-slate-800">
                      {t.productsPage.orderModal.quantityLabel}
                    </label>
                    <span className="text-slate-500">
                      Min: <strong>{selectedSellerListing.minOrderQuantity} Qtl</strong> | Max: <strong>{selectedSellerListing.availableQuantity} Qtl</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOrderQuantity((prev) => Math.max(selectedSellerListing.minOrderQuantity, prev - 5))}
                      className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    <input
                      type="number"
                      min={selectedSellerListing.minOrderQuantity}
                      max={selectedSellerListing.availableQuantity}
                      value={orderQuantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setOrderQuantity(Math.min(selectedSellerListing.availableQuantity, Math.max(1, val)));
                      }}
                      className="flex-1 text-center py-2.5 px-4 rounded-xl border-2 border-emerald-600 bg-white font-black text-lg text-slate-900 outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => setOrderQuantity((prev) => Math.min(selectedSellerListing.availableQuantity, prev + 5))}
                      className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Delivery Address Selector */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="font-extrabold text-slate-800 text-xs">
                    {t.productsPage.orderModal.deliveryAddress}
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
                      <span>{t.productsPage.orderModal.useProfileAddress}</span>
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
                      <span>{t.productsPage.orderModal.customAddress}</span>
                    </button>
                  </div>

                  {deliveryAddressType === 'custom' && (
                    <textarea
                      rows={2}
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      placeholder={t.productsPage.orderModal.addressPlaceholder}
                      className="w-full p-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none"
                    />
                  )}
                </div>

                {/* Price Breakdown */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                  <p className="font-extrabold text-slate-900 mb-1">{t.productsPage.orderModal.priceBreakdown}</p>
                  
                  <div className="flex justify-between text-slate-600">
                    <span>{t.productsPage.orderModal.cropSubtotal} ({orderQuantity} Qtl × ₹{selectedSellerListing.pricePerUnit}):</span>
                    <span className="font-semibold text-slate-800">₹{calculatedCropSubtotal.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="flex justify-between text-slate-600">
                    <span>{t.productsPage.orderModal.hubHandlingFee} + Transport:</span>
                    <span className="font-semibold text-slate-800">₹{(calculatedHubFee + calculatedLogistics).toLocaleString('en-IN')}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-black text-slate-900">
                    <span>{t.productsPage.orderModal.totalPayable}:</span>
                    <span className="text-emerald-800 text-base">₹{calculatedTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (context.addToCart) {
                        context.addToCart({
                          id: selectedSellerListing.sellerListingId,
                          cropName: `${selectedSellerListing.productName} (${selectedSellerListing.variety})`,
                          cropNameHi: `${selectedSellerListing.productNameHi} (${selectedSellerListing.variety})`,
                          image: selectedSellerListing.sellerPhoto,
                          category: selectedSellerListing.productCategory,
                          pricePerUnit: selectedSellerListing.pricePerUnit,
                          sellerName: selectedSellerListing.sellerName,
                          sellerRole: selectedSellerListing.sellerRole,
                          originHub: selectedSellerListing.originHub,
                          originHubCode: selectedSellerListing.originHubCode,
                          unit: selectedSellerListing.unit || 'quintal',
                          quantity: orderQuantity
                        }, orderQuantity);
                      }
                      setOrderModalOpen(false);
                    }}
                    className="w-full sm:w-1/2 py-3 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 text-emerald-700" />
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
