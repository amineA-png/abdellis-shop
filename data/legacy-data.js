/* ABDELLIS: everything you will want to edit lives in this file.
   1. config: WhatsApp number, Facebook link, phone numbers, map mode
   2. products: the collection (sample items and prices for now)
   3. stores: the store locations (sample locations for now)
*/
window.ABDELLIS = (function () {
  var config = {
    // International format, digits only, no + sign. Example: 213551234567
    whatsapp: "213772997527",
    // Abdellis Facebook page
    facebook: "https://www.facebook.com/profile.php?id=100064311240304",
    // Phone numbers shown in the footer and on store cards
    phones: ["0772 99 75 27", "0559 86 07 05"],
    // Set true once the site is hosted on your own domain to show live Google Maps windows.
    // Inside the Claude preview, map frames are blocked, so a map preview card is shown instead.
    embedMaps: true,
    // Shows a small "sample data" banner on the collection page. Set false when real data is in.
    sampleNotice: true,

    // ---- LAUNCH SETTINGS ----
    // Items without a photo are drawings (samples). Show them as "Coming soon" previews, but never let
    // customers order them. Set showSamples: false to hide them completely.
    showSamples: true,
    // Stores marked sample: true are hidden while this is false. Add real stores (sample: false) to show the Stores page.
    showSampleStores: false,
    samplesOrderable: false,
    // Website address once the abdellis.com domain is live (used for links in order messages).
    siteUrl: "https://abdellis.com",
    // Google Sheets order log (see deploy/ORDER-SHEET.md). Paste the Apps Script web-app URL here and
    // every order is saved to your sheet even if the customer never presses "send" in WhatsApp.
    orderEndpoint: "",
    // Legal details required by Algerian e-commerce law 18-05 (shown in the footer and legal page).
    // TODO: fill in from your registre du commerce (CNRC) and tax card.
    company: {
      legalName: "ABDELLIS",
      form: "[Forme juridique : SARL / EURL / personne physique]",
      rc: "[N° RC]",
      nif: "[NIF]",
      nis: "[NIS]",
      address: "[Adresse du siège], Algérie",
      email: "[contact@abdellis.com]",
      host: "[Hébergeur en Algérie, adresse]"
    },
    // Delivery across all 58 wilayas, cash on delivery. TODO: confirm fees with your carrier.
    delivery: { home: 600, desk: 400, freeFrom: 9000, exchangeDays: 7,
      // Far-south wilayas usually cost more. TODO: confirm with the carrier. Numbers are wilaya codes.
      far: { home: 1000, desk: 700, wilayas: [1, 11, 33, 37, 49, 50, 52, 53, 54, 56, 58] } },
    // Payment methods shown at checkout.
    payments: {
      cod: true,
      // CCP / BaridiMob transfer. Off until the real account details replace the X placeholders, then set enabled: true.
      ccp: { enabled: false, holder: "ABDELLIS", account: "XXXXXXXXXX", key: "XX", rip: "00799999XXXXXXXXXXXX" },
      // CIB / Edahabia card. Needs a payment gateway contract (e.g. Chargily Pay, SATIM via your bank).
      // When you have a hosted payment link, set enabled: true and paste it in url.
      card: { enabled: false, url: "" }
    }
  };

  function P(id, en, ar, cat, type, origin, colors, price, size, tag, img) {
    return { id: id, name: { en: en, ar: ar }, cat: cat, type: type, origin: origin,
             colors: colors, price: price, size: size, tag: tag || "", img: img || "" };
  }

  // type: sneaker | boot | loafer | sandal | clog     origin: local | import
  // cat: men | women | kids     size: [smallest, largest]     tag: best | new | ""
  // img: real product photo (unbranded models only). Items without img show a drawing and are samples.
  // RULE: never list a model that carries another brand's logo, name or signature stripes.
  var products = [
    // Real stock with photos. TODO: confirm prices against landed cost (target ≥ 50% margin).
    P(25, "Papillon Kids",  "بابيون أطفال",   "kids",  "sneaker", "import", ["white", "tan"],          3900, [26, 35], "best", "img/kids-butterfly.jpg"),
    P(26, "Nuage",          "نواج",           "women", "sneaker", "import", ["white", "black", "tan"], 5900, [36, 41], "new",  "img/women-cloud.jpg"),
    P(27, "Vague",          "فاغ",            "women", "sneaker", "import", ["brown", "black", "grey"],6200, [36, 41], "new",  "img/women-wave.jpg"),
    P(28, "Cocoon Noir",    "كوكون أسود",     "women", "clog",    "import", ["black"],                 2900, [36, 41], "best", "img/clog-noir.jpg"),
    P(29, "Cocoon Crème",   "كوكون كريمي",    "women", "clog",    "import", ["white"],                 2900, [36, 41], "",     "img/clog-creme.jpg"),

    // Samples below (drawings). Replace with real models and photos.
    P(1,  "Hoggar Runner",   "هقار رانر",       "men",   "sneaker", "import", ["black", "red"],   7900, [39, 46], "best"),
    P(2,  "Casbah Classic",  "القصبة كلاسيك",    "men",   "loafer",  "local",  ["brown", "tan"],   6800, [39, 46], "new"),
    P(3,  "Tassili Boot",    "بوت تاسيلي",       "men",   "boot",    "local",  ["tan", "brown"],   9800, [39, 46], "best"),
    P(4,  "Atlas Trainer",   "أطلس ترينر",       "men",   "sneaker", "import", ["white", "grey"],  8400, [39, 45], ""),
    P(5,  "Aurès Chelsea",   "الأوراس شيلسي",    "men",   "boot",    "local",  ["black", "grey"],  8900, [40, 46], "new"),
    P(6,  "Zibans Sandal",   "صندل الزيبان",     "men",   "sandal",  "local",  ["brown", "tan"],   3200, [39, 46], ""),
    P(7,  "Tipaza Slip-on",  "تيبازة سليب",      "men",   "loafer",  "import", ["navy", "white"],  5900, [39, 45], ""),
    P(8,  "Kabylie Walker",  "القبائل ووكر",     "men",   "sneaker", "local",  ["grey", "red"],    6200, [39, 46], ""),
    P(9,  "Oasis Sandal",    "صندل الواحة",      "men",   "sandal",  "import", ["black", "grey"],  3900, [40, 46], ""),

    P(10, "Sahara Sandal",   "صندل الصحراء",     "women", "sandal",  "local",  ["tan", "brown"],   3800, [35, 41], "best"),
    P(11, "Medina Flat",     "مدينة فلات",       "women", "loafer",  "local",  ["red", "white"],   5200, [35, 41], "new"),
    P(12, "Djurdjura Boot",  "بوت جرجرة",        "women", "boot",    "local",  ["brown", "tan"],   9200, [36, 41], ""),
    P(13, "Bejaia Sneaker",  "بجاية سنيكر",      "women", "sneaker", "import", ["white", "red"],   7400, [35, 41], "best"),
    P(14, "Tlemcen Loafer",  "تلمسان موكاسين",   "women", "loafer",  "local",  ["black", "tan"],   5600, [35, 41], ""),
    P(15, "Ghardaïa Sandal", "صندل غرداية",      "women", "sandal",  "import", ["white", "tan"],   4200, [35, 40], "new"),
    P(16, "Mostaganem Trainer", "مستغانم ترينر", "women", "sneaker", "import", ["navy", "white"],  6900, [36, 41], ""),
    P(17, "Timgad Ankle Boot", "بوت تيمقاد",     "women", "boot",    "import", ["black", "grey"],  8700, [36, 41], ""),
    P(18, "Blida Flat",      "البليدة فلات",     "women", "loafer",  "local",  ["green", "white"], 4900, [35, 40], ""),

    P(19, "Little Casbah",   "القصبة الصغير",    "kids",  "sneaker", "local",  ["red", "white"],   3900, [24, 35], "best"),
    P(20, "Mini Hoggar",     "هقار ميني",        "kids",  "sneaker", "import", ["navy", "red"],    4300, [24, 35], ""),
    P(21, "Petit Tassili",   "تاسيلي الصغير",    "kids",  "boot",    "local",  ["brown", "tan"],   5200, [26, 35], "new"),
    P(22, "Sunny Sandal",    "صندل صني",         "kids",  "sandal",  "local",  ["tan", "red"],     2400, [24, 35], ""),
    P(23, "School Loafer",   "موكاسين المدرسة",  "kids",  "loafer",  "local",  ["black", "grey"],  4500, [30, 38], ""),
    P(24, "Play Trainer",    "بلاي ترينر",       "kids",  "sneaker", "import", ["grey", "green"],  3600, [24, 35], "")
  ];

  // Sale: product id → previous price (shown struck through), e.g. { 26: 6900 }.
  // Only mark an item on sale when the old price was genuinely charged (Algerian consumer law).
  // The "Sale" menu appears automatically when at least one orderable item is on sale.
  var sale = {};
  products.forEach(function (p) { p.was = sale[p.id] || 0; p.sample = !p.img; });

  // The 58 wilayas (code, French, Arabic) for checkout.
  var wilayas = [
    [1,"Adrar","أدرار"],[2,"Chlef","الشلف"],[3,"Laghouat","الأغواط"],[4,"Oum El Bouaghi","أم البواقي"],[5,"Batna","باتنة"],
    [6,"Béjaïa","بجاية"],[7,"Biskra","بسكرة"],[8,"Béchar","بشار"],[9,"Blida","البليدة"],[10,"Bouira","البويرة"],
    [11,"Tamanrasset","تمنراست"],[12,"Tébessa","تبسة"],[13,"Tlemcen","تلمسان"],[14,"Tiaret","تيارت"],[15,"Tizi Ouzou","تيزي وزو"],
    [16,"Alger","الجزائر"],[17,"Djelfa","الجلفة"],[18,"Jijel","جيجل"],[19,"Sétif","سطيف"],[20,"Saïda","سعيدة"],
    [21,"Skikda","سكيكدة"],[22,"Sidi Bel Abbès","سيدي بلعباس"],[23,"Annaba","عنابة"],[24,"Guelma","قالمة"],[25,"Constantine","قسنطينة"],
    [26,"Médéa","المدية"],[27,"Mostaganem","مستغانم"],[28,"M'Sila","المسيلة"],[29,"Mascara","معسكر"],[30,"Ouargla","ورقلة"],
    [31,"Oran","وهران"],[32,"El Bayadh","البيض"],[33,"Illizi","إليزي"],[34,"Bordj Bou Arréridj","برج بوعريريج"],[35,"Boumerdès","بومرداس"],
    [36,"El Tarf","الطارف"],[37,"Tindouf","تندوف"],[38,"Tissemsilt","تيسمسيلت"],[39,"El Oued","الوادي"],[40,"Khenchela","خنشلة"],
    [41,"Souk Ahras","سوق أهراس"],[42,"Tipaza","تيبازة"],[43,"Mila","ميلة"],[44,"Aïn Defla","عين الدفلى"],[45,"Naâma","النعامة"],
    [46,"Aïn Témouchent","عين تموشنت"],[47,"Ghardaïa","غرداية"],[48,"Relizane","غليزان"],[49,"Timimoun","تيميمون"],[50,"Bordj Badji Mokhtar","برج باجي مختار"],
    [51,"Ouled Djellal","أولاد جلال"],[52,"Béni Abbès","بني عباس"],[53,"In Salah","عين صالح"],[54,"In Guezzam","عين قزام"],[55,"Touggourt","تقرت"],
    [56,"Djanet","جانت"],[57,"El M'Ghair","المغير"],[58,"El Meniaa","المنيعة"]
  ];

  // Sample locations. Replace names, addresses, phones and coordinates with the real stores.
  // lat/lng: right-click the store in Google Maps and copy the two numbers.
  var stores = [
    { id: "algiers", city: { en: "Algiers", ar: "الجزائر" },
      name: { en: "Abdellis Algiers Centre", ar: "عبدليس الجزائر الوسط" },
      address: { en: "[Add street address], Algiers", ar: "[أضف العنوان]، الجزائر" },
      phone: "+213 XX XX XX XX", lat: 36.7538, lng: 3.0588, sample: true },
    { id: "oran", city: { en: "Oran", ar: "وهران" },
      name: { en: "Abdellis Oran", ar: "عبدليس وهران" },
      address: { en: "[Add street address], Oran", ar: "[أضف العنوان]، وهران" },
      phone: "+213 XX XX XX XX", lat: 35.6969, lng: -0.6331, sample: true },
    { id: "constantine", city: { en: "Constantine", ar: "قسنطينة" },
      name: { en: "Abdellis Constantine", ar: "عبدليس قسنطينة" },
      address: { en: "[Add street address], Constantine", ar: "[أضف العنوان]، قسنطينة" },
      phone: "+213 XX XX XX XX", lat: 36.365, lng: 6.6147, sample: true },
    { id: "setif", city: { en: "Sétif", ar: "سطيف" },
      name: { en: "Abdellis Sétif", ar: "عبدليس سطيف" },
      address: { en: "[Add street address], Sétif", ar: "[أضف العنوان]، سطيف" },
      phone: "+213 XX XX XX XX", lat: 36.1898, lng: 5.4108, sample: true },
    { id: "annaba", city: { en: "Annaba", ar: "عنابة" },
      name: { en: "Abdellis Annaba", ar: "عبدليس عنابة" },
      address: { en: "[Add street address], Annaba", ar: "[أضف العنوان]، عنابة" },
      phone: "+213 XX XX XX XX", lat: 36.9, lng: 7.7667, sample: true }
  ];

  if (config.showSamples === false) products = products.filter(function (p) { return !p.sample; });
  if (config.showSampleStores === false) stores = stores.filter(function (s) { return !s.sample; });

  return { config: config, products: products, stores: stores, wilayas: wilayas };
})();
