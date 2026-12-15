import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Idea AI Image Generator",
  description: "Simple text-to-image and image-to-image app using Idea AI / Creative Fabrica API",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}