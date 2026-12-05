"use client";

import { useState } from "react";
import {
  DEMO_ROLE_HEADER,
  EXPORT_CONFIRMATION_HEADER,
  ORIGINAL_COMMAND_HEADER,
} from "@/lib/demo-role";
import { useDemoRole } from "@/components/DemoRoleProvider";

type CSVExportButtonProps = {
  href: string;
  label: string;
  className: string;
  originalCommand?: string;
};

export default function CSVExportButton({
  href,
  label,
  className,
  originalCommand,
}: CSVExportButtonProps) {
  const { role } = useDemoRole();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function handleExport() {
    if (busy || role !== "ADMIN") return;

    const confirmed = window.confirm(
      "Confirm this CSV export as the simulated Admin?"
    );

    setBusy(true);
    setMessage("");

    try {
      const headers = new Headers({
        [DEMO_ROLE_HEADER]: role,
        [EXPORT_CONFIRMATION_HEADER]: confirmed ? "true" : "false",
      });

      if (originalCommand) {
        headers.set(
          ORIGINAL_COMMAND_HEADER,
          originalCommand.slice(0, 1000).replace(/[\r\n]/g, " ")
        );
      }

      const response = await fetch(href, { headers });

      if (!response.ok) {
        const payload: unknown = await response.json();
        const errorMessage =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Unable to export the report.";
        setMessage(errorMessage);
        return;
      }

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "intentos-transactions.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to export the report."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleExport}
        disabled={busy || role !== "ADMIN"}
        className={`${className} disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {busy ? "Preparing CSV..." : label}
      </button>
      {role !== "ADMIN" && (
        <p className="mt-1 text-xs text-slate-500">
          CSV export is available only in the simulated Admin role.
        </p>
      )}
      {message && (
        <p className="mt-1 text-xs text-red-700" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
