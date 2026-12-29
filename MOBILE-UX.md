# TheLook — Mobil Arayüz (< 768px)

Fitting Room ve Outfit Studio'nun telefon düzeni: hangi kalıp seçildi, neden seçildi, kodda nerede duruyor.
Kaynaklar 26–27 Aralık 2026'da okundu.

## Sorun

390×844 ekranda ölçülen eski durum:

| Ekran | Durum |
|---|---|
| Fitting Room | Sayfa 3.954px (yaklaşık 4,7 ekran). Gardırop alt alta altı satırdı, sohbet butonu fotoğrafın üstüne biniyordu. |
| Outfit Studio | Tuvalden önce yaklaşık 205px başlık ve araç çubuğu vardı. "Save to Looks" kesiliyor, gardırop ekranın altında kalıyordu. |

## Düzen

İki oda da aynı iskeleti kullanır (`web/app/components/mobile/MobileWorkspace.tsx`):

```
┌──────────────────────────┐
│ Üst bar                  │  oda seçimi, kayıtlı görünümler, menü
├──────────────────────────┤
│                          │
│   Fotoğraf / tuval       │  kalan alanın tamamı
│                          │
│      ( ↶ ↷ │ … )         │  yüzen araç çubuğu
├──────────────────────────┤
│ ▬  Tops  Bottoms  Shoes  │  bottom sheet: peek / half / full
│ [ ][ ][ ][ ][            │
├──────────────────────────┤
│ Wardrobe Layers Style [Show on me] │  sekmeler + tek ana aksiyon
└──────────────────────────┘
```

Telefon ve masaüstü ayrı bileşen ağaçlarıdır, state ortaktır. `FittingRoom.tsx` ve `OutfitStudio.tsx` state'i
tutar, `useIsPhone()` hangi görünümün çizileceğini seçer.

- **Neden yalnızca CSS değil?** İki ağacı birden render edip birini gizlemek, bütün küçük resimleri ve
  gözlemcileri iki kez yükler. Etkileşim modeli de farklı: sheet ile yan panel aynı bileşen değil.
- **Bedeli:** Sunucu ekran genişliğini bilmez ve masaüstünü varsayar. Telefon düzeni hydration'dan sonra gelir.
- **Kütüphane eklenmedi.** Sheet ve jestler Pointer Events ile yazıldı. Karşılığında bakımı bize ait; bu yüzden
  hesaplar saf fonksiyonlarda ve testli (`lib/sheet.ts`, `lib/studio/gestures.ts`).

## 1. Başparmak bölgesi

**Uygulama.** Sık kullanılan her şey altta:

- `MobileTabBar`: sekmeler ve tek ana aksiyon. Fitting Room'da "Show on me" (fotoğraf yoksa "Add photo"),
  Studio'da "Save look" / "Update".
- `ActionPill`: Undo, Redo ve bağlama göre değişen butonlar.
- Gardırop şeridinin ilk kartı "Add".
- Planlama araçları, dışa aktarma, hesap ve ayarlar gibi seyrek işler üst bardaki menüde.

**Neden.** Hoober'ın 1.333 gözleminde kullanıcıların %49'u telefonu tek elle, %36'sı destekleyerek, %15'i iki
elle tutuyordu. Erişim haritaları yaklaşıktır; tek elle tutanların üçte biri sol başparmağını kullandığı için ana
butonlar bir köşeye sıkıştırılmadı, alt satıra yayıldı.

Kaynak: [UXmatters](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)

## 2. Bottom sheet

**Uygulama** (`BottomSheet.tsx`, `lib/sheet.ts`)

| Durak | Yükseklik | Kullanım |
|---|---|---|
| closed | 0 | Yalnızca fotoğraf veya tuval |
| peek | 168px | Çipler ve tek satır gardırop |
| half | Alanın yarısı, en az 280px | Layers, Style, arama |
| full | Alanın tamamı eksi 8px | Üç sütunlu gardırop |

- Tek sheet var, içeriği değişir. Üst üste sheet açılmaz.
- Fotoğraf half'a kadar küçülür, full'da örtülür.
- Bırakınca en yakın durağa oturur. 0,5 px/ms üstü "fırlatma" sayılır ve bir sonraki durağa gider.
- Sürüklerken `transform` doğrudan DOM'a yazılır; React yalnızca varılan durağı öğrenir, içerik her karede
  yeniden render edilmez.
- Tutamacın yanında görünür Expand ve Close butonları var. Geri tuşu ve Escape de sheet'i indirir
  (`useBackDismiss`).

