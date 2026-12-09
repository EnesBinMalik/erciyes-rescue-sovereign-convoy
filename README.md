# Erciyes Rescue: The Sovereign Convoy

<div align="center">

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![Three.js](https://img.shields.io/badge/Three.js-111111?logo=threedotjs&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white) ![License](https://img.shields.io/badge/License-MIT-2ea44f) ![Durum-Tamamlandı](https://img.shields.io/badge/Durum-Tamamland%C4%B1-2ea44f)

**3D Dağ Kurtarma ve Lojistik Simülasyonu**

[Canlı Depo](https://github.com/EnesBinMalik/erciyes-rescue-sovereign-convoy) • [Sorun Bildir](https://github.com/EnesBinMalik/erciyes-rescue-sovereign-convoy/issues) • [Lisans](#lisans)

</div>

Erciyes dağ koşullarında arama-kurtarma ve ağır nakliye senaryolarını işleyen Three.js tabanlı 3D simülasyon.

## Oyun / Uygulama Görselleri

| Giriş ekranı | Kokpit ve operasyon başlangıcı |
|---|---|
| ![Giriş ekranı](docs/ekran-1-giris-ekrani.png) | ![Kokpit ve operasyon başlangıcı](docs/ekran-2-kokpit-operasyon.png) |

| Araç hareketi ve görev anı | Saha ve çevre görünümü |
|---|---|
| ![Araç hareketi ve görev anı](docs/ekran-3-arac-hareket.png) | ![Saha ve çevre görünümü](docs/ekran-4-saha-gorunumu.png) |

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

Telif Hakkı (c) 2026 Enes Ozturk. Tüm hakları saklıdır.
Bu depodaki içerik, tasarım ve uygulama varlıkları Enes Ozturk'e aittir.
İzinsiz kopyalama, dağıtım veya ticari kullanım için yazar izni gerekir.

---
Hazırlayan: Enes Ozturk
