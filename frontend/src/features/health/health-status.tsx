"use client";

import { useEffect, useState } from "react";
import { getHealth } from "@/lib/api-client";

type State = { kind: "loading" | "ok" | "error"; message: string };

export function HealthStatus() {
  const [state, setState] = useState<State>({
    kind: "loading",
    message: "Đang kiểm tra kết nối...",
  });

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then((result) =>
        setState({
          kind: "ok",
          message: `${result.data.service}: ${result.data.status}`,
        })
      )
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "Không thể kết nối máy chủ.",
        });
      });
    return () => controller.abort();
  }, []);

  const label =
    state.kind === "ok"
      ? "Đã kết nối"
      : state.kind === "error"
        ? "Chưa kết nối"
        : "Đang kiểm tra";

  return (
    <div className="flex items-center gap-2 text-body-md text-body">
      <span
        className={`w-2.5 h-2.5 rounded-full ${
          state.kind === "ok"
            ? "bg-success"
            : state.kind === "error"
              ? "bg-signature-coral"
              : "bg-muted"
        }`}
        aria-hidden="true"
      />
      <span className="font-medium text-ink">{label}</span>
    </div>
  );
}
