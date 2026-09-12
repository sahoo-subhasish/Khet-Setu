/**
 * Translations for Khet-Setu Transporter Portal (English & Hindi)
 */
export const transporterTranslations = {
  en: {
    portalName: 'Transporter Fleet Portal',
    badge: 'Logistics Fleet',
    online: 'Online - Available',
    onTrip: 'On Active Trip',
    offline: 'Offline',
    toggleStatus: 'Change Status',
    sosButton: 'Emergency SOS',
    sosTooltip: 'Connect directly with Khet-Setu 24/7 Logistics Dispatch Desk',
    
    // Navigation items
    nav: {
      activeNavigation: 'Active Trip & Navigation',
      pastTrips: 'Past Rides & Manifests',
      earnings: 'Earnings & Payouts',
      profile: 'Vehicle & Driver Profile',
      quickHelp: 'Logistics Dispatch Support',
      helplineDesc: 'Encountered route blockage, vehicle breakdown or gate issue?',
      helplineBtn: 'Call Dispatch Hub (1800-KHET-SETU)',
      logout: 'Log Out',
    },

    // Job mode indicators
    jobTypes: {
      pickup: 'Assigned Pickup',
      delivery: 'Assigned Delivery',
      inboundFarmerPickup: 'Inbound Farmer Pickup (First-Mile)',
      interHubTransfer: 'Inter-Hub Corridor Transit',
      outboundLastMile: 'Outbound Delivery (Last-Mile)',
    },

    // Statuses
    status: {
      assigned: 'Leg Assigned',
      picked_up: 'Cargo Loaded & Dispatched',
      in_transit: 'In Transit / On the Road',
      arrived_at_destination: 'Arrived at Destination Gate',
      completed: 'Trip Completed & Unloaded',
      pending: 'Payment Pending',
      released: 'Payout Released',
    },

    // Dashboard Overview
    dashboard: {
      title: 'Active Trip Cockpit',
      subtitle: 'Real-time GPS routing, next stop guidance & live cargo telemetry',
      noActiveTrip: 'No Active Job Assigned Currently',
      noActiveTripDesc: 'You are currently marked Available. You will receive an instant audio & push alert when the nearest Agri-Hub assigns a new produce manifest.',
      simulateNewTripBtn: 'Simulate Incoming Job Assignment',
      
      // Next Stop Card
      nextStopTitle: 'Next Stop Location',
      farmerPickupStop: 'Farmer Farm Pickup Stop',
      hubDeliveryStop: 'Destination Hub / Mandi Gate',
      contactPerson: 'Contact Person',
      callButton: 'Call Contact',
      directionsButton: 'Open in Google Maps',
      estimatedDistance: 'Distance',
      estimatedDuration: 'Est. Travel Time',
      gateInstructions: 'Gate Instructions',
      addressDetails: 'Full Location Address',
      
      // Manifest summary
      manifestTitle: 'Shipment Manifest & Cargo Summary',
      manifestNumber: 'Manifest No.',
      totalWeight: 'Total Net Weight',
      totalCrates: 'Crates Loaded',
      gatePassCode: 'Security Gate Pass OTP',
      securitySeal: 'Tamper Seal ID',
      cropVariety: 'Crop Items Loaded',
      
      // Action Buttons
      startNavigation: 'Start Live Navigation',
      pauseNavigation: 'Pause Simulation',
      speed1x: '1x Speed',
      speed2x: '2x Speed',
      speed5x: '5x Speed',
      recenterMap: 'Center on Vehicle',
      arrivedAtPickup: 'I Have Arrived at Pickup',
      verifyPickupOtp: 'Verify Pickup & Enter Transfer OTP',
      startTransit: 'Cargo Loaded - Start Transit',
      arrivedAtDest: 'Arrived at Destination Hub',
      completeTrip: 'Verify Gate Pass & Finish Trip',
    },

    // Performance & Stats
    stats: {
      totalRides: 'Total Rides',
      totalRidesSub: '100% verified route legs',
      totalPickups: 'Total Pickups',
      totalPickupsSub: 'Direct farmer farm pickups',
      totalDeliveries: 'Total Deliveries',
      totalDeliveriesSub: 'Hub & buyer gate dropoffs',
      overallRating: 'Driver Rating',
      ratingCount: 'from 230+ customer ratings',
      todayEarnings: "Today's Payout",
      pendingPayout: 'Pending Settlement',
      lifetimeEarnings: 'Lifetime Logistics Payout',
      onTimeRate: 'On-Time Arrival',
      cargoIntegrity: 'Zero Loss Handling',
    },

    // Navigation HUD (Ola/Rapido style)
    navigationHud: {
      in: 'In',
      turnRight: 'Turn Right',
      turnLeft: 'Turn Left',
      keepStraight: 'Continue Straight',
      roundabout: 'Take 2nd Exit at Roundabout',
      speed: 'Speed',
      speedUnit: 'km/h',
      remaining: 'Remaining',
      eta: 'ETA',
      liveSimActive: 'Simulating Live Vehicle Telemetry (Ola/Rapido HUD)',
      liveSimDesc: 'Vehicle GPS is advancing along the designated Agri-Logistics highway corridor.',
      googleMapsDeepLink: 'Navigate via Google Maps App',
    },

    // Past Trips & History
    pastTrips: {
      title: 'Trip History & Gate Passes',
      subtitle: 'Audit trail of completed first-mile pickups, hub transfers and deliveries',
      searchPlaceholder: 'Search by Manifest No., Location, or Crop...',
      filterAll: 'All Trips',
      filterFirstMile: 'Farm Pickups',
      filterInterHub: 'Inter-Hub Transfers',
      filterLastMile: 'Last-Mile Deliveries',
      filterCompleted: 'Completed',
      filterInTransit: 'Active / In-Transit',
      tripId: 'Trip Leg ID',
      date: 'Date & Time',
      route: 'Route (Origin -> Dest)',
      cargo: 'Cargo Handled',
      payout: 'Payout',
      rating: 'Trip Rating',
      viewGatePass: 'View Gate Pass & Items',
      emptyTrips: 'No trips found matching your filter criteria.',
    },

    // Earnings
    earnings: {
      title: 'Earnings & Bank Settlements',
      subtitle: 'Transparent trip-by-trip escrow payouts directly linked to completed logistics legs',
      lifetimeEarnings: 'Total Payout Earned',
      availableForWithdrawal: 'Ready for Bank Transfer',
      processedThisMonth: 'Processed This Month',
      requestPayout: 'Request Immediate Bank Payout',
      payoutHistory: 'Leg-by-Leg Payout Audit',
      txnId: 'Transaction Ref',
      legType: 'Leg Category',
      payoutDate: 'Completed Date',
      amount: 'Earned Amount',
      status: 'Escrow Status',
    },

    // Profile & Vehicle
    profile: {
      title: 'Driver & Vehicle Credentials',
      subtitle: 'Verified commercial credentials, vehicle specs & active GPS compliance',
      personalDetails: 'Driver Identity',
      fullName: 'Full Name',
      phone: 'Phone Number',
      dlNumber: 'Commercial Driving License (DL)',
      aadhaar: 'Driver Aadhaar Number',
      vehicleDetails: 'Registered Fleet Vehicle',
      vehicleType: 'Vehicle Category',
      vehicleNumber: 'Vehicle Registration Plate',
      payloadCapacity: 'Payload Weight Capacity',
      baseHub: 'Allocated Base Hub',
      complianceStatus: 'Khet-Setu Verification',
      verified: 'Verified & Certified',
      pending: 'Verification Under Review',
    },

    // Modal
    modal: {
      confirmPickupTitle: 'Verify Pickup & Confirm Load',
      confirmDeliveryTitle: 'Destination Gate Handover',
      otpPrompt: 'Enter the 4-digit Security OTP provided by the Dispatcher / Farmer:',
      otpPlaceholder: 'e.g. 8421',
      verifyBtn: 'Verify & Confirm Handover',
      close: 'Close',
      itemsLoaded: 'Manifest Items & Crates Checklist',
      sealIntactNotice: 'Please inspect that the security seal is fully intact and undamaged before departure.',
      successOtp: 'Handover Verified Successfully!',
      wrongOtp: 'Incorrect OTP entered. Please verify with the sender/receiver.',
    }
  },

  hi: {
    portalName: 'ट्रांसपोर्टर फ्लीट पोर्टल',
    badge: 'लॉजिस्टिक्स फ्लीट',
    online: 'ऑनलाइन - उपलब्ध',
    onTrip: 'ट्रिप पर सक्रिय',
    offline: 'ऑफलाइन',
    toggleStatus: 'स्थिति बदलें',
    sosButton: 'आपातकालीन सहायता (SOS)',
    sosTooltip: 'खेत-सेतु 24/7 लॉजिस्टिक्स कंट्रोल रूम से तुरंत संपर्क करें',
    
    // Navigation items
    nav: {
      activeNavigation: 'सक्रिय ट्रिप व नेविगेशन',
      pastTrips: 'पिछली यात्राएं व गेट पास',
      earnings: 'कमाई व भुगतान',
      profile: 'वाहन व चालक प्रोफ़ाइल',
      quickHelp: 'लॉजिस्टिक्स सहायता केंद्र',
      helplineDesc: 'रास्ते में रुकावट, वाहन खराबी या गेट पर कोई समस्या है?',
      helplineBtn: 'कंट्रोल रूम से संपर्क (1800-KHET-SETU)',
      logout: 'लॉग आउट',
    },

    // Job mode indicators
    jobTypes: {
      pickup: 'सौंपा गया पिकअप (Pickup)',
      delivery: 'सौंपी गई डिलीवरी (Delivery)',
      inboundFarmerPickup: 'खेत से पिकअप (फर्स्ट-माइल)',
      interHubTransfer: 'मंडी-हब ट्रांसफर कॉरिडोर',
      outboundLastMile: 'अंतिम डिलीवरी (लास्ट-माइल)',
    },

    // Statuses
    status: {
      assigned: 'ट्रिप सौंपी गई',
      picked_up: 'माल लोड व रवाना',
      in_transit: 'रास्ते में / इन-ट्रांजिट',
      arrived_at_destination: 'गंतव्य गेट पर पहुंचा',
      completed: 'ट्रिप पूर्ण व माल अनलोड',
      pending: 'भुगतान लंबित',
      released: 'भुगतान स्वीकृत',
    },

    // Dashboard Overview
    dashboard: {
      title: 'सक्रिय ट्रिप कॉकपिट',
      subtitle: 'लाइव जीपीएस नेविगेशन, अगले स्टॉप का विवरण व माल ट्रैकिंग',
      noActiveTrip: 'वर्तमान में कोई सक्रिय ट्रिप नहीं है',
      noActiveTripDesc: 'आप अभी "उपलब्ध" स्थिति में हैं। जैसे ही नजदीकी कृषि-हब कोई नया माल असाइन करेगा, आपको तुरंत अलर्ट प्राप्त होगा।',
      simulateNewTripBtn: 'नई ट्रिप असाइनमेंट देखें',
      
      // Next Stop Card
      nextStopTitle: 'अगला स्टॉप लोकेशन',
      farmerPickupStop: 'किसान खेत पिकअप स्टॉप',
      hubDeliveryStop: 'गंतव्य मंडी-हब / डिलीवरी गेट',
      contactPerson: 'संपर्क व्यक्ति',
      callButton: 'कॉल करें',
      directionsButton: 'गूगल मैप्स में खोलें',
      estimatedDistance: 'दूरी',
      estimatedDuration: 'अनुमानित समय',
      gateInstructions: 'गेट निर्देश',
      addressDetails: 'पूरा पता विवरण',
      
      // Manifest summary
      manifestTitle: 'शिपमेंट मैनिफेस्ट व माल विवरण',
      manifestNumber: 'मैनिफेस्ट संख्या',
      totalWeight: 'कुल वजन',
      totalCrates: 'लोडेड क्रेट्स संख्या',
      gatePassCode: 'सुरक्षा गेट पास OTP',
      securitySeal: 'सील क्रमांक',
      cropVariety: 'लोडेड फसलें',
      
      // Action Buttons
      startNavigation: 'लाइव नेविगेशन शुरू करें',
      pauseNavigation: 'नेविगेशन रोकें',
      speed1x: '1x गति',
      speed2x: '2x गति',
      speed5x: '5x गति',
      recenterMap: 'गाड़ी पर केंद्रित करें',
      arrivedAtPickup: 'मैं पिकअप पर पहुंच गया हूं',
      verifyPickupOtp: 'पिकअप OTP सत्यापित करें',
      startTransit: 'माल लोड हुआ - यात्रा शुरू करें',
      arrivedAtDest: 'गंतव्य हब पर पहुंचा',
      completeTrip: 'गेट पास सत्यापित कर ट्रिप पूर्ण करें',
    },

    // Performance & Stats
    stats: {
      totalRides: 'कुल ट्रिप्स (Rides)',
      totalRidesSub: '100% सत्यापित पूर्ण यात्राएं',
      totalPickups: 'कुल पिकअप्स',
      totalPickupsSub: 'खेत से सीधे किसान पिकअप',
      totalDeliveries: 'कुल डिलीवरी',
      totalDeliveriesSub: 'मंडी-हब व खरीदार डिलीवरी',
      overallRating: 'चालक रेटिंग',
      ratingCount: '230+ ग्राहक रेटिंग्स से',
      todayEarnings: 'आज की कमाई',
      pendingPayout: 'लंबित भुगतान',
      lifetimeEarnings: 'कुल लॉजिस्टिक्स आय',
      onTimeRate: 'समय पर डिलीवरी',
      cargoIntegrity: 'शून्य नुकसान सुरक्षित ढुलाई',
    },

    // Navigation HUD (Ola/Rapido style)
    navigationHud: {
      in: 'आगे',
      turnRight: 'दाएं मुड़ें',
      turnLeft: 'बाएं मुड़ें',
      keepStraight: 'सीधे चलें',
      roundabout: 'गोलचक्कर पर दूसरा निकास लें',
      speed: 'गति',
      speedUnit: 'किमी/घंटा',
      remaining: 'शेष दूरी',
      eta: 'अनुमानित समय',
      liveSimActive: 'लाइव व्हीकल टेलीमेट्री सिमुलेशन (Ola/Rapido HUD)',
      liveSimDesc: 'वाहन जीपीएस कृषि लॉजिस्टिक्स हाईवे कॉरिडोर पर आगे बढ़ रहा है।',
      googleMapsDeepLink: 'गूगल मैप्स ऐप से नेविगेट करें',
    },

    // Past Trips & History
    pastTrips: {
      title: 'यात्रा इतिहास व गेट पास',
      subtitle: 'पूर्ण किए गए खेत पिकअप, हब ट्रांसफर व डिलीवरी का पूरा रिकॉर्ड',
      searchPlaceholder: 'मैनिफेस्ट संख्या, स्थान या फसल खोजें...',
      filterAll: 'सभी यात्राएं',
      filterFirstMile: 'खेत पिकअप',
      filterInterHub: 'हब ट्रांसफर',
      filterLastMile: 'अंतिम डिलीवरी',
      filterCompleted: 'पूर्ण',
      filterInTransit: 'सक्रिय / रास्ते में',
      tripId: 'ट्रिप लेग आईडी',
      date: 'तारीख व समय',
      route: 'मार्ग (स्रोत -> गंतव्य)',
      cargo: 'लोडेड माल',
      payout: 'भुगतान',
      rating: 'ट्रिप रेटिंग',
      viewGatePass: 'गेट पास व विवरण देखें',
      emptyTrips: 'इस फ़िल्टर में कोई ट्रिप नहीं मिली।',
    },

    // Earnings
    earnings: {
      title: 'कमाई व बैंक भुगतान',
      subtitle: 'सत्यापित लॉजिस्टिक्स लेग से सीधे जुड़े पारदर्शी एस्क्रो बैंक ट्रांसफर',
      lifetimeEarnings: 'कुल अर्जित राशि',
      availableForWithdrawal: 'बैंक ट्रांसफर हेतु तैयार',
      processedThisMonth: 'इस माह भुगतान',
      requestPayout: 'तुरंत बैंक भुगतान का अनुरोध करें',
      payoutHistory: 'लेग अनुसार भुगतान ऑडिट',
      txnId: 'लेनदेन संख्या (Txn ID)',
      legType: 'लेग श्रेणी',
      payoutDate: 'पूर्ण तिथि',
      amount: 'अर्जित राशि',
      status: 'एस्क्रो स्थिति',
    },

    // Profile & Vehicle
    profile: {
      title: 'चालक व वाहन पहचान विवरण',
      subtitle: 'सत्यापित व्यावसायिक दस्तावेज, वाहन क्षमता व लाइव जीपीएस स्थिति',
      personalDetails: 'चालक पहचान',
      fullName: 'पूरा नाम',
      phone: 'मोबाइल नंबर',
      dlNumber: 'व्यावसायिक ड्राइविंग लाइसेंस (DL)',
      aadhaar: 'चालक आधार संख्या',
      vehicleDetails: 'पंजीकृत वाहन विवरण',
      vehicleType: 'वाहन का प्रकार',
      vehicleNumber: 'वाहन नंबर (RC प्लेट)',
      payloadCapacity: 'पेलोड वजन क्षमता',
      baseHub: 'आवंटित बेस हब',
      complianceStatus: 'खेत-सेतु सत्यापन स्थिति',
      verified: 'सत्यापित एवं प्रमाणित',
      pending: 'सत्यापन प्रक्रियाधीन',
    },

    // Modal
    modal: {
      confirmPickupTitle: 'पिकअप व माल लोडिंग सत्यापित करें',
      confirmDeliveryTitle: 'गंतव्य गेट हैंडओवर सत्यापन',
      otpPrompt: 'डिस्पैचर / किसान द्वारा दिया गया 4-अंकीय सुरक्षा OTP दर्ज करें:',
      otpPlaceholder: 'उदा. 8421',
      verifyBtn: 'सत्यापित कर हैंडओवर पूरा करें',
      close: 'बंद करें',
      itemsLoaded: 'मैनिफेस्ट माल व क्रेट्स चेकलिस्ट',
      sealIntactNotice: 'कृपया प्रस्थान से पूर्व सुनिश्चित करें कि कंटेनर की सुरक्षा सील पूरी तरह से अखंड है।',
      successOtp: 'हैंडओवर सफलतापूर्वक सत्यापित हो गया!',
      wrongOtp: 'गलत OTP दर्ज किया गया है। कृपया प्रेषक/प्राप्तकर्ता से पुनः जांचें।',
    }
  }
};
