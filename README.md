# 🗺️ Live Interactive Map Tracker & Navigator

An interactive web mapping application built with **Leaflet.js**, **OpenStreetMap**, **OSRM (Open Source Routing Machine)**, and **Wikipedia API**.

Live tracking, turn-by-turn navigation, 8 vehicle types, live moving animation simulation, place photo previews, and distance calculation.

---

## ✨ Features

- 📍 **Live GPS Tracking**: Real-time position tracking with precision accuracy radius and IP fallback.
- 📸 **Place Photo & Info Previews**: Instant destination preview using Wikipedia & Wikimedia Commons API with high-quality photos, descriptions, and interactive popups.
- 🛣️ **Turn-by-Turn Driving Directions**: Navigation panel with maneuver icons (↰↱↑🔄🏁) synced in real time with the simulation.
- 🎬 **Live Vehicle Animation**: Watch animated vehicles travel along real road geometry with compass bearing rotation, progress bar, and 1x/3x/10x speed multipliers.
- 🚗 **8 Vehicle Modes**: Car, Van, Bus, Bicycle, Foot, Train, Helicopter, and Plane (with curved Bézier flight arcs).
- 🔍 **Address & City Search**: Fast autocomplete search powered by Open-Meteo Geocoding.
- 🗺️ **Multiple Map Layers**: OpenStreetMap, Esri World Street, Satellite Imagery, and Topo maps.

---

## 🚀 How to Run Locally

### Option 1 (Windows Shortcut):
Double-click `start-map.bat`. It will start the local HTTP server and open the app in your default browser.

### Option 2 (Command Line):
1. Open terminal in the project directory:
   ```bash
   python -m http.server 3000
   ```
2. Open your browser and visit:
   ```
   http://localhost:3000
   ```

---

## 🛠️ Built With

- **HTML5 & CSS3**
- **JavaScript (Vanilla)**
- **Leaflet.js** (Interactive maps)
- **OpenStreetMap** (Map tiles)
- **OSRM** (Road routing engine)
- **Wikipedia / Wikimedia Commons API** (Place images & summaries)
- **Open-Meteo API** (Geocoding search)

---

## 📄 License
MIT License
