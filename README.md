# GeoLock

A desktop file encryption application that uses a **geographic place** as the encryption key. Search for any named location on the map — a park, a city, a landmark — and that place encrypts your file. To decrypt, you must select the exact same place.

## Supported Operating Systems

**Windows 10 / 11** (primary — tested and compiled as `.exe`)  
**macOS 11+** (supported — compile with `npm run build:mac` on a Mac)

## How It Works

- Encryption algorithm: **AES-256-GCM** (authenticated encryption)
- Key derivation: **scrypt** using the selected place's name + OpenStreetMap place ID + a random salt
- The salt is stored inside the encrypted file header — the decryption key is the place itself
- Files are encrypted **in-place** — the original file path is preserved, no copies are created

## Requirements

- [Node.js](https://nodejs.org) 18 LTS or later
- npm 9 or later
- Internet connection (required to load map tiles and search for places)

## Installation & Running (Development)

```bash
# Install dependencies
npm install

# Start the app
npm start
```

## Build (Compiled App)

**Windows — produces `build/GeoLock Setup 1.0.0.exe`:**
```bash
npm run build:win
```

**macOS — produces `build/GeoLock-1.0.0.dmg` (must run on macOS):**
```bash
npm run build:mac
```

## Usage

### Encrypting a File

1. Open the **Encrypt** tab
2. Click **Browse File** and select any file (PDF, image, Word doc, etc.)
3. In the map search box, type a place name (e.g. `Emerald Park`)
4. Click the correct result from the dropdown — a pin will drop on the map
5. Click **Encrypt File**
6. The file is encrypted in-place. **Remember the place you selected** — it is your decryption key

### Decrypting a File

1. Open the **Decrypt** tab
2. Click **Browse File** and select the encrypted file
3. Search for and select the **exact same place** used during encryption
4. Click **Decrypt File**
5. The original file is restored at the same location

> If you select the wrong place, decryption will fail with a "Wrong location" error. The file remains encrypted and is not damaged.

### Encryption Log

The **Log** tab shows a history of files encrypted by GeoLock — filename, timestamp, and the place used. Decryption keys are never stored in the log.

## Security Notes

- AES-256-GCM provides authenticated encryption — any tampering with the encrypted file is detected
- A unique random salt is generated per encryption — the same place produces a different key each time
- The scrypt key derivation function makes brute-force attacks computationally expensive
- Encrypted files contain a `GEOLOCK` magic header so the app can identify them correctly
