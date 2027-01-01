import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AstraTracker | Real-Time Orbital Mechanics & Space Domain Awareness',
  description:
    'Scientific Space Domain Awareness platform powered by SGP4/SDP4 propagation, live CelesTrak & NASA Open APIs, NestJS Lifecycles, RabbitMQ AMQP messaging, and Next.js.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#050914] text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
      </body>
    </html>
  );
}
