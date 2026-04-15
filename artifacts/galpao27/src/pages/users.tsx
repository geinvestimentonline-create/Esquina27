import { useState } from "react";
import { useListUsers, useCreateUser, useDeleteUser, useGetUserPermissions, useSetUserPermissions, getListUsersQueryKey, getGetUserPermissionsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Users, Trash2, Plus, Shield, User } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";

const PERMISSIONS = [
  { key: "quickScan", label: "Scanner Rápido" },
  { key: "cameraScan", label: "Scanner Câmera" },
  { key: "manualMovement", label: "Movimentação Manual" },
  { key: "productRegistration", label: "Cadastro de Produto" },
  { key: "photoManagement", label: "Gerenciar Fotos" },
  { key: "skuLinking", label: "Vincular SKU" },
  { key: "csvExport", label: "Exportar CSV" },
  { key: "qrPrinting", label: "Imprimir QR Code" },
  { key: "editProduct", label: "Editar Produto" },
  { key: "deleteProduct", label: "Excluir Produto" },
  { key: "stockConsultation", label: "Consultar Estoque" },
  { key: "backups", label: "Backups" },
  { key: "stockLookup", label: "Consultar SKU (sem movimentação)" },
  { key: "mobileView", label: "Modo Operador (tela mobile)" },
] as const;

function PermissionsPanel({ userId }: { userId: number }) {
  const queryClient = useQueryClient();
  const { data: perms } = useGetUserPermissions(userId, { query: { queryKey: getGetUserPermissionsQueryKey(userId) } });
  const setPerms = useSetUserPermissions();
  const { toast } = useToast();

  const toggle = async (key: string, value: boolean) => {
    if (!perms) return;
    try {
      await setPerms.mutateAsync({ id: userId, data: { ...perms, [key]: value } });
      queryClient.invalidateQueries({ queryKey: getGetUserPermissionsQueryKey(userId) });
    } catch {
      toast({ title: "Erro ao atualizar permissão", variant: "destructive" });
    }
  };

  if (!perms) return <div className="text-sm text-muted-foreground p-4">Carregando...</div>;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-1">
      {PERMISSIONS.map(({ key, label }) => (
        <div key={key} className="flex items-center justify-between py-2 border-b border-border last:border-0">
          <span className="text-sm text-foreground">{label}</span>
          <Switch
            checked={Boolean(perms[key as keyof typeof perms])}
            onCheckedChange={v => toggle(key, v)}
            data-testid={`switch-perm-${key}`}
          />
        </div>
      ))}
    </div>
  );
}

export default function UsersPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [selectedUser, setSelectedUser] = useState<{ id: number; name: string } | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"master" | "limited">("limited");
  const { toast } = useToast();
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const { data: users } = useListUsers();
  const createUser = useCreateUser();
  const deleteUser = useDeleteUser();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUser.mutateAsync({ data: { username, password, name, role } });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast({ title: "Usuário criado!" });
      setShowCreate(false);
      setUsername(""); setPassword(""); setName(""); setRole("limited");
    } catch {
      toast({ title: "Erro ao criar usuário", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await deleteUser.mutateAsync({ id: deleteId });
    queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
    setDeleteId(null);
    toast({ title: "Usuário excluído" });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Usuários</h1>
          <p className="text-muted-foreground text-sm">Gerenciar acesso ao sistema</p>
        </div>
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-user">
              <Plus size={16} className="mr-2" />
              Novo Usuário
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Criar Usuário</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nome completo</Label>
                <Input value={name} onChange={e => setName(e.target.value)} required placeholder="Nome do usuário" />
              </div>
              <div className="space-y-1.5">
                <Label>Login</Label>
                <Input value={username} onChange={e => setUsername(e.target.value)} required placeholder="login" />
              </div>
              <div className="space-y-1.5">
                <Label>Senha</Label>
                <Input type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="Senha" />
              </div>
              <div className="space-y-1.5">
                <Label>Perfil</Label>
                <Select value={role} onValueChange={(v: "master" | "limited") => setRole(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="limited">Operador (limitado)</SelectItem>
                    <SelectItem value="master">Administrador (master)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full" disabled={createUser.isPending}>
                {createUser.isPending ? "Criando..." : "Criar Usuário"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Users list */}
      <div className="space-y-3">
        {users?.map(user => (
          <Card key={user.id} className="border-card-border" data-testid={`card-user-${user.id}`}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center ${user.role === "master" ? "bg-primary/10" : "bg-muted"}`}>
                    {user.role === "master" ? <Shield size={16} className="text-primary" /> : <User size={16} className="text-muted-foreground" />}
                  </div>
                  <div>
                    <div className="font-medium text-sm flex items-center gap-2">
                      {user.name}
                      {user.id === currentUser?.id && <Badge variant="secondary" className="text-xs">Você</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">@{user.username} · {user.role === "master" ? "Administrador" : "Operador"}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {user.role === "limited" && (
                    <Button variant="outline" size="sm" onClick={() => setSelectedUser({ id: user.id, name: user.name })}>
                      Permissões
                    </Button>
                  )}
                  {user.id !== currentUser?.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      onClick={() => setDeleteId(user.id)}
                      data-testid={`button-delete-user-${user.id}`}
                    >
                      <Trash2 size={14} />
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Permissions Dialog */}
      <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Permissões — {selectedUser?.name}</DialogTitle>
          </DialogHeader>
          {selectedUser && <PermissionsPanel userId={selectedUser.id} />}
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
