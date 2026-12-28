# PulseFlow — Školní režim (Zero-Node / School-Safe)

Tato varianta umožňuje vyvíjet, upravovat a spouštět **PulseFlow** i na školních počítačích, kde je zakázaný `Node.js`, `npm`, `npx`, `Vite`, `Electron` i `node_modules`.

---

## 1. Analýza: Kde původní projekt používal Node.js
1. **Frontend build & dev server (`vite`, `tailwindcss`, `tsc`):** kompilace JSX/TSX a CSS do `dist/`.
2. **Desktopový obal (`electron`, `electron-builder`):** běh okna, System Tray, IPC a zabalení do `.exe`.
3. **Databáze (`sql.js` přes Electron `userData`):** ukládání `pulseflow.sqlite` na disk.
4. **Sledování oken (`electron/tracker.ts`):** spouštění PowerShell Win32 readeru přes `child_process`.

### Nová oddělená architektura pro školu (`school-app/`)
- **Čisté statické UI (`school-app/index.html`, `styles.css`, `js/*.js`):** klasické prohlížečové skripty bez bundleru, bez externích CDN a bez ES module CORS chyb při otevření přes `file://`.
- **Datový adaptér (`school-app/js/storage.js`):** ukládá historii, limity, kategorie a nastavení do `localStorage` + umí **Export JSON / Import JSON** kompatibilní s domácí Electron verzí.
- **AI vrstva (`school-app/js/ai.js`):** volitelné `fetch()` volání na Gemini API (klíč zadáváš v Nastavení do paměti/prohlížeče, nikdy do kódu) + plnohodnotný lokální/offline fallback.
- **Volitelný Python tracker (`school-app/tracker.py`):** čistý Python 3 bez jakýchkoliv `pip` balíčků. Pokud ve škole Python není nebo je blokovaný, `school-app` automaticky funguje s manuálním přepínačem relace a demo/importovanými daty.

---

## 2. Jak spustit ve škole (bez Node.js)

### Varianta A — Nejjednodušší (přímé otevření `file://`)
1. Otevři složku `school-app/` a dvakrát klikni na **`index.html`**.
2. Aplikace se otevře rovnou v prohlížeči (Chrome / Edge / Firefox) bez jakéhokoliv serveru a bez CORS chyb.

### Varianta B — Přes lokální Python server (pokud je na PC Python)
```powershell
cd school-app
python -m http.server 8000
```
Pak otevři v prohlížeči `http://localhost:8000`.

### Volitelné: Automatické čtení oken přes Python (bez `pip install`)
V druhém okně terminálu můžeš spustit:
```powershell
python school-app/tracker.py --serve
```
Webová aplikace se v levém dolním rohu automaticky přepne na **Python Agent** a začne každé 3 sekundy načítat skutečné aktivní okno z `http://127.0.0.1:8765/active-window`.

---

## 3. Přenos dat mezi domovem a školou (JSON)

### Z domova (Electron aplikace) → do školy (`school-app`):
1. Doma v Electron aplikaci otevři **Nastavení → Statistiky lokální databáze → Exportovat data (JSON pro školu)** a ulož soubor `pulseflow-backup-....json`.
2. Soubor si pošli (GitHub soukromě, Flashka, OneDrive).
3. Ve škole otevři `school-app/index.html` → **Nastavení → Importovat JSON** a vyber tento soubor.

### Ze školy → domů:
1. Ve škole v `school-app` klikni na **Nastavení → Exportovat JSON**.
2. Doma v Electron aplikaci klikni na **Nastavení → Importovat data (JSON)** — data se sloučí do domácí SQLite databáze.
