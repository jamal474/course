import { BrowserApp } from "@/components/browser-app";

// The hosted, browser-only build (`npm run build:static`) uses this page instead of
// page.tsx. It needs no server: the user picks their video folder in the browser.
export default function Home() {
  return <BrowserApp />;
}
