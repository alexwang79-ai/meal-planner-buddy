import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Helper Portal — Meal Planner Buddy',
  description: 'Meal Schedule, Shopping List & Cash Float Receipt Scanner',
};

export default function HelperLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen">{children}</div>;
}
