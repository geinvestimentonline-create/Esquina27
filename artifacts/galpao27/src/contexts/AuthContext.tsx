import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { useLocation } from "wouter";

interface UserPermissions {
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
}

interface CurrentUser {
  id: number;
  username: string;
  name: string;
  role: "master" | "limited";
  createdAt: string;
  permissions?: UserPermissions;
}

interface AuthContextType {
  user: CurrentUser | null;
  loading: boolean;
  refetch: () => void;
  hasPermission: (permission: keyof UserPermissions) => boolean;
  isMaster: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  refetch: () => {},
  hasPermission: () => false,
  isMaster: false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  const { data, isLoading, isError, refetch } = useGetCurrentUser({ query: { retry: false } });

  const user = data as CurrentUser | undefined;

  useEffect(() => {
    if (!isLoading && isError) {
      setLocation("/login");
    }
  }, [isLoading, isError, setLocation]);

  const hasPermission = (permission: keyof UserPermissions): boolean => {
    if (!user) return false;
    if (user.role === "master") return true;
    return user.permissions?.[permission] ?? false;
  };

  return (
    <AuthContext.Provider value={{
      user: user ?? null,
      loading: isLoading,
      refetch,
      hasPermission,
      isMaster: user?.role === "master",
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
