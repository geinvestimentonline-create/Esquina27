import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { CheckCircle2, Circle, Trash2, SendHorizonal, Users, User, Clock, AlertCircle, ChevronDown, Bell, BellOff, BellRing, Volume2, BanIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useTaskAlert, useTaskNotificationControls, unlockAudio, isAudioUnlocked } from "@/hooks/useTaskAlert";
import { usePushSubscription } from "@/hooks/usePushSubscription";

interface TaskItem {
  id: number;
  message: string;
  priority: string;
  completed: boolean;
  completedAt: string | null;
  completedByName: string | null;
  toUserId: number | null;
  toUserName: string;
  fromUserId: number;
  fromUserName: string;
  createdAt: string;
}

interface UserOption {
  id: number;
  name: string;
}

const PRIORITY_LABELS: Record<string, { label: string; color: string }> = {
  low: { label: "Baixa", color: "text-muted-foreground" },
  normal: { label: "Normal", color: "text-blue-400" },
  urgent: { label: "Urgente", color: "text-red-400" },
};

async function fetchTasks(): Promise<TaskItem[]> {
  const res = await fetch("/api/tasks", { credentials: "include" });
  if (!res.ok) throw new Error("Erro ao carregar tarefas");
  return res.json();
}

async function fetchUsers(): Promise<UserOption[]> {
  const res = await fetch("/api/users", { credentials: "include" });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.items ?? data).map((u: { id: number; name: string }) => ({ id: u.id, name: u.name }));
}

