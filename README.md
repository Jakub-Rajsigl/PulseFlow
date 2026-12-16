# PulseFlow

Moderní desktopová aplikace pro sledování času stráveného u počítače, správu denních limitů, režim soustředění (Pomodoro) a analýzu produktivity.

## Hlavní funkce
- **Automatické sledování aktivity:** Detekce aktivního okna a rozlišení konkrétních webových stránek v prohlížečích (Chrome, Edge, Brave, Firefox, Opera).
- **AFK detekce:** Automatické pozastavení při nečinnosti uživatele.
- **Chytré limity a upozornění:** Denní limity pro aplikace, weby i celé kategorie s varováním při 80 % a 100 % (+ odložení o 15 minut).
- **Režim soustředění (Pomodoro):** Časovač hluboké práce s přednastavenými bloky a systémovými notifikacemi.
- **Historie a statistiky:** Přehled libovolného období (7/14/30 dní nebo vlastní rozsah), 35denní mapa aktivity, detail konkrétního dne a export do CSV.
- **System Tray:** Běh na pozadí v oznamovací oblasti Windows.

## Technologie
- **Electron** + **React** + **TypeScript** + **Tailwind CSS**
- **SQLite** (`sql.js`) pro lokální ukládání dat
- **Recharts** + **Lucide Icons**

## Spuštění a sestavení

```bash
# Instalace závislostí
npm install

# Spuštění aplikace
npm start

# Sestavení instalátoru pro Windows (.exe)
npm run dist:win
```
