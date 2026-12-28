import type { CapacitorConfig } from "@capacitor/cli";

// The Android app opens the pages from the server, so sign-in cookies keep working and updates need no new APK.
// "npm run apk -- <address>" sets the address. The default works over a USB cable with the app running on this computer.
const url = process.env.APP_ADDRESS ?? "http://localhost:5173";

const config: CapacitorConfig = {
  appId: "com.receiptgenerator.app",
  appName: "Receipt Generator",
  webDir: "dist",
  server: { url, cleartext: url.startsWith("http://"), errorPath: "offline.html" },
};

export default config;