export default function TasksPage() {
  const { user, isMaster } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState("normal");
  const [toUserId, setToUserId] = useState<string>("all");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { muted, toggle: toggleMute } = useTaskNotificationControls();
  const [audioUnlocked, setAudioUnlocked] = useState(isAudioUnlocked);
  const { status: pushStatus, subscribe: subscribePush, unsubscribe: unsubscribePush } = usePushSubscription();
  const [pushLoading, setPushLoading] = useState(false);

  async function handleUnlockAudio() {
    const ok = await unlockAudio();
    if (ok) setAudioUnlocked(true);
  }

  async function handleEnablePush() {
    setPushLoading(true);
    await handleUnlockAudio();
    const ok = await subscribePush();
    setPushLoading(false);
    if (ok) {
      toast({ title: "Notificações ativadas!", description: "Você receberá alertas mesmo com a tela bloqueada." });
    } else {
      toast({ title: "Não foi possível ativar", description: "Verifique as permissões do navegador.", variant: "destructive" });
    }
  }

  async function handleDisablePush() {
    await unsubscribePush();
    toast({ title: "Notificações desativadas." });
  }

  const { data: tasks = [], isLoading } = useQuery<TaskItem[]>({
    queryKey: ["team-tasks"],
    queryFn: fetchTasks,
    refetchInterval: 15000,
  });

  useTaskAlert({
    tasks,
    currentUserId: user?.id ?? 0,
    enabled: !muted,
  });

  const { data: users = [] } = useQuery<UserOption[]>({
    queryKey: ["users-list-tasks"],
    queryFn: fetchUsers,
    enabled: isMaster,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          message,
          priority,
          toUserId: toUserId === "all" ? null : parseInt(toUserId),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Erro ao criar tarefa");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-tasks"] });
      setMessage("");
      toast({ title: "Tarefa enviada!" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    },
  });

  const completeMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/tasks/${id}/complete`, {
        method: "PATCH",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Erro ao atualizar");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-tasks"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Erro ao excluir");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-tasks"] });
    },
  });

  const pending = tasks.filter(t => !t.completed);
  const done = tasks.filter(t => t.completed);
  const [showDone, setShowDone] = useState(false);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    createMutation.mutate();
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Tarefas do Time</h1>
          <p className="text-muted-foreground text-sm">
            {isMaster ? "Delegue tarefas para a equipe" : "Suas tarefas do dia"}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          title={muted ? "Notificações silenciadas — clique para ativar" : "Notificações ativas — clique para silenciar"}
          className={cn(
            "flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors mt-1",
            muted
              ? "border-border text-muted-foreground hover:text-foreground"
              : "border-primary/40 text-primary hover:bg-primary/10"
          )}
        >
          {muted ? <BellOff size={14} /> : <Bell size={14} />}
          {muted ? "Silenciado" : "Alertas ativos"}
        </button>
      </div>

      {/* Push notification banner */}
      {pushStatus === "unsubscribed" && !muted && (
        <button
          type="button"
          onClick={handleEnablePush}
          disabled={pushLoading}
          className="w-full flex items-center gap-3 bg-primary/10 border border-primary/30 rounded-xl px-4 py-3 text-left hover:bg-primary/15 transition-colors disabled:opacity-60"
        >
          <BellRing size={20} className="text-primary flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">
              {pushLoading ? "Ativando notificações..." : "Toque para ativar notificações"}
            </p>
            <p className="text-xs text-muted-foreground">Receba alertas mesmo com o celular bloqueado</p>
          </div>
        </button>
      )}

      {pushStatus === "denied" && (
        <div className="flex items-center gap-3 bg-destructive/10 border border-destructive/30 rounded-xl px-4 py-3">
          <BanIcon size={18} className="text-destructive flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-foreground">Notificações bloqueadas</p>
            <p className="text-xs text-muted-foreground">Vá em Configurações do celular → Chrome → Notificações e ative.</p>
          </div>
        </div>
      )}

      {/* Test push button for masters — only shown when subscribed */}
      {pushStatus === "subscribed" && isMaster && (
        <button
          type="button"
          onClick={async () => {
            const res = await fetch("/api/push/test", { method: "POST", credentials: "include" });
            const data = await res.json();
            if (data.ok) {
              toast({ title: `Notificação de teste enviada (${data.subscriptionsFound} dispositivo(s))` });
            } else {
              toast({ title: "Erro ao enviar teste", description: data.error, variant: "destructive" });
            }
          }}
          className="w-full flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5 text-left hover:bg-emerald-500/15 transition-colors"
        >
          <BellRing size={16} className="text-emerald-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-foreground">Enviar notificação de teste</p>
            <p className="text-xs text-muted-foreground">Notificações ativas — toque para testar em todos os dispositivos</p>
          </div>
        </button>
      )}

      {pushStatus === "subscribed" && !audioUnlocked && (
        <button
          type="button"
          onClick={handleUnlockAudio}
          className="w-full flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3 text-left hover:bg-emerald-500/15 transition-colors"
        >
          <Volume2 size={18} className="text-emerald-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-foreground">Toque para ativar o som dos alertas</p>
            <p className="text-xs text-muted-foreground">Notificações ativas ✓ — toque para ativar o som quando o app estiver aberto</p>
          </div>
        </button>
      )}

      {pushStatus === "subscribed" && <AndroidGuide />}

      {/* Compose — master only */}
      {isMaster && (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-3">
          <div className="text-sm font-semibold text-foreground flex items-center gap-2">
            <SendHorizonal size={15} className="text-primary" />
            Nova tarefa
          </div>
          <form onSubmit={handleSend} className="space-y-3">
            <Textarea
              ref={textareaRef}
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Descreva a tarefa a ser realizada..."
              rows={3}
              className="resize-none"
              onKeyDown={e => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleSend(e as unknown as React.FormEvent);
              }}
            />
            <div className="flex gap-2 flex-wrap">
              <Select value={toUserId} onValueChange={setToUserId}>
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Para quem?" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" textValue="Todos">
                    <span className="flex items-center gap-2"><Users size={13} />Todos</span>
                  </SelectItem>
                  {users.map(u => (
                    <SelectItem key={u.id} value={String(u.id)} textValue={u.name}>
                      <span className="flex items-center gap-2"><User size={13} />{u.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Prioridade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Baixa prioridade</SelectItem>
                  <SelectItem value="normal">Prioridade normal</SelectItem>
                  <SelectItem value="urgent">Urgente</SelectItem>
                </SelectContent>
              </Select>

              <Button type="submit" disabled={!message.trim() || createMutation.isPending} className="ml-auto">
                <SendHorizonal size={14} className="mr-1.5" />
                {createMutation.isPending ? "Enviando..." : "Enviar"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Pending tasks */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center text-muted-foreground py-8 text-sm">Carregando tarefas...</div>
        ) : pending.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            <CheckCircle2 size={36} className="mx-auto mb-3 opacity-30" />
            <p>Nenhuma tarefa pendente</p>
          </div>
        ) : (
          pending.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              isMaster={isMaster}
              currentUserId={user?.id ?? 0}
              onComplete={() => completeMutation.mutate(task.id)}
              onDelete={() => deleteMutation.mutate(task.id)}
            />
          ))
        )}
      </div>

      {/* Done tasks — collapsible */}
      {done.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowDone(v => !v)}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronDown size={14} className={cn("transition-transform", showDone && "rotate-180")} />
            Concluídas ({done.length})
          </button>
          {showDone && done.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              isMaster={isMaster}
              currentUserId={user?.id ?? 0}
              onComplete={() => completeMutation.mutate(task.id)}
              onDelete={() => deleteMutation.mutate(task.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AndroidGuide() {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-amber-500/20 bg-amber-500/5 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-500/10 transition-colors"
      >
        <AlertCircle size={16} className="text-amber-400 flex-shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-medium text-foreground">Notificação não aparece? Veja como configurar</p>
        </div>
        <ChevronDown size={14} className={cn("text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 text-xs text-muted-foreground border-t border-amber-500/20 pt-3">
          <p className="font-semibold text-foreground text-sm">Android (Samsung, Motorola, Xiaomi…)</p>
          <ol className="space-y-2 list-decimal list-inside">
            <li><span className="font-medium text-foreground">Configurações do celular</span> → Aplicativos → Chrome</li>
            <li><span className="font-medium text-foreground">Bateria</span> → selecione <span className="text-amber-300">"Sem restrições"</span></li>
            <li>Volte em Aplicativos → Chrome → <span className="font-medium text-foreground">Notificações</span> → ative tudo</li>
            <li>No Chrome, acesse <span className="font-mono text-foreground">chrome://settings/notifications</span> e confirme que o site está permitido</li>
          </ol>
          <p className="font-semibold text-foreground text-sm mt-2">Samsung específico</p>
          <ol className="space-y-2 list-decimal list-inside">
            <li><span className="font-medium text-foreground">Configurações</span> → Bateria → Proteção de bateria em segundo plano</li>
            <li>Adicione o <span className="font-medium text-foreground">Chrome</span> na lista de exceções</li>
          </ol>
          <p className="font-semibold text-foreground text-sm mt-2">iPhone (iOS 16.4+)</p>
          <ol className="space-y-2 list-decimal list-inside">
            <li>Abra o site no Safari e toque em <span className="font-medium text-foreground">Compartilhar → Adicionar à Tela de Início</span></li>
            <li>Abra o app pela tela inicial (não pelo Safari)</li>
            <li>Toque em "Ativar notificações" e permita</li>
          </ol>
        </div>
      )}
    </div>
  );
}

function TaskCard({
  task,
  isMaster,
  currentUserId,
  onComplete,
  onDelete,
}: {
  task: TaskItem;
  isMaster: boolean;
  currentUserId: number;
  onComplete: () => void;
  onDelete: () => void;
}) {
  const pri = PRIORITY_LABELS[task.priority] ?? PRIORITY_LABELS.normal;
  const canComplete = isMaster || task.toUserId === currentUserId || task.toUserId === null;

  return (
    <div className={cn(
      "bg-card border rounded-xl px-4 py-3 flex gap-3 transition-opacity",
      task.completed ? "border-border/40 opacity-60" : "border-card-border",
      task.priority === "urgent" && !task.completed && "border-red-500/30 bg-red-950/10"
    )}>
      {/* Complete toggle */}
      <button
        type="button"
        onClick={onComplete}
        disabled={!canComplete}
        className={cn(
          "flex-shrink-0 mt-0.5 transition-colors",
          canComplete ? "cursor-pointer hover:text-primary" : "cursor-default opacity-40",
          task.completed ? "text-green-500" : "text-muted-foreground"
        )}
        title={task.completed ? "Marcar como pendente" : "Marcar como concluída"}
      >
        {task.completed ? <CheckCircle2 size={20} /> : <Circle size={20} />}
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm leading-relaxed", task.completed && "line-through text-muted-foreground")}>
          {task.message}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <User size={11} />
            {task.toUserId === null ? "Todos" : task.toUserName}
          </span>
          <span className="flex items-center gap-1">
            <Clock size={11} />
            {format(new Date(task.createdAt), "dd/MM HH:mm", { locale: ptBR })}
          </span>
          {task.priority !== "normal" && (
            <span className={cn("flex items-center gap-1 font-medium", pri.color)}>
              {task.priority === "urgent" && <AlertCircle size={11} />}
              {pri.label}
            </span>
          )}
          {task.completed && task.completedByName && (
            <span className="text-green-500/80">✓ {task.completedByName}</span>
          )}
        </div>
      </div>

      {/* Delete — master only */}
      {isMaster && (
        <button
          type="button"
          onClick={onDelete}
          className="flex-shrink-0 text-muted-foreground hover:text-red-400 transition-colors mt-0.5"
          title="Excluir tarefa"
        >
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
}
