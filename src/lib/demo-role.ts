export const DEMO_ROLE_HEADER = "x-demo-role";
export const EXPORT_CONFIRMATION_HEADER = "x-export-confirmed";
export const ORIGINAL_COMMAND_HEADER = "x-original-command";

export const DEMO_ROLES = ["VIEWER", "ADMIN"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export function parseDemoRole(value: string | null | undefined): DemoRole {
  return value === "ADMIN" ? "ADMIN" : "VIEWER";
}
