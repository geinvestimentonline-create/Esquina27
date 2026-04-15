import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import NotFound from "@/pages/not-found";

import LoginPage from "@/pages/login";
import DashboardPage from "@/pages/dashboard";
import ScanPage from "@/pages/scan";
import CameraScanPage from "@/pages/camera-scan";
import MovementsPage from "@/pages/movements";
import ProductsPage from "@/pages/products";
import InventoryPage from "@/pages/inventory";
import HistoryPage from "@/pages/history";
import AlertsPage from "@/pages/alerts";
import SkuLinksPage from "@/pages/sku-links";
import PhotosPage from "@/pages/photos";
import UsersPage from "@/pages/users";
import SettingsPage from "@/pages/settings";
import ImportPage from "@/pages/import";
import BillingPage from "@/pages/billing";
import PricingPage from "@/pages/pricing";
import MasterProductsPage from "@/pages/master-products";
import LookupPage from "@/pages/lookup";
import LabelsBatchPage from "@/pages/labels-batch";
import MobilePage from "@/pages/mobile";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function AppRoutes() {
  const [location] = useLocation();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-sidebar flex items-center justify-center">
        <div className="text-sidebar-foreground/50 text-sm">Carregando...</div>
      </div>
    );
  }

  if (location === "/login") {
    return <LoginPage />;
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout>
      <Switch>
        <Route path="/" component={DashboardPage} />
        <Route path="/scan" component={ScanPage} />
        <Route path="/camera-scan" component={CameraScanPage} />
        <Route path="/movements" component={MovementsPage} />
        <Route path="/products" component={ProductsPage} />
        <Route path="/inventory" component={InventoryPage} />
        <Route path="/history" component={HistoryPage} />
        <Route path="/alerts" component={AlertsPage} />
        <Route path="/sku-links" component={SkuLinksPage} />
        <Route path="/photos" component={PhotosPage} />
        <Route path="/users" component={UsersPage} />
        <Route path="/settings" component={SettingsPage} />
        <Route path="/import" component={ImportPage} />
        <Route path="/billing" component={BillingPage} />
        <Route path="/pricing" component={PricingPage} />
        <Route path="/master-products" component={MasterProductsPage} />
        <Route path="/lookup" component={LookupPage} />
        <Route path="/labels-batch" component={LabelsBatchPage} />
        <Route path="/mobile" component={MobilePage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
