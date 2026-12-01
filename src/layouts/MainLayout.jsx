import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import TopStatusBar from '../components/TopStatusBar';
import RouteMotion from '../components/RouteMotion';

export default function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex h-full overflow-hidden bg-helio-bg text-helio-text">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopStatusBar onMenuClick={() => setMenuOpen(true)} />
        <main className="motion-scroll-container flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
            <RouteMotion><Outlet /></RouteMotion>
          </div>
        </main>
      </div>
    </div>
  );
}
