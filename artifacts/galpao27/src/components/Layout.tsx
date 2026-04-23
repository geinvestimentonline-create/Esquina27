import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useLogout } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  ScanLine,
  Camera,
  ClipboardList,
  PackagePlus,
  Package,
  History,
  AlertTriangle,
  Link2,
  Image,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Lock,
  FileUp,
  Receipt,
  Calculator,
  ShieldAlert,
  Search,
  Tag,
  Smartphone,
  ListTodo,
  ScanBarcode,
  MapPin,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  permission?: keyof {
    quickScan: boolean;
    cameraScan: boolean;
    manualMovement: boolean;
    productRegistration: boolean;
    photoManagement: boolean;
    skuLinking: boolean;
    csvExport: boolean;
    qrPrinting: boolean;
    editProduct: boolean;
    deleteProduct: boolean;
    stockConsultation: boolean;
    backups: boolean;
    stockLookup: boolean;
    mobileView: boolean;
  };
  masterOnly?: boolean;
}

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/", icon: <LayoutDashboard size={18} />, masterOnly: true },
  { label: "Tarefas do Time", href: "/tasks", icon: <ListTodo size={18} /> },
  { label: "Scanner Rápido", href: "/scan", icon: <ScanLine size={18} />, permission: "quickScan" },
  { label: "Scanner Câmera", href: "/camera-scan", icon: <Camera size={18} />, permission: "cameraScan" },
  { label: "Estoque", href: "/inventory", icon: <ClipboardList size={18} />, permission: "stockConsultation" },
  { label: "Consultar SKU", href: "/lookup", icon: <Search size={18} />, permission: "stockLookup" },
  { label: "Movimentação", href: "/movements", icon: <PackagePlus size={18} />, permission: "manualMovement" },
  { label: "Cadastro", href: "/products", icon: <Package size={18} />, permission: "productRegistration" },
  { label: "Histórico", href: "/history", icon: <History size={18} /> },
  { label: "Separações", href: "/picking", icon: <ScanBarcode size={18} />, masterOnly: true },
  { label: "Kits", href: "/kits", icon: <Package size={18} />, masterOnly: true },
  { label: "Faturamento", href: "/billing", icon: <Receipt size={18} />, masterOnly: true },
  { label: "Precificação", href: "/pricing", icon: <Calculator size={18} />, masterOnly: true },
  { label: "Alertas", href: "/alerts", icon: <AlertTriangle size={18} /> },
  { label: "Vincular SKU", href: "/sku-links", icon: <Link2 size={18} />, permission: "skuLinking" },
  { label: "Fotos", href: "/photos", icon: <Image size={18} />, permission: "photoManagement" },
  { label: "Importar CSV", href: "/import", icon: <FileUp size={18} />, permission: "productRegistration" },
  { label: "Etiquetas em Lote", href: "/labels-batch", icon: <Tag size={18} />, permission: "qrPrinting" },
  { label: "Modo Operador", href: "/mobile", icon: <Smartphone size={18} />, permission: "mobileView" },
  { label: "Prospecção", href: "/prospeccao", icon: <MapPin size={18} />, masterOnly: true },
  { label: "Ponto Eletrônico", href: "/ponto", icon: <Clock size={18} /> },
  { label: "Produtos Master", href: "/master-products", icon: <ShieldAlert size={18} />, masterOnly: true },
  { label: "Usuários", href: "/users", icon: <Users size={18} />, masterOnly: true },
  { label: "Configurações", href: "/settings", icon: <Settings size={18} /> },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, hasPermission, isMaster } = useAuth();
  const logout = useLogout();
  const queryClient = useQueryClient();

  const { data: pendingTaskCount = 0 } = useQuery<number>({
    queryKey: ["pending-task-count", user?.id],
    queryFn: async () => {
      const res = await fetch("/api/tasks", { credentials: "include" });
      if (!res.ok) return 0;
      const tasks: { completed: boolean }[] = await res.json();
      return tasks.filter(t => !t.completed).length;
    },
    enabled: !!user,
    refetchInterval: 20000,
    staleTime: 15000,
  });

  const handleLogout = async () => {
    await logout.mutateAsync({});
    queryClient.clear();
    window.location.href = "/login";
  };

  const isVisible = (item: NavItem) => {
    if (item.masterOnly && !isMaster) return false;
    if (item.permission && !isMaster && !hasPermission(item.permission)) return false;
    return true;
  };

  const isLocked = (_item: NavItem) => false;

  const NavLink = ({ item }: { item: NavItem }) => {
    if (!isVisible(item)) return null;
    const locked = isLocked(item);
    const active = location === item.href || (item.href !== "/" && location.startsWith(item.href));
    const isTasksItem = item.href === "/tasks";

    const content = (
      <div
        className={cn(
          "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 cursor-pointer select-none",
          active
            ? "bg-sidebar-primary text-sidebar-primary-foreground"
            : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          locked && "opacity-50 cursor-not-allowed"
        )}
        data-testid={`nav-${item.href.replace("/", "") || "dashboard"}`}
      >
        <span className="flex-shrink-0">{item.icon}</span>
        <span className="truncate flex-1">{item.label}</span>
        {isTasksItem && pendingTaskCount > 0 && (
          <span className="ml-auto flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center leading-none">
            {pendingTaskCount > 99 ? "99+" : pendingTaskCount}
          </span>
        )}
        {locked && <Lock size={12} className="ml-auto flex-shrink-0" />}
      </div>
    );

    if (locked) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div>{content}</div>
          </TooltipTrigger>
          <TooltipContent side="right">
            <p>Acesso restrito</p>
          </TooltipContent>
        </Tooltip>
      );
    }

    return (
      <Link href={item.href} onClick={() => setSidebarOpen(false)}>
        {content}
      </Link>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:relative z-30 h-full w-64 flex-shrink-0 flex flex-col bg-sidebar border-r border-sidebar-border transition-transform duration-200",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-sidebar-border">
          <div className="w-8 h-8 rounded-lg bg-sidebar-primary flex items-center justify-center flex-shrink-0">
            <Package size={16} className="text-white" />
          </div>
          <div>
            <div className="text-sidebar-foreground font-bold text-sm leading-tight">Galpão 27</div>
            <div className="text-sidebar-foreground/50 text-xs">Stock Control</div>
          </div>
        </div>

        {/* User info */}
        <div className="px-4 py-3 border-b border-sidebar-border">
          <div className="text-sidebar-foreground/90 text-sm font-medium truncate">{user?.name}</div>
          <div className="text-sidebar-foreground/50 text-xs capitalize">{user?.role === "master" ? "Administrador" : "Operador"}</div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {navItems.map(item => (
            <NavLink key={item.href} item={item} />
          ))}
        </nav>

        {/* Logout */}
        <div className="px-3 py-3 border-t border-sidebar-border">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-150"
            data-testid="button-logout"
          >
            <LogOut size={18} />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar (mobile) */}
        <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-sidebar border-b border-sidebar-border">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-sidebar-foreground/80 hover:text-sidebar-foreground"
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="text-sidebar-foreground font-bold text-sm">Galpão 27</div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
