/* ABDELLIS: shared behaviour (language, header/footer, animation, collection filters, stores). */
(function () {
  "use strict";
  var D = window.ABDELLIS, C = D.config, LS = "abdellis-lang";
  // Published products that have no variants yet (no colours) are not shown anywhere.
  D.products = D.products.filter(function (p) { return p.colors && p.colors.length; });
  var CCP_ON = !!(C.payments && C.payments.ccp && C.payments.ccp.enabled), CARD_ON = !!(C.payments && C.payments.card && C.payments.card.enabled);
  var HAS_STORES = D.stores.length > 0;
  function realVal(v) { return !!v && v.charAt(0) !== "["; }
  var BRAND = {
    id: "mamlakat-asaka", name: { ar: "مملكة أساكا", fr: "Mamlakat Asaka", en: "Mamlakat Asaka" },
    instagram: "https://www.instagram.com/mamelakate_asaka_16/", phones: ["0772 99 75 27", "0559 86 07 05"], lat: 36.66955, lng: 3.09508
  };
  var LANGS = ["ar", "fr", "en"];
  // First visit: French, or English when the browser is in English. Arabic stays one tap away and is remembered.
  var lang = /^en/i.test(navigator.language || "") ? "en" : "fr";
  try { var saved = localStorage.getItem(LS); if (LANGS.indexOf(saved) > -1) lang = saved; } catch (e) {}
  var DL = C.delivery || { home: 600, desk: 400, freeFrom: 9000, exchangeDays: 7 };

  /* ---------- Theme: auto (device) / light / dark ---------- */
  // Light by default; the button cycles light -> dark -> automatic (follows the device).
  var TS = "abdellis-theme", THEMES = ["light", "dark", "auto"], theme = "light";
  try { var st = localStorage.getItem(TS); if (THEMES.indexOf(st) > -1) theme = st; } catch (e) {}
  var TICON = {
    auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>',
    light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="currentColor"/></svg>'
  };
  function applyTheme() {
    var r = document.documentElement;
    if (theme === "auto") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", theme);
  }
  applyTheme();

  /* ---------- Text ---------- */
  var I = {
    en: {
      nav_home: "Home", nav_collection: "Collection", nav_stores: "Stores", nav_wholesale: "Wholesale",
      wa_short: "WhatsApp", lang_switch: "العربية", menu: "Menu",
      theme_auto: "Theme: automatic (follows your device)", theme_light: "Theme: light", theme_dark: "Theme: dark",
      wa_general: "Hello Abdelli’s! I have a question.",
      wa_wholesale: "Hello Abdelli’s! I'm interested in wholesale. Could you share your price list and minimum order?",
      wa_order: "Hello Abdelli’s! I'd like to order: {name} ({price}). Colour: {color}. Size: {size}\nWilaya: \nDelivery (home / desk): ",
      type_clog: "Clogs", qv_note: "Cash on delivery · 69 wilayas · Free size exchange within {days} days",
      d_t1: "Cash on delivery", d_p1: "Pay when your shoes arrive, in all 69 wilayas.",
      d_t2: "Delivery", d_p2: "Home {home} · Desk {desk} · Free from {free}.",
      d_t3: "Easy exchange", d_p3: "Wrong size? Free exchange within {days} days.",
      d_t4: "Try in store", d_p4: "Visit one of our stores and leave with your pair.",
      faq_title: "Questions families ask",
      q1: "How do I order?", a1: "Choose a model and your size, add it to your bag and order on the site: cash on delivery, CCP or BaridiMob. You can also send your order on WhatsApp. Either way, we call you to confirm before we ship.",
      q2: "How long does delivery take?", a2: "Usually 24–72 hours depending on your wilaya. With cash on delivery, you pay the delivery agent when you receive your order; with CCP or BaridiMob, you pay before shipping.",
      q3: "What if the size doesn't fit?", a3: "Exchange it for free within {days} days, as long as the shoes are unworn and in their box. You can also exchange in any of our stores.",
      q4: "Do you sell wholesale?", a4: "Yes. Shop owners can ask for our price list and minimum order on WhatsApp. Authorised partners receive Abdelli’s marketing material.",
      sz_title: "Size guide", sz_sub: "Measure the foot from heel to longest toe, then choose the size. Between two sizes? Take the larger one.",
      sz_eu: "EU size", sz_cm: "Foot length (cm)",
      v_view: "Quick view", v_prev: "Previous shoe", v_next: "Next shoe", v_close: "Close", v_of: "{a} of {b}", v_pick: "Choose a size",
      wa_store: "Hello Abdelli’s! I'm contacting the {store} store.",
      h_eyebrow: "Proudly Algerian · Three generations",
      h_title: "Algerian craft. <em>Every step.</em>",
      h_sub: "Locally made and carefully selected imported footwear for the whole family, in our stores and for wholesale partners.",
      h_cta1: "Shop the collection", h_cta2: "Order on WhatsApp",
      tag1: "Made locally", tag2: "Imported picks",
      st_gen: "Generations", st_stores: "Stores", st_items: "Wilayas",
      m_proud: "Proudly Algerian",
      cat_all: "All", cat_men: "Men", cat_women: "Women", cat_kids: "Kids",
      type_sneaker: "Sneakers", type_boot: "Boots", type_loafer: "Loafers", type_sandal: "Sandals",
      o_local: "Made locally", o_import: "Imported",
      s_eyebrow: "Our story", s_title: "From grandfather's hands to a new generation",
      s_sub: "A family shoe business with deep roots in traditional craftsmanship, growing for a new generation of customers.",
      s1_t: "The grandfather", s1_p: "It started with a workbench, a few tools and a promise: make shoes an Algerian family can trust.",
      s2_t: "The father", s2_p: "He carried the craft forward and made it grow, keeping the doors open in good seasons and hard ones.",
      s3_t: "The grandchildren", s3_p: "Now it's our turn. The same pride, new ideas and a new way of serving you.",
      sh_title: "Shoes for the whole family", sh_go: "Shop now",
      f_title: "Popular right now", f_all: "See all styles",
      w_title: "Why families choose Abdelli’s",
      w1_t: "Made locally", w1_p: "Shoes assembled in our own workshop with real attention to comfort and durability.",
      w2_t: "Selected imports", w2_p: "A curated range of imported styles that completes every season.",
      w3_t: "Retail and wholesale", w3_p: "Walk into a store, or order for your own shop. We deliver larger orders.",
      sx_title: "Find a store near you", sx_p: "Visit us, try the shoes on and take them home the same day.", sx_cta: "See all stores",
      ws_title: "Own a shop? Let's work together.", ws_p: "Ask for our price list, minimum order and delivery options.", ws_cta: "Ask about wholesale",
      ft_tag: "Proudly Algerian. From our family to yours.", ft_explore: "Explore", ft_contact: "Contact",
      ft_fb: "Follow us on Facebook", ft_phone: "Phone / WhatsApp", ft_copy: "Copy", ft_copied: "Copied",
      ft_rights: "© Abdelli’s. All rights reserved.",
      c_title: "The collection", c_sub: "Filter by what you need, add to your bag and pay your way: cash on delivery or CCP / BaridiMob.", c_subo: "Filter by what you need, add to your bag and pay cash on delivery.",
      c_notice: "Items with photos are real stock. Illustrated items are samples until their photos are added.",
      f_search: "Search", f_search_ph: "Search by name", f_cat: "Category", f_type: "Type", f_origin: "Origin",
      f_color: "Colour", f_size: "Size", f_price: "Max price", f_sort: "Sort by", f_reset: "Reset filters", f_filters: "Filters",
      sort_feat: "Featured", sort_low: "Price: low to high", sort_high: "Price: high to low",
      c_count: "{n} styles", c_empty: "No shoes match these filters.",
      c_black: "Black", c_brown: "Brown", c_white: "White", c_red: "Red", c_navy: "Navy", c_tan: "Tan", c_grey: "Grey", c_green: "Green",
      order: "Order on WhatsApp", tag_new: "New", tag_best: "Best seller",
      ps_title: "Our stores", ps_sub: "Visit us, try the shoes on and take them home.",
      ps_all: "All cities", ps_open: "Open in Google Maps", ps_dir: "Directions", ps_msg: "Message this store", ps_none: "Our store addresses are coming soon. Message us on WhatsApp and we will tell you where to find us.", ps_ask: "Ask on WhatsApp",
      ps_addr: "Address", ps_hours: "Hours", ps_phone: "Phone", ps_sample: "Sample", ps_hours_val: "Sat – Thu · 09:00 – 20:00",
      ps_map: "Map of {store}"
    },
    ar: {
      nav_home: "الرئيسية", nav_collection: "المجموعة", nav_stores: "المحلات", nav_wholesale: "الجملة",
      wa_short: "واتساب", lang_switch: "Français", menu: "القائمة",
      theme_auto: "المظهر: تلقائي (حسب جهازك)", theme_light: "المظهر: فاتح", theme_dark: "المظهر: داكن",
      wa_general: "السلام عليكم عبدلي’ز للأحذية، لدي سؤال.",
      wa_wholesale: "السلام عليكم عبدلي’ز للأحذية، أنا مهتم بالشراء بالجملة. هل يمكنكم إرسال قائمة الأسعار وأدنى كمية للطلب؟",
      wa_order: "السلام عليكم عبدلي’ز للأحذية، أريد طلب: {name} ({price}). اللون: {color}. المقاس: {size}\nالولاية: \nالتوصيل (للمنزل / للمكتب): ",
      type_clog: "سابو", qv_note: "الدفع عند الاستلام · 69 ولاية · تبديل المقاس مجانا خلال {days} أيام",
      d_t1: "الدفع عند الاستلام", d_p1: "ادفع عند وصول حذائك، في كل الولايات الـ69.",
      d_t2: "التوصيل", d_p2: "للمنزل {home} · للمكتب {desk} · مجاني ابتداء من {free}.",
      d_t3: "تبديل سهل", d_p3: "المقاس غير مناسب؟ تبديل مجاني خلال {days} أيام.",
      d_t4: "جرّب في المحل", d_p4: "زر أحد محلاتنا وخذ حذاءك معك.",
      faq_title: "أسئلة العائلات",
      q1: "كيف أطلب؟", a1: "اختر الموديل والمقاس، أضفه إلى السلة واطلب من الموقع: الدفع عند الاستلام أو CCP أو BaridiMob. ويمكنك أيضاً إرسال طلبك عبر واتساب. في الحالتين نتصل بك لتأكيد الطلب قبل الشحن.",
      q2: "كم يستغرق التوصيل؟", a2: "عادة من 24 إلى 72 ساعة حسب الولاية. عند الدفع عند الاستلام تدفع لعامل التوصيل عند استلام الطلب، وعند الدفع عبر CCP أو بريدي موب تدفع قبل الشحن.",
      q3: "ماذا لو لم يناسبني المقاس؟", a3: "يمكنك التبديل مجانا خلال {days} أيام إذا كان الحذاء غير ملبوس وفي علبته، أو في أي محل من محلاتنا.",
      q4: "هل تبيعون بالجملة؟", a4: "نعم. يمكن لأصحاب المحلات طلب قائمة الأسعار وأدنى كمية عبر واتساب. الشركاء المعتمدون يحصلون على مواد عبدلي’ز التسويقية.",
      sz_title: "دليل المقاسات", sz_sub: "قس القدم من الكعب إلى أطول إصبع ثم اختر المقاس. بين مقاسين؟ خذ الأكبر.",
      sz_eu: "المقاس الأوروبي", sz_cm: "طول القدم (سم)",
      v_view: "عرض سريع", v_prev: "الحذاء السابق", v_next: "الحذاء التالي", v_close: "إغلاق", v_of: "{a} من {b}", v_pick: "اختر المقاس",
      wa_store: "السلام عليكم، أتواصل بخصوص محل {store}.",
      h_eyebrow: "فخر جزائري · ثلاثة أجيال",
      h_title: "حرفة جزائرية في <em>كل خطوة.</em>",
      h_sub: "أحذية مصنوعة محليا وموديلات مستوردة مختارة بعناية لكل العائلة، في محلاتنا وللشركاء بالجملة.",
      h_cta1: "تصفح المجموعة", h_cta2: "اطلب عبر واتساب",
      tag1: "صناعة محلية", tag2: "موديلات مستوردة",
      st_gen: "أجيال", st_stores: "محلات", st_items: "ولاية",
      m_proud: "فخر جزائري",
      cat_all: "الكل", cat_men: "رجال", cat_women: "نساء", cat_kids: "أطفال",
      type_sneaker: "أحذية رياضية", type_boot: "أحذية عالية", type_loafer: "موكاسين", type_sandal: "صنادل",
      o_local: "صناعة محلية", o_import: "مستورد",
      s_eyebrow: "قصتنا", s_title: "من يدي الجد إلى جيل جديد",
      s_sub: "مؤسسة عائلية متجذرة في الحرفة التقليدية، تنمو اليوم لخدمة جيل جديد من الزبائن.",
      s1_t: "الجد", s1_p: "بدأ كل شيء بطاولة عمل وبعض الأدوات ووعد: أحذية تثق بها العائلة الجزائرية.",
      s2_t: "الأب", s2_p: "حمل الحرفة وطورها، وأبقى أبوابه مفتوحة في المواسم الجيدة والصعبة.",
      s3_t: "الأحفاد", s3_p: "والآن حان دورنا. نفس الفخر، وأفكار جديدة، وطريقة جديدة لخدمتكم.",
      sh_title: "أحذية لكل أفراد العائلة", sh_go: "تسوق الآن",
      f_title: "الأكثر طلبا الآن", f_all: "عرض كل الموديلات",
      w_title: "لماذا تختار العائلات عبدلي’ز",
      w1_t: "صناعة محلية", w1_p: "أحذية تُجمَّع في ورشتنا مع اهتمام حقيقي بالراحة والمتانة.",
      w2_t: "واردات مختارة", w2_p: "تشكيلة مستوردة منتقاة تكمّل كل موسم.",
      w3_t: "تجزئة وجملة", w3_p: "زوروا أحد محلاتنا، أو اطلبوا لمحلكم. نوصل الطلبيات الكبيرة.",
      sx_title: "اعثر على أقرب محل", sx_p: "زورونا، جربوا الأحذية، وخذوها معكم في نفس اليوم.", sx_cta: "كل المحلات",
      ws_title: "تملك محلا؟ لنعمل معا.", ws_p: "اطلب قائمة الأسعار وأدنى كمية للطلب وخيارات التوصيل.", ws_cta: "اسأل عن الجملة",
      ft_tag: "فخر جزائري. من عائلتنا إلى عائلتكم.", ft_explore: "تصفح", ft_contact: "اتصل بنا",
      ft_fb: "تابعونا على فيسبوك", ft_phone: "الهاتف / واتساب", ft_copy: "نسخ", ft_copied: "تم النسخ",
      ft_rights: "© عبدلي’ز للأحذية. جميع الحقوق محفوظة.",
      c_title: "المجموعة", c_sub: "اختر ما يناسبك، أضفه إلى السلة وادفع كما تريد: عند الاستلام أو عبر CCP / بريدي موب.", c_subo: "اختر ما يناسبك، أضفه إلى السلة وادفع نقدا عند الاستلام.",
      c_notice: "الموديلات المصورة متوفرة فعلا. الموديلات المرسومة تجريبية إلى حين إضافة صورها.",
      f_search: "بحث", f_search_ph: "ابحث بالاسم", f_cat: "الفئة", f_type: "النوع", f_origin: "المصدر",
      f_color: "اللون", f_size: "المقاس", f_price: "أقصى سعر", f_sort: "ترتيب حسب", f_reset: "إعادة الضبط", f_filters: "التصفية",
      sort_feat: "الأبرز", sort_low: "السعر: من الأقل", sort_high: "السعر: من الأعلى",
      c_count: "{n} موديل", c_empty: "لا توجد أحذية تطابق هذه الخيارات.",
      c_black: "أسود", c_brown: "بني", c_white: "أبيض", c_red: "أحمر", c_navy: "كحلي", c_tan: "بيج", c_grey: "رمادي", c_green: "أخضر",
      order: "اطلب عبر واتساب", tag_new: "جديد", tag_best: "الأكثر مبيعا",
      ps_title: "محلاتنا", ps_sub: "زورونا، جربوا الأحذية، وخذوها معكم.",
      ps_all: "كل المدن", ps_open: "افتح في خرائط جوجل", ps_dir: "الاتجاهات", ps_msg: "راسل هذا المحل", ps_none: "عناوين محلاتنا ستُضاف قريبا. راسلونا عبر واتساب وسنخبركم بأقرب محل.", ps_ask: "اسألونا عبر واتساب",
      ps_addr: "العنوان", ps_hours: "ساعات العمل", ps_phone: "الهاتف", ps_sample: "تجريبي", ps_hours_val: "السبت – الخميس · 09:00 – 20:00",
      ps_map: "خريطة {store}"
    },
    fr: {
      nav_home: "Accueil", nav_collection: "Collection", nav_stores: "Magasins", nav_wholesale: "Gros",
      wa_short: "WhatsApp", lang_switch: "English", menu: "Menu",
      theme_auto: "Thème : automatique (selon votre appareil)", theme_light: "Thème : clair", theme_dark: "Thème : sombre",
      wa_general: "Bonjour Abdelli’s ! J'ai une question.",
      wa_wholesale: "Bonjour Abdelli’s ! Je suis intéressé(e) par la vente en gros. Pouvez-vous m'envoyer votre liste de prix et la quantité minimum ?",
      wa_order: "Bonjour Abdelli’s ! Je souhaite commander : {name} ({price}). Couleur : {color}. Pointure : {size}\nWilaya : \nLivraison (domicile / bureau) : ",
      v_view: "Aperçu", v_prev: "Modèle précédent", v_next: "Modèle suivant", v_close: "Fermer", v_of: "{a} sur {b}", v_pick: "Choisir la pointure",
      wa_store: "Bonjour Abdelli’s ! Je contacte le magasin {store}.",
      h_eyebrow: "Fièrement algérien · Trois générations",
      h_title: "Savoir-faire algérien. <em>À chaque pas.</em>",
      h_sub: "Des chaussures fabriquées localement et des modèles importés sélectionnés pour toute la famille, en magasin et pour nos partenaires grossistes.",
      h_cta1: "Voir la collection", h_cta2: "Commander sur WhatsApp",
      tag1: "Fabrication locale", tag2: "Sélection importée",
      st_gen: "Générations", st_stores: "Magasins", st_items: "Wilayas",
      m_proud: "Fièrement algérien",
      cat_all: "Tous", cat_men: "Homme", cat_women: "Femme", cat_kids: "Enfant",
      type_sneaker: "Baskets", type_boot: "Bottes", type_loafer: "Mocassins", type_sandal: "Sandales", type_clog: "Sabots",
      o_local: "Fabrication locale", o_import: "Importé",
      s_eyebrow: "Notre histoire", s_title: "Des mains du grand-père à une nouvelle génération",
      s_sub: "Une entreprise familiale de chaussures, enracinée dans l'artisanat et tournée vers une nouvelle génération de clients.",
      s1_t: "Le grand-père", s1_p: "Tout a commencé avec un établi, quelques outils et une promesse : des chaussures dignes de la confiance des familles algériennes.",
      s2_t: "Le père", s2_p: "Il a perpétué le métier et l'a fait grandir, en gardant les portes ouvertes dans les bonnes saisons comme dans les difficiles.",
      s3_t: "Les petits-enfants", s3_p: "C'est maintenant notre tour. La même fierté, de nouvelles idées et une nouvelle façon de vous servir.",
      sh_title: "Des chaussures pour toute la famille", sh_go: "Découvrir",
      f_title: "Les plus demandés", f_all: "Tous les modèles",
      w_title: "Pourquoi les familles choisissent Abdelli’s",
      w1_t: "Fabrication locale", w1_p: "Des chaussures assemblées dans notre atelier, avec une vraie attention au confort et à la solidité.",
      w2_t: "Imports sélectionnés", w2_p: "Une sélection de modèles importés qui complète chaque saison.",
      w3_t: "Détail et gros", w3_p: "Passez en magasin ou commandez pour votre boutique. Nous livrons les grandes commandes.",
      sx_title: "Trouvez un magasin près de chez vous", sx_p: "Venez essayer et repartez avec vos chaussures le jour même.", sx_cta: "Tous les magasins",
      ws_title: "Vous avez une boutique ? Travaillons ensemble.", ws_p: "Demandez notre liste de prix, la quantité minimum et les options de livraison.", ws_cta: "Infos vente en gros",
      ft_tag: "Fièrement algérien. De notre famille à la vôtre.", ft_explore: "Explorer", ft_contact: "Contact",
      ft_fb: "Suivez-nous sur Facebook", ft_phone: "Téléphone / WhatsApp", ft_copy: "Copier", ft_copied: "Copié",
      ft_rights: "© Abdelli’s. Tous droits réservés.",
      c_title: "La collection", c_sub: "Filtrez, ajoutez au panier et payez comme vous voulez : à la livraison ou par CCP / BaridiMob.", c_subo: "Filtrez, ajoutez au panier et payez en espèces à la livraison.",
      c_notice: "Les modèles avec photo sont en stock. Les modèles illustrés sont des exemples en attendant leurs photos.",
      f_search: "Recherche", f_search_ph: "Rechercher un modèle", f_cat: "Catégorie", f_type: "Type", f_origin: "Origine",
      f_color: "Couleur", f_size: "Pointure", f_price: "Prix max", f_sort: "Trier par", f_reset: "Réinitialiser", f_filters: "Filtres",
      sort_feat: "En vedette", sort_low: "Prix croissant", sort_high: "Prix décroissant",
      c_count: "{n} modèles", c_empty: "Aucun modèle ne correspond à ces filtres.",
      c_black: "Noir", c_brown: "Marron", c_white: "Blanc", c_red: "Rouge", c_navy: "Marine", c_tan: "Beige", c_grey: "Gris", c_green: "Vert",
      order: "Commander sur WhatsApp", tag_new: "Nouveau", tag_best: "Best-seller",
      ps_title: "Nos magasins", ps_sub: "Venez essayer et repartez avec vos chaussures.",
      ps_all: "Toutes les villes", ps_open: "Ouvrir dans Google Maps", ps_dir: "Itinéraire", ps_msg: "Écrire à ce magasin", ps_none: "Les adresses de nos magasins arrivent bientôt. Écrivez-nous sur WhatsApp et nous vous indiquerons le plus proche.", ps_ask: "Demander sur WhatsApp",
      ps_addr: "Adresse", ps_hours: "Horaires", ps_phone: "Téléphone", ps_sample: "Exemple", ps_hours_val: "Sam – Jeu · 09h00 – 20h00",
      ps_map: "Carte de {store}",
      qv_note: "Paiement à la livraison · 69 wilayas · Échange de pointure gratuit sous {days} jours",
      d_t1: "Paiement à la livraison", d_p1: "Payez à la réception, dans les 69 wilayas.",
      d_t2: "Livraison", d_p2: "Domicile {home} · Bureau {desk} · Offerte dès {free}.",
      d_t3: "Échange facile", d_p3: "Mauvaise pointure ? Échange gratuit sous {days} jours.",
      d_t4: "Essayez en magasin", d_p4: "Passez dans l'un de nos magasins et repartez avec votre paire.",
      faq_title: "Les questions des familles",
      q1: "Comment commander ?", a1: "Choisissez un modèle et votre pointure, ajoutez-le au panier et commandez sur le site : paiement à la livraison, CCP ou BaridiMob. Vous pouvez aussi envoyer votre commande sur WhatsApp. Dans les deux cas, nous vous appelons pour confirmer avant l'envoi.",
      q2: "Quel est le délai de livraison ?", a2: "Généralement 24 à 72 heures selon la wilaya. En paiement à la livraison, vous payez le livreur à la réception ; par CCP ou BaridiMob, vous payez avant l'expédition.",
      q3: "Et si la pointure ne va pas ?", a3: "Échange gratuit sous {days} jours si les chaussures n'ont pas été portées et sont dans leur boîte. L'échange est aussi possible dans nos magasins.",
      q4: "Vendez-vous en gros ?", a4: "Oui. Les commerçants peuvent demander notre liste de prix et la quantité minimum sur WhatsApp. Les partenaires agréés reçoivent les supports marketing Abdelli’s.",
      sz_title: "Guide des pointures", sz_sub: "Mesurez le pied du talon au plus long orteil, puis choisissez la pointure. Entre deux pointures ? Prenez la plus grande.",
      sz_eu: "Pointure EU", sz_cm: "Longueur du pied (cm)"
    }
  };
  /* ---------- Text: shop (menu, bag, checkout) ---------- */
  var I2 = {
    en: {
      ann1: "Free delivery from {free} · All 69 wilayas", ann2: "Pay cash on delivery or by CCP / BaridiMob transfer", ann2o: "Pay cash on delivery, no card needed", ann2c: "Pay cash on delivery, by CCP / BaridiMob, or by card", ann3: "Free size exchange within {days} days",
      nav_new: "New arrivals", nav_women: "Women", nav_men: "Men", nav_kids: "Kids", nav_sale: "Sale",
      mm_types: "Shop by type", mm_more: "Highlights", mm_all: "Shop all {cat}", mm_new: "New arrivals", mm_best: "Best sellers", mm_sale: "On sale", mm_local: "Made locally", mm_size: "Size guide", mm_promo: "New season",
      search: "Search", search_ph: "Search shoes, e.g. clogs, boots…", search_go: "Search",
      bag: "Bag", bag_title: "Your bag", bag_empty: "Your bag is empty.", bag_empty_cta: "Start shopping", bag_sub: "Subtotal",
      bag_ship_note: "Delivery fee is calculated at checkout.", bag_free_left: "You're {amt} away from free delivery", bag_free_ok: "You've unlocked free delivery!",
      bag_checkout: "Checkout", bag_continue: "Continue shopping", bag_remove: "Remove", bag_minus: "Decrease quantity", bag_plus: "Increase quantity", bag_added: "Added to your bag",
      add: "Add to bag", choose: "Choose size", need_size: "Please choose a size first.", qv_ship: "Delivery in 24–72 h to all 69 wilayas", qv_pay: "Cash on delivery · CCP / BaridiMob transfer", qv_payo: "Pay cash on delivery", qv_payc: "Cash on delivery · CCP / BaridiMob · Card", qv_or: "or",
      tag_sale: "Sale", f_offers: "Offers", f_sale: "On sale", f_new: "New arrivals", crumb_home: "Home", c_size: "Size", c_color: "Colour",
      co_title: "Checkout", co_contact: "Your details", co_name: "Full name", co_phone: "Phone number", co_phone_hint: "05, 06 or 07 followed by 8 digits",
      co_ship: "Delivery", co_wilaya: "Wilaya", co_wilaya_ph: "Choose your wilaya", co_commune: "Commune", co_addr: "Address", co_addr_ph: "Street, building, landmark",
      co_home: "Home delivery", co_home_p: "To your door, 24–72 h", co_desk: "Stop desk", co_desk_p: "Pick up at the carrier office near you",
      co_pay: "Payment", co_cod: "Cash on delivery", co_cod_p: "Pay the delivery agent when you receive your order.",
      co_ccp: "CCP / BaridiMob transfer", co_ccp_p: "Transfer the total, then send us the receipt on WhatsApp. We ship as soon as it arrives.",
      co_card: "CIB / Edahabia card", co_card_p: "Pay online with your bank card.", co_soon: "Coming soon",
      co_note: "Note for us (optional)", co_summary: "Order summary", co_fee: "Delivery", co_free: "Free", co_tbd: "Choose a wilaya", co_total: "Total",
      co_place: "Place order", co_secure: "We call to confirm every order before shipping.", co_err: "Please check the highlighted fields.", co_edit: "Edit bag",
      ok_title: "Thank you, {name}!", ok_sub: "Order {id} is ready. Last step: send it to us on WhatsApp so we can confirm it.",
      ok_send: "Send my order on WhatsApp", ok_ccp_t: "Pay by CCP / BaridiMob", ok_ccp_p: "Transfer {total} to this account, then send the receipt photo in the same WhatsApp chat.",
      ok_holder: "Account holder", ok_acc: "CCP account", ok_key: "Key", ok_rip: "RIP (BaridiMob)", ok_cod: "You'll pay {total} in cash when your order arrives.", ok_back: "Back to the shop", ok_fill: "to be completed", ok_msg: "See the order message (copy it if WhatsApp doesn't open)",
      m_hello: "Hello Abdelli’s! New order {id}", m_track: "Order page", v_photo: "Photo {n}", m_items: "Items", m_pay: "Payment", m_del: "Delivery method",
      soon: "Coming soon", soon_p: "This model is in preparation. Ask us on WhatsApp and we'll tell you as soon as it's in stock.", notify: "Tell me when it's available",
      so: "Sold out", so_note: "Crossed-out sizes are sold out", so_p: "This model is out of stock for now. Ask us on WhatsApp and we'll tell you when it's back.", ask: "Order on WhatsApp to ask", wa_ask: "Hello Abdelli’s! Is {name} available? When will it be back in stock?", max_stock: "Only {n} in stock for this size.",
      br_see: "See all Abdelli’s shoes", br_by: "A brand of Abdelli’s", br_call: "Call {n}", br_ig: "Instagram", br_map: "Google Maps", br_wa: "WhatsApp", br_sub: "Shoes from our Bazar Boukhari shop in Algiers.", br_addr: "Bazar Boukhari, Algiers", br_empty: "New models are coming soon.",
      wa_notify: "Hello Abdelli’s! I'm interested in {name}. Please tell me when it's available.",
      co_terms: 'I accept the <a href="legal.html#cgv" target="_blank" rel="noopener">terms of sale</a> and the <a href="legal.html#livraison" target="_blank" rel="noopener">delivery and returns policy</a>.',
      ft_legal: "Legal notice", ft_cgv: "Terms of sale", ft_ship: "Delivery & returns", ft_privacy: "Privacy", ft_info: "Information", ft_reg: "RC {rc} · NIF {nif}",
      lg_title: "Legal information", m_site: "Website", nf_title: "This page took another path", nf_p: "The page you are looking for doesn't exist or has moved.", nf_home: "Back to home"
    },
    ar: {
      ann1: "توصيل مجاني ابتداء من {free} · كل الولايات الـ69", ann2: "الدفع عند الاستلام أو عبر تحويل CCP / بريدي موب", ann2o: "الدفع نقدا عند الاستلام", ann2c: "الدفع عند الاستلام، أو عبر CCP / بريدي موب، أو بالبطاقة", ann3: "تبديل المقاس مجانا خلال {days} أيام",
      nav_new: "وصل حديثا", nav_women: "نساء", nav_men: "رجال", nav_kids: "أطفال", nav_sale: "تخفيضات",
      mm_types: "تسوق حسب النوع", mm_more: "مختارات", mm_all: "كل أحذية {cat}", mm_new: "وصل حديثا", mm_best: "الأكثر مبيعا", mm_sale: "تخفيضات", mm_local: "صناعة محلية", mm_size: "دليل المقاسات", mm_promo: "موسم جديد",
      search: "بحث", search_ph: "ابحث عن حذاء، مثلا: سابو، أحذية عالية…", search_go: "بحث",
      bag: "السلة", bag_title: "سلتك", bag_empty: "سلتك فارغة.", bag_empty_cta: "ابدأ التسوق", bag_sub: "المجموع الفرعي",
      bag_ship_note: "يُحسب سعر التوصيل عند إتمام الطلب.", bag_free_left: "بقي {amt} للحصول على توصيل مجاني", bag_free_ok: "مبروك! التوصيل مجاني.",
      bag_checkout: "إتمام الطلب", bag_continue: "مواصلة التسوق", bag_remove: "حذف", bag_minus: "إنقاص الكمية", bag_plus: "زيادة الكمية", bag_added: "تمت الإضافة إلى السلة",
      add: "أضف إلى السلة", choose: "اختر المقاس", need_size: "يرجى اختيار المقاس أولا.", qv_ship: "توصيل خلال 24–72 ساعة إلى كل الولايات الـ69", qv_pay: "الدفع عند الاستلام · تحويل CCP / بريدي موب", qv_payo: "الدفع نقدا عند الاستلام", qv_payc: "الدفع عند الاستلام · CCP / بريدي موب · بطاقة", qv_or: "أو",
      tag_sale: "تخفيض", f_offers: "العروض", f_sale: "تخفيضات", f_new: "وصل حديثا", crumb_home: "الرئيسية", c_size: "المقاس", c_color: "اللون",
      co_title: "إتمام الطلب", co_contact: "معلوماتك", co_name: "الاسم الكامل", co_phone: "رقم الهاتف", co_phone_hint: "05 أو 06 أو 07 متبوعا بـ8 أرقام",
      co_ship: "التوصيل", co_wilaya: "الولاية", co_wilaya_ph: "اختر ولايتك", co_commune: "البلدية", co_addr: "العنوان", co_addr_ph: "الشارع، العمارة، معلم قريب",
      co_home: "التوصيل للمنزل", co_home_p: "إلى باب بيتك خلال 24–72 ساعة", co_desk: "التوصيل للمكتب", co_desk_p: "استلم من مكتب شركة التوصيل القريب منك",
      co_pay: "الدفع", co_cod: "الدفع عند الاستلام", co_cod_p: "ادفع لعامل التوصيل عند استلام طلبك.",
      co_ccp: "تحويل CCP / بريدي موب", co_ccp_p: "حوّل المبلغ الإجمالي ثم أرسل لنا الوصل عبر واتساب. نشحن طلبك فور استلامه.",
      co_card: "بطاقة CIB / الذهبية", co_card_p: "ادفع عبر الإنترنت ببطاقتك البنكية.", co_soon: "قريبا",
      co_note: "ملاحظة (اختياري)", co_summary: "ملخص الطلب", co_fee: "التوصيل", co_free: "مجاني", co_tbd: "اختر الولاية", co_total: "المجموع",
      co_place: "تأكيد الطلب", co_secure: "نتصل بك لتأكيد كل طلب قبل الشحن.", co_err: "يرجى التحقق من الخانات المحددة.", co_edit: "تعديل السلة",
      ok_title: "شكرا {name}!", ok_sub: "طلبك {id} جاهز. الخطوة الأخيرة: أرسله لنا عبر واتساب لنؤكده.",
      ok_send: "أرسل طلبي عبر واتساب", ok_ccp_t: "الدفع عبر CCP / بريدي موب", ok_ccp_p: "حوّل {total} إلى هذا الحساب، ثم أرسل صورة الوصل في نفس محادثة واتساب.",
      ok_holder: "صاحب الحساب", ok_acc: "حساب CCP", ok_key: "المفتاح", ok_rip: "RIP (بريدي موب)", ok_cod: "ستدفع {total} نقدا عند وصول طلبك.", ok_back: "العودة إلى المتجر", ok_fill: "يُستكمل لاحقا", ok_msg: "عرض نص الطلب (انسخه إذا لم يفتح واتساب)",
      m_hello: "السلام عليكم عبدلي’ز للأحذية، طلب جديد {id}", m_track: "صفحة الطلب", v_photo: "الصورة {n}", m_items: "المنتجات", m_pay: "طريقة الدفع", m_del: "طريقة التوصيل",
      soon: "قريبا", soon_p: "هذا الموديل قيد التحضير. راسلنا عبر واتساب وسنخبرك فور توفره.", notify: "أخبروني عند توفره",
      so: "نفدت", so_note: "المقاسات المشطوبة نفدت", so_p: "هذا الموديل غير متوفر حاليا. راسلنا عبر واتساب وسنخبرك عند توفره.", ask: "اطلب عبر واتساب للاستفسار", wa_ask: "السلام عليكم عبدلي’ز للأحذية، هل {name} متوفر؟ ومتى سيتوفر من جديد؟", max_stock: "المتوفر {n} فقط من هذا المقاس.",
      br_see: "شاهد كل أحذية عبدلي’ز", br_by: "علامة من عبدلي’ز", br_call: "اتصل {n}", br_ig: "إنستغرام", br_map: "خرائط جوجل", br_wa: "واتساب", br_sub: "أحذية من محلنا في بازار بوخاري بالجزائر العاصمة.", br_addr: "بازار بوخاري، الجزائر", br_empty: "موديلات جديدة قريبا.",
      wa_notify: "السلام عليكم عبدلي’ز للأحذية، أنا مهتم بـ {name}. أرجو إخباري عند توفره.",
      co_terms: 'أوافق على <a href="legal.html#cgv" target="_blank" rel="noopener">شروط البيع</a> و<a href="legal.html#livraison" target="_blank" rel="noopener">سياسة التوصيل والإرجاع</a>.',
      ft_legal: "البيانات القانونية", ft_cgv: "شروط البيع", ft_ship: "التوصيل والإرجاع", ft_privacy: "الخصوصية", ft_info: "معلومات", ft_reg: "س.ت {rc} · ر.ج {nif}",
      lg_title: "معلومات قانونية", m_site: "الموقع", nf_title: "هذه الصفحة سلكت طريقا آخر", nf_p: "الصفحة التي تبحث عنها غير موجودة أو تم نقلها.", nf_home: "العودة إلى الرئيسية"
    },
    fr: {
      ann1: "Livraison offerte dès {free} · 69 wilayas", ann2: "Paiement à la livraison ou par virement CCP / BaridiMob", ann2o: "Paiement en espèces à la livraison", ann2c: "Paiement à la livraison, par CCP / BaridiMob ou par carte", ann3: "Échange de pointure gratuit sous {days} jours",
      nav_new: "Nouveautés", nav_women: "Femme", nav_men: "Homme", nav_kids: "Enfant", nav_sale: "Promos",
      mm_types: "Par type", mm_more: "À la une", mm_all: "Tout voir · {cat}", mm_new: "Nouveautés", mm_best: "Meilleures ventes", mm_sale: "En promo", mm_local: "Fabrication locale", mm_size: "Guide des pointures", mm_promo: "Nouvelle saison",
      search: "Recherche", search_ph: "Rechercher : sabots, bottes…", search_go: "Rechercher",
      bag: "Panier", bag_title: "Votre panier", bag_empty: "Votre panier est vide.", bag_empty_cta: "Commencer mes achats", bag_sub: "Sous-total",
      bag_ship_note: "Les frais de livraison sont calculés à la commande.", bag_free_left: "Plus que {amt} pour la livraison offerte", bag_free_ok: "Livraison offerte débloquée !",
      bag_checkout: "Commander", bag_continue: "Continuer mes achats", bag_remove: "Retirer", bag_minus: "Diminuer la quantité", bag_plus: "Augmenter la quantité", bag_added: "Ajouté au panier",
      add: "Ajouter au panier", choose: "Choisir la pointure", need_size: "Choisissez d'abord une pointure.", qv_ship: "Livraison en 24–72 h dans les 69 wilayas", qv_pay: "À la livraison · Virement CCP / BaridiMob", qv_payo: "Paiement à la livraison", qv_payc: "À la livraison · CCP / BaridiMob · Carte", qv_or: "ou",
      tag_sale: "Promo", f_offers: "Offres", f_sale: "En promo", f_new: "Nouveautés", crumb_home: "Accueil", c_size: "Pointure", c_color: "Couleur",
      co_title: "Commande", co_contact: "Vos coordonnées", co_name: "Nom complet", co_phone: "Téléphone", co_phone_hint: "05, 06 ou 07 suivi de 8 chiffres",
      co_ship: "Livraison", co_wilaya: "Wilaya", co_wilaya_ph: "Choisissez votre wilaya", co_commune: "Commune", co_addr: "Adresse", co_addr_ph: "Rue, bâtiment, point de repère",
      co_home: "À domicile", co_home_p: "Chez vous en 24–72 h", co_desk: "Stop desk", co_desk_p: "Retrait au bureau du transporteur le plus proche",
      co_pay: "Paiement", co_cod: "Paiement à la livraison", co_cod_p: "Payez le livreur à la réception de votre commande.",
      co_ccp: "Virement CCP / BaridiMob", co_ccp_p: "Virez le total puis envoyez-nous le reçu sur WhatsApp. Expédition dès réception.",
      co_card: "Carte CIB / Edahabia", co_card_p: "Payez en ligne avec votre carte bancaire.", co_soon: "Bientôt",
      co_note: "Note (facultatif)", co_summary: "Récapitulatif", co_fee: "Livraison", co_free: "Offerte", co_tbd: "Choisissez une wilaya", co_total: "Total",
      co_place: "Valider la commande", co_secure: "Nous appelons pour confirmer chaque commande avant l'envoi.", co_err: "Vérifiez les champs en rouge.", co_edit: "Modifier le panier",
      ok_title: "Merci, {name} !", ok_sub: "Votre commande {id} est prête. Dernière étape : envoyez-la-nous sur WhatsApp pour la confirmer.",
      ok_send: "Envoyer ma commande sur WhatsApp", ok_ccp_t: "Payer par CCP / BaridiMob", ok_ccp_p: "Virez {total} sur ce compte, puis envoyez la photo du reçu dans la même conversation WhatsApp.",
      ok_holder: "Titulaire", ok_acc: "Compte CCP", ok_key: "Clé", ok_rip: "RIP (BaridiMob)", ok_cod: "Vous paierez {total} en espèces à la livraison.", ok_back: "Retour à la boutique", ok_fill: "à compléter", ok_msg: "Voir le message de commande (copiez-le si WhatsApp ne s'ouvre pas)",
      m_hello: "Bonjour Abdelli’s ! Nouvelle commande {id}", m_track: "Page de la commande", v_photo: "Photo {n}", m_items: "Articles", m_pay: "Paiement", m_del: "Mode de livraison",
      soon: "Bientôt disponible", soon_p: "Ce modèle est en préparation. Écrivez-nous sur WhatsApp, nous vous prévenons dès son arrivée.", notify: "Me prévenir",
      so: "Épuisé", so_note: "Les pointures barrées sont épuisées", so_p: "Ce modèle est épuisé pour le moment. Écrivez-nous sur WhatsApp, nous vous prévenons dès son retour.", ask: "Demander sur WhatsApp", wa_ask: "Bonjour Abdelli’s ! Le modèle {name} est-il disponible ? Quand sera-t-il de nouveau en stock ?", max_stock: "Seulement {n} en stock dans cette pointure.",
      br_see: "Voir toutes les chaussures Abdelli’s", br_by: "Une marque Abdelli’s", br_call: "Appeler {n}", br_ig: "Instagram", br_map: "Google Maps", br_wa: "WhatsApp", br_sub: "Chaussures de notre boutique du Bazar Boukhari, à Alger.", br_addr: "Bazar Boukhari, Alger", br_empty: "De nouveaux modèles arrivent bientôt.",
      wa_notify: "Bonjour Abdelli’s ! Le modèle {name} m'intéresse. Pouvez-vous me prévenir quand il sera disponible ?",
      co_terms: 'J\'accepte les <a href="legal.html#cgv" target="_blank" rel="noopener">conditions générales de vente</a> et la <a href="legal.html#livraison" target="_blank" rel="noopener">politique de livraison et de retour</a>.',
      ft_legal: "Mentions légales", ft_cgv: "Conditions de vente", ft_ship: "Livraison & retours", ft_privacy: "Confidentialité", ft_info: "Informations", ft_reg: "RC {rc} · NIF {nif}",
      lg_title: "Informations légales", m_site: "Site", nf_title: "Cette page a pris un autre chemin", nf_p: "La page que vous cherchez n'existe pas ou a été déplacée.", nf_home: "Retour à l'accueil"
    }
  };
  ["en", "ar", "fr"].forEach(function (l) { for (var k in I2[l]) I[l][k] = I2[l][k]; });

  var I3 = {
    en: {
      co_pickup: "Pick up in store", co_pickup_p: "Free, at one of our shops", co_pickup_store: "Pickup shop",
      co_ccp: "CCP transfer", co_ccp_p: "Transfer the total, then upload the receipt photo on your order page. We ship as soon as it arrives.",
      co_bm: "BaridiMob transfer", co_bm_p: "Pay from the BaridiMob app, then upload the receipt photo on your order page.",
      co_edah: "Edahabia / CIB", co_edah_p: "Pay online with your bank card.", co_card: "International bank card", co_card_p: "Visa / Mastercard.", co_soon: "Coming soon",
      co_wa: "Order via WhatsApp", co_wa_pay: "To arrange on WhatsApp", co_sending: "Sending…", co_fail: "We could not save your order. Please try again.",
      co_many: "We can't take this order online right now: too many recent orders from this phone number or this connection. Call us at {p} or write to us on {w} and we will take it for you.",
      co_payoff: "This payment method is no longer available. Please choose another one.",
      co_so_h: "Some items are no longer available", co_left: "{n} left", co_left0: "sold out", co_bag_upd: "Your bag was updated.",
      or_title: "My order", or_lookup: "Track my order", or_lookup_p: "Enter your order number and the phone number you used.", or_num: "Order number", or_phone: "Phone number", or_find: "View my order",
      or_nf: "Order not found. Check the number and the phone.", or_many: "Too many attempts. Try again in a few minutes.", or_err: "Something went wrong. Please try again.", or_loading: "Loading…",
      st_new: "New", st_awaiting_payment: "Awaiting payment", st_confirmed: "Confirmed", st_shipped: "Shipped", st_delivered: "Delivered", st_cancelled: "Cancelled", st_returned: "Returned",
      or_items: "Items", or_total: "Total", or_deliv: "Delivery", or_pay: "Payment", or_store: "Pickup at {s}", or_pay_h: "Pay by transfer", or_pay_amt: "Amount to transfer: {total}",
      or_bm_rip: "BaridiMob RIP", or_up_h: "Send your receipt", or_up_p: "Take a clear photo of the transfer receipt.", or_up_btn: "Choose a photo", or_up_sent: "Receipt sent", or_up_sent_p: "We will check it and confirm your order.", or_up_replace: "Replace the receipt",
      or_up_type: "Unsupported file. Use a JPEG, PNG, WEBP or HEIC photo.", or_up_big: "Photo too large (5 MB max).", or_up_fail: "Upload failed. Please try again.", or_up_busy: "Sending…",
      or_wa_h: "Confirm on WhatsApp", or_wa_p: "Send your order on WhatsApp so we can confirm it.", or_wa: "Open WhatsApp", or_other: "Look up another order", or_ccp_t: "CCP account", or_new_p: "We will call you to confirm your order."
    },
    ar: {
      co_pickup: "الاستلام من المحل", co_pickup_p: "مجاني، من أحد محلاتنا", co_pickup_store: "محل الاستلام",
      co_ccp: "تحويل CCP", co_ccp_p: "حوّل المبلغ الإجمالي ثم ارفع صورة الوصل في صفحة طلبك. نشحن طلبك فور استلامه.",
      co_bm: "تحويل بريدي موب", co_bm_p: "ادفع من تطبيق بريدي موب ثم ارفع صورة الوصل في صفحة طلبك.",
      co_edah: "الذهبية / CIB", co_edah_p: "ادفع عبر الإنترنت ببطاقتك البنكية.", co_card: "بطاقة بنكية دولية", co_card_p: "Visa / Mastercard.", co_soon: "قريبًا",
      co_wa: "اطلب عبر واتساب", co_wa_pay: "نتفق عليه عبر واتساب", co_sending: "جارٍ الإرسال…", co_fail: "تعذّر تسجيل طلبك. حاول مرة أخرى.",
      co_many: "لا يمكننا تسجيل هذا الطلب عبر الموقع حالياً: طلبات كثيرة مؤخراً من هذا الرقم أو من هذا الاتصال. اتصل بنا على {p} أو راسلنا عبر {w} وسنسجّله لك.",
      co_payoff: "طريقة الدفع هذه لم تعد متاحة. يرجى اختيار طريقة أخرى.",
      co_so_h: "بعض المنتجات لم تعد متوفرة", co_left: "بقي {n}", co_left0: "نفد", co_bag_upd: "تم تحديث سلتك.",
      or_title: "طلبي", or_lookup: "تتبّع طلبي", or_lookup_p: "أدخل رقم الطلب ورقم الهاتف الذي استعملته.", or_num: "رقم الطلب", or_phone: "رقم الهاتف", or_find: "عرض طلبي",
      or_nf: "الطلب غير موجود. تحقق من الرقم والهاتف.", or_many: "محاولات كثيرة. أعد المحاولة بعد بضع دقائق.", or_err: "حدث خطأ. حاول مرة أخرى.", or_loading: "جارٍ التحميل…",
      st_new: "جديد", st_awaiting_payment: "في انتظار الدفع", st_confirmed: "مؤكَّد", st_shipped: "تم الشحن", st_delivered: "تم التسليم", st_cancelled: "ملغى", st_returned: "مُرجَع",
      or_items: "المنتجات", or_total: "المجموع", or_deliv: "التوصيل", or_pay: "الدفع", or_store: "الاستلام من {s}", or_pay_h: "الدفع بالتحويل", or_pay_amt: "المبلغ المطلوب تحويله: {total}",
      or_bm_rip: "RIP بريدي موب", or_up_h: "أرسل الوصل", or_up_p: "التقط صورة واضحة لوصل التحويل.", or_up_btn: "اختر صورة", or_up_sent: "تم إرسال الوصل", or_up_sent_p: "سنراجعه ونؤكد طلبك.", or_up_replace: "استبدال الوصل",
      or_up_type: "ملف غير مدعوم. استعمل صورة JPEG أو PNG أو WEBP أو HEIC.", or_up_big: "الصورة كبيرة جدا (5 ميغابايت كحد أقصى).", or_up_fail: "فشل الرفع. حاول مرة أخرى.", or_up_busy: "جارٍ الإرسال…",
      or_wa_h: "أكّد عبر واتساب", or_wa_p: "أرسل طلبك عبر واتساب لنؤكده.", or_wa: "افتح واتساب", or_other: "البحث عن طلب آخر", or_ccp_t: "حساب CCP", or_new_p: "سنتصل بك لتأكيد طلبك."
    },
    fr: {
      co_pickup: "Retrait en magasin", co_pickup_p: "Gratuit, dans l'une de nos boutiques", co_pickup_store: "Boutique de retrait",
      co_ccp: "Virement CCP", co_ccp_p: "Virez le total puis envoyez la photo du reçu sur la page de votre commande. Expédition dès réception.",
      co_bm: "Virement BaridiMob", co_bm_p: "Payez depuis l'appli BaridiMob puis envoyez la photo du reçu sur la page de votre commande.",
      co_edah: "Edahabia / CIB", co_edah_p: "Payez en ligne avec votre carte bancaire.", co_card: "Carte bancaire internationale", co_card_p: "Visa / Mastercard.", co_soon: "Bientôt",
      co_wa: "Commander via WhatsApp", co_wa_pay: "À convenir sur WhatsApp", co_sending: "Envoi…", co_fail: "Impossible d'enregistrer votre commande. Réessayez.",
      co_many: "Nous ne pouvons pas enregistrer cette commande en ligne pour le moment : trop de commandes récentes depuis ce numéro ou cette connexion. Appelez-nous au {p} ou écrivez-nous sur {w}, nous la prendrons pour vous.",
      co_payoff: "Ce mode de paiement n'est plus disponible. Choisissez-en un autre.",
      co_so_h: "Certains articles ne sont plus disponibles", co_left: "il en reste {n}", co_left0: "épuisé", co_bag_upd: "Votre panier a été mis à jour.",
      or_title: "Ma commande", or_lookup: "Suivre ma commande", or_lookup_p: "Saisissez le numéro de commande et le téléphone utilisé.", or_num: "Numéro de commande", or_phone: "Téléphone", or_find: "Voir ma commande",
      or_nf: "Commande introuvable. Vérifiez le numéro et le téléphone.", or_many: "Trop de tentatives. Réessayez dans quelques minutes.", or_err: "Une erreur est survenue. Réessayez.", or_loading: "Chargement…",
      st_new: "Nouvelle", st_awaiting_payment: "En attente de paiement", st_confirmed: "Confirmée", st_shipped: "Expédiée", st_delivered: "Livrée", st_cancelled: "Annulée", st_returned: "Retournée",
      or_items: "Articles", or_total: "Total", or_deliv: "Livraison", or_pay: "Paiement", or_store: "Retrait : {s}", or_pay_h: "Paiement par virement", or_pay_amt: "Montant à virer : {total}",
      or_bm_rip: "RIP BaridiMob", or_up_h: "Envoyez votre reçu", or_up_p: "Prenez une photo nette du reçu de virement.", or_up_btn: "Choisir une photo", or_up_sent: "Reçu envoyé", or_up_sent_p: "Nous le vérifions et confirmons votre commande.", or_up_replace: "Remplacer le reçu",
      or_up_type: "Fichier non accepté. Utilisez une photo JPEG, PNG, WEBP ou HEIC.", or_up_big: "Photo trop lourde (5 Mo maximum).", or_up_fail: "Échec de l'envoi. Réessayez.", or_up_busy: "Envoi…",
      or_wa_h: "Confirmez sur WhatsApp", or_wa_p: "Envoyez votre commande sur WhatsApp pour que nous la confirmions.", or_wa: "Ouvrir WhatsApp", or_other: "Chercher une autre commande", or_ccp_t: "Compte CCP", or_new_p: "Nous vous appelons pour confirmer votre commande."
    }
  };
  ["en", "ar", "fr"].forEach(function (l) { for (var k in I3[l]) I[l][k] = I3[l][k]; });

  /* Language switch, stores by kind, wholesale page, flip showcase, delivery scene, story, links */
  var I4 = {
    en: {
      lang_label: "Language", theme_label: "Theme",
      ps_retail_h: "Shops", ps_retail_p: "Try your pair on and take it home the same day.",
      ps_ws_h: "Wholesale", ps_ws_p: "For shop owners and resellers: price list, minimum order and delivery of larger orders.",
      ps_kind_retail: "Shop", ps_kind_ws: "Wholesale", ps_addr_soon: "Address coming soon. Call or message us and we will guide you.",
      ps_follow: "Follow the shop", ps_ig: "Instagram", ps_fb: "Facebook", ps_ws_ask: "Ask for the price list", ps_ws_more: "How wholesale works",
      wa_ws_store: "Hello Abdelli’s! I own a shop and I'm interested in wholesale from {store}. Could you send me the price list and minimum order?",
      wh_eyebrow: "Wholesale · For shop owners", wh_title: "Stock your shop with <em>Abdelli’s.</em>",
      wh_sub: "Locally made shoes and selected imports at wholesale prices, from our Bordj Bou Arréridj store to your shop.",
      wh_cta: "Ask for the price list", wh_call: "Call {n}", wh_how: "How it works",
      wh_s1_t: "Ask for the price list", wh_s1_p: "Message us on WhatsApp or call. We reply with the current prices, the available models and the minimum order.",
      wh_s2_t: "Choose your assortment", wh_s2_p: "Pick models, colours and size runs for your customers, or visit the Bordj Bou Arréridj store to see the stock.",
      wh_s3_t: "Receive your order", wh_s3_p: "Collect it from the store or we ship it to your wilaya. Larger orders are delivered.",
      wh_why: "Why shop owners work with us",
      wh_b1_t: "Straight from the maker", wh_b1_p: "Shoes from our own workshop: steady quality and no middlemen.",
      wh_b2_t: "Complete ranges", wh_b2_p: "Men, women and kids, from sneakers to boots, in full size runs.",
      wh_b3_t: "Delivery across Algeria", wh_b3_p: "We ship to all 69 wilayas.",
      wh_b4_t: "Marketing support", wh_b4_p: "Authorised partners receive Abdelli’s photos and display material.",
      wh_store_h: "Our wholesale store", wh_band_t: "Ready to fill your shelves?", wh_band_p: "Tell us your wilaya and what your customers ask for. We will prepare an offer.",
      wh_st_w: "Wilayas", wh_st_g: "Generations", wh_st_c: "Ranges: men, women, kids",
      fs_eyebrow: "Pick your look", fs_title: "Flip through styles and colours", fs_sub: "Tap the side panel or swipe to reveal the next pair. Tap a colour to try it on.",
      fs_reveal: "Reveal", fs_next: "Next style", fs_colors: "{n} colours", fs_color1: "1 colour",
      dl_from: "Our shop", dl_to: "Your door", dl_aria: "Drawing: a van carries your shoes from our shop to your door",
      dl_t: "From our shop to your door", dl_p: "We call to confirm, then deliver in 24–72 hours. Pay cash when the shoes arrive, or by CCP / BaridiMob.",
      w1_go: "See local models", w2_go: "See imported models", w3_go: "Shops and wholesale",
      mp_hint: "Tap the millipede", wh_to: "Your shop",
      or_track_t: "Where are my shoes?"
    },
    ar: {
      lang_label: "اللغة", theme_label: "المظهر",
      ps_retail_h: "المحلات", ps_retail_p: "جرّب حذاءك وخذه معك في نفس اليوم.",
      ps_ws_h: "البيع بالجملة", ps_ws_p: "لأصحاب المحلات والموزعين: قائمة الأسعار، أدنى كمية للطلب، وتوصيل الطلبيات الكبيرة.",
      ps_kind_retail: "محل", ps_kind_ws: "جملة", ps_addr_soon: "العنوان قريبا. اتصل بنا أو راسلنا وسنرشدك.",
      ps_follow: "تابع المحل", ps_ig: "إنستغرام", ps_fb: "فيسبوك", ps_ws_ask: "اطلب قائمة الأسعار", ps_ws_more: "كيف تعمل الجملة",
      wa_ws_store: "السلام عليكم عبدلي’ز، أملك محلا وأنا مهتم بالشراء بالجملة من {store}. هل يمكنكم إرسال قائمة الأسعار وأدنى كمية للطلب؟",
      wh_eyebrow: "الجملة · لأصحاب المحلات", wh_title: "املأ محلك بأحذية <em>عبدلي’ز.</em>",
      wh_sub: "أحذية مصنوعة محليا وموديلات مستوردة مختارة بأسعار الجملة، من محلنا في برج بوعريريج إلى محلك.",
      wh_cta: "اطلب قائمة الأسعار", wh_call: "اتصل {n}", wh_how: "كيف تتم العملية",
      wh_s1_t: "اطلب قائمة الأسعار", wh_s1_p: "راسلنا عبر واتساب أو اتصل بنا. نرسل لك الأسعار الحالية والموديلات المتوفرة وأدنى كمية للطلب.",
      wh_s2_t: "اختر تشكيلتك", wh_s2_p: "اختر الموديلات والألوان وسلاسل المقاسات لزبائنك، أو زر محل برج بوعريريج لترى السلع.",
      wh_s3_t: "استلم طلبيتك", wh_s3_p: "استلمها من المحل أو نشحنها إلى ولايتك. نوصل الطلبيات الكبيرة.",
      wh_why: "لماذا يعمل معنا أصحاب المحلات",
      wh_b1_t: "مباشرة من الصانع", wh_b1_p: "أحذية من ورشتنا: جودة ثابتة وبدون وسطاء.",
      wh_b2_t: "تشكيلات كاملة", wh_b2_p: "رجال ونساء وأطفال، من الأحذية الرياضية إلى العالية، بكل المقاسات.",
      wh_b3_t: "توصيل لكل الجزائر", wh_b3_p: "نشحن إلى الولايات الـ69.",
      wh_b4_t: "دعم تسويقي", wh_b4_p: "الشركاء المعتمدون يحصلون على صور ومواد عرض عبدلي’ز.",
      wh_store_h: "محل الجملة", wh_band_t: "مستعد لملء رفوفك؟", wh_band_p: "أخبرنا بولايتك وبما يطلبه زبائنك، وسنحضّر لك عرضا.",
      wh_st_w: "ولاية", wh_st_g: "أجيال", wh_st_c: "تشكيلات: رجال، نساء، أطفال",
      fs_eyebrow: "اختر إطلالتك", fs_title: "قلّب بين الموديلات والألوان", fs_sub: "المس اللوحة الجانبية أو اسحب لاكتشاف الحذاء التالي. المس لونا لتجربته.",
      fs_reveal: "اكتشف", fs_next: "الموديل التالي", fs_colors: "{n} ألوان", fs_color1: "لون واحد",
      dl_from: "محلنا", dl_to: "بابك", dl_aria: "رسم: شاحنة تحمل حذاءك من محلنا إلى باب بيتك",
      dl_t: "من محلنا إلى باب بيتك", dl_p: "نتصل بك للتأكيد ثم نوصل خلال 24 إلى 72 ساعة. ادفع نقدا عند الاستلام أو عبر CCP / بريدي موب.",
      w1_go: "شاهد الموديلات المحلية", w2_go: "شاهد الموديلات المستوردة", w3_go: "المحلات والجملة",
      mp_hint: "المس الدودة الألفية", wh_to: "محلك",
      or_track_t: "أين وصل حذائي؟"
    },
    fr: {
      lang_label: "Langue", theme_label: "Thème",
      ps_retail_h: "Boutiques", ps_retail_p: "Essayez votre paire et repartez avec le jour même.",
      ps_ws_h: "Vente en gros", ps_ws_p: "Pour les commerçants et revendeurs : tarifs, minimum de commande et livraison des grosses commandes.",
      ps_kind_retail: "Boutique", ps_kind_ws: "Gros", ps_addr_soon: "Adresse bientôt disponible. Appelez-nous ou écrivez-nous, nous vous guidons.",
      ps_follow: "Suivre la boutique", ps_ig: "Instagram", ps_fb: "Facebook", ps_ws_ask: "Demander les tarifs", ps_ws_more: "Comment fonctionne le gros",
      wa_ws_store: "Bonjour Abdelli’s ! J'ai un magasin et la vente en gros chez {store} m'intéresse. Pouvez-vous m'envoyer vos tarifs et le minimum de commande ?",
      wh_eyebrow: "Vente en gros · Pour les commerçants", wh_title: "Garnissez votre magasin avec <em>Abdelli’s.</em>",
      wh_sub: "Chaussures fabriquées localement et imports sélectionnés à prix de gros, de notre magasin de Bordj Bou Arréridj jusqu'à votre boutique.",
      wh_cta: "Demander les tarifs", wh_call: "Appeler {n}", wh_how: "Comment ça marche",
      wh_s1_t: "Demandez les tarifs", wh_s1_p: "Écrivez-nous sur WhatsApp ou appelez. Nous vous envoyons les prix, les modèles disponibles et le minimum de commande.",
      wh_s2_t: "Composez votre assortiment", wh_s2_p: "Choisissez modèles, coloris et séries de pointures pour vos clients, ou venez voir le stock à Bordj Bou Arréridj.",
      wh_s3_t: "Recevez votre commande", wh_s3_p: "Retrait au magasin ou expédition vers votre wilaya. Les grosses commandes sont livrées.",
      wh_why: "Pourquoi les commerçants travaillent avec nous",
      wh_b1_t: "Direct du fabricant", wh_b1_p: "Des chaussures de notre propre atelier : qualité régulière, sans intermédiaire.",
      wh_b2_t: "Gammes complètes", wh_b2_p: "Hommes, femmes et enfants, des baskets aux bottes, en séries de pointures complètes.",
      wh_b3_t: "Livraison partout en Algérie", wh_b3_p: "Nous expédions dans les 69 wilayas.",
      wh_b4_t: "Soutien marketing", wh_b4_p: "Les partenaires agréés reçoivent les photos et le matériel de présentation Abdelli’s.",
      wh_store_h: "Notre magasin de gros", wh_band_t: "Prêt à remplir vos rayons ?", wh_band_p: "Dites-nous votre wilaya et ce que vos clients demandent. Nous préparons une offre.",
      wh_st_w: "Wilayas", wh_st_g: "Générations", wh_st_c: "Gammes : hommes, femmes, enfants",
      fs_eyebrow: "Choisissez votre style", fs_title: "Feuilletez modèles et coloris", fs_sub: "Touchez le panneau de côté ou glissez pour découvrir la paire suivante. Touchez un coloris pour l'essayer.",
      fs_reveal: "Découvrir", fs_next: "Modèle suivant", fs_colors: "{n} coloris", fs_color1: "1 coloris",
      dl_from: "Notre boutique", dl_to: "Chez vous", dl_aria: "Dessin : une camionnette apporte vos chaussures de notre boutique jusqu'à chez vous",
      dl_t: "De notre boutique à votre porte", dl_p: "Nous appelons pour confirmer, puis livrons sous 24 à 72 heures. Payez en espèces à la réception, ou par CCP / BaridiMob.",
      w1_go: "Voir les modèles locaux", w2_go: "Voir les modèles importés", w3_go: "Boutiques et vente en gros",
      mp_hint: "Touchez le mille-pattes", wh_to: "Votre magasin",
      or_track_t: "Où sont mes chaussures ?"
    }
  };
  ["en", "ar", "fr"].forEach(function (l) { for (var k in I4[l]) I[l][k] = I4[l][k]; });

  function t(k, v) {
    var s = (I[lang] && I[lang][k]) || I.en[k] || k;
    var all = { home: money(DL.home), desk: money(DL.desk), free: money(DL.freeFrom), days: DL.exchangeDays };
    for (var y in all) s = s.split("{" + y + "}").join(all[y]);
    if (v) for (var x in v) s = s.split("{" + x + "}").join(v[x]);
    return s;
  }
  function L(o) { return o[lang] || o.en; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- Links ---------- */
  function wa(msg) { return "https://wa.me/" + String(C.whatsapp || "").replace(/\D/g, "") + (msg ? "?text=" + encodeURIComponent(msg) : ""); }
  function money(n) { return new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US").format(n) + " " + (lang === "ar" ? "د.ج" : "DA"); }
  function pic(p, cls) {
    return p.img ? '<img class="photo ' + (cls || "") + '" src="' + esc(p.img) + '" alt="' + esc(L(p.name)) + '" loading="lazy">' : shoe(p.type, p.colors[0], p.colors[1], cls);
  }
  function ll(s) { return (+s.lat || 0) + "," + (+s.lng || 0); }
  function mapsView(s) { return "https://www.google.com/maps/search/?api=1&query=" + ll(s); }
  function mapsDir(s) { return "https://www.google.com/maps/dir/?api=1&destination=" + ll(s); }

  /* ---------- Icons ---------- */
  var ICON = {
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.4" cy="6.6" r="1.3" fill="currentColor"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5l2.6.4 1.3 4-1.9 1.6a12 12 0 0 0 5.9 5.9l1.6-1.9 4 1.3.4 2.6a2 2 0 0 1-2 2.1A16.5 16.5 0 0 1 4.5 5.6a2 2 0 0 1 2.1-2.1Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 9.5h8M8 12.5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></g></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.2 5.6L20 9.5l-4.5 3.8L17 19l-5-3.1L7 19l1.5-5.7L4 9.5l5.8-.9Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.7 8.22-8.23 8.22Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.16.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>',
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 22v-8h2.7l.5-3.3h-3.2V8.6c0-.9.3-1.6 1.7-1.6h1.6V4.1c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1v2.6H7.4V14h2.9v8h3.2Z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>',
    arrow: '<span class="arr" aria-hidden="true">→</span>',
    hammer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 6l4 4M3 21l8-8M11 13l-2-2 6-6 4 4-6 6-2-2Z"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></g></svg>',
    box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 7l9-4 9 4v10l-9 4-9-4V7Zm0 0l9 4 9-4M12 11v10"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h11v10H2zM13 9h4.5L21 12.5V16h-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2" fill="var(--card)" stroke="currentColor" stroke-width="2"/><circle cx="16.5" cy="17.5" r="2" fill="var(--card)" stroke="currentColor" stroke-width="2"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    cash: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 10h20M6 15h4" stroke="currentColor" stroke-width="2"/></svg>',
    post: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v11H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3 7l9 6 9-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'
  };
  var SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="fp" viewBox="0 0 44 26"><ellipse cx="11" cy="13" rx="8" ry="7" fill="currentColor"/><ellipse cx="31" cy="13" rx="12" ry="10" fill="currentColor"/></symbol></svg>';
  /* Abdelli’s logo: millipede mark + wordmark. The header art has an empty slot for the apostrophe, where a live
     ladybug sits (AbdMotion flies it around). Ink art on light backgrounds, cream art on dark ones. Arabic has its own lockup.
     Slot = centre (x, y) and ladybug length (w) as fractions of the art box, from scripts/build-logos.mjs (header-slots.json). */
  var LB_SLOT = { fr: { x: 0.87389, y: 0.3967, w: 0.04532, rot: 106, ratio: 6.84 }, ar: { x: 0.11924, y: 0.34404, w: 0.08275, rot: 112, ratio: 3.52 } };
  function bugSvg(fly) { return window.AbdMotion ? window.AbdMotion.BUG_SVG(fly) : ""; }
  function logoHtml(live) {
    var v = lang === "ar" ? "ar" : "fr", s = LB_SLOT[v];
    return '<span class="lg-box lg-' + v + '" style="--lb-x:' + (s.x * 100).toFixed(2) + "%;--lb-y:" + (s.y * 100).toFixed(2) + "%;--lb-w:" + (s.w * 100 * 28 / 22).toFixed(3) + "%;--lb-r:" + s.rot + "deg;--lg-ratio:" + s.ratio + '">' +
      '<img class="lg lg-l" src="logo/header-' + v + '-ink.svg" alt="Abdelli’s" width="' + Math.round(40 * s.ratio) + '" height="40">' +
      '<img class="lg lg-d" src="logo/header-' + v + '-cream.svg" alt="" aria-hidden="true" width="' + Math.round(40 * s.ratio) + '" height="40">' +
      '<span class="lb-rest' + (live ? " lb-live" : "") + '" aria-hidden="true">' + bugSvg(false) + "</span></span>";
  }
  function logoRev() {
    return lang === "ar" ? '<img class="lg" src="logo/abdellis-logo-ar-reversed.svg" alt="عبدلي’ز" width="200" height="60">' :
      '<img class="lg" src="logo/abdellis-logo-horizontal-reversed.svg" alt="Abdelli’s" width="260" height="56">';
  }
  function langSw(cls) {
    return '<div class="lang-sw ' + (cls || "") + '" role="group" aria-label="' + t("lang_label") + '">' + [["fr", "FR", "Français"], ["en", "EN", "English"], ["ar", "ع", "العربية"]].map(function (x) {
      return '<button type="button" data-lang="' + x[0] + '" lang="' + x[0] + '" aria-pressed="' + (lang === x[0]) + '" aria-label="' + x[2] + '" title="' + x[2] + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  }

  /* ---------- Shoe illustrations (drawn, no photos needed) ---------- */
  var COL = { black: "#1b1718", brown: "#7a4a2b", tan: "#c9a074", white: "#f1eeec", red: "#d2232a", navy: "#1f3355", grey: "#8d8a8c", green: "#1f7a4d" };
  /* Colours outside COL (added by staff, e.g. "pink" or "light_blue"): neutral grey swatch with a border, raw name as label */
  var COL_UNK = "#d4d1cf";
  function colKnown(k) { return Object.prototype.hasOwnProperty.call(COL, k); }
  function colHex(k) { return colKnown(k) ? COL[k] : COL_UNK; }
  function colCls(k) { return colKnown(k) ? "" : " unk"; }
  function colName(k) { var n = "c_" + k; return colKnown(k) && I[lang] && I[lang][n] ? I[lang][n] : colKnown(k) ? I.en[n] : String(k).replace(/[-_]+/g, " "); }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(c) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt))); }
    return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
  }
  function shoe(type, k1, k2, cls) {
    var c = k1 ? colHex(k1) : COL.black, a = COL[k2] || shade(c, -0.3), d = shade(c, -0.35);
    var sh = '<ellipse cx="165" cy="178" rx="132" ry="8" fill="rgba(0,0,0,.14)"/>', g;
    if (type === "boot") {
      g = '<path d="M28 156Q28 140 46 140L284 140Q310 142 310 158Q310 170 286 170L52 170Q28 170 28 156Z" fill="#2a2224"/>' +
        '<path d="M46 140L52 28Q54 16 68 16L116 16Q128 16 128 30L130 84Q154 100 206 108Q282 120 290 140Z" fill="' + c + '"/>' +
        '<path d="M52 28Q54 16 68 16L116 16Q128 16 128 30L128 42L52 46Z" fill="' + d + '"/>' +
        '<path d="M80 64h36M80 82h36M84 100h42" stroke="' + a + '" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M178 112Q250 118 290 140L170 140Z" fill="' + d + '" opacity=".55"/>';
    } else if (type === "loafer") {
      g = '<path d="M30 152Q30 140 48 140L282 140Q306 142 306 156Q306 166 284 166L54 166Q30 166 30 152Z" fill="#2a2224"/>' +
        '<path d="M46 140L50 90Q52 78 68 78L116 82Q150 74 196 94Q268 104 292 140Z" fill="' + c + '"/>' +
        '<path d="M68 78Q90 88 116 82L116 92Q88 96 62 88Z" fill="' + d + '"/>' +
        '<path d="M122 86Q146 102 178 94L186 110Q148 122 118 102Z" fill="' + a + '"/>' +
        '<rect x="140" y="98" width="24" height="6" rx="3" fill="' + d + '"/>';
    } else if (type === "sandal") {
      var so = (k1 === "tan") ? "#6b4a2e" : "#c9a074";
      g = '<path d="M26 148Q26 138 44 138L276 138Q306 140 306 154Q306 166 278 166L46 166Q26 166 26 152Z" fill="' + so + '"/>' +
        '<path d="M40 138L280 138L294 148L34 148Z" fill="' + shade(so, 0.22) + '"/>' +
        '<path d="M108 138L158 84L190 92L146 138Z" fill="' + c + '"/>' +
        '<path d="M196 138L222 98L252 106L234 138Z" fill="' + c + '"/>' +
        '<path d="M52 138L60 88L88 88L90 138Z" fill="' + c + '"/>' +
        '<rect x="58" y="106" width="28" height="9" rx="2" fill="' + a + '"/>';
    } else {
      g = '<path d="M24 150Q24 132 44 132L276 132Q306 134 306 152Q306 166 280 166L50 166Q24 166 24 150Z" fill="#f4f1ef"/>' +
        '<path d="M42 132L44 66Q46 52 62 52L96 54Q104 84 134 90L196 100Q268 108 288 132Z" fill="' + c + '"/>' +
        '<path d="M62 52L96 54Q100 70 112 80L84 86Q60 82 58 62Z" fill="' + d + '"/>' +
        '<path d="M150 114L190 104Q228 112 264 126L288 132L150 132Z" fill="' + a + '"/>' +
        '<path d="M112 84l26-10M126 94l26-10M140 102l24-9" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M60 150Q160 142 272 150" stroke="rgba(0,0,0,.14)" stroke-width="3" fill="none"/>';
    }
    return '<svg class="shoe ' + (cls || "") + '" viewBox="0 0 320 200" aria-hidden="true">' + sh + g + "</svg>";
  }

  /* ---------- Header and footer ---------- */
  function chrome() {
    var page = $("#page").getAttribute("data-page");
    function cur(p) { return page === p ? ' aria-current="page"' : ""; }
    var hcat = page === "collection" ? S.cat : "";
    function mega(cat) {
      var inCat = D.products.filter(function (p) { return p.cat === cat; });
      var types = ["sneaker", "boot", "loafer", "sandal", "clog"].filter(function (x) { return inCat.some(function (p) { return p.type === x; }); });
      var tl = types.map(function (x) {
        var n = inCat.filter(function (p) { return p.type === x; }).length;
        return '<li><a href="collection.html#cat=' + cat + "&type=" + x + '">' + t("type_" + x) + ' <small>' + n + "</small></a></li>";
      }).join("");
      var hl = [["mm_new", "&tag=new"], ["mm_best", "&tag=best"], ["mm_sale", "&sale=1"], ["mm_local", "&origin=local"]].filter(function (h) { return h[0] !== "mm_sale" || hasSale(cat); }).map(function (h) {
        return '<li><a href="collection.html#cat=' + cat + h[1] + '"' + (h[0] === "mm_sale" ? ' class="red"' : "") + ">" + t(h[0]) + "</a></li>";
      }).join("") + '<li><a href="collection.html#sizes">' + t("mm_size") + "</a></li>";
      var hero = inCat.filter(function (p) { return p.img; })[0] || inCat[0];
      return '<div class="mega"><div class="wrap mega-in">' +
        '<div><h4>' + t("mm_types") + "</h4><ul>" + tl + "</ul></div>" +
        '<div><h4>' + t("mm_more") + "</h4><ul>" + hl + "</ul></div>" +
        '<a class="mega-promo" href="collection.html#cat=' + cat + '"><span class="mp-art">' + (hero ? pic(hero) : "") + '</span><span class="mp-txt"><small>' + t("mm_promo") + "</small><b>" + t("mm_all", { cat: t("nav_" + cat) }) + " " + ICON.arrow + "</b></span></a>" +
        "</div></div>";
    }
    function mmItem(cat) {
      return '<div class="mm-item' + (hcat === cat ? " is-cur" : "") + '"><a class="mm-link" href="collection.html#cat=' + cat + '">' + t("nav_" + cat) + ICON.chev + "</a>" +
        '<button type="button" class="mm-tog" aria-expanded="false" aria-label="' + t("nav_" + cat) + '">' + ICON.chev + "</button>" + mega(cat) + "</div>";
    }
    var anns = ["ann1", CARD_ON ? "ann2c" : CCP_ON ? "ann2" : "ann2o", "ann3"].map(function (k, i) { return '<span class="ann-msg' + (i === 0 ? " is-on" : "") + '">' + t(k) + "</span>"; }).join("");
    $("#hdr").innerHTML = SPRITE +
      '<div class="ann" role="region" aria-label="Info"><div class="wrap ann-in">' + anns + "</div></div>" +
      '<header class="top"><div class="wrap bar">' +
      '<button class="burger" id="burger" type="button" aria-label="' + t("menu") + '" aria-expanded="false" aria-controls="nav"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>' +
      '<a class="logo" href="index.html" aria-label="Abdelli’s">' + logoHtml(true) + "</a>" +
      '<nav class="nav" id="nav" aria-label="Main">' +
      '<div class="nav-head"><a class="logo" href="index.html" aria-label="Abdelli’s">' + logoHtml(false) + '</a><button type="button" class="icon-btn" id="navX" aria-label="' + t("v_close") + '">' + ICON.x + "</button></div>" +
      '<a class="nl" href="collection.html#tag=new">' + t("nav_new") + "</a>" +
      mmItem("women") + mmItem("men") + mmItem("kids") +
      (hasSale() ? '<a class="nl sale" href="collection.html#sale=1">' + t("nav_sale") + "</a>" : "") +
      (HAS_STORES ? '<a class="nl" href="stores.html"' + cur("stores") + ">" + t("nav_stores") + "</a>" : "") +
      '<a class="nl nl-track" href="order.html"' + cur("order") + '><span class="t-short">' + t("or_title") + '</span><span class="t-long">' + t("or_lookup") + "</span></a>" +
      '<a class="nl" href="wholesale.html"' + cur("wholesale") + ">" + t("nav_wholesale") + "</a>" +
      '<a class="nl only-m" href="' + wa(t("wa_general")) + '" target="_blank" rel="noopener">' + ICON.wa + " " + t("wa_short") + "</a>" +
      '<div class="nav-prefs only-m"><span>' + t("lang_label") + "</span>" + langSw("in-nav") + "<span>" + t("theme_label") + '</span><button class="theme-btn" data-theme-btn type="button" aria-label="' + t("theme_" + theme) + '">' + TICON[theme] + "</button></div></nav>" +
      '<div class="tools">' +
      '<button class="icon-btn" id="searchBtn" type="button" aria-label="' + t("search") + '" aria-expanded="false" aria-controls="sbar">' + ICON.search + "</button>" +
      '<button class="theme-btn" id="themeBtn" data-theme-btn type="button" aria-label="' + t("theme_" + theme) + '" title="' + t("theme_" + theme) + '">' + TICON[theme] + "</button>" +
      langSw("in-bar") +
      '<button class="lang-btn" id="langBtn" type="button" lang="' + (lang === "ar" ? "fr" : "ar") + '" aria-label="' + (lang === "ar" ? "Français" : "العربية") + '"><span class="l-short">' + (lang === "ar" ? "FR" : "ع") + "</span></button>" +
      '<button class="icon-btn bag-btn" id="bagBtn" type="button" aria-label="' + t("bag") + '">' + ICON.bag + '<span class="bag-n" id="bagN" hidden>0</span></button>' +
      "</div></div>" +
      '<div class="sbar" id="sbar" hidden><form class="wrap sform" id="sform" role="search">' + ICON.search +
      '<input id="sq" type="search" autocomplete="off" placeholder="' + t("search_ph") + '" aria-label="' + t("search") + '">' +
      '<button class="btn btn-red btn-sm" type="submit">' + t("search_go") + "</button></form></div>" +
      '</header><div class="nav-veil" id="navVeil" hidden></div>';

    var phones = C.phones.map(function (p) {
      return '<li><a class="tel" dir="ltr" href="tel:' + esc(p.replace(/\s/g, "")) + '">' + esc(p) + '</a> <button class="copy" type="button" data-copy="' + esc(p) + '">' + t("ft_copy") + "</button></li>";
    }).join("");
    $("#ftr").innerHTML =
      '<footer class="foot"><div class="wrap"><div class="cols">' +
      '<div><a class="logo" href="index.html" aria-label="Abdelli’s">' + logoRev() + "</a><p>" + t("ft_tag") + "</p>" +
      '<div class="social"><a href="' + esc(C.facebook) + '" target="_blank" rel="noopener" aria-label="Facebook">' + ICON.fb + "</a>" +
      '<a href="' + wa(t("wa_general")) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ICON.wa + "</a></div></div>" +
      "<div><h4>" + t("ft_explore") + '</h4><ul><li><a href="collection.html#cat=women">' + t("nav_women") + '</a></li><li><a href="collection.html#cat=men">' + t("nav_men") +
      '</a></li><li><a href="collection.html#cat=kids">' + t("nav_kids") + "</a></li>" + (hasSale() ? '<li><a href="collection.html#sale=1">' + t("nav_sale") + "</a></li>" : "") +
      (HAS_STORES ? '<li><a href="stores.html">' + t("nav_stores") + "</a></li>" : "") + '<li><a href="wholesale.html">' + t("nav_wholesale") + "</a></li></ul></div>" +
      "<div><h4>" + t("ft_contact") + "</h4><ul>" + phones +
      '<li><a href="' + esc(C.facebook) + '" target="_blank" rel="noopener">' + t("ft_fb") + "</a></li></ul></div>" +
      "<div><h4>" + t("ft_info") + '</h4><ul><li><a href="order.html">' + t("or_lookup") + '</a></li><li><a href="legal.html#livraison">' + t("ft_ship") + '</a></li><li><a href="legal.html#cgv">' + t("ft_cgv") +
      '</a></li><li><a href="legal.html#mentions">' + t("ft_legal") + '</a></li><li><a href="legal.html#confidentialite">' + t("ft_privacy") + "</a></li></ul></div></div>" +
      '<div class="legal"><span>' + t("ft_rights") + "</span>" + (C.company && realVal(C.company.rc) && realVal(C.company.nif) ? '<span dir="ltr">' + esc(C.company.legalName) + " · " + esc(t("ft_reg", { rc: C.company.rc, nif: C.company.nif })) + "</span>" : "") +
      '<span class="paylogos"><span>' + ICON.cash + "COD</span>" + (CCP_ON ? "<span>" + ICON.post + "CCP</span><span>" + ICON.post + "BaridiMob</span>" : "") + (C.payments && C.payments.card && C.payments.card.enabled ? "<span>" + ICON.card + "CIB</span>" : "") + "</span></div></div></footer>" +
      '<a class="fab" href="' + wa(t("wa_general")) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ICON.wa + "</a>";

    function setLang(l) {
      if (LANGS.indexOf(l) < 0 || l === lang) return;
      lang = l;
      try { localStorage.setItem(LS, lang); } catch (e) {}
      boot(true);
    }
    $$("[data-lang]").forEach(function (b) { b.onclick = function () { setLang(b.getAttribute("data-lang")); }; });
    // Small screens: one round button jumps between Arabic and French (all three languages are in the menu)
    $("#langBtn").onclick = function () { setLang(lang === "ar" ? "fr" : "ar"); };
    $$("[data-theme-btn]").forEach(function (btn) {
      btn.onclick = function () {
        theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
        try { localStorage.setItem(TS, theme); } catch (e) {}
        applyTheme();
        $$("[data-theme-btn]").forEach(function (b) { b.innerHTML = TICON[theme]; b.setAttribute("aria-label", t("theme_" + theme)); b.title = t("theme_" + theme); });
      };
    });
    function navOpen(open) {
      $("#nav").classList.toggle("open", open);
      $("#navVeil").hidden = !open;
      $("#burger").setAttribute("aria-expanded", open ? "true" : "false");
      document.body.classList.toggle("lock", open);
    }
    $("#burger").onclick = function () { navOpen(!$("#nav").classList.contains("open")); };
    $("#navX").onclick = function () { navOpen(false); };
    $("#navVeil").onclick = function () { navOpen(false); };
    $$(".mm-tog").forEach(function (b) {
      b.onclick = function () {
        var it = b.parentNode, open = !it.classList.contains("open");
        it.classList.toggle("open", open);
        b.setAttribute("aria-expanded", open ? "true" : "false");
      };
    });
    $$("#nav a").forEach(function (a) { a.addEventListener("click", function () { navOpen(false); $$(".mm-item").forEach(function (m) { m.classList.add("shut"); setTimeout(function () { m.classList.remove("shut"); }, 400); }); }); });
    $("#searchBtn").onclick = function () {
      var sb = $("#sbar"), open = sb.hidden;
      sb.hidden = !open;
      this.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) $("#sq").focus();
    };
    $("#sform").onsubmit = function (e) {
      e.preventDefault();
      var q = $("#sq").value.trim();
      location.href = "collection.html#q=" + encodeURIComponent(q);
      if (page === "collection") { $("#sbar").hidden = true; }
    };
    $("#bagBtn").onclick = function () { bagOpen(true); };
    bagCount();
    // Rotate the announcement bar
    clearInterval(annTimer);
    var msgs = $$(".ann-msg"), ai = 0;
    if (!reduce && msgs.length > 1) annTimer = setInterval(function () {
      msgs[ai].classList.remove("is-on"); ai = (ai + 1) % msgs.length; msgs[ai].classList.add("is-on");
    }, 4500);
  }
  var annTimer = null;

  function applyI18n() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    $$("[data-i]").forEach(function (e) { e.innerHTML = t(e.getAttribute("data-i")); });
    $$("[data-ph]").forEach(function (e) { e.setAttribute("placeholder", t(e.getAttribute("data-ph"))); });
    $$("[data-wa]").forEach(function (e) { e.setAttribute("href", wa(t(e.getAttribute("data-wa")))); });
    var title = { home: "Abdelli’s", collection: lang === "ar" ? "المجموعة · عبدلي’ز" : "Collection · Abdelli’s", stores: lang === "ar" ? "المحلات · عبدلي’ز" : "Stores · Abdelli’s", brand: L(BRAND.name) + " · Abdelli’s", checkout: t("co_title") + " · Abdelli’s", order: t("or_title") + " · Abdelli’s", legal: t("lg_title") + " · Abdelli’s", notfound: "404 · Abdelli’s", wholesale: t("ps_ws_h") + (lang === "ar" ? " · عبدلي’ز" : " · Abdelli’s") };
    document.title = title[$("#page").getAttribute("data-page")] || "Abdelli’s";
  }

  /* ---------- Motion ---------- */
  var io = null, reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function reveal() {
    if (reduce || !("IntersectionObserver" in window)) return;
    if (!io) {
      io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.remove("pre"); io.unobserve(e.target); countUp(e.target); }
        });
      }, { threshold: 0.12 });
    }
    $$(".rv").forEach(function (el) {
      if (el.getAttribute("data-seen")) return;
      el.setAttribute("data-seen", "1");
      var r = el.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.92) { el.classList.add("pre"); io.observe(el); }
    });
    setTimeout(function () { $$(".rv.pre").forEach(function (el) { el.classList.remove("pre"); }); }, 4000);
  }
  function countUp(root) {
    $$("[data-count]", root).forEach(function (el) {
      var end = +el.getAttribute("data-count"), t0 = null;
      function tick(ts) {
        if (!t0) t0 = ts;
        var p = Math.min(1, (ts - t0) / 900);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      }
      if (!reduce) requestAnimationFrame(tick);
    });
  }

  /* ---------- Product card ---------- */
  var TAGS = { "new": "new", best: "best" }; // the only badges (the server enforces the same list); anything else shows none
  function card(p, i, size) {
    var dots = p.colors.map(function (k) { return '<i class="dot' + colCls(k) + '" style="background:' + colHex(k) + '" title="' + esc(colName(k)) + '"></i>'; }).join("");
    var buy = canBuy(p);
    var out = buy && !inStock(p);
    var badge = !buy ? '<span class="badge soon">' + t("soon") + "</span>" : out ? '<span class="badge soon">' + t("so") + "</span>" : p.was ? '<span class="badge sale">-' + off(p) + "%</span>" : TAGS[p.tag] ? '<span class="badge ' + TAGS[p.tag] + '">' + esc(t("tag_" + TAGS[p.tag])) + "</span>" : "";
    return '<article class="card pop" style="--i:' + i + ";--tint:" + colHex(p.colors[0]) + '">' +
      '<button type="button" class="art" data-view="' + p.id + '" aria-label="' + t("v_view") + ": " + esc(L(p.name)) + '"><span class="blob"></span>' + badge + pic(p) + '<span class="hint" aria-hidden="true">+</span></button>' +
      '<div class="cbody"><p class="kicker">' + t("cat_" + p.cat) + " · " + t(p.origin === "local" ? "o_local" : "o_import") + '</p><h3>' + esc(L(p.name)) + '</h3><p class="meta">' + t("type_" + p.type) + "</p>" +
      '<div class="dots">' + dots + "</div>" +
      '<div class="prow">' + (buy && !out ? priceHtml(p) : '<span class="price soon">' + t(out ? "so" : "soon") + "</span>") + '<span class="sizes">' + p.size[0] + "–" + p.size[1] + "</span></div>" +
      (buy && !out ? '<button type="button" class="btn btn-dark btn-block" data-view="' + p.id + '">' + ICON.bag + t("add") + "</button>" :
        '<button type="button" class="btn btn-ghost btn-block" data-view="' + p.id + '">' + t("v_view") + "</button>") + "</div></article>";
  }
  /* Only photographed (real) stock can be ordered unless samplesOrderable is switched on */
  function canBuy(p) { return !p.sample || C.samplesOrderable === true; }
  /* Stock per colour and size (online stores only). A product without a stock map is unlimited (old static data). */
  function stockQty(p, c, s) { if (!p.stock) return 99; var m = p.stock[c]; return m && m[s] > 0 ? m[s] : 0; }
  function colorQty(p, c) { var n = 0, m = p.stock && p.stock[c]; if (!p.stock) return 99; if (m) for (var k in m) n += m[k] > 0 ? m[k] : 0; return n; }
  function inStock(p) { return p.colors.some(function (c) { return colorQty(p, c) > 0; }); }
  function bagCap(p, c, s) { return Math.min(9, stockQty(p, c, s)); }
  function hasSale(cat) { return D.products.some(function (p) { return p.was && canBuy(p) && (!cat || p.cat === cat); }); }
  function off(p) { return Math.round((1 - p.price / p.was) * 100); }
  function priceHtml(p, big) {
    return '<span class="price' + (big ? " big" : "") + (p.was ? " now" : "") + '">' + money(p.price) + (p.was ? ' <s class="was">' + money(p.was) + "</s>" : "") + "</span>";
  }

  var lastList = [], frameFn = function () {};

  /* ---------- Home ---------- */
  function home() {
    var words = ["m_proud", "cat_men", "cat_women", "cat_kids", "type_sneaker", "type_boot", "type_loafer", "type_sandal", "nav_wholesale"];
    var grp = words.map(function (k) { return "<span>" + t(k) + "</span><i></i>"; }).join("");
    $("#marq").innerHTML = '<div class="marq-track"><div class="grp" aria-hidden="false">' + grp + '</div><div class="grp" aria-hidden="true">' + grp + "</div></div>";
    var M = window.AbdMotion;
    if (M) M.trail($("#trail"), 9); else $("#trail").innerHTML = '<img src="logo/abdellis-footstep-trail.svg" alt="" width="520" height="130">';
    // Hero: the millipede (the brand mark) walks in; the ladybug on its head flies up to the logo
    var hm = $("#heroMp");
    if (M && hm) {
      M.millipedeHero(hm, { host: $(".hero") });
      if (bugFlown) { var hb = $("#heroMp .mp-bug"); if (hb) hb.classList.add("lb-gone"); }
    } else if (hm) hm.innerHTML = shoe("sneaker", "red", "white", "shoe-main");
    if (M) {
      M.story($("#story"));
      M.delivery($("#faqScene"), "loop", dlLabels());
      M.faq($(".faq"));
      var looks = flipLooks();
      $("#flipSec").hidden = looks.length < 2;
      M.flipShow($("#flip"), looks, { view: t("v_view"), next: t("fs_next"), reveal: t("fs_reveal") });
    } else $("#flipSec").hidden = true;
    $("#tileMen").innerHTML = shoe("sneaker", "white", "red");
    $("#tileWomen").innerHTML = shoe("loafer", "white", "black");
    $("#tileKids").innerHTML = shoe("sneaker", "white", "red");
    var feat = D.products.filter(function (p) { return p.img; })
      .concat(D.products.filter(function (p) { return !p.img && p.tag === "best"; }))
      .concat(D.products.filter(function (p) { return !p.img && p.tag === "new"; })).slice(0, 8);
    lastList = feat;
    $("#featured").innerHTML = feat.map(function (p, i) { return card(p, i); }).join("");
    $$("[data-count-src]").forEach(function (e) {
      var s = e.getAttribute("data-count-src"), n = s === "stores" ? D.stores.length : s === "items" ? 69 : 3;
      e.setAttribute("data-count", n); e.textContent = n;
    });
    $("#cityList").textContent = D.stores.map(function (s) { return L(s.city); }).join(" · ");
    if (!HAS_STORES) {
      $$('[data-count-src="stores"]').forEach(function (e) { e.closest(".stat").hidden = true; });
      $("#cityList").closest(".band").hidden = true;
    }
  }

  function dlLabels(from, to) { return { from: esc(from || t("dl_from")), to: esc(to || t("dl_to")), aria: esc(t("dl_aria")) }; }
  /* Flip showcase on the home page: photographed products, badge = price / tag, colour dots swap the photo when one is tagged */
  function flipLooks() {
    var ps = D.products.filter(function (p) { return p.img && canBuy(p); });
    if (ps.length < 2) ps = D.products.filter(function (p) { return p.img; });
    return ps.slice(0, 6).map(function (p) {
      var ph = qvPhotos(p), live = canBuy(p) && inStock(p);
      return {
        title: esc(L(p.name)), kicker: esc(t("cat_" + p.cat) + " · " + t("type_" + p.type)), img: pic(p, "fs-img"), tint: colHex(p.colors[0]),
        front: live ? money(p.price) : esc(t(canBuy(p) ? "so" : "soon")),
        back: p.was ? "-" + off(p) + "%" : TAGS[p.tag] ? esc(t("tag_" + TAGS[p.tag])) : esc(p.colors.length > 1 ? t("fs_colors", { n: p.colors.length }) : t(p.origin === "local" ? "o_local" : "o_import")),
        dots: p.colors.slice(0, 6).map(function (c) { var k = qvPhotoFor(p, c); return { hex: colHex(c), label: esc(colName(c)), src: k > -1 ? esc(ph[k]) : "" }; }),
        view: p.id
      };
    });
  }

  /* ---------- Collection ---------- */
  function freshS() { return { q: "", cat: "all", type: {}, origin: {}, color: {}, offer: {}, size: 0, max: 12000, sort: "feat" }; }
  var S = freshS();
  function activeCount() {
    var n = 0;
    if (S.q) n++; if (S.cat !== "all") n++; if (S.size) n++; if (S.max < 12000) n++;
    ["type", "origin", "color", "offer"].forEach(function (g) { n += Object.keys(S[g]).length; });
    return n;
  }
  function chipBtn(f, v, label, pressed, cls) {
    return '<button type="button" class="chip ' + (cls || "") + '" data-f="' + f + '" data-v="' + v + '" aria-pressed="' + pressed + '">' + label + "</button>";
  }
  function buildFilters() {
    var cats = ["all", "men", "women", "kids"].map(function (c) { return chipBtn("cat", c, t("cat_" + c), S.cat === c); }).join("");
    var types = ["sneaker", "boot", "loafer", "sandal", "clog"].map(function (x) { return chipBtn("type", x, t("type_" + x), !!S.type[x]); }).join("");
    var origins = ["local", "import"].map(function (x) { return chipBtn("origin", x, t(x === "local" ? "o_local" : "o_import"), !!S.origin[x]); }).join("");
    var offers = [["sale", "f_sale", "red"], ["new", "f_new", ""], ["best", "tag_best", ""]].filter(function (o) { return o[0] !== "sale" || hasSale(); }).map(function (o) { return chipBtn("offer", o[0], t(o[1]), !!S.offer[o[0]], o[2]); }).join("");
    var colors = Object.keys(COL).map(function (k) {
      return '<button type="button" class="sw" data-f="color" data-v="' + k + '" style="background:' + COL[k] + '" aria-label="' + t("c_" + k) + '" title="' + t("c_" + k) + '" aria-pressed="' + !!S.color[k] + '"></button>';
    }).join("");
    var sizes = ""; for (var n = 21; n <= 46; n++) sizes += chipBtn("size", n, n, S.size === n, "sq");
    $("#filters").innerHTML =
      '<div><label class="lab" for="q">' + t("f_search") + '</label><input class="field" id="q" type="search" placeholder="' + t("f_search_ph") + '" value="' + esc(S.q) + '"></div>' +
      '<div><span class="lab">' + t("f_cat") + '</span><div class="chips">' + cats + "</div></div>" +
      '<div><span class="lab">' + t("f_offers") + '</span><div class="chips">' + offers + "</div></div>" +
      '<div><span class="lab">' + t("f_type") + '</span><div class="chips">' + types + "</div></div>" +
      '<div><span class="lab">' + t("f_origin") + '</span><div class="chips">' + origins + "</div></div>" +
      '<div><span class="lab">' + t("f_color") + '</span><div class="swatches">' + colors + "</div></div>" +
      '<div><span class="lab">' + t("f_size") + '</span><div class="sizegrid">' + sizes + "</div></div>" +
      '<div><label class="lab" for="pr">' + t("f_price") + ': <span class="rangeval" id="prv">' + money(S.max) + '</span></label><input class="range" id="pr" type="range" min="2000" max="12000" step="100" value="' + S.max + '"></div>' +
      '<div><label class="lab" for="sort">' + t("f_sort") + '</label><select class="field" id="sort"><option value="feat">' + t("sort_feat") + '</option><option value="low">' + t("sort_low") + '</option><option value="high">' + t("sort_high") + "</option></select></div>" +
      '<button type="button" class="btn btn-ghost btn-sm" id="reset">' + t("f_reset") + "</button>";
    $("#sort").value = S.sort;
  }
  function syncPressed() {
    $$("[data-f]").forEach(function (b) {
      var f = b.getAttribute("data-f"), v = b.getAttribute("data-v"), on;
      if (f === "cat") on = S.cat === v; else if (f === "size") on = S.size === +v; else on = !!S[f][v];
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("#prv").textContent = money(S.max);
    var n = activeCount();
    $("#fbtn").innerHTML = t("f_filters") + (n ? " (" + n + ")" : "");
  }
  function filtered() {
    var q = S.q.trim().toLowerCase();
    var list = D.products.filter(function (p) {
      if (S.cat !== "all" && p.cat !== S.cat) return false;
      if (Object.keys(S.type).length && !S.type[p.type]) return false;
      if (Object.keys(S.origin).length && !S.origin[p.origin]) return false;
      if (Object.keys(S.color).length && !p.colors.some(function (c) { return S.color[c]; })) return false;
      if (S.size && (S.size < p.size[0] || S.size > p.size[1])) return false;
      if (S.offer.sale && !p.was) return false;
      if (S.offer["new"] && p.tag !== "new") return false;
      if (S.offer.best && p.tag !== "best") return false;
      if (p.price > S.max) return false;
      if (q) {
        var hay = (p.name.en + " " + p.name.ar + " " + ["en", "ar", "fr"].map(function (l) { return (I[l]["type_" + p.type] || "") + " " + (I[l]["cat_" + p.cat] || ""); }).join(" ")).toLowerCase();
        if (q.split(/\s+/).some(function (w) { return hay.indexOf(w) < 0; })) return false;
      }
      return true;
    });
    if (S.sort === "low") list.sort(function (a, b) { return a.price - b.price; });
    if (S.sort === "high") list.sort(function (a, b) { return b.price - a.price; });
    return list;
  }
  function renderGrid() {
    var list = filtered();
    lastList = list;
    $("#count").textContent = t("c_count", { n: list.length });
    // Page title and breadcrumb follow the active category / offer, like a department page
    var ttl = S.offer.sale ? t("nav_sale") : S.offer["new"] ? t("nav_new") : t("c_title");
    if (S.cat !== "all") ttl = t("nav_" + S.cat) + (S.offer.sale ? " · " + t("nav_sale") : S.offer["new"] ? " · " + t("nav_new") : "");
    var oKeys = Object.keys(S.origin), only = oKeys.length === 1 && S.cat === "all" && !S.q && !Object.keys(S.type).length && !Object.keys(S.offer).length ? oKeys[0] : "";
    if (only === "local" || only === "import") ttl = t(only === "local" ? "w1_t" : "w2_t");
    var h1 = $("#page h1"); if (h1) h1.textContent = ttl;
    var lead = $("#page .pagehead .lead");
    if (lead) {
      if (!lead.getAttribute("data-i0")) lead.setAttribute("data-i0", lead.getAttribute("data-i") || "c_sub");
      var lk = only === "local" ? "w1_p" : only === "import" ? "w2_p" : lead.getAttribute("data-i0");
      lead.setAttribute("data-i", lk); lead.innerHTML = t(lk);
    }
    var cr = $("#crumbs");
    if (cr) cr.innerHTML = '<a href="index.html">' + t("crumb_home") + '</a><span>/</span><a href="collection.html#all">' + t("nav_collection") + "</a>" + (ttl !== t("c_title") ? "<span>/</span><b>" + esc(ttl) + "</b>" : "");
    $$(".mm-item").forEach(function (m) { m.classList.toggle("is-cur", !!m.querySelector('[href="collection.html#cat=' + S.cat + '"]')); });
    $("#grid").innerHTML = list.length ? list.map(function (p, i) { return card(p, i, S.size || ""); }).join("") :
      '<div class="empty" style="grid-column:1/-1"><p>' + t("c_empty") + '</p><button class="btn btn-ghost btn-sm" type="button" data-reset="1">' + t("f_reset") + "</button></div>";
    syncPressed();
    frameFn();
  }
  function resetFilters() { S = freshS(); buildFilters(); renderGrid(); }
  // Hash links: #women (old), or #cat=women&type=boot&tag=new&sale=1&origin=local&q=clog
  function presetFromHash() {
    var h = (location.hash || "").replace("#", "");
    if (h === "sizes") return false;
    S = freshS();
    if (h === "men" || h === "women" || h === "kids") { S.cat = h; return true; }
    h.split("&").forEach(function (kv) {
      var i = kv.indexOf("="); if (i < 0) return;
      var k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1));
      if (k === "cat" && /^(men|women|kids)$/.test(v)) S.cat = v;
      if (k === "type") S.type[v] = true;
      if (k === "origin") S.origin[v] = true;
      if (k === "tag" && /^(new|best)$/.test(v)) S.offer[v] = true;
      if (k === "sale") S.offer.sale = true;
      if (k === "q") S.q = v;
    });
    return true;
  }
  var collectionBound = false;
  function collection() {
    $("#notice").hidden = !C.sampleNotice;
    buildFilters(); renderGrid();
    if (collectionBound) return;
    collectionBound = true;
    var f = $("#filters");
    f.addEventListener("click", function (e) {
      var b = e.target.closest("[data-f]"), r = e.target.closest("#reset");
      if (r) return resetFilters();
      if (!b) return;
      var k = b.getAttribute("data-f"), v = b.getAttribute("data-v");
      if (k === "cat") S.cat = v;
      else if (k === "size") S.size = S.size === +v ? 0 : +v;
      else if (S[k][v]) delete S[k][v]; else S[k][v] = true;
      renderGrid();
    });
    f.addEventListener("input", function (e) {
      if (e.target.id === "q") S.q = e.target.value;
      if (e.target.id === "pr") S.max = +e.target.value;
      renderGrid();
    });
    f.addEventListener("change", function (e) { if (e.target.id === "sort") { S.sort = e.target.value; renderGrid(); } });
    $("#grid").addEventListener("click", function (e) { if (e.target.closest("[data-reset]")) resetFilters(); });
    $("#fbtn").addEventListener("click", function () {
      var open = f.classList.toggle("open");
      this.setAttribute("aria-expanded", open ? "true" : "false");
    });
    window.addEventListener("hashchange", function () {
      if (presetFromHash() === false) return;
      buildFilters(); renderGrid();
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); }
    });
  }

  /* ---------- Stores ---------- */
  var cityFilter = "all";
  function mapArt(seed) {
    var s = seed * 9301 + 49297;
    function rnd() { s = (s * 9301 + 49297) % 233280; return s / 233280; }
    var roads = "", i;
    for (i = 0; i < 7; i++) {
      var y = 20 + rnd() * 220, y2 = 20 + rnd() * 220;
      roads += '<path d="M-10 ' + y.toFixed(0) + " Q200 " + (y + rnd() * 80 - 40).toFixed(0) + " 410 " + y2.toFixed(0) + '" stroke="var(--line2)" stroke-width="' + (i % 3 === 0 ? 9 : 4) + '" fill="none"/>';
    }
    for (i = 0; i < 6; i++) {
      var x = 20 + rnd() * 360, x2 = 20 + rnd() * 360;
      roads += '<path d="M' + x.toFixed(0) + " -10 Q" + (x + rnd() * 80 - 40).toFixed(0) + " 130 " + x2.toFixed(0) + ' 270" stroke="var(--line2)" stroke-width="' + (i % 2 ? 4 : 8) + '" fill="none"/>';
    }
    var park = '<rect x="' + (40 + rnd() * 200).toFixed(0) + '" y="' + (30 + rnd() * 140).toFixed(0) + '" width="90" height="60" rx="14" fill="var(--green)" opacity=".22"/>';
    return '<svg class="tile-map" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + park + roads + "</svg>";
  }
  function hasLL(s) { return !!(+s.lat && +s.lng); }
  /* One store card: map, address (or "coming soon"), hours, every phone, Instagram / Facebook, and the right buttons for its kind */
  function storeCard(s, idx) {
    var name = L(s.name), ws = s.kind === "wholesale", addr = L(s.address || {}), ok = hasLL(s);
    var q = addr ? encodeURIComponent(addr + ", " + L(s.city) + ", Algérie") : "";
    var view = ok ? mapsView(s) : q ? "https://www.google.com/maps/search/?api=1&query=" + q : "";
    var dir = ok ? mapsDir(s) : q ? "https://www.google.com/maps/dir/?api=1&destination=" + q : "";
    var phones = s.phones && s.phones.length ? s.phones : s.phone ? [s.phone] : C.phones;
    var hours = (s.hours && L(s.hours)) || t("ps_hours_val");
    var map = C.embedMaps && (ok || q) ?
      '<iframe title="' + esc(t("ps_map", { store: name })) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=' + (ok ? ll(s) : q) + '&z=15&output=embed"></iframe>' :
      mapArt(idx + 3) + '<span class="pulse"></span>' + ICON.pin.replace("<svg", '<svg class="pin"') + (view ? "" : '<span class="map-city">' + esc(L(s.city)) + "</span>");
    var tel = phones.map(function (ph) {
      return '<span class="tel-row"><a class="tel" dir="ltr" href="tel:' + esc(String(ph).replace(/\s/g, "")) + '">' + esc(ph) + '</a> <button class="copy" type="button" data-copy="' + esc(ph) + '">' + t("ft_copy") + "</button></span>";
    }).join("");
    var soc = (s.instagram ? '<a class="soc soc-ig" href="' + esc(s.instagram) + '" target="_blank" rel="noopener">' + ICON.ig + "<span>" + t("ps_ig") + "</span></a>" : "") +
      (s.facebook ? '<a class="soc soc-fb" href="' + esc(s.facebook) + '" target="_blank" rel="noopener">' + ICON.fb + "<span>" + t("ps_fb") + "</span></a>" : "");
    var btns = ws ?
      '<a class="btn btn-wa btn-sm" href="' + wa(t("wa_ws_store", { store: name })) + '" target="_blank" rel="noopener">' + ICON.wa + t("ps_ws_ask") + "</a>" +
        (dir ? '<a class="btn btn-ghost btn-sm" href="' + esc(dir) + '" target="_blank" rel="noopener">' + ICON.pin + t("ps_dir") + "</a>" : "") +
        ($("#page").getAttribute("data-page") === "wholesale" ? "" : '<a class="btn btn-ghost btn-sm" href="wholesale.html">' + t("ps_ws_more") + ' <span class="arr" aria-hidden="true">→</span></a>') :
      (dir ? '<a class="btn btn-red btn-sm" href="' + esc(dir) + '" target="_blank" rel="noopener">' + ICON.pin + t("ps_dir") + "</a>" : "") +
        '<a class="btn btn-wa btn-sm" href="' + wa(t("wa_store", { store: name })) + '" target="_blank" rel="noopener">' + ICON.wa + t("ps_msg") + "</a>";
    return '<article class="store rv' + (ws ? " is-ws" : "") + '"><div class="map" role="img" aria-label="' + esc(t("ps_map", { store: name })) + '">' + map +
      (view ? '<a class="map-link" href="' + esc(view) + '" target="_blank" rel="noopener">' + ICON.pin + t("ps_open") + "</a>" : "") + "</div>" +
      '<div class="sinfo"><div><p class="city">' + esc(L(s.city)) + ' <span class="kind' + (ws ? " ws" : "") + '">' + t(ws ? "ps_kind_ws" : "ps_kind_retail") + "</span></p><h3>" + esc(name) +
      (s.sample && C.sampleNotice ? '<span class="sample">' + t("ps_sample") + "</span>" : "") + "</h3></div>" +
      '<dl class="info"><dt>' + t("ps_addr") + "</dt><dd>" + (addr ? esc(addr) : '<span class="soon-txt">' + t("ps_addr_soon") + "</span>") + "</dd><dt>" + t("ps_hours") + "</dt><dd>" + esc(hours) + "</dd><dt>" + t("ps_phone") + '</dt><dd class="tels">' + tel + "</dd>" +
      (soc ? "<dt>" + t("ps_follow") + '</dt><dd class="socs">' + soc + "</dd>" : "") + "</dl>" +
      '<div class="sbtns">' + btns + "</div></div></article>";
  }
  function stores() {
    if (!HAS_STORES) {
      $("#cities").innerHTML = "";
      $("#storeList").innerHTML = '<div class="empty" style="grid-column:1/-1"><p>' + t("ps_none") + '</p><a class="btn btn-wa btn-sm" style="margin-top:16px" href="' + wa(t("wa_general")) + '" target="_blank" rel="noopener">' + ICON.wa + t("ps_ask") + "</a></div>";
      return;
    }
    var cities = ['<button type="button" class="chip" data-city="all" aria-pressed="' + (cityFilter === "all") + '">' + t("ps_all") + "</button>"]
      .concat(D.stores.map(function (s) { return '<button type="button" class="chip" data-city="' + esc(s.id) + '" aria-pressed="' + (cityFilter === s.id) + '">' + esc(L(s.city)) + (s.kind === "wholesale" ? " · " + t("ps_kind_ws") : "") + "</button>"; })).join("");
    $("#cities").innerHTML = cities;
    var list = D.stores.filter(function (s) { return cityFilter === "all" || s.id === cityFilter; });
    var shops = list.filter(function (s) { return s.kind !== "wholesale"; }), whs = list.filter(function (s) { return s.kind === "wholesale"; }), n = 0;
    function group(items, id, h, p, extra) {
      return items.length ? '<section class="st-group' + (id === "wholesale" ? " st-ws" : "") + '" id="' + id + '"><div class="st-head rv"><h2>' + t(h) + "</h2><p>" + t(p) + "</p>" + (extra || "") + "</div>" +
        items.map(function (s) { return storeCard(s, n++); }).join("") + "</section>" : "";
    }
    $("#storeList").innerHTML = group(shops, "shops", "ps_retail_h", "ps_retail_p") +
      group(whs, "wholesale", "ps_ws_h", "ps_ws_p", '<a class="st-more" href="wholesale.html">' + t("ps_ws_more") + ' <span class="arr" aria-hidden="true">→</span></a>');
  }

  /* ---------- Wholesale page (/wholesale) ---------- */
  function wholesalePage() {
    var whs = D.stores.filter(function (s) { return s.kind === "wholesale"; }), st = whs[0];
    var phones = st && st.phones && st.phones.length ? st.phones : C.phones;
    var stepIco = [ICON.chat, ICON.grid, ICON.truck], benIco = [ICON.hammer, ICON.box, ICON.truck, ICON.spark];
    var steps = [1, 2, 3].map(function (k) {
      return '<li class="wh-step rv" style="--i:' + k + '"><span class="wh-n">' + k + '</span><span class="wh-ico">' + stepIco[k - 1] + "</span><h3>" + t("wh_s" + k + "_t") + "</h3><p>" + t("wh_s" + k + "_p") + "</p></li>";
    }).join("");
    var bens = [1, 2, 3, 4].map(function (k) {
      return '<div class="wh-ben rv"><div class="ico">' + benIco[k - 1] + "</div><h3>" + t("wh_b" + k + "_t") + "</h3><p>" + t("wh_b" + k + "_p") + "</p></div>";
    }).join("");
    var waBtn = '<a class="btn btn-wa" href="' + wa(t("wa_wholesale")) + '" target="_blank" rel="noopener">' + ICON.wa + t("wh_cta") + "</a>";
    $("#page").innerHTML =
      '<section class="wh-hero"><div class="wrap wh-hero-in"><div class="wh-copy">' +
      '<span class="eyebrow">' + t("wh_eyebrow") + "</span><h1>" + t("wh_title") + '</h1><p class="lead">' + t("wh_sub") + "</p>" +
      '<div class="cta">' + waBtn + (phones[0] ? '<a class="btn btn-ghost" dir="ltr" href="tel:' + esc(String(phones[0]).replace(/\s/g, "")) + '">' + ICON.phone + esc(phones[0]) + "</a>" : "") + "</div>" +
      '<div class="stats"><div class="stat"><b data-to="69">69</b><span>' + t("wh_st_w") + '</span></div><div class="stat"><b data-to="3">3</b><span>' + t("wh_st_g") + '</span></div><div class="stat"><b data-to="3">3</b><span>' + t("wh_st_c") + "</span></div></div></div>" +
      '<div class="wh-art"><div class="dl-host" id="whScene"></div></div></div></section>' +
      '<section class="sec"><div class="wrap"><h2 class="rv">' + t("wh_how") + '</h2><ol class="wh-steps">' + steps + "</ol></div></section>" +
      (whs.length ? '<section class="sec alt"><div class="wrap"><h2 class="rv">' + t("wh_store_h") + '</h2><div class="stores">' + whs.map(function (x, i) { return storeCard(x, i + 5); }).join("") + "</div></div></section>" : "") +
      '<section class="sec"><div class="wrap"><h2 class="rv">' + t("wh_why") + '</h2><div class="wh-bens">' + bens + "</div>" +
      '<div class="band rv" style="margin-top:44px"><div><h2>' + t("wh_band_t") + "</h2><p>" + t("wh_band_p") + '</p></div><a class="btn btn-white" href="' + wa(t("wa_wholesale")) + '" target="_blank" rel="noopener">' + ICON.wa + t("wh_cta") + "</a></div></div></section>";
    var M = window.AbdMotion;
    if (M) {
      M.delivery($("#whScene"), "loop", dlLabels(st ? L(st.city) : "", t("wh_to")));
      $$("[data-to]").forEach(function (el) { M.countUp(el); });
    }
  }

  /* ---------- Sub-brand page: Mamlakat Asaka (/mamlakat-asaka) ---------- */
  function brandPage() {
    var b = BRAND, st = null;
    D.stores.forEach(function (x) { if (x.id === b.id) st = x; });
    var phones = (st && st.phones && st.phones.length ? st.phones : b.phones);
    var map = "https://www.google.com/maps/search/?api=1&query=" + b.lat + "," + b.lng;
    var list = D.products.filter(function (p) { return p.brand === b.id; });
    lastList = list;
    var calls = phones.map(function (ph) {
      return '<a class="btn btn-ghost" dir="ltr" href="tel:' + esc(ph.replace(/\s/g, "")) + '">' + t("br_call", { n: esc(ph) }) + "</a>";
    }).join("");
    $("#page").innerHTML =
      '<div class="wrap pagehead"><span class="eyebrow">' + t("br_by") + "</span><h1>" + esc(L(b.name)) + '</h1><p class="lead">' + t("br_sub") + "</p>" +
      '<p class="meta">' + t("br_addr") + "</p>" +
      '<div class="sbtns" id="brandBtns" style="margin-top:20px"><a class="btn btn-wa" href="' + esc(wa("")) + '" target="_blank" rel="noopener">' + ICON.wa + t("br_wa") + "</a>" + calls +
      '<a class="btn btn-ghost" href="' + esc((st && st.instagram) || b.instagram) + '" target="_blank" rel="noopener">' + ICON.ig + t("br_ig") + "</a>" +
      (st && st.facebook ? '<a class="btn btn-ghost" href="' + esc(st.facebook) + '" target="_blank" rel="noopener">' + ICON.fb + t("ps_fb") + "</a>" : "") +
      '<a class="btn btn-red" href="' + map + '" target="_blank" rel="noopener">' + ICON.pin + t("br_map") + "</a></div></div>" +
      '<div class="wrap" style="padding-bottom:64px"><div class="grid" id="grid">' +
      (list.length ? list.map(function (p, i) { return card(p, i); }).join("") : '<div class="empty" style="grid-column:1/-1"><p>' + t("br_empty") + "</p></div>") + "</div>" +
      '<p style="margin-top:32px"><a class="btn btn-dark" href="collection.html#all">' + t("br_see") + ' <span class="arr" aria-hidden="true">→</span></a></p></div>';
  }

  /* ---------- Shoe viewer: pick a shoe, flip through, choose colour and size ---------- */
  var V = null;
  function qvEl() { return document.getElementById("qv"); }
  function qvEnsure() {
    if (qvEl()) return;
    var d = document.createElement("div");
    d.id = "qv"; d.className = "qv"; d.hidden = true;
    d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
    document.body.appendChild(d);
    d.addEventListener("click", function (e) {
      if (e.target === d) return qvClose();
      var n = e.target.closest("[data-qv]"); if (!n) return;
      var a = n.getAttribute("data-qv");
      if (a === "close") qvClose();
      else if (a === "next") qvGo(1);
      else if (a === "prev") qvGo(-1);
      else if (a === "pick") qvTo(+n.getAttribute("data-i"));
      else if (a === "photo") qvShowPhoto(lastList[V.i], +n.getAttribute("data-i"));
      else if (a === "color") qvColor(n.getAttribute("data-v"));
      else if (a === "size") qvSize(+n.getAttribute("data-v"));
      else if (a === "add") qvAdd();
    });
    var x0 = null;
    d.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    d.addEventListener("touchend", function (e) {
      if (x0 === null || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 60 && e.target.closest(".qv-stage")) qvGo((dx < 0) === (lang !== "ar") ? 1 : -1);
    }, { passive: true });
    document.addEventListener("keydown", function (e) {
      if (!V) return;
      if (e.key === "Escape") qvClose();
      var rtl = lang === "ar";
      if (e.key === "ArrowRight") qvGo(rtl ? -1 : 1);
      if (e.key === "ArrowLeft") qvGo(rtl ? 1 : -1);
    });
  }
  function qvMain(p) {
    if (V.color && p.colors.indexOf(V.color) > -1) return V.color;
    for (var i = 0; i < p.colors.length; i++) if (colorQty(p, p.colors[i]) > 0) return p.colors[i];
    return p.colors[0];
  }
  function qvSizesHtml(p, main) {
    var h = "", gone = false;
    for (var s = p.size[0]; s <= p.size[1]; s++) {
      if (stockQty(p, main, s) > 0) h += '<button type="button" class="chip sq" data-qv="size" data-v="' + s + '" aria-pressed="' + (V.size === s) + '">' + s + "</button>";
      else { gone = true; h += '<button type="button" class="chip sq so" data-qv="size" data-v="' + s + '" disabled aria-pressed="false" aria-label="' + s + " - " + t("so") + '" title="' + t("so") + '"><s>' + s + "</s></button>"; }
    }
    return h + (gone ? '<p class="so-note">' + t("so_note") + "</p>" : "");
  }
  function qvAccent(p, main) { return p.colors.filter(function (c) { return c !== main; })[0] || "white"; }
  /* Photos: staff can tag a photo with a colour (photoColors runs parallel to photos); show the selected colour's photo */
  function qvPhotos(p) { return p.photos && p.photos.length ? p.photos : p.img ? [p.img] : []; }
  function qvPhotoFor(p, c) { var pc = p.photoColors || [], ph = qvPhotos(p); for (var k = 0; k < ph.length; k++) if (pc[k] && pc[k] === c) return k; return -1; }
  function qvPhotoIdx(p, main) {
    var n = qvPhotos(p).length;
    if (V.ph !== null && V.ph < n) return V.ph;
    var k = qvPhotoFor(p, main); return k < 0 ? 0 : k;
  }
  function qvPic(p, k, cls) { return '<img class="photo ' + (cls || "") + '" src="' + esc(qvPhotos(p)[k]) + '" alt="' + esc(L(p.name)) + '">'; }
  function qvPicsHtml(p, cur) {
    var ph = qvPhotos(p); if (ph.length < 2) return "";
    return '<div class="qv-pics">' + ph.map(function (u, k) {
      return '<button type="button" data-qv="photo" data-i="' + k + '" aria-pressed="' + (k === cur) + '" aria-label="' + esc(t("v_photo", { n: k + 1 })) + '"><img src="' + esc(u) + '" alt="" loading="lazy"></button>';
    }).join("") + "</div>";
  }
  function qvShowPhoto(p, k) {
    var st = qvEl().querySelector(".qv-stage"), img = null;
    if (st) for (var c = st.firstChild; c; c = c.nextSibling) if (c.nodeName === "IMG") { img = c; break; } // not the product thumbnails
    V.ph = k;
    if (img) { var tmp = document.createElement("div"); tmp.innerHTML = qvPic(p, k, "swap"); img.parentNode.replaceChild(tmp.firstChild, img); }
    $$("[data-qv=photo]", qvEl()).forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-i") === k ? "true" : "false"); });
  }
  function qvOpen(id) {
    var i = -1; lastList.forEach(function (p, k) { if (p.id === id) i = k; });
    if (i < 0) { D.products.forEach(function (p) { if (p.id === id) { lastList = [p]; i = 0; } }); }
    if (i < 0) return;
    V = { i: i, color: null, size: 0, ph: null, from: document.activeElement };
    qvRender("in-next");
    qvEl().hidden = false;
    document.body.style.overflow = "hidden";
    var x = qvEl().querySelector("[data-qv=close]"); if (x) x.focus();
  }
  function qvClose() {
    if (!V) return;
    qvEl().hidden = true; document.body.style.overflow = "";
    var f = V.from; V = null;
    if (f && f.focus) try { f.focus(); } catch (e) {}
  }
  function qvGo(d) { var n = lastList.length; V.i = (V.i + d + n) % n; V.color = null; V.size = 0; V.ph = null; qvRender(d > 0 ? "in-next" : "in-prev"); }
  function qvTo(k) { var dir = k > V.i ? "in-next" : "in-prev"; V.i = k; V.color = null; V.size = 0; V.ph = null; qvRender(dir); }
  function qvColor(c) {
    var p = lastList[V.i]; V.color = c;
    var main = qvMain(p), st = qvEl().querySelector(".qv-stage");
    var old = st.querySelector(".shoe"), tmp = document.createElement("div");
    if (old && !qvPhotos(p).length) {
      tmp.innerHTML = shoe(p.type, main, qvAccent(p, main), "swap");
      old.parentNode.replaceChild(tmp.firstChild, old);
    }
    var pk = qvPhotoFor(p, main);
    if (pk > -1 && pk !== qvPhotoIdx(p, main)) qvShowPhoto(p, pk);
    else if (pk > -1) V.ph = pk;
    st.querySelector(".qv-disc").style.background = colHex(main);
    $$("[data-qv=color]", qvEl()).forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-v") === main ? "true" : "false"); });
    $("#qvCol", qvEl()).textContent = colName(main);
    if (V.size && stockQty(p, main, V.size) < 1) V.size = 0;
    var sg = $("#qvSizes", qvEl()); if (sg) sg.innerHTML = qvSizesHtml(p, main);
    qvSync();
  }
  function qvAdd() {
    var p = lastList[V.i];
    if (!V.size) {
      $("#qvErr", qvEl()).textContent = t("need_size");
      var g = $("#qvSizes", qvEl()); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
      return;
    }
    if (!bagAdd(p.id, qvMain(p), V.size)) {
      $("#qvErr", qvEl()).textContent = t("max_stock", { n: stockQty(p, qvMain(p), V.size) });
      return;
    }
    qvClose();
    bagOpen(true, true);
  }
  function qvSize(s) {
    var e = $("#qvErr", qvEl()); if (e) e.textContent = "";
    V.size = V.size === s ? 0 : s;
    $$("[data-qv=size]", qvEl()).forEach(function (b) { if (!b.disabled) b.setAttribute("aria-pressed", +b.getAttribute("data-v") === V.size ? "true" : "false"); });
    qvSync();
  }
  function qvSync() {
    var p = lastList[V.i], main = qvMain(p), w = $("#qvWa", qvEl());
    if (!w) return;
    w.setAttribute("href", wa(t("wa_order", { name: L(p.name), price: money(p.price), color: colName(main), size: V.size || "—" })));
  }
  function qvRender(anim) {
    var p = lastList[V.i], main = qvMain(p), acc = qvAccent(p, main), n = lastList.length;
    var thumbs = lastList.map(function (q, k) {
      return '<button type="button" data-qv="pick" data-i="' + k + '" aria-label="' + esc(L(q.name)) + '"' + (k === V.i ? ' aria-current="true"' : "") + ">" + pic(q) + "</button>";
    }).join("");
    var cols = p.colors.map(function (k) {
      var gone = colorQty(p, k) < 1;
      return '<button type="button" class="sw' + colCls(k) + (gone ? " so" : "") + '" data-qv="color" data-v="' + esc(k) + '" style="background:' + colHex(k) + '" aria-label="' + esc(colName(k)) + (gone ? " - " + t("so") : "") + '" title="' + esc(gone ? t("so") : colName(k)) + '" aria-pressed="' + (k === main) + '"></button>';
    }).join("");
    var sizes = qvSizesHtml(p, main), live = canBuy(p) && inStock(p);
    qvEl().innerHTML =
      '<div class="qv-card"><button type="button" class="qv-x" data-qv="close" aria-label="' + t("v_close") + '">×</button>' +
      '<div class="qv-stage"><span class="qv-disc" style="background:' + colHex(main) + '"></span>' + (qvPhotos(p).length ? qvPic(p, qvPhotoIdx(p, main), anim) : shoe(p.type, main, acc, anim)) +
      '<button type="button" class="qv-nav prev" data-qv="prev" aria-label="' + t("v_prev") + '"><span>←</span></button>' +
      '<button type="button" class="qv-nav next" data-qv="next" aria-label="' + t("v_next") + '"><span>→</span></button>' +
      '<span class="qv-count">' + t("v_of", { a: V.i + 1, b: n }) + "</span>" +
      '<div class="qv-thumbs">' + thumbs + "</div></div>" +
      '<div class="qv-info"><span class="eyebrow">' + t("cat_" + p.cat) + " · " + t("type_" + p.type) + "</span>" +
      "<h2>" + esc(L(p.name)) + '</h2><p class="meta">' + t(p.origin === "local" ? "o_local" : "o_import") + "</p>" + qvPicsHtml(p, qvPhotoIdx(p, main)) +
      (live ?
        "<div>" + priceHtml(p, true) + (p.was ? ' <span class="badge sale inline">-' + off(p) + "%</span>" : "") + "</div>" +
        '<div><span class="lab">' + t("f_color") + ': <b id="qvCol">' + esc(colName(main)) + '</b></span><div class="swatches">' + cols + "</div></div>" +
        '<div><span class="lab lab-row"><span>' + t("f_size") + '</span><a href="collection.html#sizes">' + t("mm_size") + '</a></span><div class="sizegrid" id="qvSizes">' + sizes + '</div><p class="qv-err" id="qvErr" role="alert"></p></div>' +
        '<button type="button" class="btn btn-dark btn-block btn-lg" data-qv="add">' + ICON.bag + t("add") + "</button>" +
        '<a class="btn btn-ghost btn-block" id="qvWa" href="#" target="_blank" rel="noopener">' + ICON.wa + t("order") + "</a>" :
        (canBuy(p) ? "<div>" + priceHtml(p, true) + ' <span class="badge soon inline">' + t("so") + '</span></div><p class="meta">' + t("so_p") + "</p>" :
          '<div><span class="badge soon inline">' + t("soon") + '</span></div><p class="meta">' + t("soon_p") + "</p>") +
        '<div><span class="lab">' + t("f_color") + ': <b id="qvCol">' + esc(colName(main)) + '</b></span><div class="swatches">' + cols + "</div></div>" +
        '<a class="btn btn-wa btn-block btn-lg" href="' + wa(t(canBuy(p) ? "wa_ask" : "wa_notify", { name: L(p.name) })) + '" target="_blank" rel="noopener">' + ICON.wa + t(canBuy(p) ? "ask" : "notify") + "</a>") +
      '<ul class="qv-perks"><li>' + ICON.truck + t("qv_ship") + "</li><li>" + ICON.lock + t(CARD_ON ? "qv_payc" : CCP_ON ? "qv_pay" : "qv_payo") + "</li><li>" + ICON.box + t("d_p3") + "</li></ul></div></div>";
    qvSync();
    var cur = qvEl().querySelector('.qv-thumbs [aria-current="true"]');
    if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ inline: "center", block: "nearest" }); } catch (e) {} }
  }

  /* ---------- Scroll motion: background, progress bar, shoes that move as you scroll ---------- */
  function initFx() {
    if (reduce || document.getElementById("fx")) return;
    var fx = document.createElement("div");
    fx.id = "fx"; fx.className = "fx"; fx.setAttribute("aria-hidden", "true");
    var prints = [[8, 12, -20, 70], [78, 30, 18, 130], [20, 62, 12, 40], [86, 70, -14, 100], [48, 86, 8, 160]];
    fx.innerHTML = '<i class="b b1"></i><i class="b b2"></i><i class="b b3"></i>' + prints.map(function (p) {
      return '<svg class="gfp" viewBox="0 0 44 26" style="--x:' + p[0] + "%;--y:" + p[1] + "%;--r:" + p[2] + "deg;--d:" + p[3] + '"><use href="#fp"/></svg>';
    }).join("");
    document.body.insertBefore(fx, document.body.firstChild);
    var bar = document.createElement("div"); bar.className = "prog"; document.body.appendChild(bar);
    var ticking = false;
    frameFn = function () {
      ticking = false;
      var y = window.pageYOffset, vh = window.innerHeight;
      var h = Math.max(1, document.documentElement.scrollHeight - vh), p = Math.min(1, y / h);
      fx.style.setProperty("--sp", p.toFixed(4));
      bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
      var hs = document.getElementById("heroMp");
      if (hs && y < 1000) hs.style.transform = "translate3d(0," + (y * 0.16).toFixed(1) + "px,0)";
      $$(".card .shoe").forEach(function (s) {
        var r = s.parentNode.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        var q = ((r.top + r.height / 2) - vh / 2) / (vh / 2);
        s.style.setProperty("--p", Math.max(-1, Math.min(1, q)).toFixed(3));
      });
    };
    var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(frameFn); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
  }

  /* ---------- Shared handlers ---------- */
  document.addEventListener("click", function (e) {
    var ob = e.target.closest("[data-openbag]");
    if (ob) { e.preventDefault(); bagOpen(true); return; }
    var vw = e.target.closest("[data-view]");
    if (vw) { qvOpen(+vw.getAttribute("data-view")); return; }
    var c = e.target.closest("[data-copy]");
    if (c) {
      var txt = c.getAttribute("data-copy"), old = c.textContent;
      var done = function () { c.textContent = t("ft_copied"); setTimeout(function () { c.textContent = old; }, 1400); };
      try { navigator.clipboard.writeText(txt).then(done, function () {}); } catch (err) {}
    }
    var ct = e.target.closest("[data-city]");
    if (ct) { cityFilter = ct.getAttribute("data-city"); stores(); reveal(); }
  });

  /* ---------- Bag (cart): saved on this device ---------- */
  var BK = "abdellis-bag";
  function byId(id) { for (var i = 0; i < D.products.length; i++) if (D.products[i].id === id) return D.products[i]; return null; }
  function bagLoad() {
    var b = [];
    try { b = JSON.parse(localStorage.getItem(BK) || "[]"); } catch (e) { b = []; }
    if (!Array.isArray(b)) b = [];
    b = b.filter(function (x) { return x && byId(x.id) && canBuy(byId(x.id)) && x.q > 0; });
    b.forEach(function (x) { x.q = Math.min(x.q, bagCap(byId(x.id), x.c, x.s)); }); // never more than is in stock
    return b.filter(function (x) { return x.q > 0; });
  }
  var BAG = bagLoad();
  function bagSave() { try { localStorage.setItem(BK, JSON.stringify(BAG)); } catch (e) {} bagCount(); }
  function bagAdd(id, c, s) {
    var cap = bagCap(byId(id), c, s);
    for (var i = 0; i < BAG.length; i++) if (BAG[i].id === id && BAG[i].c === c && BAG[i].s === s) {
      if (BAG[i].q >= cap) return false;
      BAG[i].q += 1; bagSave(); return true;
    }
    if (cap < 1) return false;
    BAG.push({ id: id, c: c, s: s, q: 1 }); bagSave(); return true;
  }
  function bagQty() { return BAG.reduce(function (n, x) { return n + x.q; }, 0); }
  function bagSub() { return BAG.reduce(function (n, x) { return n + byId(x.id).price * x.q; }, 0); }
  function bagCount() {
    var n = bagQty(), el = $("#bagN");
    if (!el) return;
    el.textContent = n; el.hidden = !n;
    el.classList.remove("bump"); void el.offsetWidth; if (n) el.classList.add("bump");
  }
  function bagEnsure() {
    if ($("#bag")) return;
    var d = document.createElement("div");
    d.id = "bag"; d.className = "bag"; d.hidden = true;
    d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
    document.body.appendChild(d);
    d.addEventListener("click", function (e) {
      var n = e.target.closest("[data-bag]"); if (!n) return;
      var a = n.getAttribute("data-bag"), k = +n.getAttribute("data-k");
      if (a === "close") return bagOpen(false);
      if (a === "plus") BAG[k].q = Math.min(bagCap(byId(BAG[k].id), BAG[k].c, BAG[k].s), BAG[k].q + 1);
      if (a === "minus") BAG[k].q = BAG[k].q - 1;
      if (a === "rm") BAG[k].q = 0;
      BAG = BAG.filter(function (x) { return x.q > 0; });
      bagSave(); renderBag(false);
      if ($("#page").getAttribute("data-page") === "checkout") checkout();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#bag").hidden) bagOpen(false); });
  }
  function freeMeter(sub) {
    var left = Math.max(0, DL.freeFrom - sub), pct = Math.min(100, Math.round(sub / DL.freeFrom * 100));
    return '<div class="free"><p>' + ICON.truck + (left ? t("bag_free_left", { amt: "<b>" + money(left) + "</b>" }) : "<b>" + t("bag_free_ok") + "</b>") + '</p><div class="meter"><i style="width:' + pct + '%"></i></div></div>';
  }
  function lineHtml(x, k, editable) {
    var p = byId(x.id);
    return '<li class="line"><span class="l-art">' + pic(p) + '</span><div class="l-info"><b>' + esc(L(p.name)) + "</b>" +
      '<span class="l-meta">' + esc(colName(x.c)) + " · " + t("c_size") + " " + esc(x.s) + "</span>" +
      (editable ? '<div class="l-row"><div class="qty"><button type="button" data-bag="minus" data-k="' + k + '" aria-label="' + t("bag_minus") + '">−</button><span>' + x.q + '</span><button type="button" data-bag="plus" data-k="' + k + '" aria-label="' + t("bag_plus") + '"' + (x.q >= bagCap(p, x.c, x.s) ? " disabled" : "") + '>+</button></div>' +
        '<button type="button" class="l-rm" data-bag="rm" data-k="' + k + '">' + t("bag_remove") + "</button></div>" : '<span class="l-meta">× ' + x.q + "</span>") +
      '</div><span class="l-price">' + money(p.price * x.q) + "</span></li>";
  }
  function renderBag(added) {
    var d = $("#bag"), n = bagQty(), sub = bagSub();
    d.setAttribute("aria-label", t("bag_title"));
    var body = BAG.length ?
      freeMeter(sub) + '<ul class="lines">' + BAG.map(function (x, k) { return lineHtml(x, k, true); }).join("") + "</ul>" :
      '<div class="bag-empty">' + ICON.bag + "<p>" + t("bag_empty") + '</p><a class="btn btn-dark" href="collection.html#all">' + t("bag_empty_cta") + "</a></div>";
    d.innerHTML = '<div class="bag-veil" data-bag="close"></div><aside class="bag-panel">' +
      '<header class="bag-head"><h2>' + t("bag_title") + (n ? " <small>(" + n + ")</small>" : "") + '</h2><button type="button" class="icon-btn" data-bag="close" aria-label="' + t("v_close") + '">' + ICON.x + "</button></header>" +
      (added ? '<p class="bag-added">✓ ' + t("bag_added") + "</p>" : "") +
      '<div class="bag-body">' + body + "</div>" +
      (BAG.length ? '<footer class="bag-foot"><div class="sumrow"><span>' + t("bag_sub") + "</span><b>" + money(sub) + '</b></div><p class="bag-note">' + t("bag_ship_note") + "</p>" +
        '<a class="btn btn-dark btn-block btn-lg" href="checkout.html">' + ICON.lock + t("bag_checkout") + "</a>" +
        '<button type="button" class="btn btn-ghost btn-block" data-bag="close">' + t("bag_continue") + "</button>" +
        '<div class="paylogos"><span>' + ICON.cash + "COD</span>" + (CCP_ON ? "<span>" + ICON.post + "CCP</span><span>" + ICON.post + "BaridiMob</span>" : "") + (PAY.card && PAY.card.enabled ? "<span>" + ICON.card + "CIB</span>" : "") + "</div></footer>" : "") +
      "</aside>";
  }
  function bagOpen(open, added) {
    bagEnsure();
    var d = $("#bag");
    if (open) {
      renderBag(added); d.hidden = false; document.body.classList.add("lock");
      requestAnimationFrame(function () { d.classList.add("in"); var x = d.querySelector(".bag-head .icon-btn"); if (x) x.focus(); });
    } else {
      d.classList.remove("in"); document.body.classList.remove("lock");
      setTimeout(function () { d.hidden = true; }, reduce ? 0 : 280);
    }
  }

  /* ---------- Checkout: details → delivery → payment → WhatsApp confirmation ---------- */
  var CK = "abdellis-co", CO = { name: "", phone: "", wil: 0, commune: "", addr: "", method: "home", store: "", pay: "cod", note: "" };
  try { var savedCo = JSON.parse(localStorage.getItem(CK) || "null"); if (savedCo) for (var ck in CO) if (savedCo[ck] !== undefined) CO[ck] = savedCo[ck]; } catch (e) {}
  var PAY = C.payments || { cod: true, ccp: { enabled: false }, card: { enabled: false } };
  var BM_ON = !!(PAY.baridimob && PAY.baridimob.enabled);
  var PSTORES = D.stores.filter(function (x) { return x.sellsOnline; });
  if (CO.pay === "card" || CO.pay === "edahabia" || (CO.pay === "ccp" && !CCP_ON) || (CO.pay === "baridimob" && !BM_ON) || ["cod", "ccp", "baridimob"].indexOf(CO.pay) < 0) CO.pay = "cod";
  if (CO.method === "pickup" && !PSTORES.length) CO.method = "home";
  if (["home", "desk", "pickup"].indexOf(CO.method) < 0) CO.method = "home";
  if (!PSTORES.some(function (x) { return x.id === CO.store; })) CO.store = PSTORES.length ? PSTORES[0].id : "";
  function coSave() { try { localStorage.setItem(CK, JSON.stringify({ name: CO.name, phone: CO.phone, wil: CO.wil, commune: CO.commune, addr: CO.addr, method: CO.method, store: CO.store, pay: CO.pay })); } catch (e) {} }
  function wilRow(code) { for (var i = 0; i < D.wilayas.length; i++) if (D.wilayas[i][0] === +code) return D.wilayas[i]; return null; }
  function fee(method, wil, sub) {
    if (method === "pickup") return 0;
    if (DL.freeFrom > 0 && sub >= DL.freeFrom) return 0;
    if (!wil) return null;
    var w = wilRow(wil);
    if (w && w[3] != null && w[4] != null) return method === "home" ? w[3] : w[4];
    var far = DL.far && DL.far.wilayas.indexOf(+wil) > -1;
    return far ? DL.far[method] : DL[method];
  }
  function wilName(code) {
    for (var i = 0; i < D.wilayas.length; i++) if (D.wilayas[i][0] === +code) return D.wilayas[i][0] + " - " + (lang === "ar" ? D.wilayas[i][2] : D.wilayas[i][1]);
    return "";
  }
  function feeLabel(v) { return v === null ? "—" : v === 0 ? t("co_free") : money(v); }
  function coSummary() {
    var sub = bagSub(), f = fee(CO.method, CO.wil, sub), total = sub + (f || 0);
    return '<h2>' + t("co_summary") + ' <a href="#" data-openbag="1">' + t("co_edit") + "</a></h2>" +
      '<ul class="lines">' + BAG.map(function (x, k) { return lineHtml(x, k, false); }).join("") + "</ul>" +
      freeMeter(sub) +
      '<div class="sumrow"><span>' + t("bag_sub") + "</span><span>" + money(sub) + "</span></div>" +
      '<div class="sumrow"><span>' + t("co_fee") + "</span><span>" + (f === null ? '<em>' + t("co_tbd") + "</em>" : feeLabel(f)) + "</span></div>" +
      '<div class="sumrow total"><span>' + t("co_total") + "</span><b>" + money(total) + "</b></div>";
  }
  function radioCard(name, val, title, sub, right, checked, disabled, icon) {
    return '<label class="rc' + (disabled ? " off" : "") + '"><input type="radio" name="' + name + '" value="' + val + '"' + (checked ? " checked" : "") + (disabled ? " disabled" : "") + ">" +
      '<span class="rc-ico">' + (icon || "") + '</span><span class="rc-txt"><b>' + title + "</b><small>" + sub + "</small></span>" +
      '<span class="rc-right">' + right + "</span></label>";
  }
  function fld(id, label, input, hint) {
    return '<div class="fld" id="f_' + id + '"><label for="' + id + '">' + label + "</label>" + input + (hint ? "<small>" + hint + "</small>" : "") + "</div>";
  }
  function coFees() {
    var sub = bagSub();
    var h = $("#feeHome"), d = $("#feeDesk");
    if (h) h.textContent = feeLabel(fee("home", CO.wil, sub));
    if (d) d.textContent = feeLabel(fee("desk", CO.wil, sub));
    var s = $("#coSum"); if (s) s.innerHTML = coSummary();
    var tot = sub + (fee(CO.method, CO.wil, sub) || 0), pb = $("#coPlaceAmt"); if (pb) pb.textContent = money(tot);
    var fp = $("#feePick"); if (fp) fp.textContent = t("co_free");
    var a = $("#f_addr"); if (a) a.hidden = CO.method !== "home";
    var pl = $("#pickList"); if (pl) pl.hidden = CO.method !== "pickup";
  }
  function checkout() {
    var root = $("#co"); if (!root) return;
    if (!BAG.length) {
      root.innerHTML = '<div class="co-empty">' + ICON.bag + "<h1>" + t("bag_empty") + '</h1><a class="btn btn-dark btn-lg" href="collection.html#all">' + t("bag_empty_cta") + "</a></div>";
      return;
    }
    var wcombo = '<div class="combo"><input class="field" id="wil" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="wlist" autocomplete="off" placeholder="' +
      t("co_wilaya_ph") + '" value="' + esc(CO.wil ? wilName(CO.wil) : "") + '">' + ICON.chev + '<ul class="combo-list" id="wlist" role="listbox" hidden></ul></div>';
    root.innerHTML =
      '<nav class="crumbs"><a href="index.html">' + t("crumb_home") + '</a><span>/</span><a href="#" data-openbag="1">' + t("bag") + "</a><span>/</span><b>" + t("co_title") + "</b></nav>" +
      "<h1>" + t("co_title") + "</h1>" +
      '<div class="co-grid"><form id="coForm" novalidate>' +
      '<section class="co-sec"><h2><span class="n">1</span>' + t("co_contact") + '</h2><div class="fgrid">' +
      fld("name", t("co_name"), '<input class="field" id="name" autocomplete="name" maxlength="80" value="' + esc(CO.name) + '">') +
      fld("phone", t("co_phone"), '<input class="field" id="phone" type="tel" inputmode="tel" dir="ltr" autocomplete="tel" placeholder="0550 12 34 56" value="' + esc(CO.phone) + '">', t("co_phone_hint")) +
      "</div></section>" +
      '<section class="co-sec"><h2><span class="n">2</span>' + t("co_ship") + '</h2><div class="fgrid">' +
      fld("wil", t("co_wilaya"), wcombo) +
      fld("commune", t("co_commune"), '<input class="field" id="commune" maxlength="80" value="' + esc(CO.commune) + '">') +
      '</div><div class="rcs">' +
      radioCard("method", "home", t("co_home"), t("co_home_p"), '<span id="feeHome"></span>', CO.method === "home", false, ICON.truck) +
      radioCard("method", "desk", t("co_desk"), t("co_desk_p"), '<span id="feeDesk"></span>', CO.method === "desk", false, ICON.box) +
      (PSTORES.length ? radioCard("method", "pickup", t("co_pickup"), t("co_pickup_p"), '<span id="feePick"></span>', CO.method === "pickup", false, ICON.pin || ICON.box) : "") +
      "</div>" +
      (PSTORES.length ? '<div class="rcs pick" id="pickList" role="radiogroup" aria-label="' + t("co_pickup_store") + '"' + (CO.method === "pickup" ? "" : " hidden") + ">" +
        PSTORES.map(function (x) { return radioCard("store", esc(x.id), esc(L(x.name)), esc(L(x.address)), "", CO.store === x.id, false, ""); }).join("") + "</div>" : "") +
      fld("addr", t("co_addr"), '<input class="field" id="addr" autocomplete="street-address" maxlength="300" placeholder="' + t("co_addr_ph") + '" value="' + esc(CO.addr) + '">') +
      "</section>" +
      '<section class="co-sec"><h2><span class="n">3</span>' + t("co_pay") + '</h2><div class="rcs">' +
      radioCard("pay", "cod", t("co_cod"), t("co_cod_p"), "", CO.pay === "cod", false, ICON.cash) +
      (CCP_ON ? radioCard("pay", "ccp", t("co_ccp"), t("co_ccp_p"), "", CO.pay === "ccp", false, ICON.post) : "") +
      (BM_ON ? radioCard("pay", "baridimob", t("co_bm"), t("co_bm_p"), "", CO.pay === "baridimob", false, ICON.post) : "") +
      radioCard("pay", "edahabia", t("co_edah"), t("co_edah_p"), '<span class="pill">' + t("co_soon") + "</span>", false, true, ICON.card) +
      radioCard("pay", "card", t("co_card"), t("co_card_p"), '<span class="pill">' + t("co_soon") + "</span>", false, true, ICON.card) +
      "</div>" +
      fld("note", t("co_note"), '<textarea class="field" id="note" rows="2" maxlength="500">' + esc(CO.note) + "</textarea>") +
      "</section>" +
      '<label class="fld terms" id="f_terms"><input type="checkbox" id="terms"><span>' + t("co_terms") + "</span></label>" +
      '<p class="co-err" id="coErr" role="alert"></p>' +
      '<button class="btn btn-red btn-block btn-lg" id="coPlace" type="submit">' + ICON.lock + t("co_place") + ' · <span id="coPlaceAmt"></span></button>' +
      '<button class="btn btn-wa btn-block" id="coWa" type="button">' + ICON.wa + t("co_wa") + "</button>" +
      '<p class="co-secure">' + t("co_secure") + "</p>" +
      '</form><aside class="co-sum" id="coSum"></aside></div>';
    coFees();
    var f = $("#coForm");
    f.addEventListener("input", function (e) {
      var id = e.target.id, nm = e.target.name;
      if (id === "wil") { CO.wil = 0; wilFilter(e.target.value); }
      else if (id && CO.hasOwnProperty(id)) CO[id] = e.target.value;
      if (nm === "method" || nm === "pay") CO[nm] = e.target.value;
      if (id) { var w = $("#f_" + id); if (w) w.classList.remove("bad"); }
      coSave(); coFees();
    });
    f.addEventListener("change", function (e) { if (e.target.name) { CO[e.target.name] = e.target.value; coSave(); coFees(); } });
    wilBind();
    f.addEventListener("submit", function (e) { e.preventDefault(); placeOrder("web"); });
    $("#coWa").addEventListener("click", function () { placeOrder("whatsapp"); });
  }
  /* Searchable wilaya picker: type a number, a French or an Arabic name */
  function fold(s) { return String(s).toLowerCase().normalize ? String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['\u2019\-\s]/g, "") : String(s).toLowerCase(); }
  var wAct = -1, wHits = [];
  function wilFilter(q) {
    var list = $("#wlist"), inp = $("#wil"); if (!list) return;
    var k = fold(q);
    wHits = D.wilayas.filter(function (w) {
      if (!k) return true;
      if (/^\d+$/.test(k)) return String(w[0]).indexOf(k) === 0;
      return fold(w[1]).indexOf(k) > -1 || fold(w[2]).indexOf(k) > -1 || fold(w[0] + w[1]).indexOf(k) > -1;
    });
    wAct = wHits.length ? 0 : -1;
    list.innerHTML = wHits.length ? wHits.map(function (w, i) {
      return '<li role="option" id="wo' + w[0] + '" data-w="' + w[0] + '" aria-selected="' + (i === wAct) + '"><b>' + w[0] + "</b> " + esc(lang === "ar" ? w[2] : w[1]) + '<small>' + esc(lang === "ar" ? w[1] : w[2]) + "</small></li>";
    }).join("") : '<li class="none">—</li>';
    list.hidden = false; inp.setAttribute("aria-expanded", "true");
    if (wAct > -1) inp.setAttribute("aria-activedescendant", "wo" + wHits[wAct][0]);
  }
  function wilClose() { var l = $("#wlist"), i = $("#wil"); if (l) l.hidden = true; if (i) { i.setAttribute("aria-expanded", "false"); i.removeAttribute("aria-activedescendant"); } }
  function wilPick(code) {
    CO.wil = +code; $("#wil").value = wilName(code); wilClose();
    var w = $("#f_wil"); if (w) w.classList.remove("bad");
    coSave(); coFees();
  }
  function wilMove(d) {
    if (!wHits.length) return;
    wAct = (wAct + d + wHits.length) % wHits.length;
    $$("#wlist [data-w]").forEach(function (li, i) { li.setAttribute("aria-selected", i === wAct ? "true" : "false"); if (i === wAct && li.scrollIntoView) li.scrollIntoView({ block: "nearest" }); });
    $("#wil").setAttribute("aria-activedescendant", "wo" + wHits[wAct][0]);
  }
  function wilBind() {
    var inp = $("#wil"), list = $("#wlist");
    inp.addEventListener("focus", function () { inp.select(); wilFilter(CO.wil ? "" : inp.value); });
    inp.addEventListener("click", function () { if (list.hidden) wilFilter(CO.wil ? "" : inp.value); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) wilFilter(inp.value); else wilMove(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); wilMove(-1); }
      else if (e.key === "Enter") { if (!list.hidden && wAct > -1) { e.preventDefault(); wilPick(wHits[wAct][0]); } }
      else if (e.key === "Escape") { wilClose(); }
    });
    inp.addEventListener("blur", function () {
      setTimeout(function () {
        if (!CO.wil && wHits.length === 1 && inp.value.trim()) wilPick(wHits[0][0]);
        else if (CO.wil) inp.value = wilName(CO.wil);
        wilClose();
      }, 160);
    });
    list.addEventListener("mousedown", function (e) { e.preventDefault(); });
    list.addEventListener("click", function (e) { var li = e.target.closest("[data-w]"); if (li) wilPick(li.getAttribute("data-w")); });
  }
  function normPhone(p) {
    var d = String(p).replace(/[^\d+]/g, "");
    if (d.indexOf("+213") === 0) d = "0" + d.slice(4); else if (d.indexOf("00213") === 0) d = "0" + d.slice(5); else if (d.indexOf("213") === 0 && d.length === 12) d = "0" + d.slice(3);
    return d;
  }
  var ORDER_PH = "abdellis-op-", ORDER_LAST = "abdellis-last-order", ORDER_WA = "abdellis-order-wa";
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function ssGet(k) { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function coMsg(id, sub, f, total) {
    var payName = CO.pay === "cod" ? t("co_cod") : t("co_wa_pay");
    var lines = BAG.map(function (x) { var p = byId(x.id); return "• " + L(p.name) + " — " + colName(x.c) + ", " + t("c_size") + " " + x.s + " × " + x.q + " = " + money(p.price * x.q); });
    var st = null; PSTORES.forEach(function (x) { if (x.id === CO.store) st = x; });
    return [t("m_hello", { id: id }), "", t("m_items") + ":"].concat(lines).concat([
      "", t("bag_sub") + ": " + money(sub), t("co_fee") + ": " + (f ? money(f) : t("co_free")), t("co_total") + ": " + money(total), "",
      t("co_name") + ": " + CO.name.trim(), t("co_phone") + ": " + normPhone(CO.phone), t("co_wilaya") + ": " + wilName(CO.wil), t("co_commune") + ": " + CO.commune.trim()
    ]).concat(CO.method === "home" ? [t("co_addr") + ": " + CO.addr.trim()] : []).concat([
      t("m_del") + ": " + (CO.method === "home" ? t("co_home") : CO.method === "pickup" ? t("co_pickup") + (st ? " (" + L(st.name) + ")" : "") : t("co_desk")), t("m_pay") + ": " + payName
    ]).concat(CO.note.trim() ? [t("co_note") + ": " + CO.note.trim()] : []).concat([
      "", t("m_track") + ": " + String(C.siteUrl || location.origin).replace(/\/+$/, "") + "/order.html?n=" + encodeURIComponent(id) // never the phone
    ]).join("\n");
  }
  function coBusy(on) {
    ["coPlace", "coWa"].forEach(function (id) { var b = $("#" + id); if (b) b.disabled = on; });
    var p = $("#coPlace"); if (p) p.setAttribute("aria-busy", on ? "true" : "false");
  }
  /* 409: say which items are gone and bring the bag in line with what is left */
  function soldOut(items) {
    var out = [];
    (items || []).forEach(function (it) {
      var p = byId(it.productId); if (!p) return;
      if (p.stock && p.stock[it.color]) p.stock[it.color][String(it.size)] = it.available;
      out.push("<li><b>" + esc(L(p.name)) + "</b> — " + esc(colName(it.color)) + ", " + t("c_size") + " " + esc(it.size) + " : " + (it.available > 0 ? t("co_left", { n: it.available }) : t("co_left0")) + "</li>");
      BAG.forEach(function (x) { if (x.id === it.productId && x.c === it.color && x.s === it.size) x.q = Math.min(x.q, it.available); });
    });
    BAG = BAG.filter(function (x) { return x.q > 0; });
    bagSave();
    return "<b>" + t("co_so_h") + "</b><ul>" + out.join("") + "</ul>" + t("co_bag_upd");
  }
  /* 429: the order limits (per connection / per phone) were hit; point to the shop's phones and WhatsApp */
  function coManyHtml() {
    var tel = (C.phones || []).map(function (p) { return '<a class="tel" dir="ltr" href="tel:' + esc(p.replace(/\s/g, "")) + '">' + esc(p) + "</a>"; }).join(" / ");
    var w = '<a href="' + esc(wa("")) + '" target="_blank" rel="noopener">WhatsApp</a>';
    return esc(t("co_many")).replace("{p}", tel || "—").replace("{w}", w);
  }
  function coShowErr(html, isHtml) {
    var e = $("#coErr");
    if (!e) { var r = $("#co"); if (!r) return; e = document.createElement("p"); e.id = "coErr"; e.className = "co-err"; e.setAttribute("role", "alert"); r.insertBefore(e, r.firstChild); }
    if (isHtml) e.innerHTML = html; else e.textContent = html;
  }
  function placeOrder(source) {
    var bad = [];
    if (CO.name.trim().length < 3) bad.push("name");
    if (!/^0[567]\d{8}$/.test(normPhone(CO.phone))) bad.push("phone");
    if (!CO.wil) bad.push("wil");
    if (CO.commune.trim().length < 2) bad.push("commune");
    if (CO.method === "home" && CO.addr.trim().length < 4) bad.push("addr");
    if (CO.method === "pickup" && !CO.store) bad.push("store");
    if (!$("#terms").checked) bad.push("terms");
    $$(".fld").forEach(function (el) { el.classList.toggle("bad", bad.indexOf(el.id.slice(2)) > -1); });
    if (bad.length) {
      $("#coErr").textContent = t("co_err");
      var first = $("#" + bad[0]); if (first) { first.focus(); try { first.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }
      return;
    }
    var isWa = source === "whatsapp";
    var sub = bagSub(), f = fee(CO.method, CO.wil, sub) || 0, total = sub + f;
    var body = {
      items: BAG.map(function (x) { return { productId: +x.id, color: x.c, size: +x.s, qty: +x.q }; }),
      name: CO.name.trim(), phone: normPhone(CO.phone), wilaya: +CO.wil, commune: CO.commune.trim(),
      delivery: CO.method, payment: isWa ? "whatsapp" : CO.pay, lang: lang, source: isWa ? "whatsapp" : "web"
    };
    if (CO.method === "home") body.address = CO.addr.trim();
    if (CO.method === "pickup") body.pickupStore = CO.store;
    if (CO.note.trim()) body.note = CO.note.trim();
    $("#coErr").textContent = "";
    coBusy(true);
    fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; });
    }).then(function (res) {
      if (res.status === 201) {
        var no = res.j.number;
        ssSet(ORDER_PH + no, normPhone(CO.phone));
        try { localStorage.setItem(ORDER_LAST, no); } catch (e) {}
        if (isWa) {
          var url = wa(coMsg(no, sub, f, res.j.total));
          ssSet(ORDER_WA, JSON.stringify({ n: no, u: url }));
          try { window.open(url, "_blank", "noopener"); } catch (e) {}
        }
        BAG = []; bagSave();
        location.href = "order.html?n=" + encodeURIComponent(no);
        return;
      }
      coBusy(false);
      if (res.status === 409 && res.j.error === "out_of_stock") {
        var agreed = $("#terms") && $("#terms").checked;
        var msgHtml = soldOut(res.j.items);
        checkout(); coShowErr(msgHtml, true);
        if (agreed && $("#terms")) $("#terms").checked = true;
        try { window.scrollTo(0, 0); } catch (e) {}
        return;
      }
      if (res.status === 429 && res.j.error === "too_many_orders") { coShowErr(coManyHtml(), true); return; }
      if (res.status === 400 && res.j.error === "payment_unavailable") {
        if (body.payment === "ccp") CCP_ON = false;
        if (body.payment === "baridimob") BM_ON = false;
        if (!isWa) { var agreed2 = $("#terms") && $("#terms").checked; CO.pay = "cod"; coSave(); checkout(); if (agreed2 && $("#terms")) $("#terms").checked = true; }
        coShowErr(t("co_payoff"));
        return;
      }
      if (res.status === 400 && res.j.fields) {
        var map = { name: "name", phone: "phone", wilaya: "wil", commune: "commune", address: "addr", pickupStore: "store" };
        res.j.fields.forEach(function (k) { var w = $("#f_" + (map[k] || k)); if (w) w.classList.add("bad"); });
      }
      coShowErr(t("co_fail"));
    }, function () { coBusy(false); coShowErr(t("co_fail")); });
  }

  /* ---------- Order page: status, payment details, receipt upload (number + phone are the key) ---------- */
  var ORD = null, ORD_STATE = { sent: false, msg: "", busy: false }, MAX_UP = 5 * 1024 * 1024;
  function orderUrlParams() { var q = {}; location.search.replace(/^\?/, "").split("&").forEach(function (kv) { if (!kv) return; var i = kv.indexOf("="); q[decodeURIComponent(kv.slice(0, i < 0 ? kv.length : i))] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " ")); }); return q; }
  function orderLoad(n, phone) {
    return fetch("/api/orders/" + encodeURIComponent(n) + "?phone=" + encodeURIComponent(phone), { cache: "no-store" }).then(function (r) {
      if (r.status === 200) return r.json().then(function (j) { ORD = j; ssSet(ORDER_PH + j.number, phone); try { history.replaceState(null, "", "order.html?n=" + encodeURIComponent(j.number)); } catch (e) {} return "ok"; });
      return r.status === 429 ? "many" : r.status === 404 ? "nf" : "err";
    }, function () { return "err"; });
  }
  function orderForm(n, msgKey) {
    return '<div class="dl-host or-scene" id="orScene"></div><h1>' + t("or_lookup") + "</h1><p class=\"lead\">" + t("or_lookup_p") + "</p>" +
      '<form id="orForm" class="or-form" novalidate>' + (msgKey ? '<p class="co-err" role="alert">' + t(msgKey) + "</p>" : "") +
      fld("orn", t("or_num"), '<input class="field" id="orn" dir="ltr" autocomplete="off" placeholder="AB-261204-1234" value="' + esc(n || "") + '">') +
      fld("orp", t("or_phone"), '<input class="field" id="orp" type="tel" inputmode="tel" dir="ltr" autocomplete="tel" placeholder="0550 12 34 56">') +
      '<button class="btn btn-dark btn-lg btn-block" type="submit">' + t("or_find") + "</button></form>";
  }
  function orderPayLabel(o) { return o.payment === "cod" ? t("co_cod") : o.payment === "ccp" ? t("co_ccp") : o.payment === "baridimob" ? t("co_bm") : t("co_wa_pay"); }
  function orderDelivLabel(o) { return o.delivery === "home" ? t("co_home") : o.delivery === "desk" ? t("co_desk") : (o.pickupStore ? t("or_store", { s: esc(o.pickupStore) }) : t("co_pickup")); }
  function orderPage() {
    var root = $("#or"); if (!root) return;
    if (!ORD) return;
    var o = ORD, pay2 = o.payment === "ccp" || o.payment === "baridimob";
    var steps = [pay2 ? "awaiting_payment" : "new", "confirmed", "shipped", "delivered"];
    var final_ = o.status === "cancelled" || o.status === "returned";
    var cur = steps.indexOf(o.status);
    if (o.status === "new" || o.status === "awaiting_payment") cur = 0;
    var tl = '<ol class="tl' + (final_ ? " tl-end" : "") + '" aria-label="' + t("or_title") + '">' + steps.map(function (k, i) {
      var st = final_ ? "mute" : i < cur ? "done" : i === cur ? "now" : "todo";
      return '<li class="' + st + '"' + (st === "now" ? ' aria-current="step"' : "") + "><i></i><span>" + t("st_" + k) + "</span></li>";
    }).join("") + (final_ ? '<li class="bad now" aria-current="step"><i></i><span>' + t("st_" + o.status) + "</span></li>" : "") + "</ol>";
    var lines = o.items.map(function (x) {
      return '<li class="line"><div class="l-info"><b>' + esc(x.name) + '</b><span class="l-meta">' + esc(colName(x.color)) + " · " + t("c_size") + " " + esc(x.size) + " × " + esc(x.qty) + '</span></div><span class="l-price">' + money(x.unitPrice * x.qty) + "</span></li>";
    }).join("");
    var pay = "";
    if (o.status === "awaiting_payment" && (o.ccp || o.baridimob)) {
      var dl = o.ccp ?
        "<dt>" + t("ok_holder") + "</dt><dd>" + esc(o.ccp.holder) + "</dd>" +
        "<dt>" + t("ok_acc") + '</dt><dd dir="ltr">' + esc(o.ccp.account) + ' <button class="copy" type="button" data-copy="' + esc(o.ccp.account) + '">' + t("ft_copy") + "</button></dd>" +
        "<dt>" + t("ok_key") + '</dt><dd dir="ltr">' + esc(o.ccp.key) + ' <button class="copy" type="button" data-copy="' + esc(o.ccp.key) + '">' + t("ft_copy") + "</button></dd>" +
        "<dt>" + t("ok_rip") + '</dt><dd dir="ltr">' + esc(o.ccp.rip) + ' <button class="copy" type="button" data-copy="' + esc(o.ccp.rip) + '">' + t("ft_copy") + "</button></dd>" :
        "<dt>" + t("or_bm_rip") + '</dt><dd dir="ltr">' + esc(o.baridimob.rip) + ' <button class="copy" type="button" data-copy="' + esc(o.baridimob.rip) + '">' + t("ft_copy") + "</button></dd>";
      pay = '<section class="ok-pay or-pay"><h3>' + ICON.post + t("or_pay_h") + "</h3><p>" + t("or_pay_amt", { total: "<b>" + money(o.total) + "</b>" }) +
        '</p><dl class="info">' + dl + '<dt>' + t("or_total") + '</dt><dd><b>' + money(o.total) + ' </b><button class="copy" type="button" data-copy="' + esc(o.total) + '">' + t("ft_copy") + "</button></dd></dl></section>" +
        '<section class="ok-pay or-up"><h3>' + t("or_up_h") + "</h3>" +
        (ORD_STATE.sent ? '<p class="or-sent" role="status">✓ <b>' + t("or_up_sent") + "</b></p><p>" + t("or_up_sent_p") + "</p>" : "<p>" + t("or_up_p") + "</p>") +
        '<p class="co-err" id="orUpErr" role="alert">' + (ORD_STATE.msg ? t(ORD_STATE.msg) : "") + "</p>" +
        '<label class="btn ' + (ORD_STATE.sent ? "btn-ghost" : "btn-dark") + ' btn-lg" id="orUpBtn">' + (ORD_STATE.busy ? t("or_up_busy") : ORD_STATE.sent ? t("or_up_replace") : t("or_up_btn")) +
        '<input type="file" id="orFile" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*" hidden' + (ORD_STATE.busy ? " disabled" : "") + "></label></section>";
    }
    var waBox = "";
    try { var w = JSON.parse(ssGet(ORDER_WA) || "null"); if (w && w.n === o.number) waBox = '<section class="ok-pay"><h3>' + ICON.wa + t("or_wa_h") + "</h3><p>" + t("or_wa_p") + '</p><a class="btn btn-wa btn-lg" id="orWa" href="' + esc(w.u) + '" target="_blank" rel="noopener">' + ICON.wa + t("or_wa") + "</a></section>"; } catch (e) {}
    root.innerHTML = '<div class="or"><p class="or-no" dir="ltr">' + esc(o.number) + "</p><h1>" + t("st_" + o.status) + "</h1>" + '<div class="dl-host or-scene" id="orScene"></div>' + tl +
      (o.status === "new" && !waBox ? '<p class="lead">' + t("or_new_p") + "</p>" : "") + pay + waBox +
      "<h2>" + t("or_items") + '</h2><ul class="lines">' + lines + "</ul>" +
      '<div class="sumrow total"><span>' + t("or_total") + "</span><b>" + money(o.total) + "</b></div>" +
      '<dl class="info or-meta"><dt>' + t("or_deliv") + "</dt><dd>" + orderDelivLabel(o) + "</dd><dt>" + t("or_pay") + "</dt><dd>" + orderPayLabel(o) + "</dd></dl>" +
      '<a class="btn btn-ghost" href="order.html" id="orOther">' + t("or_other") + '</a> <a class="btn btn-ghost" href="index.html">' + t("ok_back") + "</a></div>";
    var sc = o.status === "shipped" ? "shipped" : o.status === "delivered" ? "delivered" : final_ ? "off" : "new";
    if (window.AbdMotion) window.AbdMotion.delivery($("#orScene"), sc, dlLabels());
    var fi = $("#orFile"); if (fi) fi.addEventListener("change", function () { if (fi.files && fi.files[0]) orderUpload(fi.files[0]); });
    var oo = $("#orOther"); if (oo) oo.addEventListener("click", function () { ORD = null; ORD_STATE = { sent: false, msg: "", busy: false }; try { history.replaceState(null, "", "order.html"); } catch (e) {} orderBoot(); });
  }
  /* Resize like the admin does (max 1600 px, JPEG 0.82) when the browser can decode the photo; otherwise send the original. */
  function shrink(file) {
    return new Promise(function (ok) {
      var done = function (b) { ok(b || file); };
      try {
        if (!window.createImageBitmap) return done();
        createImageBitmap(file, { imageOrientation: "from-image" }).then(function (bmp) {
          var r = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(bmp.width * r)); c.height = Math.max(1, Math.round(bmp.height * r));
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
          if (bmp.close) bmp.close();
          c.toBlob(function (b) { done(b && b.size ? b : null); }, "image/jpeg", 0.82);
        }, function () { done(); });
      } catch (e) { done(); }
    });
  }
  function orderUpload(file) {
    var okType = /^image\/(jpeg|png|webp|heic|heif)$/.test((file.type || "").toLowerCase()) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || "");
    if (!okType && file.type && file.type.indexOf("image/") !== 0) { ORD_STATE.msg = "or_up_type"; return orderPage(); }
    ORD_STATE.busy = true; ORD_STATE.msg = ""; orderPage();
    var ph = ssGet(ORDER_PH + ORD.number);
    shrink(file).then(function (blob) {
      if (blob.size > MAX_UP) { ORD_STATE.busy = false; ORD_STATE.msg = "or_up_big"; return orderPage(); }
      var fd = new FormData();
      fd.append("file", blob, blob === file ? (file.name || "receipt") : "receipt.jpg");
      return fetch("/api/orders/" + encodeURIComponent(ORD.number) + "/receipt?phone=" + encodeURIComponent(ph), { method: "POST", body: fd }).then(function (r) {
        ORD_STATE.busy = false;
        if (r.status === 204) { ORD_STATE.sent = true; ssSet("abdellis-receipt-" + ORD.number, "1"); ORD_STATE.msg = ""; }
        else if (r.status === 415) ORD_STATE.msg = "or_up_type";
        else if (r.status === 413) ORD_STATE.msg = "or_up_big";
        else if (r.status === 409) { return orderLoad(ORD.number, ph).then(function () { orderPage(); }); }
        else if (r.status === 429) ORD_STATE.msg = "or_many";
        else ORD_STATE.msg = "or_up_fail";
        orderPage();
      });
    }).then(null, function () { ORD_STATE.busy = false; ORD_STATE.msg = "or_up_fail"; orderPage(); });
  }
  function orderBoot() {
    var root = $("#or"); if (!root) return;
    if (ORD) return orderPage();
    var q = orderUrlParams(), n = q.n || "", ph = q.p || "";
    if (ph) { ssSet(ORDER_PH + n, ph); try { history.replaceState(null, "", "order.html?n=" + encodeURIComponent(n)); } catch (e) {} }
    if (n && !ph) ph = ssGet(ORDER_PH + n);
    var showForm = function (msgKey) {
      var last = ""; try { last = localStorage.getItem(ORDER_LAST) || ""; } catch (e) {}
      root.innerHTML = orderForm(n || last, msgKey);
      if (window.AbdMotion) window.AbdMotion.delivery($("#orScene"), "loop", dlLabels());
      $("#orForm").addEventListener("submit", function (e) {
        e.preventDefault();
        var nn = $("#orn").value.trim().toUpperCase(), pp = normPhone($("#orp").value);
        if (!nn || !/^0[567]\d{8}$/.test(pp)) { $("#f_orn").classList.toggle("bad", !nn); $("#f_orp").classList.toggle("bad", !/^0[567]\d{8}$/.test(pp)); return; }
        n = nn; root.innerHTML = '<p class="lead">' + t("or_loading") + "</p>";
        orderLoad(nn, pp).then(function (r) { if (r === "ok") { ORD_STATE.sent = ssGet("abdellis-receipt-" + nn) === "1"; orderPage(); } else showForm(r === "many" ? "or_many" : r === "nf" ? "or_nf" : "or_err"); });
      });
    };
    if (n && ph) {
      root.innerHTML = '<p class="lead">' + t("or_loading") + "</p>";
      orderLoad(n, ph).then(function (r) { if (r === "ok") { ORD_STATE.sent = ssGet("abdellis-receipt-" + n) === "1"; orderPage(); } else showForm(r === "many" ? "or_many" : r === "nf" ? "or_nf" : "or_err"); });
    } else showForm("");
  }

  /* ---------- Legal page: show the current language, fill company details and fees from data.js ---------- */
  function legalPage() {
    var co = C.company || {}, far = DL.far || DL;
    var vals = { home: money(DL.home), desk: money(DL.desk), free: money(DL.freeFrom), days: DL.exchangeDays, farhome: money(far.home), fardesk: money(far.desk), phone: (C.phones || [])[0] || "" };
    $$(".lg-sec > [lang]").forEach(function (d) { d.hidden = d.getAttribute("lang") !== lang; });
    $$("[data-co]").forEach(function (e) { e.textContent = co[e.getAttribute("data-co")] || ""; });
    $$("[data-v]").forEach(function (e) { var k = e.getAttribute("data-v"); if (vals[k] !== undefined) e.textContent = vals[k]; });
  }

  /* ---------- Size guide (EU size → approx. foot length: EU × 2/3 − 1.5 cm) ---------- */
  function sizeGuide() {
    var el = $("#sizeGrid"); if (!el) return;
    var h = '<div class="sz-cell sz-head"><b>' + t("sz_eu") + "</b><span>" + t("sz_cm") + "</span></div>";
    for (var s = 21; s <= 46; s++) h += '<div class="sz-cell"><b>' + s + "</b><span>" + (s * 2 / 3 - 1.5).toFixed(1) + "</span></div>";
    el.innerHTML = h;
  }

  var booted = false;
  function boot(rerender) {
    var page = $("#page").getAttribute("data-page");
    if (!CCP_ON) $$('[data-i="c_sub"]').forEach(function (e) { e.setAttribute("data-i", "c_subo"); });
    chrome(); applyI18n(); sizeGuide();
    if (page === "home") home();
    if (page === "collection") { if (!booted) presetFromHash(); collection(); }
    if (page === "stores") stores();
    if (page === "wholesale") wholesalePage();
    if (page === "brand") brandPage();
    if (page === "checkout") checkout();
    if (page === "order") orderBoot();
    if (page === "legal") legalPage();
    bagEnsure();
    if (rerender && !$("#bag").hidden) renderBag(false);
    $$("[data-count]").forEach(function (el) { el.textContent = el.getAttribute("data-count"); });
    booted = true;
    initFx(); qvEnsure(); frameFn();
    initBug(page, rerender);
    if (!rerender) reveal(); else $$(".rv.pre").forEach(function (el) { el.classList.remove("pre"); });
    if (!rerender && page === "stores" && location.hash === "#wholesale") { var wsx = $("#wholesale"); if (wsx) setTimeout(function () { wsx.scrollIntoView(); }, 60); }
  }
  /* The ladybug sitting in the logo. Home: it starts on the hero millipede's head and flies up to the logo.
     Other pages: it flies in once per visit. Hovering the logo makes it hop. */
  var bugFlown = false;
  function initBug(page, rerender) {
    var M = window.AbdMotion, rest = $(".bar .lb-rest");
    if (!M || !rest) return;
    var first = false;
    try { first = !sessionStorage.getItem("abdellis-lb"); sessionStorage.setItem("abdellis-lb", "1"); } catch (e) {}
    var intro = !rerender && !M.reduce && (page === "home" || first);
    M.ladybug.init(rest, { intro: intro, fromEl: page === "home" ? $("#heroMp .mp-bug") : null, delay: page === "home" ? 2500 : 700 });
    if (intro && page === "home") bugFlown = true;
  }
  boot(false);
})();
