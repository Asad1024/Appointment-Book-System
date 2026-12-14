import type { LucideIcon } from 'lucide-react';
import { Building2, TrendingUp, Wallet } from 'lucide-react';

export type PlanCardId = 'free' | 'pro' | 'scale';

export type PlanFeatureIcon = 'check' | 'google' | 'outlook' | 'gmail' | 'whatsapp';

export type PlanFeatureItem = {
  label: string;
  icon?: PlanFeatureIcon;
};

export type PlanCardDefinition = {
  id: PlanCardId;
  title: string;
  currency: string;
  amount: string;
  period: string;
  description: string;
  icon: LucideIcon;
  limits: string[];
  features: PlanFeatureItem[];
};

/** Shared product features shown on every plan (limits still differ). */
export const SHARED_PLAN_FEATURES: PlanFeatureItem[] = [
  { label: 'Online & embed booking', icon: 'check' },
  { label: 'Admin, manager & staff portals', icon: 'check' },
  { label: 'Email reminders', icon: 'gmail' },
  { label: 'WhatsApp reminders', icon: 'whatsapp' },
  { label: 'Google Calendar sync', icon: 'google' },
  { label: 'Microsoft Outlook sync', icon: 'outlook' },
  { label: 'Waitlist & appointment lifecycle', icon: 'check' },
  { label: 'Reports & real-time calendar', icon: 'check' },
  { label: 'AI booking assistant', icon: 'check' },
];

export const PLAN_CARD_DEFINITIONS: PlanCardDefinition[] = [
  {
    id: 'free',
    title: 'Free',
    currency: 'AED',
    amount: '0',
    period: '/month',
    description: 'Get started and validate your booking flow.',
    icon: Wallet,
    limits: [
      '25 bookings / month',
      '2 staff accounts',
      '1 location',
      '5 services',
    ],
    features: SHARED_PLAN_FEATURES,
  },
  {
    id: 'pro',
    title: 'Pro',
    currency: 'AED',
    amount: '1,000',
    period: '/month',
    description: 'For fast-growing teams handling daily bookings.',
    icon: TrendingUp,
    limits: [
      '1,500 bookings / month',
      '12 staff accounts',
      '3 locations',
      '40 services',
    ],
    features: SHARED_PLAN_FEATURES,
  },
  {
    id: 'scale',
    title: 'Scale',
    currency: 'AED',
    amount: '1,500',
    period: '/month',
    description: 'Enterprise volume with priority support.',
    icon: Building2,
    limits: [
      '10,000+ bookings / month',
      'Unlimited staff',
      'Unlimited locations',
      'Unlimited services',
    ],
    features: SHARED_PLAN_FEATURES,
  },
];

export function isFeaturedPlan(planId: PlanCardId): boolean {
  return planId === 'pro';
}
