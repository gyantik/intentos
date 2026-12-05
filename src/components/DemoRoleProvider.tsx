"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { parseDemoRole, type DemoRole } from "@/lib/demo-role";

type DemoRoleContextValue = {
  role: DemoRole;
  setRole: (role: DemoRole) => void;
};

const DemoRoleContext = createContext<DemoRoleContextValue | null>(null);

export function DemoRoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<DemoRole>("VIEWER");

  return (
    <DemoRoleContext.Provider value={{ role, setRole }}>
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium">
            Simulated demo roles only — not authentication or real access control.
          </p>
          <label className="flex items-center gap-2 text-xs font-semibold">
            Role
            <select
              value={role}
              onChange={(event) => setRole(parseDemoRole(event.target.value))}
              className="rounded-md border border-amber-300 bg-white px-2 py-1 text-sm"
              aria-label="Simulated demo role"
            >
              <option value="VIEWER">Viewer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>
        </div>
      </div>
      {children}
    </DemoRoleContext.Provider>
  );
}

export function useDemoRole() {
  const context = useContext(DemoRoleContext);
  if (!context) {
    throw new Error("useDemoRole must be used within DemoRoleProvider.");
  }
  return context;
}
