"use client"

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { SwipeBookView } from '@/lib/swipebook/types';

interface BottomNavProps {
  currentView: SwipeBookView;
  onViewChange: (view: SwipeBookView) => void;
  isAuthenticated?: boolean;
}

export const BottomNav = React.memo(function BottomNav({
  currentView,
  onViewChange,
  isAuthenticated = false,
}: BottomNavProps) {
  const router = useRouter();
  const pathname = usePathname();

  const isGridRoute = pathname === '/swipebook/grid';
  const isLimitRoute = pathname === '/swipebook/limit-orders';
  const isDcaRoute = pathname === '/swipebook/dca';
  const isPoolsRoute = pathname === '/swipebook/pools';
  const isLpRoute = pathname === '/swipebook/positions';

  // Navigation items with route-based tabs
  type NavItem = { id: string; label: string; icon: string; action: () => void };

  const baseItems: NavItem[] = [
    {
      id: 'trade',
      label: 'Trade',
      icon: String.fromCodePoint(0x2194), // Left-right arrow
      action: () => {
        if (pathname !== '/swipebook') {
          router.push('/swipebook');
        } else {
          onViewChange('swipe');
        }
      },
    },
    {
      id: 'grid',
      label: 'Grid',
      icon: String.fromCodePoint(0x1F3AF), // Dart/target
      action: () => {
        if (!isGridRoute) {
          router.push('/swipebook/grid');
        }
      },
    },
    {
      id: 'limit',
      label: 'Limit',
      icon: String.fromCodePoint(0x1F4C9), // Chart with downwards trend (limit order)
      action: () => {
        if (!isLimitRoute) {
          router.push('/swipebook/limit-orders');
        }
      },
    },
    {
      id: 'dca',
      label: 'DCA',
      icon: String.fromCodePoint(0x1F504), // Counterclockwise arrows (recurring)
      action: () => {
        if (!isDcaRoute) {
          router.push('/swipebook/dca');
        }
      },
    },
    {
      id: 'pools',
      label: 'Pools',
      icon: String.fromCodePoint(0x1F4E6), // Package / layers
      action: () => {
        if (!isPoolsRoute) {
          router.push('/swipebook/pools');
        }
      },
    },
    {
      id: 'lp',
      label: 'LP',
      icon: String.fromCodePoint(0x1F4B0), // Money bag (liquidity)
      action: () => {
        if (!isLpRoute) {
          router.push('/swipebook/positions');
        }
      },
    },
    {
      id: 'portfolio',
      label: 'Folio',
      icon: String.fromCodePoint(0x1F4CA), // Bar chart
      action: () => onViewChange('portfolio'),
    },
    {
      id: 'leaderboard',
      label: 'Ranks',
      icon: String.fromCodePoint(0x1F3C6), // Trophy
      action: () => onViewChange('leaderboard'),
    },
  ];

  const navItems = isAuthenticated
    ? [...baseItems, {
        id: 'profile',
        label: 'Profile',
        icon: String.fromCodePoint(0x1F464), // Bust silhouette
        action: () => onViewChange('profile'),
      }]
    : baseItems;

  // Determine which tab is active
  const allRoutes = isGridRoute || isLimitRoute || isDcaRoute || isPoolsRoute || isLpRoute;

  function isActive(id: string): boolean {
    if (id === 'trade') return !allRoutes && currentView === 'swipe';
    if (id === 'grid') return isGridRoute;
    if (id === 'limit') return isLimitRoute;
    if (id === 'dca') return isDcaRoute;
    if (id === 'pools') return isPoolsRoute;
    if (id === 'lp') return isLpRoute;
    if (id === 'portfolio') return !allRoutes && currentView === 'portfolio';
    if (id === 'leaderboard') return !allRoutes && currentView === 'leaderboard';
    if (id === 'profile') return !allRoutes && currentView === 'profile';
    return false;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur-sm border-t border-slate-800 safe-area-pb z-50">
      <div className="mx-auto flex justify-around py-1.5 max-w-lg">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={item.action}
            className={cn(
              "flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-lg transition-colors min-w-0",
              isActive(item.id)
                ? "text-blue-400 bg-blue-400/10"
                : "text-slate-400 hover:text-slate-300"
            )}
          >
            <span className="text-base leading-none">{item.icon}</span>
            <span className="text-[10px] font-medium truncate">{item.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
});
