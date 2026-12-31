// Builds a test APK that opens the app at the given address: npm run apk -- https://your-app.example
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = import.meta.dirname;
const fail = (message) => {
  console.error(`\n${message}\n`);
  process.exit(1);
};

const given = process.argv[2] ?? "http://localhost:5173";
const address = URL.canParse(given) ? new URL(given) : fail(`"${given}" is not a web address.`);
// Sign-in, new receipts and sharing need a secure address; localhost counts as one.
if (address.protocol !== "https:" && !(address.protocol === "http:" && address.hostname === "localhost")) {
  fail("Use the app's https address, or http://localhost:5173 for a test over USB.");
}

const windows = process.platform === "win32";
const env = { ...process.env, APP_ADDRESS: address.origin };
const studioJava = "C:\\Program Files\\Android\\Android Studio\\jbr";
const javaWorks = env.JAVA_HOME && existsSync(join(env.JAVA_HOME, "bin", windows ? "java.exe" : "java"));
if (!javaWorks && existsSync(studioJava)) env.JAVA_HOME = studioJava;
const usualSdk = env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Android", "Sdk");
if (!env.ANDROID_HOME && usualSdk && existsSync(usualSdk)) env.ANDROID_HOME = usualSdk;
if (!env.ANDROID_HOME && !existsSync(join(root, "android", "local.properties"))) {
  fail("The Android SDK is not installed. Open Android Studio once and finish its setup, then run this again.");
}

const run = (command, cwd = root) => {
  if (spawnSync(command, { cwd, env, stdio: "inherit", shell: true }).status !== 0) fail(`This step failed: ${command}`);
};
run("npm run build");
run("npx cap sync android");
run(`${windows ? ".\\gradlew.bat" : "./gradlew"} assembleDebug`, join(root, "android"));

const apk = resolve(root, "..", "Receipt-Generator.apk");
copyFileSync(join(root, "android/app/build/outputs/apk/debug/app-debug.apk"), apk);
console.log(`\nReady: ${apk}\nIt opens ${address.origin}\n`);
