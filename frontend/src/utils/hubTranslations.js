export const hubTranslations = {
  en: {
    portalName: 'Hub Manager Portal',
    needHelpTitle: 'Need Logistics Support?',
    needHelpDesc: 'Connect with KhetSetu Hub Control Desk for stock transfers and storage operations.',
    helplineBtn: 'Contact Hub Helpline',
    help: 'Help',
    logout: 'Logout',
    nav: {
      inventory: 'Hub Inventory',
      orders: 'Orders',
      inventoryBadge: 'Live',
      ordersBadge: 'Active'
    },
    inventoryPage: {
      title: 'Hub Inventory Management',
      subtitle: 'Manage grain stocks, seed reserves, cold storage allocation, and produce batches.',
      stats: {
        totalItems: 'Total Stocked Items',
        totalVolume: 'Total Storage Volume',
        activeCategories: 'Active Categories',
        lowStockAlerts: 'Low Stock Alerts'
      },
      searchPlaceholder: 'Search products by name, category, grade, or batch ID...',
      allCategories: 'All Categories',
      categories: {
        grains: 'Grains',
        seeds: 'Seeds',
        pulses: 'Pulses',
        spices: 'Spices',
        vegetables: 'Vegetables',
        fruits: 'Fruits'
      },
      addProductBtn: 'Add Product',
      noItemsFound: 'No inventory items match your search or filter criteria.',
      card: {
        grade: 'Grade',
        storageType: 'Storage',
        coldStorage: 'Cold Storage',
        dryStorage: 'Dry Warehouse',
        stock: 'In Stock',
        price: 'Price',
        location: 'Bay / Shed',
        batchCode: 'Batch Code',
        status: {
          available: 'Available',
          reserved: 'Reserved',
          low_stock: 'Low Stock'
        },
        actions: {
          edit: 'Edit Stock',
          delete: 'Delete'
        }
      },
      modal: {
        title: 'Add New Produce to Hub Inventory',
        subtitle: 'Fill in details to register new stock in the central warehouse directory.',
        fields: {
          cropName: 'Product / Produce Name (English)',
          cropNameHi: 'Product Name (Hindi / Local)',
          category: 'Product Category',
          quantity: 'Available Quantity',
          unit: 'Unit',
          pricePerUnit: 'Base Price per Unit (₹)',
          storageType: 'Storage Type',
          qualityGrade: 'Quality Grade',
          locationBay: 'Warehouse Bay / Shed Location',
          batchCode: 'Batch / Lot Code',
          imageUrl: 'Product Image URL'
        },
        submitBtn: 'Add to Hub Inventory',
        cancelBtn: 'Cancel'
      }
    },
    ordersPage: {
      title: 'Hub Orders & Dispatch Management',
      subtitle: 'Track incoming produce arrivals, quality inspection dispatches, and dealer fulfillments.',
      tabs: {
        all: 'All Orders',
        incoming: 'Incoming Arrivals',
        processing: 'In Processing',
        dispatched: 'Dispatched',
        delivered: 'Delivered'
      },
      noOrders: 'No orders available in this category.'
    }
  },
  hi: {
    portalName: 'हब प्रबंधक पोर्टल',
    needHelpTitle: 'क्या लॉजिस्टिक्स सहायता चाहिए?',
    needHelpDesc: 'स्टॉक ट्रांसफर और वेयरहाउस संचालन के लिए खेतसेतु हब कंट्रोल डेस्क से संपर्क करें।',
    helplineBtn: 'हब हेल्पलाइन से संपर्क करें',
    help: 'सहायता',
    logout: 'लॉगआउट',
    nav: {
      inventory: 'हब इन्वेंटरी (Stock)',
      orders: 'ऑर्डर्स (Orders)',
      inventoryBadge: 'लाइव',
      ordersBadge: 'सक्रिय'
    },
    inventoryPage: {
      title: 'हब इन्वेंटरी प्रबंधन',
      subtitle: 'अनाज भंडार, बीज स्टॉक, कोल्ड स्टोरेज आवंटन और उपज बैचों का प्रबंधन करें।',
      stats: {
        totalItems: 'कुल स्टॉक आइटम',
        totalVolume: 'कुल भंडारण क्षमता',
        activeCategories: 'सक्रिय श्रेणियां',
        lowStockAlerts: 'कम स्टॉक अलर्ट'
      },
      searchPlaceholder: 'उत्पाद का नाम, श्रेणी, ग्रेड या बैच आईडी खोजें...',
      allCategories: 'सभी श्रेणियां',
      categories: {
        grains: 'अनाज (Grains)',
        seeds: 'बीज (Seeds)',
        pulses: 'दालें (Pulses)',
        spices: 'मसाले (Spices)',
        vegetables: 'सब्जियां (Vegetables)',
        fruits: 'फल (Fruits)'
      },
      addProductBtn: 'नया उत्पाद जोड़ें',
      noItemsFound: 'आपकी खोज या फ़िल्टर के अनुसार कोई उत्पाद नहीं मिला।',
      card: {
        grade: 'ग्रेड',
        storageType: 'भंडारण प्रकार',
        coldStorage: 'कोल्ड स्टोरेज',
        dryStorage: 'शुष्क गोदाम',
        stock: 'उपलब्ध स्टॉक',
        price: 'मूल्य',
        location: 'बे / शेड नंबर',
        batchCode: 'बैच कोड',
        status: {
          available: 'उपलब्ध',
          reserved: 'आरक्षित',
          low_stock: 'कम स्टॉक'
        },
        actions: {
          edit: 'स्टॉक अपडेट करें',
          delete: 'हटाएं'
        }
      },
      modal: {
        title: 'हब इन्वेंटरी में नया उत्पाद जोड़ें',
        subtitle: 'केंद्रीय गोदाम निर्देशिका में नया स्टॉक पंजीकृत करने के लिए विवरण भरें।',
        fields: {
          cropName: 'उत्पाद का नाम (अंग्रेजी)',
          cropNameHi: 'उत्पाद का नाम (हिंदी / स्थानीय)',
          category: 'उत्पाद श्रेणी',
          quantity: 'उपलब्ध मात्रा',
          unit: 'इकाई (Unit)',
          pricePerUnit: 'प्रति इकाई मूल दर (₹)',
          storageType: 'भंडारण का प्रकार',
          qualityGrade: 'गुणवत्ता ग्रेड',
          locationBay: 'गोदाम शेड / बे नंबर',
          batchCode: 'बैच / लॉट कोड',
          imageUrl: 'उत्पाद की छवि (Image URL)'
        },
        submitBtn: 'हब इन्वेंटरी में जोड़ें',
        cancelBtn: 'रद्द करें'
      }
    },
    ordersPage: {
      title: 'हब ऑर्डर्स एवं प्रेषण प्रबंधन',
      subtitle: 'आवक उपज आगमन, गुणवत्ता जांच प्रेषण और डीलर पूर्ति को ट्रैक करें।',
      tabs: {
        all: 'सभी ऑर्डर्स',
        incoming: 'आवक आगमन (Incoming)',
        processing: 'प्रसंस्करण में (Processing)',
        dispatched: 'प्रेषित (Dispatched)',
        delivered: 'वितरित (Delivered)'
      },
      noOrders: 'इस श्रेणी में कोई भी ऑर्डर उपलब्ध नहीं है।'
    }
  }
};
