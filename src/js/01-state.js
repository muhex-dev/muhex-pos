  /* ==========================================================================
     1. STATE MANAGEMENT
     ========================================================================== */
  var State = {
    products: [
      { id: 101, name: "Omo Multiactive 500g", category: "Detergent", pcPrice: 100, price: 2400, pack: 24, unit: "ctn" },
      { id: 102, name: "Sunlight Powder 1kg", category: "Detergent", pcPrice: 185, price: 2220, pack: 12, unit: "ctn" },
      { id: 103, name: "Lifebuoy Soap 125g", category: "Soap", pcPrice: 40, price: 2880, pack: 72, unit: "ctn" }
    ],
    history: [],
    cart: [],
    currentPayments: [],
    expenses: [],
    dailyStock: {},
    dailyNotes: {},
    bankSms: [],
    settings: {
      storeName: "Muhex POS",
      currency: "ETB",
      repName: "",
      receiptFooter: "",
      defaultUnit: "ctn",
      defaultPosLayout: "grid",
      dailyTarget: 0,
      requireShopForDebt: true,
      autoPullYRet: true,
      bankChips: "Telebirr, CBE, Awash, BOA",
      haptics: true,
      reduceMotion: false,
      pinCode: "",
      surfaceTheme: "light",
      accentTheme: "blue",
      calendarMode: "gc"
    },
    histFilter: "all",
    histPageLimit: 40,
    stockFilter: "all",
    noteFilter: "all",
    smsFilter: "all",
    smsPeriod: "day",
    smsExpanded: false,
    smsShowAll: false,
    smsEditingNoteId: null,
    noteDraft: { tag: "Note", urgent: false, pinned: false },
    dashShowAllProducts: false,
    selectedDateKey: "today",
    payExpanded: false,
    orderExpanded: false,
    activeCategory: "all",
    posLayout: "grid",
    activeProdId: 101,
    activeCartKey: null,
    calc: {
      exp: "",
      ans: "",
      isEvaluated: false,
      cursor: 0,
      undoStack: [],
      mem: 0,
      tape: []
    },
    idSeq: 0
  };

  var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

