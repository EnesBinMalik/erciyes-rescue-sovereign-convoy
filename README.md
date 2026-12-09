# Erciyes Rescue: The Sovereign Convoy

Erciyes dağ koşullarında arama-kurtarma ve ağır nakliye senaryolarını işleyen Three.js tabanlı 3D simülasyon.

## Özellikler

- Farklı görev araçları (8x8 kurtarma kamyonu, paletli araç, kurtarma İHA’sı, lojistik destek)
- Araç özellikleri, tork/hız parametreleri ve yükseltme mantığı
- Dağ ortamı, görev akışı ve HUD üzerinden durum takibi
- 3D araç/çevre bileşenleri ile fizik tabanlı hareket hissi
- TypeScript ile ayrılmış motor, varlık ve durum katmanları

## Teknoloji Yığını

- React 19
- TypeScript
- Three.js
- Vite
- Tailwind CSS

## Kurulum

```bash
npm install
```

## Geliştirme

```bash
npm run dev
```

## Üretim Derlemesi

```bash
npm run build
npm run preview
```

## Proje Yapısı

- `src/game/ErciyesEngine.ts`: Oyun motoru ve ana döngü
- `src/game/Vehicles.ts`: Araç modelleri ve davranışları
- `src/data/fleet.ts`: Araç filo özellikleri ve yükseltme verileri
- `src/components/HUD.tsx`: Görev ve araç arayüzü
- `src/game/terrain.ts`: Arazi ve ortam kurulumu

## Not

Bu çalışma görsel/etkileşimli bir simülasyon prototipidir; gerçek kurtarma operasyon prosedürlerinin yerine geçmez.

## Lisans

Bu proje MIT Lisansı ile sunulur. Ayrıntılar için `LICENSE` dosyasına bakın.

## Sahiplik ve Haklar

Telif Hakkı (c) 2026 Enes Ozturk. Tum haklari saklidir.
Bu depodaki icerik, tasarim ve uygulama varliklari Enes Ozturk'e aittir.
Izinsiz kopyalama, dagitim veya ticari kullanim icin yazar izni gerekir.

---
Hazirlayan: Enes Ozturk
