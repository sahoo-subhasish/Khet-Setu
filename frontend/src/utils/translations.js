export const languages = [
  { id: 'hi', name: 'हिन्दी', label: 'Hindi', script: 'हि', flag: '🇮🇳' },
  { id: 'en', name: 'English', label: 'English', script: 'En', flag: '🇬🇧' },
  { id: 'pa', name: 'ਪੰਜਾਬੀ', label: 'Punjabi', script: 'ਪੰ', flag: '🇮🇳' },
  { id: 'bn', name: 'বাংলা', label: 'Bengali', script: 'বা', flag: '🇮🇳' },
  { id: 'mr', name: 'मराठी', label: 'Marathi', script: 'म', flag: '🇮🇳' },
  { id: 'gu', name: 'ગુજરાતી', label: 'Gujarati', script: 'ગુ', flag: '🇮🇳' },
  { id: 'te', name: 'తెలుగు', label: 'Telugu', script: 'తె', flag: '🇮🇳' },
  { id: 'ta', name: 'தமிழ்', label: 'Tamil', script: 'த', flag: '🇮🇳' },
  { id: 'or', name: 'ଓଡ଼ିଆ', label: 'Odia', script: 'ଓ', flag: '🇮🇳' },
  { id: 'kn', name: 'ಕನ್ನಡ', label: 'Kannada', script: 'ಕ', flag: '🇮🇳' },
];

