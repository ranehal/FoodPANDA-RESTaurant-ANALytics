# FoodPANDA Restaurant Analytics — Menu Price Intelligence

Foodpanda restaurant menu scraper, item history tracker, and parquet data pipeline.

---

<!-- launch -->
## 🎬 Launch film

<p align="center">
  <a href="https://ranehal.github.io/FoodPANDA-RESTaurant-ANALytics/launch.mp4"><img src=".github/media/launch.gif" width="100%" alt="Restaurant Radar launch film, silent preview. Select it to open the full film with sound."></a>
</p>

<p align="center">
  <b><a href="https://ranehal.github.io/FoodPANDA-RESTaurant-ANALytics/">Open the live dashboard</a></b> ·
  <a href="https://ranehal.github.io/FoodPANDA-RESTaurant-ANALytics/launch.mp4">Watch the full film with sound</a> (1080p, 20 s) ·
  <a href=".github/media/SPEC.md">Read the film spec</a>
</p>

Circles. The plate rolls in, becomes a pie chart, then a ring that measures the price. Every cut opens as a circle.

## 🌐 The dashboard

<table>
  <tr>
    <td width="76%"><a href="https://ranehal.github.io/FoodPANDA-RESTaurant-ANALytics/"><img src=".github/media/launch-desktop.jpg" alt="Restaurant Radar on a desktop screen"></a></td>
    <td width="24%"><a href="https://ranehal.github.io/FoodPANDA-RESTaurant-ANALytics/"><img src=".github/media/launch-phone.jpg" alt="Restaurant Radar on a phone"></a></td>
  </tr>
</table>

Black, white and pink with round shapes. Light by default; the dark theme is one click away. It adapts to desktop, tablet and phone.

In the data behind the film (27 July 2026 to 26 December 2026): **45,816** products, **5,049** with a price that moved, **23** at a real low. A price counts as a low only if it has been at least 3% and ৳1 higher before.

---

## 🛠️ Features & Architecture

- **Automated Price Tracking**: Scrapes live catalog prices and logs historical deltas across 34 daily snapshots (2026-07-27 to 2026-08-31).
- **158,000+ Dishes Monitored**: Tracks 147,000+ multi-day price trajectories across 3,800+ restaurants in Dhaka (Dhanmondi, Gulshan, Banani, Uttara, Mirpur).
- **Fast Interactive UI**: Clean, responsive dashboard with search, filters, category views, and interactive multi-week price history charts.
- **High Efficiency Storage**: 180MB+ raw dataset compressed into a high-performance 6MB Parquet file using zstd-19 compression for instant browser loading via WebAssembly (`hyparquet`).

## ⚡ Local Run Instructions

```bash
# Run the scraper entry point
python scrape_menus.py

# Serve dashboard locally
python -m http.server 8000
```

