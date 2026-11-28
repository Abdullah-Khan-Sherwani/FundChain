import { useState } from 'react';
import { Navbar } from './components/Navbar';
import { SettingsModal } from './components/SettingsModal';
import { ToastProvider } from './components/ToastProvider';
import { ConfigProvider } from './contracts/config';
import { useRouter } from './lib/router';
import { CampaignDetailPage } from './pages/CampaignDetailPage';
import { CreateCampaignPage } from './pages/CreateCampaignPage';
import { CreatorDashboardPage } from './pages/CreatorDashboardPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExplorePage } from './pages/ExplorePage';
import { HistoryPage } from './pages/HistoryPage';
import { LandingPage } from './pages/LandingPage';
import { PledgePage } from './pages/PledgePage';
import { RefundsPage } from './pages/RefundsPage';
import { VotePage } from './pages/VotePage';
import { WithdrawPage } from './pages/WithdrawPage';
import { WalletProvider } from './wallet/WalletProvider';

function AppRoutes({ onOpenSettings }) {
  const { pathname } = useRouter();

  if (pathname === '/' || pathname === '') {
    return <LandingPage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/dashboard') {
    return <DashboardPage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/explore') {
    return <ExplorePage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/create') {
    return <CreateCampaignPage onOpenSettings={onOpenSettings} />;
  }
  if (pathname.startsWith('/campaign/')) {
    const address = pathname.slice('/campaign/'.length).split('/')[0];
    return <CampaignDetailPage address={address} onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/pledge') {
    return <PledgePage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/vote') {
    return <VotePage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/creator') {
    return <CreatorDashboardPage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/withdraw') {
    return <WithdrawPage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/refunds') {
    return <RefundsPage onOpenSettings={onOpenSettings} />;
  }
  if (pathname === '/history') {
    return <HistoryPage onOpenSettings={onOpenSettings} />;
  }

  return <LandingPage onOpenSettings={onOpenSettings} />;
}

function AppShell() {
  const { pathname } = useRouter();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <Navbar pathname={pathname} onOpenSettings={() => setSettingsOpen(true)} />
      <main>
        <AppRoutes onOpenSettings={() => setSettingsOpen(true)} />
      </main>
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}

export default function App() {
  return (
    <ConfigProvider>
      <WalletProvider>
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </WalletProvider>
    </ConfigProvider>
  );
}
