import { WalletHeader } from "./components/WalletHeader";
import { ConfigProvider } from "./contracts/config";
import { useHashRoute } from "./lib/useHashRoute";
import { CampaignDetailPage } from "./pages/CampaignDetailPage";
import { CampaignListPage } from "./pages/CampaignListPage";
import { CreateCampaignPage } from "./pages/CreateCampaignPage";
import { CreatorDashboardPage } from "./pages/CreatorDashboardPage";
import { WalletProvider } from "./wallet/WalletProvider";

function RouterView({ path }: { path: string }) {
  if (path === "/create") return <CreateCampaignPage />;
  if (path === "/creator") return <CreatorDashboardPage />;
  if (path.startsWith("/campaign/")) {
    const address = path.slice("/campaign/".length).trim();
    return <CampaignDetailPage address={address} />;
  }
  return <CampaignListPage />;
}

export function App() {
  const path = useHashRoute();

  return (
    <ConfigProvider>
      <WalletProvider>
        <div className="app-shell">
          <WalletHeader currentPath={path} />
          <main className="container main-content">
            <RouterView path={path} />
          </main>
        </div>
      </WalletProvider>
    </ConfigProvider>
  );
}
