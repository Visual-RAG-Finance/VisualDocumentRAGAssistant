import { Navigate, Route, Routes } from "react-router";

import { PublicOnly, RequireAdmin, RequireAuth } from "@/auth/guards";
import { AppShell } from "@/components/layout/AppShell";
import { PagePlaceholder } from "@/components/layout/PagePlaceholder";
import { LoginPage, SessionExpiredPage, SignUpPage } from "@/pages/AuthPages";
import { ChatPage } from "@/pages/ChatPage";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { DocumentViewerPage } from "@/pages/DocumentViewerPage";

export function App() {
  return (
    <Routes>
      <Route element={<PublicOnly />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignUpPage />} />
        <Route path="session-expired" element={<SessionExpiredPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/chat" replace />} />
          <Route path="chat/:conversationId?" element={<ChatPage />} />
          <Route
            path="documents"
            element={<DocumentsPage />}
          />
          <Route
            path="documents/:documentId"
            element={<DocumentViewerPage />}
          />
          <Route element={<RequireAdmin />}>
            <Route
              path="admin"
              element={
                <PagePlaceholder title="Admin" message="The users list is built in Step 7." />
              }
            />
          </Route>
          <Route
            path="*"
            element={<PagePlaceholder title="Not found" message="This page doesn't exist." />}
          />
        </Route>
      </Route>
    </Routes>
  );
}
