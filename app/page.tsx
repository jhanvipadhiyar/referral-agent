"use client";

import { AuthGate } from "@/components/auth-gate";
import { WorkspaceApp } from "@/components/workspace-app";

export default function Home() {
  return (
    <AuthGate>
      {(userId) => <WorkspaceApp userId={userId} />}
    </AuthGate>
  );
}