**Neden.** Modal olmayan sheet, içeriği ana ekranla birlikte kullanılacaksa doğru seçimdir: parça seçerken sonuç
görünür kalmalı. Tutamaç kolayca gözden kaçtığı için NN/g görünür bir Close butonu öneriyor.

Kaynak: [NN/g: Bottom Sheets](https://www.nngroup.com/articles/bottom-sheet/)

## 3. Kademeli gösterim

- **Seçime bağlı araçlar:** Studio'da parça seçiliyken çubukta Replace, Lock, Delete; seçili değilken zoom var.
- **Style sekmesi:** boyut ve açı kaydırıcıları ile konum okları yalnızca seçili parça varken görünür.
- **Açılır bölümler:** "Fit and occasion" ve "Why this look" kapalı gelir. Kapalıyken seçili değerler özet
  satırında okunur.
- **Outfit menu:** başlık, kopyalama, şablonlar, planlama ve silme tek yerde.

**Neden.** NN/g en fazla iki seviye ve açık etiket öneriyor. Burada yol "sekme → açılır bölüm" ile bitiyor.

Kaynak: [NN/g: Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)

## 4. Jestler

Her jestin tek dokunuşluk bir karşılığı var. WCAG 2.5.7 bunu AA seviyesinde istiyor; klavye desteği tek başına
yetmiyor.

| Jest | Sonuç | Dokunarak yapma yolu |
|---|---|---|
| Dokunma | Parçayı seçer | Kendisi |
| Tek parmak, parça üstünde | Taşır | Style'daki dört yön oku |
| İki parmak, seçili parça üstünde | Boyut ve açı | Style'daki kaydırıcılar |
| "See underneath" ayracını sürükleme | Alttaki katmanı gösterir | Style'daki Divider kaydırıcısı |
| İki parmak, başka yerde | Tuvali 1–3× yakınlaştırır | Zoom butonları |
| Yatay kaydırma, boş alanda | Aynı gruptaki sonraki veya önceki parça | Fitting Room'da çubuktaki oklar, Studio'da Style'daki oklar |
| Basılı tutma (400ms), Layers satırında | Sırayı değiştirir | Satırdaki yukarı/aşağı okları |

- Studio jestleri `useCanvasTouch` içinde, tek bir durum makinesinde. Capture aşamasında çalışıp olayı durdurur;
  masaüstündeki fare kodu dokunma olaylarını hiç görmez.
- Sürüklerken yalnızca taslak değişir, parmak kalkınca bir kez kaydedilir. Bir jest bir Undo adımıdır.
- Kıyafetler çok üst üste bindiği için, seçili parça başka bir parçanın altında kalsa bile sürüklemede önceliklidir.
- İki parmakla 8 dereceden küçük dönüşler yok sayılır; yoksa her yakınlaştırma parçayı hafifçe çevirir.
- Fitting Room'da pinch, tarayıcının kendi sayfa zoom'udur ve kapatılmadı. Sayfa yakınlaşmışken yatay hareket
  kıyafet değiştirmez.
- Elle sıralama yalnızca Studio'da var. Fitting Room'da katman sırası parçanın rolünden (iç, orta, dış) gelir.

Kaynaklar: [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html),
[MDN: Pinch zoom](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures)

## 5. Dokunma hedefleri

- En küçük hedef 44×44px, sekmeler 52px yüksekliğinde. Çipler 34px görünür ama butonun kendisi 44px'tir.
- Masaüstüyle ortak pencereler `.touch-targets` sınıfıyla yalnızca telefonda büyür (`globals.css`).
- Form alanları telefonda 16px yazı kullanır; iOS Safari daha küçüğüne odaklanınca sayfayı yakınlaştırır.
- `viewport-fit=cover` ile birlikte çentik ve alt çizgi için safe-area boşlukları eklendi. Çentikli telefonlar yatayda
  768px'ten geniştir ve masaüstü düzenini alır; onlar için yan boşluğu `body` verir.
- Kapalı sheet ve çekmeceler `inert`; klavye ve ekran okuyucu görünmeyen butonlara giremez.

**Neden.** 44×44 WCAG'de AAA ölçütü (2.5.5). web.dev yaklaşık 48px ve aralarında 8px öneriyor. Yer dar olduğu
için 44px taban alındı, sık kullanılanlar büyütüldü. Yüzen çubukta butonlar bitişiktir ve 8px önerisini
karşılamaz; 320px ekrana sığmasının bedeli bu.

Kaynaklar: [WCAG 2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html),
[web.dev](https://web.dev/articles/accessible-tap-targets)

## 6. Yüzen araç çubuğu ve sekmeler

- `ActionPill` fotoğrafın üstünde değil, hemen altında kendi satırında durur; kıyafeti kapatmaz.
- Sekmeler Wardrobe, Layers ve Style. Açık sekmeye tekrar dokunmak sheet'i kapatır.
- Yuvarlak sohbet butonu telefonda kalktı, yerine Style içindeki "Ask the stylist" geldi.

## 7. Gardırop şeridi

- peek ve half'ta tek satır ve `scroll-snap`; full'da üç sütunlu ızgara.
- Kart genişliği yüzdeyle verildi, böylece son kart her zaman yarım görünür ve devamı olduğu anlaşılır.
- Çipler: All, Tops, Outerwear, Bottoms, Dresses, Shoes, Accessories. Gruplama `lib/wardrobe-groups.ts` içinde ve
  masaüstüyle ortak.
- `overscroll-behavior-x: contain`, şeridin sonundaki kaydırmanın tarayıcıda geri gitmesini önlemek için.
- Sona yaklaşınca sonraki sayfa yüklenir. Yükleme başarısız olursa kendiliğinden tekrar denemez, buton kalır.

**Neden iki görünüm?** NN/g'ye göre son öğeye 3–4 kaydırmada ulaşılamıyorsa liste daha uygun. Şerit hızlı deneme
için, ızgara ve arama büyük gardıroplar için.

Kaynak: [NN/g: Mobile Carousels](https://www.nngroup.com/articles/mobile-carousels/)

## 8. Bekleme sırasında geri bildirim

- **Anında tepki:** Seçilen parça sunucuyu beklemeden giyilenler listesine girer. "Show on me" sheet'i indirir ve
  kullanıcının fotoğrafını bir ışık geçişiyle göstermeye devam eder; ekran boşalmaz.
- **Metin:** Önce "Fitting 3 pieces · keep browsing meanwhile", 15 saniyeden sonra "Still working · complex outfits
  take longer".
- **Hazır sonuçlar:** Bu oturumda üretilmiş bir görünüme Undo ile dönünce resim tekrar üretilmeden gelir.
- **İskeletler:** Gardırop kartları, öneriler ve fotoğraf, gerçek yerleşimin ölçülerinde yer tutar.
- **Hareket:** Işık geçişi ve iskelet animasyonu `prefers-reduced-motion` açıkken durur.

**Neden yüzde yok?** NN/g 10 saniyeyi aşan işlerde yüzde öneriyor. `/api/tryon-look` ise ilerleme bildirmeden tek
bir yanıt döner. Uydurma bir yüzde yerine neyin beklendiği yazıldı. Gerçek ilerleme için rotanın adımları akış
olarak göndermesi gerekir.

**İyimser olmayan yer:** Üretim sürerken kıyafet değiştirmek kapalıdır. Yoksa gelen resim ekrandaki seçimle
uyuşmazdı.

Kaynak: [NN/g: Progress Indicators](https://www.nngroup.com/articles/progress-indicators/)

## Doğrulama

- Birim testler: `lib/sheet`, `lib/studio/gestures`, `lib/studio/editor`, `lib/outfit-history`,
  `lib/wardrobe-groups` (`npm run test:recommend`).
- Chrome'da dokunma emülasyonu: 320×568, 390×844, 667×375 ve 767×1024. Masaüstü düzeni 768×1024 ve 1440×900'de
  ayrıca açıldı.
- Çentik, Chrome'un safe-area benzetimiyle 390×844 ve 844×390'da denendi.
- iOS Safari, simülatörde (iPhone Air, iOS 26.4) Xcode UI testinin dokunuşlarıyla: fotoğraf seçme, gardırop paneli,
  pinch, basılı tutma, klavye, Studio'da kaydetme, paylaşma ve dışa aktarma.
- Yerel denemelerde try-on sahte sonuçla (`MOCK=1`) çalıştı.

## Bilinen sınırlar

- Gerçek telefonda ve uygulama içi tarayıcılarda (Instagram, TikTok) denenmedi. iOS Safari yalnızca simülatörde
  kontrol edildi.
- Safari WebP üretemez. Fitting Room orada PNG, Studio ise JPEG dışa aktarır.
- 1440×900'de yuvarlak sohbet butonu "Save look" butonunun bir kısmını kapatıyor. Bu masaüstü sorunu eskiden de
  vardı ve bu çalışmada değiştirilmedi.
