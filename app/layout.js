import "./globals.css";
import Shell from "@/components/Shell";

export const metadata = {
  title: "HONEST · Dashboard uji kemurnian madu",
  description: "Dashboard HONEST (Honey Electrical Sensing Tool): hasil uji kemurnian madu berbasis daya hantar listrik.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&family=JetBrains+Mono:wght@500;700&display=swap"
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
