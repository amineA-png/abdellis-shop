<div dir="rtl" lang="ar">

# دليل الموظفين: لوحة إدارة عبدلي’ز

[Français ⬇](#fr)

الدخول من الهاتف على الرابط: `‎/admin/‎` في موقع المتجر. يمكنك تغيير اللغة (العربية / الفرنسية) من أعلى الصفحة.

## 1. تسجيل الدخول

1. افتح لوحة الإدارة.
2. اكتب **البريد الإلكتروني** و**كلمة السر** ثم اضغط **دخول**.
3. إذا أخطأت عدة مرات ستظهر رسالة «انتظر 15 دقيقة».
4. عند الانتهاء اضغط **خروج**.

![تسجيل الدخول](img/ar-login.png)

## 2. إضافة حذاء جديد مع الصور

1. من تبويب **المنتجات** اضغط **منتج جديد**.
2. في **الصور**: اضغط **التقاط صورة** (الكاميرا) أو **من المعرض**. يمكنك اختيار «لون الصور القادمة» قبل الإضافة. الصورة **الرئيسية** هي الأولى؛ استعمل «أعلى / أسفل» للترتيب. الحد 5 ميغابايت لكل صورة (JPG أو PNG أو WebP).
3. اكتب **الاسم بالعربية** و**الاسم بالفرنسية** (والإنجليزية اختياري)، و**السعر (د.ج)**.
4. اختر **الألوان والمقاسات** (من المقاس … إلى المقاس …). للون غير موجود اكتبه بحروف لاتينية بدون مسافات (مثال: pink).
5. اختر الفئة والنوع والمصدر، واكتب **الوصف**.
6. اضغط **إنشاء المنتج**.

مهم: إذا كان دورك «رافع الصور» فإن المنتج **يُحفظ كمسودة**، ويقوم المالك أو مسؤول المحل بنشره. لا يمكن لرافع الصور تغيير سعر منتج منشور.

![منتج جديد](img/ar-product-new.png)

## 3. إدخال المخزون لكل محل

1. تبويب **المخزون**، اختر **المحل** ثم المنتج.
2. لكل لون ستجد خانة لكل مقاس؛ **اكتب العدد الموجود فعلاً على الرف**. لا تطرح أي شيء بنفسك: النظام يطرح تلقائياً الأزواج المحجوزة لطلبات لم تُشحن بعد (جديد، بانتظار الدفع، مؤكد).
3. تحت الخانة التي فيها حجز يظهر مثلاً «متاح على الموقع: 1 · محجوز: 1»: على الرف زوجان، واحد منهما محجوز لطلب.
4. اضغط **حفظ المخزون** (تُرسل الخانات التي غيّرتها فقط).

![المخزون](img/ar-stock.png)

## 4. معالجة طلب

1. تبويب **الطلبات**: الجديدة تظهر بحالة «جديد». يمكنك البحث برقم الطلب أو الهاتف، وتصفية حسب المحل (للمالك).
2. افتح الطلب. اضغط **اتصال** أو **واتساب** (رسالة جاهزة بالعربية أو الفرنسية حسب لغة الزبون).
3. **اتصل بالزبون أولاً لتأكيد الطلب. هذا إلزامي قبل الشحن**، لأن مبيعات المحلات لا تُزامَن بعد مع الموقع وقد يكون الحذاء قد بِيع.
4. اضغط **تأكيد الطلب**، ثم **تم الشحن** عند التسليم لشركة التوصيل، ثم **تم التسليم**.
5. **إلغاء الطلب** يُرجع القطع إلى المخزون تلقائياً (نفس الشيء لـ «مرتجع»). سيطلب منك التأكيد.
6. يمكن للمالك **نقل الطلب إلى محل آخر** إذا كان المخزون هناك.
7. لا يمكن للزبون أن تكون له أكثر من 3 طلبات «جديد» أو «بانتظار الدفع» في نفس الوقت (ولا أكثر من 20 طلباً في الساعة من نفس الاتصال). عندها يطلب منه الموقع الاتصال بالمحل: سجّل طلبه بالهاتف، وأكّد أو ألغِ طلباته القديمة.

![قائمة الطلبات](img/ar-orders.png)
![تفاصيل الطلب](img/ar-order-detail.png)

## 5. وصل CCP / BaridiMob

الطلب بحالة «بانتظار الدفع» يرسل فيه الزبون صورة وصل، ويصل تنبيه في مجموعة تيليغرام.

1. افتح الطلب وانظر إلى **وصل الدفع**.
2. تحقق من المبلغ والاسم والتاريخ في حسابك (CCP أو BaridiMob).
3. إذا كان صحيحاً اضغط **تم استلام الدفع**؛ ينتقل الطلب إلى «مؤكد». وإلا اتصل بالزبون.

![وصل الدفع](img/ar-receipt.png)

## 6. استيراد المخزون من Excel

كل خانة في شاشة **المخزون** يظهر تحتها **رمزها (SKU)** بخط صغير، مثل `26-white-38`: رقم المنتج، ثم اللون، ثم المقاس. هذا الرمز هو ما يربط سطر الملف بالخانة.

1. افتح **استيراد المخزون** واختر المحل.
2. الأسهل: اضغط **تحميل النموذج**. ستحصل على ملف CSV فيه كل رموز المحل مع اسم المنتج واللون والمقاس والعدد الحالي على الرف. افتحه في Excel، **غيّر عمود الكمية فقط** (العدد الموجود على الرف، والأزواج المحجوزة تُطرح تلقائياً كما في شاشة المخزون)، ثم احفظه.
   أو جهّز ملفك (Excel أو CSV) سطره الأول عناوين الأعمدة: عمود الرمز باسم `sku` أو `code` أو `référence` أو `barcode`، وعمود الكمية باسم `qty` أو `quantité` أو `stock` أو `الكمية`.
3. اضغط **اختيار ملف**. تظهر **معاينة** (لا يُغيَّر شيء بعد): كم سطراً سيُحدَّث وكم سيُتجاهل ولماذا (رمز غير معروف، كمية غير صحيحة، مكرر…).
4. إذا كانت المعاينة صحيحة اضغط **استيراد**.

![استيراد المخزون](img/ar-import.png)

## 7. من يستطيع ماذا؟

| | المالك | مسؤول محل | رافع الصور |
|---|:---:|:---:|:---:|
| الطلبات | كل المحلات | محله فقط | لا |
| إضافة منتج وصور | نعم | نعم | نعم (مسودة فقط) |
| نشر منتج / تغيير سعره | نعم | نعم | لا |
| المخزون والاستيراد | كل المحلات | محله فقط | نعم |
| الإعدادات (دفع، توصيل، تيليغرام) | نعم | لا | لا |
| إضافة الموظفين | نعم | لا | لا |

## 8. الفريق والمحلات (للمالك)

- **الإعدادات ← الفريق**: كل حساب فيه أزرار **تعديل** (الاسم، الدور، المحل) و**تغيير كلمة السر** و**تعطيل** و**حذف**.
  - لترقية شخص (مثلا من مسؤول محل إلى مالك): **تعديل** ← اختر الدور ← **حفظ**. لا تنشئ له حسابا ثانيا.
  - إذا أدخلت بريدا موجودا، تفتح اللوحة حساب هذا الشخص للتعديل مباشرة.
  - لا يمكن حذف حسابك أنت، ولا حذف أو تخفيض آخر مالك.
- **الإعدادات ← المحلات**: العنوان، الهواتف، الموقع على الخريطة، ساعات العمل، إنستغرام وفيسبوك لكل محل. تظهر هذه المعلومات في صفحة «المحلات» بالموقع.
  - الصق رابط خرائط جوجل أو «36.07, 4.76» في خانة الموقع لملء خط العرض والطول معا.
  - محل الجملة لا يبيع عبر الموقع: يظهر في قسم «البيع بالجملة» وفي صفحة الجملة.

</div>

---

<a id="fr"></a>

# Guide du personnel : administration Abdelli’s

[⬆ العربية](#)

Ouvrez `/admin/` sur le site depuis votre téléphone. La langue (arabe / français) se change en haut de l'écran.

## 1. Se connecter

1. Ouvrez l'administration.
2. Saisissez votre **e-mail** et votre **mot de passe**, puis **Se connecter**.
3. Après plusieurs erreurs : « Attendez 15 minutes ».
4. Quand vous avez fini, touchez **Déconnexion**.

![Connexion](img/fr-login.png)

## 2. Ajouter une nouvelle chaussure avec ses photos

1. Onglet **Produits**, puis **Nouveau produit**.
2. Dans **Photos** : **Prendre une photo** (appareil photo) ou **Depuis la galerie**. Vous pouvez choisir la « couleur des prochaines photos » avant d'ajouter. La première photo est la **Principale** ; utilisez Monter / Descendre pour l'ordre. Maximum 5 Mo par photo (JPG, PNG ou WebP).
3. Saisissez le **nom en arabe**, le **nom en français** (anglais facultatif) et le **prix (DA)**.
4. Choisissez les **couleurs et pointures** (de la pointure … à …). Pour une autre couleur, écrivez-la en lettres latines sans espace (ex. pink).
5. Choisissez catégorie, type, origine, et rédigez les **descriptions**.
6. Touchez **Créer le produit**.

Important : si vous êtes « Photographe », le produit est **enregistré comme brouillon** ; le propriétaire ou le gérant le publie. Un photographe ne peut pas changer le prix d'un produit publié.

## 3. Saisir le stock par magasin

1. Onglet **Stock**, choisissez le **magasin** puis le produit.
2. Pour chaque couleur, une case par pointure : **saisissez ce qui est réellement en rayon**. Ne soustrayez rien vous-même : le système déduit automatiquement les paires réservées par des commandes pas encore expédiées (nouvelle, attente paiement, confirmée).
3. Sous une case avec réservation s'affiche par exemple « en ligne : 1 · réservé : 1 » : deux paires en rayon, dont une réservée pour une commande.
4. Touchez **Enregistrer le stock** (seules les cases modifiées sont envoyées).

![Stock](img/fr-stock.png)

## 4. Traiter une commande

1. Onglet **Commandes** : les nouvelles sont « Nouvelle ». Recherche par n° de commande ou téléphone ; le propriétaire peut filtrer par magasin.
2. Ouvrez la commande. Touchez **Appeler** ou **WhatsApp** (message prêt en arabe ou français selon la langue du client).
3. **Appelez toujours le client d'abord pour confirmer. C'est obligatoire avant d'expédier**, car les ventes en magasin ne sont pas encore synchronisées avec le site : la paire a peut-être déjà été vendue.
4. Touchez **Confirmer la commande**, puis **Marquer expédiée** quand le colis part, puis **Marquer livrée**.
5. **Annuler la commande** remet automatiquement le stock (idem pour « Marquer retournée »). Une confirmation est demandée.
6. Le propriétaire peut **déplacer la commande vers un autre magasin** s'il a le stock.
7. Un client ne peut pas avoir plus de 3 commandes « Nouvelle » ou « Attente paiement » en même temps (ni plus de 20 commandes par heure depuis la même connexion). Le site lui demande alors d'appeler le magasin : prenez sa commande au téléphone, et confirmez ou annulez ses anciennes commandes.

![Détail d'une commande](img/fr-order-detail.png)

## 5. Vérifier un reçu CCP / BaridiMob

Pour une commande « Attente paiement », le client envoie une photo du reçu ; une alerte arrive dans le groupe Telegram.

1. Ouvrez la commande et regardez **Reçu de paiement**.
2. Vérifiez montant, nom et date sur votre compte (CCP ou BaridiMob).
3. Si c'est bon, touchez **Paiement reçu** : la commande passe à « Confirmée ». Sinon, appelez le client.

## 6. Importer le stock depuis Excel

Dans l'écran **Stock**, chaque case affiche en petit sa **référence (SKU)**, par exemple `26-white-38` : numéro du produit, couleur, pointure. C'est elle qui relie une ligne du fichier à la case.

1. Ouvrez **Import du stock** et choisissez le magasin.
2. Le plus simple : touchez **Télécharger le modèle**. Vous obtenez un fichier CSV avec toutes les références du magasin, le nom du produit, la couleur, la pointure et la quantité actuelle en rayon. Ouvrez-le dans Excel, **modifiez seulement la colonne quantité** (ce qui est en rayon ; les paires réservées sont déduites automatiquement, comme dans l'écran Stock), puis enregistrez.
   Ou préparez votre propre fichier Excel ou CSV dont la première ligne contient les titres : colonne référence nommée `sku`, `code`, `référence` ou `barcode` ; colonne quantité nommée `qty`, `quantité`, `stock` ou `الكمية`.
3. Touchez **Choisir un fichier**. Un **Aperçu** s'affiche (rien n'est encore modifié) : combien de lignes seront mises à jour, combien ignorées et pourquoi (référence inconnue, quantité invalide, doublon…).
4. Si l'aperçu est correct, touchez **Importer**.

## 7. Qui peut faire quoi ?

| | Propriétaire | Gérant de magasin | Photographe |
|---|:---:|:---:|:---:|
| Commandes | tous les magasins | son magasin | non |
| Ajouter produit et photos | oui | oui | oui (brouillon seulement) |
| Publier / changer le prix | oui | oui | non |
| Stock et import | tous les magasins | son magasin | oui |
| Réglages (paiement, livraison, Telegram) | oui | non | non |
| Gérer l'équipe | oui | non | non |

## 8. Équipe et magasins (propriétaire)

- **Réglages → Équipe** : chaque compte a **Modifier** (nom, rôle, magasin), **Changer le mot de passe**, **Désactiver** et **Supprimer**.
  - Pour promouvoir quelqu'un (par exemple de gérant à propriétaire) : **Modifier** → choisissez le rôle → **Enregistrer**. Ne créez pas un deuxième compte.
  - Si vous saisissez un e-mail qui existe déjà, l'écran ouvre directement le compte de cette personne pour le modifier.
  - Vous ne pouvez pas supprimer votre propre compte, ni supprimer ou rétrograder le dernier propriétaire.
- **Réglages → Magasins** : adresse, téléphones, position sur la carte, horaires, Instagram et Facebook de chaque magasin. Ces informations s'affichent sur la page « Magasins » du site.
  - Collez un lien Google Maps ou « 36.07, 4.76 » dans la case position pour remplir latitude et longitude d'un coup.
  - Le magasin de gros ne vend pas en ligne : il apparaît dans la section « Vente en gros » et sur la page Gros.
