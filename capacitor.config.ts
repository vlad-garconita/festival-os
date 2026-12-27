import type { CapacitorConfig } from "@capacitor/cli";

// Aplicația de iPhone (Field App). Pași și limite: docs/IPHONE_APP.md
const config: CapacitorConfig = {
  appId: "ro.festivalos.teren",
  appName: "FESTIVAL OS",
  webDir: "out",
  backgroundColor: "#04060dff",
  plugins: { SystemBars: { style: "DARK" } },
};

export default config;
