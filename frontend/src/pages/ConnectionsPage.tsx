import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, UserMinus, Users, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";

type Tab = "connections" | "incoming" | "outgoing";

export function ConnectionsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("connections");
  const [busyId, setBusyId] = useState<string | null>(null);

  const connectionsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: api.getConnections,
  });

  const requestsQuery = useQuery({
    queryKey: ["connection-requests"],
    queryFn: api.getConnectionRequests,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["connections"] });
    queryClient.invalidateQueries({ queryKey: ["connection-requests"] });
    queryClient.invalidateQueries({ queryKey: ["matches"] });
    queryClient.invalidateQueries({ queryKey: ["discovery-users"] });
  };

  const handleAction = async (requestId: string, action: "accept" | "reject" | "cancel") => {
    setBusyId(requestId);
    try {
      await api.actOnConnectionRequest(requestId, action);
      toast.success(
        action === "accept"
          ? "Connection accepted!"
          : action === "reject"
            ? "Request declined."
            : "Request cancelled."
      );
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (connectionId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from your connections?`)) return;
    setBusyId(connectionId);
    try {
      await api.removeConnection(connectionId);
      toast.success("Connection removed.");
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove connection.");
    } finally {
      setBusyId(null);
    }
  };

  const connections = connectionsQuery.data ?? [];
  const incoming = requestsQuery.data?.incoming ?? [];
  const outgoing = requestsQuery.data?.outgoing ?? [];

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          <Users className="h-3.5 w-3.5" />
          Peer Network
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
          My Connections
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">
          Manage your accepted learning partners and pending connection requests.
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-[var(--border)]">
        {[
          { key: "connections" as Tab, label: `Connected (${connections.length})` },
          { key: "incoming" as Tab, label: `Incoming (${incoming.length})` },
          { key: "outgoing" as Tab, label: `Outgoing (${outgoing.length})` },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer",
              tab === item.key
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted-fg)] hover:text-[var(--fg)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {connectionsQuery.isLoading || requestsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : connectionsQuery.isError || requestsQuery.isError ? (
        <QueryErrorState
          title="Could not load connections"
          message={
            (connectionsQuery.error || requestsQuery.error) instanceof Error
              ? ((connectionsQuery.error || requestsQuery.error) as Error).message
              : "Please check your connection and try again."
          }
          onRetry={() => {
            connectionsQuery.refetch();
            requestsQuery.refetch();
          }}
          isRetrying={connectionsQuery.isFetching || requestsQuery.isFetching}
        />
      ) : tab === "connections" ? (
        connections.length === 0 ? (
          <Card className="py-14 text-center">
            <p className="text-sm font-medium text-[var(--fg)]">No connections yet</p>
            <p className="mt-1 text-xs text-[var(--muted-fg)]">
              Head to Find Partners or Explore Students to connect with compatible peers.
            </p>
            <Link to="/matches" className="mt-4 inline-block">
              <Button size="sm">Find Learning Partners</Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-3">
            {connections.map((conn) => (
              <Card
                key={conn.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-sm font-bold text-[var(--primary)]">
                    {conn.peer.avatar_url ? (
                      <img
                        src={conn.peer.avatar_url}
                        alt={conn.peer.full_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(conn.peer.full_name)
                    )}
                  </div>
                  <div>
                    <Link
                      to={`/students/${conn.peer.user_id}`}
                      className="text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                    >
                      {conn.peer.full_name}
                    </Link>
                    <p className="text-xs text-[var(--muted-fg)]">
                      {conn.peer.college || conn.peer.location || "PeerLoop Student"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link to={`/messages?peer=${conn.peer.user_id}`}>
                    <Button size="sm">Message</Button>
                  </Link>
                  <Link to={`/students/${conn.peer.user_id}`}>
                    <Button variant="outline" size="sm">
                      View Profile
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={busyId === conn.id}
                    onClick={() => handleRemove(conn.id, conn.peer.full_name)}
                    className="text-[var(--muted-fg)] hover:text-[var(--destructive)]"
                  >
                    <UserMinus className="h-4 w-4" />
                    Remove
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : tab === "incoming" ? (
        incoming.length === 0 ? (
          <Card className="py-14 text-center text-sm text-[var(--muted-fg)]">
            No incoming connection requests right now.
          </Card>
        ) : (
          <div className="space-y-3">
            {incoming.map((req) => (
              <Card
                key={req.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-sm font-bold text-[var(--primary)]">
                    {getInitials(req.peer.full_name)}
                  </div>
                  <div>
                    <Link
                      to={`/students/${req.peer.user_id}`}
                      className="text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                    >
                      {req.peer.full_name}
                    </Link>
                    <p className="text-xs text-[var(--muted-fg)]">
                      {req.message || req.peer.college || "Wants to connect with you"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    isLoading={busyId === req.id}
                    onClick={() => handleAction(req.id, "accept")}
                  >
                    <Check className="h-4 w-4" />
                    Accept
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={busyId === req.id}
                    onClick={() => handleAction(req.id, "reject")}
                  >
                    <X className="h-4 w-4" />
                    Decline
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : outgoing.length === 0 ? (
        <Card className="py-14 text-center text-sm text-[var(--muted-fg)]">
          No pending outgoing requests.
        </Card>
      ) : (
        <div className="space-y-3">
          {outgoing.map((req) => (
            <Card
              key={req.id}
              className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-sm font-bold text-[var(--primary)]">
                  {getInitials(req.peer.full_name)}
                </div>
                <div>
                  <Link
                    to={`/students/${req.peer.user_id}`}
                    className="text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                  >
                    {req.peer.full_name}
                  </Link>
                  <p className="text-xs text-[var(--muted-fg)]">Pending response</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                isLoading={busyId === req.id}
                onClick={() => handleAction(req.id, "cancel")}
              >
                Cancel Request
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
