import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import { ShieldOff } from "lucide-react";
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
import TasksPage from "@/pages/tasks";
import PickingPage from "@/pages/picking";
import KitsPage from "@/pages/kits";
import ProspeccaoPage from "@/pages/prospeccao";
import PontoPage from "@/pages/ponto";
import { useSSE } from "@/hooks/useSSE";

function SSEConnector() {
  useSSE();
  return null;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

type PermissionKey =
  | "quickScan" | "cameraScan" | "manualMovement" | "productRegistration"
  | "photoManagement" | "skuLinking" | "csvExport" | "qrPrinting"
  | "editProduct" | "deleteProduct" | "stockConsultation" | "backups"
  | "stockLookup" | "mobileView";

function AccessDenied() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-6">
      <ShieldOff size={48} className="text-muted-foreground opacity-40" />
      <h2 className="text-xl font-bold text-foreground">Acesso restrito</h2>
      <p className="text-muted-foreground text-sm max-w-xs">
        Você não tem permissão para acessar esta página. Fale com o administrador para liberar o acesso.
      </p>
    </div>
  );
}

function Guard({
  permission,
  masterOnly,
  children,
}: {
  permission?: PermissionKey;
  masterOnly?: boolean;
  children: React.ReactNode;
}) {
  const { isMaster, hasPermission } = useAuth();
  if (masterOnly && !isMaster) return <AccessDenied />;
  if (permission && !isMaster && !hasPermission(permission)) return <AccessDenied />;
  return <>{children}</>;
}

function DashboardOrRedirect() {
  const { isMaster } = useAuth();
  const [, navigate] = useLocation();
  if (!isMaster) {
    // Redirect non-master users away from dashboard on mount
    if (typeof window !== "undefined") navigate("/ponto", { replace: true });
    return null;
  }
  return <DashboardPage />;
}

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
      <SSEConnector />
      <Switch>
        <Route path="/" component={DashboardOrRedirect} />
        <Route path="/scan">
          <Guard permission="quickScan"><ScanPage /></Guard>
        </Route>
        <Route path="/camera-scan">
          <Guard permission="cameraScan"><CameraScanPage /></Guard>
        </Route>
        <Route path="/lookup">
          <Guard permission="stockLookup"><LookupPage /></Guard>
        </Route>
        <Route path="/movements">
          <Guard permission="manualMovement"><MovementsPage /></Guard>
        </Route>
        <Route path="/products">
          <Guard permission="productRegistration"><ProductsPage /></Guard>
        </Route>
        <Route path="/inventory">
          <Guard permission="stockConsultation"><InventoryPage /></Guard>
        </Route>
        <Route path="/history" component={HistoryPage} />
        <Route path="/tasks" component={TasksPage} />
        <Route path="/alerts" component={AlertsPage} />
        <Route path="/sku-links">
          <Guard permission="skuLinking"><SkuLinksPage /></Guard>
        </Route>
        <Route path="/photos">
          <Guard permission="photoManagement"><PhotosPage /></Guard>
        </Route>
        <Route path="/import">
          <Guard permission="productRegistration"><ImportPage /></Guard>
        </Route>
        <Route path="/labels-batch">
          <Guard permission="qrPrinting"><LabelsBatchPage /></Guard>
        </Route>
        <Route path="/mobile">
          <Guard permission="mobileView"><MobilePage /></Guard>
        </Route>
        <Route path="/billing">
          <Guard masterOnly><BillingPage /></Guard>
        </Route>
        <Route path="/pricing">
          <Guard masterOnly><PricingPage /></Guard>
        </Route>
        <Route path="/settings" component={SettingsPage} />
        <Route path="/users">
          <Guard masterOnly><UsersPage /></Guard>
        </Route>
        <Route path="/picking">
          <Guard masterOnly><PickingPage /></Guard>
        </Route>
        <Route path="/kits">
          <Guard masterOnly><KitsPage /></Guard>
        </Route>
        <Route path="/master-products">
          <Guard masterOnly><MasterProductsPage /></Guard>
        </Route>
        <Route path="/prospeccao">
          <Guard masterOnly><ProspeccaoPage /></Guard>
        </Route>
        <Route path="/ponto" component={PontoPage} />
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
