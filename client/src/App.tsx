import type { ReactNode } from "react";
import { Link, Navigate, Route, Routes } from "react-router";
import type { Role } from "@receipt/shared";
import { HOME, Require, useSignedIn } from "./auth/session";
import { EntryPage, Shell } from "./components/Shell";
import { buttonClass } from "./components/ui";
import { AccountPage } from "./pages/AccountPage";
import { ActivatePage } from "./pages/ActivatePage";
import { LoginPage, SignUpPage } from "./pages/LoginPage";
import { MyReceiptsPage } from "./pages/MyReceiptsPage";
import { NewReceiptPage } from "./pages/NewReceiptPage";
import { ReceiptPage } from "./pages/ReceiptPage";
import { ReceiptsPage } from "./pages/ReceiptsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UsersPage } from "./pages/UsersPage";

const page = (roles: Role[], content: ReactNode) => (
  <Require roles={roles}>{(session) => <Shell session={session}>{content}</Shell>}</Require>
);

const ReceiptsHome = () => (useSignedIn().user.role === "ADMIN" ? <ReceiptsPage /> : <MyReceiptsPage />);

export function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <Require roles={["ADMIN", "USER"]}>{() => <Navigate to={HOME} replace />}</Require>
        }
      />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignUpPage />} />
      <Route path="/activate" element={<ActivatePage />} />
      <Route path="/users" element={page(["ADMIN"], <UsersPage />)} />
      <Route path="/receipts" element={page(["ADMIN", "USER"], <ReceiptsHome />)} />
      <Route path="/receipts/new" element={page(["ADMIN"], <NewReceiptPage />)} />
      <Route path="/receipts/:id" element={page(["ADMIN", "USER"], <ReceiptPage />)} />
      <Route path="/settings" element={page(["ADMIN"], <SettingsPage />)} />
      <Route path="/account" element={page(["ADMIN", "USER"], <AccountPage />)} />
      <Route
        path="*"
        element={
          <EntryPage title="Page not found" intro="The address may be wrong or out of date.">
            <Link to="/" className={buttonClass()}>
              Go to the start
            </Link>
          </EntryPage>
        }
      />
    </Routes>
  );
}