export const translations = {
  hi: {
    brandName: 'KhetSetu',
    brandTagline: 'किसान से बाजार तक, एक मजबूत सेतु',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'किसान से बाजार तक, एक मजबूत सेतु',
        desc: 'खेती, खरीदी, बिक्री, परिवहन और भुगतान - सब कुछ एक ही प्लेटफॉर्म पर।',
        badge: 'एकीकृत कृषि मंच'
      },
      {
        title: 'उचित मूल्य व सीधी बिक्री',
        subtitle: 'मंडी के बिचौलियों से आजादी',
        desc: 'अपनी उपज सीधे सत्यापित खरीदारों, व्यापारियों और एग्री-बिजनेस को बेचें।',
        badge: 'पारदर्शी व्यापार'
      },
      {
        title: 'विश्वसनीय लॉजिस्टिक्स',
        subtitle: 'खेत से मंडी तक तेज परिवहन',
        desc: 'किफायती कृषि वाहन, वेयरहाउस स्टोरेज और रीयल-टाइम वाहन ट्रैकिंग।',
        badge: 'सटीक डिलीवरी'
      }
    ],
    features: {
      logistics: 'परिवहन',
      crops: 'उपज व फसलें',
      market: 'ई-मंडी',
      community: 'किसान समुदाय'
    },
    auth: {
      step1Title: 'मोबाइल नंबर दर्ज करें',
      step1Subtitle: 'खेत-सेतु पोर्टल में प्रवेश करने के लिए अपना 10 अंकों का मोबाइल नंबर डालें।',
      step2Title: 'OTP से सत्यापित करें',
      step2Subtitle: 'सुरक्षा के लिए आपके मोबाइल नंबर/ईमेल पर भेजा गया वन-टाइम पासवर्ड (OTP) दर्ज करें।',
      phoneLabel: 'मोबाइल नंबर',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP भेजा गया:',
      changePhone: 'बदलें',
      getOtpBtn: 'OTP प्राप्त करें',
      resendPrompt: 'OTP नहीं मिला?',
      resendAction: 'फिर से भेजें',
      resendIn: 'पुनः भेजें',
      submitBtn: 'सबमिट करें',
      cancelBtn: 'रद्द करें',
      helpPrompt: 'समस्या हो रही है?',
      helpAction: 'सहायता प्राप्त करें',
      demoOtpHint: 'डेमो परीक्षण के लिए OTP: 1234',
      errors: {
        invalidPhone: 'कृपया मान्य 10-अंकीय मोबाइल नंबर दर्ज करें',
        incompleteOtp: 'कृपया 4-अंकों का पूरा OTP दर्ज करें',
        incorrectOtp: 'अमान्य OTP! कृपया पुनः प्रयास करें'
      },
      toasts: {
        otpSent: 'OTP सफलतापूर्वक भेजा गया!',
        loginSuccess: 'सफलतापूर्वक सत्यापित! खेत-सेतु में आपका स्वागत है।',
        otpResent: 'नया OTP आपके मोबाइल पर भेज दिया गया है।'
      }
    },
    roleSelection: {
      congratsTitle: 'बधाई हो! आपका KhetSetu खाता बन गया है',
      subtitle: "आइए अपनी प्रोफाइल पूरी करने के लिए अपनी भूमिका (Role) चुनें।",
      question: 'KhetSetu पर आपकी मुख्य भूमिका क्या है?',
      roles: {
        farmer: {
          title: 'Farmer (किसान)',
          desc: 'फसल उत्पादन, सीधी बिक्री व कृषि सेवाएं',
          badge: 'उत्पादक'
        },
        fpo: {
          title: 'FPO (किसान उत्पादक संगठन)',
          desc: 'किसान समूह, सामूहिक व्यापार व इनपुट वितरण',
          badge: 'संगठन'
        },
        dealer: {
          title: 'Dealer (डीलर व व्यापारी)',
          desc: 'खाद-बीज, कृषि उपकरण या मंडी व्यापार',
          badge: 'व्यापार'
        },
        transporter: {
          title: 'Transporter (ट्रांसपोर्टर)',
          desc: 'कृषि वाहन, माल ढुलाई व लॉजिस्टिक्स सेवा',
          badge: 'लॉजिस्टिक्स'
        },
        hubManager: {
          title: 'Hub Manager (हब प्रबंधक)',
          desc: 'वेयरहाउस, कलेक्शन सेंटर व मंडी हब संचालन',
          badge: 'प्रबंधन'
        }
      },
      continueBtn: 'जारी रखें (Continue)',
      selectPrompt: 'कृपया आगे बढ़ने के लिए अपनी भूमिका चुनें'
    },
    helpModal: {
      title: 'किसान सहायता केंद्र (24x7)',
      subtitle: 'हम आपकी हर संभव सहायता के लिए सदैव तत्पर हैं',
      tollFreeTitle: 'टोल-फ्री किसान हेल्पलाइन',
      tollFreeNumber: '1800-180-1551 / 1800-KHET-SETU',
      whatsappTitle: 'व्हाट्सएप चैट सहायता',
      whatsappDesc: 'किसी भी सवाल के लिए त्वरित चैट करें',
      faq1Q: 'OTP प्राप्त नहीं हो रहा है?',
      faq1A: 'कृपया मोबाइल नेटवर्क जांचें या 30 सेकंड बाद "फिर से भेजें" पर क्लिक करें।',
      faq2Q: 'क्या पंजीकरण निःशुल्क है?',
      faq2A: 'हाँ, खेत-सेतु पर किसानों के लिए खाता बनाना पूरी तरह निःशुल्क है।',
      closeBtn: 'बंद करें'
    }
  },
  en: {
    brandName: 'KhetSetu',
    brandTagline: 'From Farmer to Market, a Strong Bridge',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'From Farmer to Market, a Strong Bridge',
        desc: 'Farming, procurement, selling, transport, and payments - all on a single unified platform.',
        badge: 'Unified Agri Platform'
      },
      {
        title: 'Fair Prices & Direct Selling',
        subtitle: 'Direct market access without middlemen',
        desc: 'Sell your harvested crops directly to verified buyers, mills, and traders at the best rates.',
        badge: 'Transparent Trading'
      },
      {
        title: 'Reliable Agri-Logistics',
        subtitle: 'Fast transport from farm to mandi',
        desc: 'Affordable transport booking, cold storage access, and real-time shipment tracking.',
        badge: 'Timely Delivery'
      }
    ],
    features: {
      logistics: 'Logistics',
      crops: 'Harvest & Crops',
      market: 'E-Mandi',
      community: 'Farmer Community'
    },
    auth: {
      step1Title: 'Enter Mobile Number',
      step1Subtitle: 'Enter your 10-digit mobile number to sign in or register on KhetSetu.',
      step2Title: 'Verify with OTP',
      step2Subtitle: 'Enter the one-time password (OTP) sent to your mobile number/email for security.',
      phoneLabel: 'Mobile Number',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP sent to:',
      changePhone: 'Edit',
      getOtpBtn: 'Get OTP',
      resendPrompt: "Didn't receive OTP?",
      resendAction: 'Resend',
      resendIn: 'Resend in',
      submitBtn: 'Submit',
      cancelBtn: 'Cancel',
      helpPrompt: 'Having trouble?',
      helpAction: 'Get Help',
      demoOtpHint: 'Demo OTP: 1234',
      errors: {
        invalidPhone: 'Please enter a valid 10-digit mobile number',
        incompleteOtp: 'Please enter the complete 4-digit OTP',
        incorrectOtp: 'Invalid OTP! Please try again'
      },
      toasts: {
        otpSent: 'OTP sent successfully to your number!',
        loginSuccess: 'Verification successful! Welcome to KhetSetu.',
        otpResent: 'A new OTP has been dispatched.'
      }
    },
    roleSelection: {
      congratsTitle: 'Congrats! Your KhetSetu account is created',
      subtitle: "Let's continue to set up your account by selecting your primary role.",
      question: 'Select your role on KhetSetu to proceed:',
      roles: {
        farmer: {
          title: 'Farmer',
          desc: 'Crop cultivation, direct selling & agri-services',
          badge: 'Producer'
        },
        fpo: {
          title: 'FPO',
          desc: 'Farmer Producer Company, collective trade & inputs',
          badge: 'Organization'
        },
        dealer: {
          title: 'Dealer',
          desc: 'Agri-inputs, seeds, equipment or crop merchant',
          badge: 'Trade'
        },
        transporter: {
          title: 'Transporter',
          desc: 'Agri vehicles, freight delivery & fleet services',
          badge: 'Logistics'
        },
        hubManager: {
          title: 'Hub Manager',
          desc: 'Warehouse, collection center & mandi hub operations',
          badge: 'Management'
        }
      },
      continueBtn: 'Continue',
      selectPrompt: 'Please select a role to continue'
    },
    helpModal: {
      title: 'Farmer Support Center (24x7)',
      subtitle: 'We are here to assist you at every step',
      tollFreeTitle: 'Toll-Free Kisan Helpline',
      tollFreeNumber: '1800-180-1551 / 1800-KHET-SETU',
      whatsappTitle: 'WhatsApp Support',
      whatsappDesc: 'Instant query resolution over WhatsApp',
      faq1Q: 'Not receiving OTP?',
      faq1A: 'Please verify network signal or click "Resend" after the 30-second countdown.',
      faq2Q: 'Is registration free?',
      faq2A: 'Yes, registering as a farmer on KhetSetu is 100% free with zero hidden fees.',
      closeBtn: 'Close'
    }
  },
  pa: {
    brandName: 'KhetSetu',
    brandTagline: 'ਕਿਸਾਨ ਤੋਂ ਮੰਡੀ ਤੱਕ, ਇੱਕ ਮਜ਼ਬੂਤ ਪੁਲ',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'ਕਿਸਾਨ ਤੋਂ ਮੰਡੀ ਤੱਕ, ਇੱਕ ਮਜ਼ਬੂਤ ਪੁਲ',
        desc: 'ਖੇਤੀ, ਖਰੀਦ, ਵਿਕਰੀ, ਆਵਾਜਾਈ ਅਤੇ ਭੁਗਤਾਨ - ਸਭ ਕੁਝ ਇੱਕੋ ਪਲੇਟਫਾਰਮ ਤੇ।',
        badge: 'ਏਕੀਕ੍ਰਿਤ ਖੇਤੀ ਮੰਚ'
      },
      {
        title: 'ਸਹੀ ਮੁੱਲ ਅਤੇ ਸਿੱਧੀ ਵਿਕਰੀ',
        subtitle: 'ਵਿਚੋਲਿਆਂ ਤੋਂ ਆਜ਼ਾਦੀ',
        desc: 'ਆਪਣੀ ਫਸਲ ਸਿੱਧੇ ਤਸਦੀਕਸ਼ੁਦਾ ਵਪਾਰੀਆਂ ਅਤੇ ਖਰੀਦਦਾਰਾਂ ਨੂੰ ਵਧੀਆ ਭਾਅ ਤੇ ਵੇਚੋ।',
        badge: 'ਪਾਰਦਰਸ਼ੀ ਵਪਾਰ'
      },
      {
        title: 'ਭਰੋਸੇਯੋਗ ਟਰਾਂਸਪੋਰਟ',
        subtitle: 'ਖੇਤ ਤੋਂ ਮੰਡੀ ਤੱਕ ਸੁਰੱਖਿਅਤ ਡਿਲੀਵਰੀ',
        desc: 'ਕਿਫਾਇਤੀ ਵਾਹਨ ਅਤੇ ਰੀਅਲ-ਟਾਈਮ ਟਰੈਕਿੰਗ ਨਾਲ ਆਸਾਨ ਆਵਾਜਾਈ।',
        badge: 'ਸਹੀ ਡਿਲੀਵਰੀ'
      }
    ],
    features: {
      logistics: 'ਟਰਾਂਸਪੋਰਟ',
      crops: 'ਫਸਲਾਂ',
      market: 'ਈ-ਮੰਡੀ',
      community: 'ਕਿਸਾਨ ਭਾਈਚਾਰਾ'
    },
    auth: {
      step1Title: 'ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ',
      step1Subtitle: 'ਖੇਤ-ਸੇਤੂ ਨਾਲ ਜੁੜਨ ਲਈ ਆਪਣਾ 10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ।',
      step2Title: 'OTP ਨਾਲ ਤਸਦੀਕ ਕਰੋ',
      step2Subtitle: 'ਸੁਰੱਖਿਆ ਲਈ ਤੁਹਾਡੇ ਮੋਬਾਈਲ ਨੰਬਰ/ਈਮੇਲ ਤੇ ਭੇਜਿਆ ਗਿਆ ਵਨ-ਟਾਈਮ ਪਾਸਵਰਡ (OTP) ਦਰਜ ਕਰੋ।',
      phoneLabel: 'ਮੋਬਾਈਲ ਨੰਬਰ',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP ਭੇਜਿਆ ਗਿਆ:',
      changePhone: 'ਬਦਲੋ',
      getOtpBtn: 'OTP ਪ੍ਰਾਪਤ ਕਰੋ',
      resendPrompt: 'OTP ਨਹੀਂ ਮਿਲਿਆ?',
      resendAction: 'ਦੁਬਾਰਾ ਭੇਜੋ',
      resendIn: 'ਦੁਬਾਰਾ ਭੇਜੋ',
      submitBtn: 'ਸਬਮਿਟ ਕਰੋ',
      cancelBtn: 'ਰੱਦ ਕਰੋ',
      helpPrompt: 'ਕੋਈ ਸਮੱਸਿਆ ਹੈ?',
      helpAction: 'ਮਦਦ ਪ੍ਰਾਪਤ ਕਰੋ',
      demoOtpHint: 'ਡੈਮੋ OTP: 1234',
      errors: {
        invalidPhone: 'ਕਿਰਪਾ ਕਰਕੇ 10-ਅੰਕੀ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ',
        incompleteOtp: 'ਕਿਰਪਾ ਕਰਕੇ ਪੂਰਾ 4-ਅੰਕੀ OTP ਦਰਜ ਕਰੋ',
        incorrectOtp: 'ਗਲਤ OTP! ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ'
      },
      toasts: {
        otpSent: 'OTP ਸਫਲਤਾਪੂਰਵਕ ਭੇਜਿਆ ਗਿਆ!',
        loginSuccess: 'ਸਫਲਤਾਪੂਰਵਕ ਲੌਗਇਨ ਹੋਇਆ!',
        otpResent: 'ਨਵਾਂ OTP ਭੇਜ ਦਿੱਤਾ ਗਿਆ ਹੈ।'
      }
    },
    roleSelection: {
      congratsTitle: 'ਵਧਾਈਆਂ! ਤੁਹਾਡਾ KhetSetu ਖਾਤਾ ਬਣ ਗਿਆ ਹੈ',
      subtitle: 'ਆਪਣੀ ਪ੍ਰੋਫਾਈਲ ਪੂਰੀ ਕਰਨ ਲਈ ਆਪਣੀ ਭੂਮਿਕਾ ਚੁਣੋ।',
      question: 'KhetSetu ਤੇ ਤੁਹਾਡੀ ਮੁੱਖ ਭੂਮਿਕਾ ਕੀ ਹੈ?',
      roles: {
        farmer: { title: 'Farmer (ਕਿਸਾਨ)', desc: 'ਫਸਲ ਉਤਪਾਦਨ ਅਤੇ ਸਿੱਧੀ ਵਿਕਰੀ', badge: 'ਉਤਪਾਦਕ' },
        fpo: { title: 'FPO (ਕਿਸਾਨ ਸੰਗਠਨ)', desc: 'ਸਮੂਹਿਕ ਵਪਾਰ ਅਤੇ ਸਪਲਾਈ', badge: 'ਸੰਗਠਨ' },
        dealer: { title: 'Dealer (ਡੀਲਰ / ਵਪਾਰੀ)', desc: 'ਖਾਦ, ਬੀਜ ਅਤੇ ਮੰਡੀ ਵਪਾਰ', badge: 'ਵਪਾਰ' },
        transporter: { title: 'Transporter (ਟਰਾਂਸਪੋਰਟਰ)', desc: 'ਖੇਤੀ ਵਾਹਨ ਅਤੇ ਮਾਲ ਢੋਆ-ਢੁਆਈ', badge: 'ਟਰਾਂਸਪੋਰਟ' },
        hubManager: { title: 'Hub Manager (ਹੱਬ ਪ੍ਰਬੰਧਕ)', desc: 'ਵੇਅਰਹਾਊਸ ਅਤੇ ਹੱਬ ਸੰਚਾਲਨ', badge: 'ਪ੍ਰਬੰਧਨ' }
      },
      continueBtn: 'ਜਾਰੀ ਰੱਖੋ (Continue)',
      selectPrompt: 'ਕਿਰਪਾ ਕਰਕੇ ਜਾਰੀ ਰੱਖਣ ਲਈ ਆਪਣੀ ਭੂਮਿਕਾ ਚੁਣੋ'
    },
    helpModal: {
      title: 'ਕਿਸਾਨ ਸਹਾਇਤਾ ਕੇਂਦਰ',
      subtitle: 'ਅਸੀਂ ਤੁਹਾਡੀ ਸਹਾਇਤਾ ਲਈ ਹਮੇਸ਼ਾ ਹਾਜ਼ਰ ਹਾਂ',
      tollFreeTitle: 'ਟੋਲ-ਫ੍ਰੀ ਕਿਸਾਨ ਹੈਲਪਲਾਈਨ',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'ਵਟਸਐਪ ਸਹਾਇਤਾ',
      whatsappDesc: 'ਤੁਰੰਤ ਗੱਲਬਾਤ ਲਈ ਸੰਪਰਕ ਕਰੋ',
      faq1Q: 'OTP ਨਹੀਂ ਆ ਰਿਹਾ?',
      faq1A: 'ਕਿਰਪਾ ਕਰਕੇ ਨੈੱਟਵਰਕ ਚੈੱਕ ਕਰੋ ਜਾਂ 30 ਸਕਿੰਟਾਂ ਬਾਅਦ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
      faq2Q: 'ਕੀ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਮੁਫ਼ਤ ਹੈ?',
      faq2A: 'ਹਾਂ, ਕਿਸਾਨਾਂ ਲਈ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਬਿਲਕੁਲ ਮੁਫ਼ਤ ਹੈ।',
      closeBtn: 'ਬੰਦ ਕਰੋ'
    }
  },
  bn: {
    brandName: 'KhetSetu',
    brandTagline: 'কৃষক থেকে বাজার, একটি শক্তিশালী সেতু',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'কৃষক থেকে বাজার, একটি শক্তিশালী সেতু',
        desc: 'চাষাবাদ, ক্রয়, বিক্রয়, পরিবহন এবং পেমেন্ট - সবই এক প্ল্যাটফর্মে।',
        badge: 'সমন্বিত কৃষি প্ল্যাটফর্ম'
      },
      {
        title: 'ন্যায্য মূল্য ও সরাসরি বিক্রয়',
        subtitle: 'দালালদের থেকে মুক্তি',
        desc: 'আপনার ফসল সরাসরি যাচাইকৃত ক্রেতা ও ব্যবসায়ীদের কাছে সেরা দামে বিক্রি করুন।',
        badge: 'স্বচ্ছ বাণিজ্য'
      },
      {
        title: 'নির্ভরযোগ্য পরিবহন ব্যবস্থা',
        subtitle: 'ক্ষেত থেকে বাজারে দ্রুত ডেলিভারি',
        desc: 'সাশ্রয়ী কৃষি যানবাহন ও রিয়েল-টাইম ট্র্যাকিং সুবিধা।',
        badge: 'নিরাপদ পরিবহন'
      }
    ],
    features: {
      logistics: 'পরিবহন',
      crops: 'ফসল ও শস্য',
      market: 'ই-মান্ডি',
      community: 'কৃষক সম্প্রদায়'
    },
    auth: {
      step1Title: 'মোবাইল নম্বর লিখুন',
      step1Subtitle: 'ক্ষেত-সেতুতে লগইন করতে আপনার ১০ সংখ্যার মোবাইল নম্বর দিন।',
      step2Title: 'OTP দিয়ে যাচাই করুন',
      step2Subtitle: 'নিরাপত্তার জন্য আপনার মোবাইল নম্বর/ইমেলে পাঠানো ওয়ান-টাইম পাসওয়ার্ড (OTP) লিখুন।',
      phoneLabel: 'মোবাইল নম্বর',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP পাঠানো হয়েছে:',
      changePhone: 'পরিবর্তন',
      getOtpBtn: 'OTP পান',
      resendPrompt: 'OTP পাননি?',
      resendAction: 'আবার পাঠান',
      resendIn: 'পুনরায় পাঠান',
      submitBtn: 'জমা দিন',
      cancelBtn: 'বাতিল করুন',
      helpPrompt: 'সমস্যা হচ্ছে?',
      helpAction: 'সহায়তা পান',
      demoOtpHint: 'ডেমো OTP: 1234',
      errors: {
        invalidPhone: 'অনুগ্রহ করে সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন',
        incompleteOtp: 'অনুগ্রহ করে ৪ সংখ্যার OTP পূরণ করুন',
        incorrectOtp: 'ভুল OTP! আবার চেষ্টা করুন'
      },
      toasts: {
        otpSent: 'OTP সফলভাবে পাঠানো হয়েছে!',
        loginSuccess: 'সফলভাবে যাচাই করা হয়েছে!',
        otpResent: 'নতুন OTP পাঠানো হয়েছে।'
      }
    },
    roleSelection: {
      congratsTitle: 'অভিনন্দন! আপনার KhetSetu অ্যাকাউন্ট তৈরি হয়েছে',
      subtitle: 'আপনার অ্যাকাউন্ট সম্পূর্ণ করতে আপনার ভূমিকা নির্বাচন করুন।',
      question: 'KhetSetu প্ল্যাটফর্মে আপনার ভূমিকা কী?',
      roles: {
        farmer: { title: 'Farmer (কৃষক)', desc: 'ফসল উৎপাদন ও সরাসরি বিক্রি', badge: 'উৎপাদক' },
        fpo: { title: 'FPO (কৃষক সংস্থা)', desc: 'দলীয় বাণিজ্য ও সরবরাহ', badge: 'সংস্থা' },
        dealer: { title: 'Dealer (ডিলার / ব্যবসায়ী)', desc: 'বীজ, সার ও কৃষি সরঞ্জাম বাণিজ্য', badge: 'ব্যবসা' },
        transporter: { title: 'Transporter (পরিবহনকারী)', desc: 'কৃষি যানবাহন ও পণ্য পরিবহন', badge: 'পরিবহন' },
        hubManager: { title: 'Hub Manager (হাব ম্যানেজার)', desc: 'গুদাম ও হাব পরিচালনা', badge: 'ব্যবস্থাপনা' }
      },
      continueBtn: 'চালিয়ে যান (Continue)',
      selectPrompt: 'অনুগ্রহ করে এগিয়ে যেতে আপনার ভূমিকা নির্বাচন করুন'
    },
    helpModal: {
      title: 'কৃষক সহায়তা কেন্দ্র',
      subtitle: 'আমরা সর্বদা আপনার সহায়তায় নিয়োজিত',
      tollFreeTitle: 'টোল-ফ্রি কৃষক হেল্পলাইন',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'হোয়াটসঅ্যাপ সাপোর্ট',
      whatsappDesc: 'সহজ সমাধানের জন্য মেসেজ করুন',
      faq1Q: 'OTP আসছে না?',
      faq1A: 'নেটওয়ার্ক চেক করুন অথবা ৩০ সেকেন্ড পর আবার চেষ্টা করুন।',
      faq2Q: 'নিবন্ধন কি বিনামূল্যে?',
      faq2A: 'হ্যাঁ, কৃষকদের জন্য নিবন্ধন সম্পূর্ণ বিনামূল্যে।',
      closeBtn: 'বন্ধ করুন'
    }
  },
  mr: {
    brandName: 'KhetSetu',
    brandTagline: 'शेतकऱ्यांपासून बाजारापर्यंत, एक भक्कम सेतू',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'शेतकऱ्यांपासून बाजारापर्यंत, एक भक्कम सेतू',
        desc: 'शेती, खरेदी, विक्री, वाहतूक आणि पेमेंट - सर्वकाही एकाच व्यासपीठावर.',
        badge: 'एकात्मिक कृषी मंच'
      },
      {
        title: 'वाजवी दर आणि थेट विक्री',
        subtitle: 'मध्यस्थांशिवाय थेट बाजारपेठ',
        desc: 'आपले धान्य आणि पिके थेट प्रमाणित खरेदीदारांना सर्वोत्तम भावात विका.',
        badge: 'पारदर्शक व्यवहार'
      },
      {
        title: 'विश्वासार्ह कृषी वाहतूक',
        subtitle: 'शेतातून थेट बाजारात सुरक्षित वितरण',
        desc: 'परवडणारी वाहने आणि रिअल-टाइम ट्रॅकिंग सुविधा.',
        badge: 'जलद सेवा'
      }
    ],
    features: {
      logistics: 'वाहतूक',
      crops: 'पिके व धान्य',
      market: 'ई-मंडी',
      community: 'शेतकरी वर्ग'
    },
    auth: {
      step1Title: 'मोबाईल नंबर प्रविष्ट करा',
      step1Subtitle: 'खेत-सेतूशी जोडले जाण्यासाठी आपला १० अंकी मोबाईल नंबर टाका.',
      step2Title: 'OTP द्वारे सत्यापित करा',
      step2Subtitle: 'सुरक्षेसाठी आपल्या मोबाईल नंबर/ईमेलवर पाठवलेला वन-टाईम पासवर्ड (OTP) प्रविष्ट करा.',
      phoneLabel: 'मोबाईल नंबर',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP पाठवला गेला:',
      changePhone: 'बदला',
      getOtpBtn: 'OTP मिळवा',
      resendPrompt: 'OTP मिळाला नाही?',
      resendAction: 'पुन्हा पाठवा',
      resendIn: 'पुन्हा पाठवा',
      submitBtn: 'सबमिट करा',
      cancelBtn: 'रद्द करा',
      helpPrompt: 'अडचण येत आहे?',
      helpAction: 'मदत मिळवा',
      demoOtpHint: 'डेमो OTP: 1234',
      errors: {
        invalidPhone: 'कृपया वैध १०-अंकी मोबाईल नंबर प्रविष्ट करा',
        incompleteOtp: 'कृपया पूर्ण ४-अंकी OTP प्रविष्ट करा',
        incorrectOtp: 'अवैध OTP! कृपया पुन्हा प्रयत्न करा'
      },
      toasts: {
        otpSent: 'OTP यशस्वीरीत्या पाठवला गेला!',
        loginSuccess: 'सत्यापन यशस्वी! खेत-सेतूमध्ये आपले स्वागत आहे.',
        otpResent: 'नवीन OTP पाठवण्यात आला आहे.'
      }
    },
    roleSelection: {
      congratsTitle: 'अभिनंदन! आपले KhetSetu खाते तयार झाले आहे',
      subtitle: 'आपली प्रोफाइल पूर्ण करण्यासाठी आपली भूमिका (Role) निवडा.',
      question: 'KhetSetu वर आपली मुख्य भूमिका कोणती आहे?',
      roles: {
        farmer: { title: 'Farmer (शेतकरी)', desc: 'पीक उत्पादन व थेट विक्री', badge: 'उत्पादक' },
        fpo: { title: 'FPO (शेतकरी उत्पादक कंपनी)', desc: 'सामूहिक व्यापार व इनपुट पुरवठा', badge: 'संस्था' },
        dealer: { title: 'Dealer (डीलर व व्यापारी)', desc: 'बियाणे, खते व कृषी साहित्य व्यापार', badge: 'व्यापार' },
        transporter: { title: 'Transporter (वाहतूकदार)', desc: 'कृषी वाहने व मालवाहतूक सेवा', badge: 'वाहतूक' },
        hubManager: { title: 'Hub Manager (हब व्यवस्थापक)', desc: 'वेअरहाऊस व संकलन केंद्र संचालन', badge: 'व्यवस्थापन' }
      },
      continueBtn: 'पुढे जा (Continue)',
      selectPrompt: 'कृपया पुढे जाण्यासाठी आपली भूमिका निवडा'
    },
    helpModal: {
      title: 'शेतकरी सहाय्यता केंद्र',
      subtitle: 'आम्ही आपल्या मदतीसाठी सदैव तत्पर आहोत',
      tollFreeTitle: 'टोल-फ्री शेतकरी हेल्पलाइन',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'व्हॉट्सॲप सपोर्ट',
      whatsappDesc: 'त्वरित उत्तरासाठी संपर्क करा',
      faq1Q: 'OTP येत नाहीये?',
      faq1A: 'कृपया नेटवर्क तपासा किंवा ३० सेकंदांनंतर पुन्हा प्रयत्न करा.',
      faq2Q: 'नोंदणी विनामूल्य आहे का?',
      faq2A: 'होय, शेतकऱ्यांसाठी नोंदणी पूर्णपणे मोफत आहे.',
      closeBtn: 'बंद करा'
    }
  },
  gu: {
    brandName: 'KhetSetu',
    brandTagline: 'ખેડૂતથી બજાર સુધી, એક મજબૂત સેતુ',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'ખેડૂતથી બજાર સુધી, એક મજબૂત સેતુ',
        desc: 'ખેતી, ખરીદી, વેચાણ, પરિવહન અને ચુકવણી - બધું એક જ પ્લેટફોર્મ પર.',
        badge: 'એકીકૃત કૃષિ મંચ'
      },
      {
        title: 'વાજબી ભાવ અને સીધું વેચાણ',
        subtitle: 'વચેટીયાઓથી મુક્તિ',
        desc: 'તમારો પાક સીધો ચકાસાયેલ ખરીદદારો અને વેપારીઓને શ્રેષ્ઠ ભાવે વેચો.',
        badge: 'પારદર્શક વેપાર'
      },
      {
        title: 'વિશ્વસનીય પરિવહન',
        subtitle: 'ખેતરેથી મંડી સુધી સલામત ડિલિવરી',
        desc: 'પરવડે તેવા કૃષિ વાહનો અને રિયલ-ટાઇમ ટ્રેકિંગ.',
        badge: 'ઝડપી સેવા'
      }
    ],
    features: {
      logistics: 'પરિવહન',
      crops: 'પાક અને ઉપજ',
      market: 'ઇ-મંડી',
      community: 'ખેડૂત સમુદાય'
    },
    auth: {
      step1Title: 'મોબાઇલ નંબર દાખલ કરો',
      step1Subtitle: 'ખેત-સેતુમાં જોડાવા માટે તમારો ૧૦ અંકનો મોબાઇલ નંબર દાખલ કરો.',
      step2Title: 'OTP વડે ચકાસો',
      step2Subtitle: 'સુરક્ષા માટે તમારા મોબાઇલ નંબર/ઇમેઇલ પર મોકલેલ વન-ટાઇમ પાસવર્ડ (OTP) દાખલ કરો.',
      phoneLabel: 'મોબાઇલ નંબર',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP મોકલ્યો:',
      changePhone: 'બદલો',
      getOtpBtn: 'OTP મેળવો',
      resendPrompt: 'OTP નથી મળ્યો?',
      resendAction: 'ફરીથી મોકલો',
      resendIn: 'ફરીથી મોકલો',
      submitBtn: 'સબમિટ કરો',
      cancelBtn: 'રદ કરો',
      helpPrompt: 'સમસ્યા આવી રહી છે?',
      helpAction: 'સહાય મેળવો',
      demoOtpHint: 'ડેમો OTP: 1234',
      errors: {
        invalidPhone: 'કૃપા કરીને માન્ય ૧૦-અંકનો મોબાઇલ નંબર દાખલ કરો',
        incompleteOtp: 'કૃપા કરીને પૂર્ણ ૪-અંકનો OTP દાખલ કરો',
        incorrectOtp: 'અમાન્ય OTP! ફરી પ્રયાસ કરો'
      },
      toasts: {
        otpSent: 'OTP સફળતાપૂર્વક મોકલવામાં આવ્યો છે!',
        loginSuccess: 'સફળતાપૂર્વક લોગિન થયું!',
        otpResent: 'નવો OTP મોકલવામાં આવ્યો છે.'
      }
    },
    roleSelection: {
      congratsTitle: 'અભિનંદન! તમારું KhetSetu ખાતું બની ગયું છે',
      subtitle: 'તમારી પ્રોફાઇલ પૂર્ણ કરવા માટે તમારી ભૂમિકા પસંદ કરો.',
      question: 'KhetSetu પર તમારી મુખ્ય ભૂમિકા કઈ છે?',
      roles: {
        farmer: { title: 'Farmer (ખેડૂત)', desc: 'પાક ઉત્પાદન અને સીધું વેચાણ', badge: 'ઉત્પાદક' },
        fpo: { title: 'FPO (ખેડૂત સંસ્થા)', desc: 'જૂથ વેપાર અને ઇનપુટ્સ', badge: 'સંસ્થા' },
        dealer: { title: 'Dealer (ડીલર / વેપારી)', desc: 'બિયારણ, ખાતર અને કૃષિ સાધનો', badge: 'વેપાર' },
        transporter: { title: 'Transporter (ટ્રાન્સપોર્ટર)', desc: 'કૃષિ વાહનો અને પરિવહન સેવા', badge: 'પરિવહન' },
        hubManager: { title: 'Hub Manager (હબ મેનેજર)', desc: 'ગોડાઉન અને હબ સંચાલન', badge: 'સંચાલન' }
      },
      continueBtn: 'આગળ વધો (Continue)',
      selectPrompt: 'આગળ વધવા માટે કૃપા કરીને તમારી ભૂમિકા પસંદ કરો'
    },
    helpModal: {
      title: 'ખેડૂત સહાય કેન્દ્ર',
      subtitle: 'અમે તમારી સહાય માટે હંમેશા તૈયાર છીએ',
      tollFreeTitle: 'ટોલ-ફ્રી કિસાન હેલ્પલાઇન',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'વોટ્સએપ સપોર્ટ',
      whatsappDesc: 'ઝડપી સહાય માટે મેસેજ કરો',
      faq1Q: 'OTP નથી આવી રહ્યો?',
      faq1A: 'કૃપા કરીને નેટવર્ક તપાસો અથવા ૩૦ સેકન્ડ પછી ફરી પ્રયાસ કરો.',
      faq2Q: 'શું નોંધણી મફત છે?',
      faq2A: 'હા, ખેડૂતો માટે નોંધણી તદ્દન મફત છે.',
      closeBtn: 'બંધ કરો'
    }
  },
  te: {
    brandName: 'KhetSetu',
    brandTagline: 'రైతు నుండి మార్కెట్ వరకు, ఒక బలమైన వారధి',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'రైతు నుండి మార్కెట్ వరకు, ఒక బలమైన వారధి',
        desc: 'వ్యవసాయం, కొనుగోలు, అమ్మకం, రవాణా మరియు చెల్లింపులు - అన్నీ ఒకే వేదికపై.',
        badge: 'సమన్వయ వ్యవసాయ వేదిక'
      },
      {
        title: 'సరసమైన ధరలు & ప్రత్యక్ష విక్రయాలు',
        subtitle: 'మధ్యవర్తులు లేని మార్కెట్',
        desc: 'మీ పంటను నేరుగా ధృవీకరించబడిన వ్యాపారులకు ఉత్తమ ధరలకు విక్రయించండి.',
        badge: 'పారదర్శక వ్యాపారం'
      },
      {
        title: 'నమ్మకమైన రవాణా సేవలు',
        subtitle: 'పొలం నుండి మార్కెట్ వరకు సురక్షిత చేరవేత',
        desc: 'సరసమైన వాహనాలు మరియు రియల్-టైమ్ ట్రాకింగ్ సదుపాయం.',
        badge: 'త్వరిత డెలివరీ'
      }
    ],
    features: {
      logistics: 'రవాణా',
      crops: 'పంటలు',
      market: 'ఈ-మండి',
      community: 'రైతు సమాజం'
    },
    auth: {
      step1Title: 'మొబైల్ నంబర్ నమోదు చేయండి',
      step1Subtitle: 'ఖేత్-సేతులోకి ప్రవేశించడానికి మీ 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.',
      step2Title: 'OTP తో ధృవీకరించండి',
      step2Subtitle: 'భద్రత కోసం మీ మొబైల్ నంబర్/ఈమెయిల్‌కు పంపిన వన్-టైమ్ పాస్‌వర్డ్ (OTP)ని నమోదు చేయండి.',
      phoneLabel: 'మొబైల్ నంబర్',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP పంపబడింది:',
      changePhone: 'మార్చండి',
      getOtpBtn: 'OTP పొందండి',
      resendPrompt: 'OTP అందలేదా?',
      resendAction: 'మళ్లీ పంపండి',
      resendIn: 'మళ్లీ పంపండి',
      submitBtn: 'సమర్పించండి',
      cancelBtn: 'రద్దు చేయండి',
      helpPrompt: 'సమస్య ఎదురవుతోందా?',
      helpAction: 'సహాయం పొందండి',
      demoOtpHint: 'డెమో OTP: 1234',
      errors: {
        invalidPhone: 'దయచేసి సరైన 10-అంకెల మొబైల్ నంబర్ ఇవ్వండి',
        incompleteOtp: 'దయచేసి పూర్తి 4-అంకెల OTP ఇవ్వండి',
        incorrectOtp: 'చెల్లని OTP! మళ్లీ ప్రయత్నించండి'
      },
      toasts: {
        otpSent: 'OTP విజయవంతంగా పంపబడింది!',
        loginSuccess: 'విజయవంతంగా ధృవీకరించబడింది!',
        otpResent: 'కొత్త OTP పంపబడింది.'
      }
    },
    roleSelection: {
      congratsTitle: 'అభినందనలు! మీ KhetSetu ఖాతా సృష్టించబడింది',
      subtitle: 'మీ ప్రొఫైల్ పూర్తి చేయడానికి మీ పాత్రను ఎంచుకోండి.',
      question: 'KhetSetu లో మీ ప్రాథమిక పాత్ర ఏమిటి?',
      roles: {
        farmer: { title: 'Farmer (రైతు)', desc: 'పంట సాగు మరియు ప్రత్యక్ష విక్రయాలు', badge: 'ఉత్పత్తిదారు' },
        fpo: { title: 'FPO (రైతు ఉత్పత్తి సంస్థ)', desc: 'సామూహిక వ్యాపారం మరియు సరఫరా', badge: 'సంస్థ' },
        dealer: { title: 'Dealer (డీలర్ / వ్యాపారి)', desc: 'విత్తనాలు, ఎరువులు మరియు వ్యవసాయ వస్తువులు', badge: 'వ్యాపారం' },
        transporter: { title: 'Transporter (రవాణాదారు)', desc: 'వ్యవసాయ వాహనాలు మరియు రవాణా సేవలు', badge: 'రవాణా' },
        hubManager: { title: 'Hub Manager (హబ్ మేనేజర్)', desc: 'గిడ్డంగి మరియు సేకరణ కేంద్ర నిర్వహణ', badge: 'నిర్వహణ' }
      },
      continueBtn: 'కొనసాగించండి (Continue)',
      selectPrompt: 'కొనసాగించడానికి దయచేసి మీ పాత్రను ఎంచుకోండి'
    },
    helpModal: {
      title: 'రైతు సహాయ కేంద్రం',
      subtitle: 'మీకు సహాయం చేయడానికి మేము సిద్ధంగా ఉన్నాము',
      tollFreeTitle: 'టోల్-ఫ్రీ కిసాన్ హెల్ప్‌లైన్',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'వాట్సాప్ సపోర్ట్',
      whatsappDesc: 'త్వరిత సహాయం కోసం సంప్రదించండి',
      faq1Q: 'OTP రావడం లేదా?',
      faq1A: 'దయచేసి నెట్‌వర్క్ తనిఖీ చేయండి లేదా 30 సెకన్ల తర్వాత మళ్లీ ప్రయత్నించండి.',
      faq2Q: 'నమోదు ఉచితమా?',
      faq2A: 'అవును, రైతుల కోసం నమోదు పూర్తిగా ఉచితం.',
      closeBtn: 'మూసివేయండి'
    }
  },
  ta: {
    brandName: 'KhetSetu',
    brandTagline: 'விவசாயியிலிருந்து சந்தை வரை, ஒரு வலுவான பாலம்',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'விவசாயியிலிருந்து சந்தை வரை, ஒரு வலுவான பாலம்',
        desc: 'விவசாயம், கொள்முதல், விற்பனை, போக்குவரத்து மற்றும் பணம் செலுத்துதல் - அனைத்தும் ஒரே தளத்தில்.',
        badge: 'ஒருங்கிணைந்த வேளாண் தளம்'
      },
      {
        title: 'நியாயமான விலை & நேரடி விற்பனை',
        subtitle: 'இடைத்தரகர்கள் இல்லாத சந்தை',
        desc: 'உங்கள் விளைபொருட்களை சரிபார்க்கப்பட்ட வர்த்தகர்களுக்கு சிறந்த விலையில் விற்கவும்.',
        badge: 'வெளிப்படையான வர்த்தகம்'
      },
      {
        title: 'நம்பகமான போக்குவரத்து',
        subtitle: 'பண்ணையிலிருந்து சந்தைக்கு விரைவான விநியோகம்',
        desc: 'குறைந்த கட்டண வாகனங்கள் மற்றும் நேரடி கண்காணிப்பு வசதி.',
        badge: 'விரைவான service'
      }
    ],
    features: {
      logistics: 'போக்குவரத்து',
      crops: 'பயிர்கள்',
      market: 'இ-மண்டி',
      community: 'விவசாயிகள் சமூகம்'
    },
    auth: {
      step1Title: 'மொபைல் எண்ணை உள்ளிடவும்',
      step1Subtitle: 'கேத்-சேதுவில் நுழைய உங்கள் 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.',
      step2Title: 'OTP மூலம் சரிபார்க்கவும்',
      step2Subtitle: 'பாதுகாப்பிற்காக உங்கள் மொபைல் எண்/மின்னஞ்சலுக்கு அனுப்பப்பட்ட ஒருமுறை கடவுச்சொல்லை (OTP) உள்ளிடவும்.',
      phoneLabel: 'மொபைல் எண்',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP அனுப்பப்பட்டது:',
      changePhone: 'மாற்று',
      getOtpBtn: 'OTP பெறுக',
      resendPrompt: 'OTP வரவில்லையா?',
      resendAction: 'மீண்டும் அனுப்பு',
      resendIn: 'மீண்டும் அனுப்ப',
      submitBtn: 'சமர்ப்பிக்கவும்',
      cancelBtn: 'ரத்து செய்',
      helpPrompt: 'பிரச்சினை உள்ளதா?',
      helpAction: 'உதவி பெறுக',
      demoOtpHint: 'டெமோ OTP: 1234',
      errors: {
        invalidPhone: 'சரியான 10-இலக்க மொபைல் எண்ணை உள்ளிடவும்',
        incompleteOtp: 'முழுமையான 4-இலக்க OTP-ஐ உள்ளிடவும்',
        incorrectOtp: 'தவறான OTP! மீண்டும் முயற்சிக்கவும்'
      },
      toasts: {
        otpSent: 'OTP வெற்றிகரமாக அனுப்பப்பட்டது!',
        loginSuccess: 'சரிபார்ப்பு வெற்றிகரமானது!',
        otpResent: 'புதிய OTP அனுப்பப்பட்டது.'
      }
    },
    roleSelection: {
      congratsTitle: 'வாழ்த்துகள்! உங்கள் KhetSetu கணக்கு உருவாக்கப்பட்டது',
      subtitle: 'உங்கள் சுயவிவரத்தை முடிக்க உங்கள் பங்கைத் தேர்ந்தெடுக்கவும்.',
      question: 'KhetSetu தளத்தில் உங்கள் முக்கிய பங்கு என்ன?',
      roles: {
        farmer: { title: 'Farmer (விவசாயி)', desc: 'பயிர் சாகுபடி மற்றும் நேரடி விற்பனை', badge: 'உற்பத்தியாளர்' },
        fpo: { title: 'FPO (விவசாயிகள் சங்கம்)', desc: 'கூட்டு வர்த்தகம் மற்றும் உள்ளீடுகள்', badge: 'அமைப்பு' },
        dealer: { title: 'Dealer (டீலர் / வர்த்தகர்)', desc: 'விதை, உரம் மற்றும் வேளாண் பொருட்கள்', badge: 'வர்த்தகம்' },
        transporter: { title: 'Transporter (போக்குவரத்து)', desc: 'வேளாண் வாகனங்கள் மற்றும் சரக்கு சேவை', badge: 'போக்குவரத்து' },
        hubManager: { title: 'Hub Manager (ஹப் மேலாளர்)', desc: 'கிடங்கு மற்றும் சேகரிப்பு மையம்', badge: 'மேலாண்மை' }
      },
      continueBtn: 'தொடர்க (Continue)',
      selectPrompt: 'தொடர உங்கள் பங்கைத் தேர்ந்தெடுக்கவும்'
    },
    helpModal: {
      title: 'விவசாயிகள் உதவி மையம்',
      subtitle: 'உங்களுக்கு உதவ நாங்கள் எப்போதும் தயார்',
      tollFreeTitle: 'கட்டணமில்லா உதவி எண்',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'வாட்ஸ்அப் உதவி',
      whatsappDesc: 'விரைவான தீர்வுக்கு தொடர்பு கொள்ளவும்',
      faq1Q: 'OTP வரவில்லையா?',
      faq1A: 'நெட்வொர்க்கைச் சரிபார்க்கவும் அல்லது 30 வினாடிகளுக்குப் பிறகு மீண்டும் முயற்சிக்கவும்.',
      faq2Q: 'பதிவு இலவசமா?',
      faq2A: 'ஆம், விவசாயிகளுக்குப் பதிவு முற்றிலும் இலவசம்.',
      closeBtn: 'மூடு'
    }
  },
  or: {
    brandName: 'KhetSetu',
    brandTagline: 'ଚାଷୀଠାରୁ ବଜାର ପର୍ଯ୍ୟନ୍ତ, ଏକ ମଜବୁତ ସେତୁ',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'ଚାଷୀଠାରୁ ବଜାର ପର୍ଯ୍ୟନ୍ତ, ଏକ ମଜବୁତ ସେତୁ',
        desc: 'ଚାଷ, କ୍ରୟ, ବିକ୍ରୟ, ପରିବହନ ଏବଂ ଦେୟ - ସବୁକିଛି ଗୋଟିଏ ପ୍ଲାଟଫର୍ମରେ।',
        badge: 'ସମନ୍ୱିତ କୃଷି ମଞ୍ଚ'
      },
      {
        title: 'ଉଚିତ ମୂଲ୍ୟ ଓ ସିଧାସଳଖ ବିକ୍ରୟ',
        subtitle: 'ମଧ୍ୟସ୍ଥିଙ୍କଠାରୁ ମୁକ୍ତି',
        desc: 'ନିଜ ଫସଲକୁ ସିଧାସଳଖ ଯାଞ୍ଚ ହୋଇଥିବା ବ୍ୟବସାୟୀଙ୍କୁ ସର୍ବୋତ୍ତମ ଦରରେ ବିକ୍ରୟ କରନ୍ତୁ।',
        badge: 'ସ୍ୱଚ୍ଛ ବାଣିଜ୍ୟ'
      },
      {
        title: 'ବିଶ୍ୱାସନୀୟ ପରିବହନ ସୁବିଧା',
        subtitle: 'କ୍ଷେତରୁ ବଜାର ପର୍ଯ୍ୟନ୍ତ ନିରାପଦ ଡେଲିଭରୀ',
        desc: 'ସୁଲଭ କୃଷି ଗାଡ଼ି ଏବଂ ରିଅଲ-ଟାଇମ ଟ୍ରାକିଂ ସୁବିଧା।',
        badge: 'ଦ୍ରୁତ ସେବା'
      }
    ],
    features: {
      logistics: 'ପରିବହନ',
      crops: 'ଫସଲ ଓ ଅମଳ',
      market: 'ଇ-ମଣ୍ଡି',
      community: 'ଚାଷୀ ସମୁଦାୟ'
    },
    auth: {
      step1Title: 'ମୋବାଇଲ୍ ନମ୍ବର ଦର୍ଜ କରନ୍ତୁ',
      step1Subtitle: 'କ୍ଷେତ-ସେତୁରେ ଯୋଡ଼ି ହେବା ପାଇଁ ଆପଣଙ୍କ ୧୦ ଅଙ୍କ ବିଶିଷ୍ଟ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ।',
      step2Title: 'OTP ସହିତ ଯାଞ୍ଚ କରନ୍ତୁ',
      step2Subtitle: 'ସୁରକ୍ଷା ପାଇଁ ଆପଣଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର/ଇମେଲକୁ ପଠାଯାଇଥିବା ଏକ-ଥରିଆ ପାସୱାର୍ଡ (OTP) ଦର୍ଜ କରନ୍ତୁ।',
      phoneLabel: 'ମୋବାଇଲ୍ ନମ୍ବର',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP ପଠାଯାଇଛି:',
      changePhone: 'ବଦଳାନ୍ତୁ',
      getOtpBtn: 'OTP ପାଆନ୍ତୁ',
      resendPrompt: 'OTP ମିଳିଲା ନାହିଁ?',
      resendAction: 'ପୁନର୍ବାର ପଠାନ୍ତୁ',
      resendIn: 'ପୁନଃ ପଠାନ୍ତୁ',
      submitBtn: 'ସବମିଟ୍ କରନ୍ତୁ',
      cancelBtn: 'ବାତିଲ୍ କରନ୍ତୁ',
      helpPrompt: 'କିଛି ସମସ୍ୟା ହେଉଛି କି?',
      helpAction: 'ସହାୟତା ପାଆନ୍ତୁ',
      demoOtpHint: 'ଡେମୋ OTP: 1234',
      errors: {
        invalidPhone: 'ଦୟାକରି ସଠିକ୍ ୧୦-ଅଙ୍କୀ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ',
        incompleteOtp: 'ଦୟାକରି ସମ୍ପୂର୍ଣ୍ଣ ୪-ଅଙ୍କୀ OTP ଦର୍ଜ କରନ୍ତୁ',
        incorrectOtp: 'ଅବୈଧ OTP! ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ'
      },
      toasts: {
        otpSent: 'OTP ସଫଳତାର ସହ ପଠାଗଲା!',
        loginSuccess: 'ସଫଳତାର ସହ ଯାଞ୍ଚ ହେଲା! କ୍ଷେତ-ସେତୁକୁ ସ୍ୱାଗତ।',
        otpResent: 'ନୂଆ OTP ପଠାଯାଇଛି।'
      }
    },
    roleSelection: {
      congratsTitle: 'ଅଭିନନ୍ଦନ! ଆପଣଙ୍କ KhetSetu ଆକାଉଣ୍ଟ ତିଆରି ହୋଇଛି',
      subtitle: 'ନିଜ ପ୍ରୋଫାଇଲ୍ ସମ୍ପୂର୍ଣ୍ଣ କରିବାକୁ ଭୂମିକା ଚୟନ କରନ୍ତୁ।',
      question: 'KhetSetu ପ୍ଲାଟଫର୍ମରେ ଆପଣଙ୍କ ମୁଖ୍ୟ ଭୂମିକା କ’ଣ?',
      roles: {
        farmer: { title: 'Farmer (ଚାଷୀ)', desc: 'ଫସଲ ଉତ୍ପାଦନ ଓ ସିଧାସଳଖ ବିକ୍ରୟ', badge: 'ଉତ୍ପାଦକ' },
        fpo: { title: 'FPO (କୃଷକ ସଙ୍ଗଠନ)', desc: 'ସାମୂହିକ ବ୍ୟବସାୟ ଓ ଯୋଗାଣ', badge: 'ସଙ୍ଗଠନ' },
        dealer: { title: 'Dealer (ଡିଲର / ବ୍ୟବସାୟୀ)', desc: 'ବିହନ, ଖତ ଓ କୃଷି ସାମଗ୍ରୀ ବ୍ୟବସାୟ', badge: 'ବ୍ୟବସାୟ' },
        transporter: { title: 'Transporter (ପରିବହନକାରୀ)', desc: 'କୃଷି ଗାଡ଼ି ଓ ମାଲ ପରିବହନ ସେବା', badge: 'ପରିବହନ' },
        hubManager: { title: 'Hub Manager (ହବ୍ ମ୍ୟାନେଜର)', desc: 'ଗୋଦାମ ଓ ହବ୍ ପରିଚାଳନା', badge: 'ପରିଚାଳନା' }
      },
      continueBtn: 'ଆଗକୁ ବଢ଼ନ୍ତୁ (Continue)',
      selectPrompt: 'ଆଗକୁ ବଢ଼ିବା ପାଇଁ ନିଜ ଭୂମିକା ଚୟନ କରନ୍ତୁ'
    },
    helpModal: {
      title: 'କୃଷକ ସହାୟତା କେନ୍ଦ୍ର',
      subtitle: 'ଆମେ ଆପଣଙ୍କ ସହାୟତା ପାଇଁ ସର୍ବଦା ପ୍ରସ୍ତୁତ',
      tollFreeTitle: 'ଟୋଲ-ଫ୍ରି କିଷାନ ହେଲ୍ପଲାଇନ',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'ହ୍ୱାଟ୍ସଆପ ସହାୟତା',
      whatsappDesc: 'ତୁରନ୍ତ ଉତ୍ତର ପାଇଁ ସମ୍ପର୍କ କରନ୍ତୁ',
      faq1Q: 'OTP ଆସୁନାହିଁ?',
      faq1A: 'ଦୟାକରି ନେଟୱର୍କ ଯାଞ୍ଚ କରନ୍ତୁ କିମ୍ବା ୩୦ ସେକେଣ୍ଡ ପରେ ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।',
      faq2Q: 'ପଞ୍ଜୀକରଣ ମାଗଣା କି?',
      faq2A: 'ହଁ, ଚାଷୀମାନଙ୍କ ପାଇଁ ପଞ୍ଜୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ ମାଗଣା।',
      closeBtn: 'ବନ୍ଦ କରନ୍ତୁ'
    }
  },
  kn: {
    brandName: 'KhetSetu',
    brandTagline: 'ರೈತರಿಂದ ಮಾರುಕಟ್ಟೆಯವರೆಗೆ, ಒಂದು ಬಲವಾದ ಸೇತುವೆ',
    slides: [
      {
        title: 'KhetSetu',
        subtitle: 'ರೈತರಿಂದ ಮಾರುಕಟ್ಟೆಯವರೆಗೆ, ಒಂದು ಬಲವಾದ ಸೇತುವೆ',
        desc: 'ಕೃಷಿ, ಖರೀದಿ, ಮಾರಾಟ, ಸಾರಿಗೆ ಮತ್ತು ಪಾವತಿಗಳು - ಎಲ್ಲವೂ ಒಂದೇ ವೇದಿಕೆಯಲ್ಲಿ.',
        badge: 'ಸಂಯೋಜಿತ ಕೃಷಿ ವೇದಿಕೆ'
      },
      {
        title: 'ನ್ಯಾಯಯುತ ಬೆಲೆ & ನೇರ ಮಾರಾಟ',
        subtitle: 'ಮಧ್ಯವರ್ತಿಗಳಿಂದ ಮುಕ್ತಿ',
        desc: 'ನಿಮ್ಮ ಬೆಳೆಗಳನ್ನು ನೇರವಾಗಿ ಪರಿಶೀಲಿಸಿದ ವ್ಯಾಪಾರಿಗಳಿಗೆ ಉತ್ತಮ ಬೆಲೆಗೆ ಮಾರಿ.',
        badge: 'ಪಾರದರ್ಶಕ ವ್ಯಾಪಾರ'
      },
      {
        title: 'ವಿಶ್ವಾಸಾರ್ಹ ಕೃಷಿ ಸಾರಿಗೆ',
        subtitle: 'ಹೊಲದಿಂದ ಮಾರುಕಟ್ಟೆಗೆ ಸುರಕ್ಷಿತ ಸಾಗಣೆ',
        desc: 'ಕೈಗೆಟುಕುವ ವಾಹನಗಳು ಮತ್ತು ರಿಯಲ್-ಟೈಮ್ ಟ್ರ್ಯಾಕಿಂಗ್ ವ್ಯವಸ್ಥೆ.',
        badge: 'ತ್ವರಿತ ಸೇವೆ'
      }
    ],
    features: {
      logistics: 'ಸಾರಿಗೆ',
      crops: 'ಬೆಳೆಗಳು',
      market: 'ಇ-ಮಂಡಿ',
      community: 'ರೈತ ಸಮುದಾಯ'
    },
    auth: {
      step1Title: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ',
      step1Subtitle: 'ಖೇತ್-ಸೇತುವಿಗೆ ಲಾಗಿನ್ ಮಾಡಲು ನಿಮ್ಮ 10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.',
      step2Title: 'OTP ಮೂಲಕ ಪರಿಶೀಲಿಸಿ',
      step2Subtitle: 'ಸುರಕ್ಷತೆಗಾಗಿ ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ/ಇಮೇಲ್‌ಗೆ ಕಳುಹಿಸಲಾದ ಒಂದು-ಬಾರಿಯ ಪಾಸ್‌ವರ್ಡ್ (OTP) ನಮೂದಿಸಿ.',
      phoneLabel: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ',
      phonePlaceholder: '98765 43210',
      sentTo: 'OTP ಕಳುಹಿಸಲಾಗಿದೆ:',
      changePhone: 'ಬದಲಾಯಿಸಿ',
      getOtpBtn: 'OTP ಪಡೆಯಿರಿ',
      resendPrompt: 'OTP ಬಂದಿಲ್ಲವೇ?',
      resendAction: 'ಮತ್ತೆ ಕಳುಹಿಸಿ',
      resendIn: 'ಮರುಕಳುಹಿಸಿ',
      submitBtn: 'ಸಲ್ಲಿಸಿ',
      cancelBtn: 'ರದ್ದುಮಾಡಿ',
      helpPrompt: 'ಸಮಸ್ಯೆ ಎದುರಾಗುತ್ತಿದೆಯೇ?',
      helpAction: 'ಸಹಾಯ ಪಡೆಯಿರಿ',
      demoOtpHint: 'ಡೆಮೊ OTP: 1234',
      errors: {
        invalidPhone: 'ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ 10-ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ',
        incompleteOtp: 'ದಯವಿಟ್ಟು ಪೂರ್ಣ 4-ಅಂಕಿಯ OTP ನಮೂದಿಸಿ',
        incorrectOtp: 'ಅಮಾನ್ಯ OTP! ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ'
      },
      toasts: {
        otpSent: 'OTP ಯಶಸ್ವಿಯಾಗಿ ಕಳುಹಿಸಲಾಗಿದೆ!',
        loginSuccess: 'ಪರಿಶೀಲನೆ ಯಶಸ್ವಿಯಾಗಿದೆ!',
        otpResent: 'ಹೊಸ OTP ಕಳುಹಿಸಲಾಗಿದೆ.'
      }
    },
    roleSelection: {
      congratsTitle: 'ಅಭಿನಂದನೆಗಳು! ನಿಮ್ಮ KhetSetu ಖಾತೆ ರಚಿಸಲಾಗಿದೆ',
      subtitle: 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಪೂರ್ಣಗೊಳಿಸಲು ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
      question: 'KhetSetu ನಲ್ಲಿ ನಿಮ್ಮ ಮುಖ್ಯ ಪಾತ್ರ ಯಾವುದು?',
      roles: {
        farmer: { title: 'Farmer (ರೈತ)', desc: 'ಬೆಳೆ ಉತ್ಪಾದನೆ ಮತ್ತು ನೇರ ಮಾರಾಟ', badge: 'ಉತ್ಪಾದಕ' },
        fpo: { title: 'FPO (ರೈತ ಉತ್ಪಾದಕ ಸಂಸ್ಥೆ)', desc: 'ಸಾಮೂಹಿಕ ವ್ಯಾಪಾರ ಮತ್ತು ಪೂರೈಕೆ', badge: 'ಸಂಸ್ಥೆ' },
        dealer: { title: 'Dealer (ಡೀಲರ್ / ವ್ಯಾಪಾರಿ)', desc: 'ಬೀಜ, ಗೊಬ್ಬರ ಮತ್ತು ಕೃಷಿ ಸಾಮಗ್ರಿಗಳು', badge: 'ವ್ಯಾಪಾರ' },
        transporter: { title: 'Transporter (ಸಾರಿಗೆದಾರ)', desc: 'ಕೃಷಿ ವಾಹನಗಳು ಮತ್ತು ಸಾಗಣೆ ಸೇವೆ', badge: 'ಸಾರಿಗೆ' },
        hubManager: { title: 'Hub Manager (ಹಬ್ ಮ್ಯಾನೇಜರ್)', desc: 'ಗೋದಾಮು ಮತ್ತು ಹಬ್ ನಿರ್ವಹಣೆ', badge: 'ನಿರ್ವಹಣೆ' }
      },
      continueBtn: 'ಮುಂದುವರಿಸಿ (Continue)',
      selectPrompt: 'ಮುಂದುವರಿಯಲು ದಯವಿಟ್ಟು ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ'
    },
    helpModal: {
      title: 'ರೈತ ಸಹಾಯ ಕೇಂದ್ರ',
      subtitle: 'ನಿಮ್ಮ ಸಹಾಯಕ್ಕೆ ನಾವು ಸದಾ ಸಿದ್ಧರಿದ್ದೇವೆ',
      tollFreeTitle: 'ಉಚಿತ ಕಿಸಾನ್ ಸಹಾಯವಾಣಿ',
      tollFreeNumber: '1800-180-1551',
      whatsappTitle: 'ವಾಟ್ಸಾಪ್ ಸಹಾಯ',
      whatsappDesc: 'ತ್ವರಿತ ಪರಿಹಾರಕ್ಕಾಗಿ ಸಂಪರ್ಕಿಸಿ',
      faq1Q: 'OTP ಬರುತ್ತಿಲ್ಲವೇ?',
      faq1A: 'ದಯವಿಟ್ಟು ನೆಟ್‌ವರ್ಕ್ ಪರಿಶೀಲಿಸಿ ಅಥವಾ 30 ಸೆಕೆಂಡುಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      faq2Q: 'ನೋಂದಣಿ ಉಚಿತವೇ?',
      faq2A: 'ಹೌದು, ರೈತರಿಗೆ ನೋಂದಣಿ ಸಂಪೂರ್ಣ ಉಚಿತವಾಗಿದೆ.',
      closeBtn: 'ಮುಚ್ಚಿ'
    }
  }
};
