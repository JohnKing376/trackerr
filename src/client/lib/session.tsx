import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, call, client } from "./api";

export type Me = Awaited<ReturnType<typeof fetchMe>>;
export type TeamSummary = Me["teams"][number];

async function fetchMe() {
  return call(client.auth.me.$get());
}

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await fetchMe();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 30_000,
  });
}

const KEY = "trackerr-team";
interface TeamCtx {
  team: TeamSummary | null;
  teamId: string;
  isAdmin: boolean;
  setTeamId: (id: string) => void;
}
const Ctx = createContext<TeamCtx | null>(null);

export function TeamProvider({ me, children }: { me: Me; children: ReactNode }) {
  const [stored, setStored] = useState(() => {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  });
  const team = me.teams.find((t) => t.id === stored) ?? me.teams[0] ?? null;
  const qc = useQueryClient();
  useEffect(() => {
    if (team && team.id !== stored) setStored(team.id);
  }, [team, stored]);
  const value = useMemo<TeamCtx>(
    () => ({
      team,
      teamId: team?.id ?? "",
      isAdmin: team?.role === "admin",
      setTeamId: (id) => {
        try {
          localStorage.setItem(KEY, id);
        } catch {}
        setStored(id);
        qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "team" });
      },
    }),
    [team, qc],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTeam() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTeam outside TeamProvider");
  return c;
}

/** Remember which team the user just joined/created. */
export function selectTeam(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {}
}
