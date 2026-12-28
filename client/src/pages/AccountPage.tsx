import { useSignedIn } from "../auth/session";
import { BackLink } from "../components/BackLink";
import { Avatar, Details, PageHeader } from "../components/ui";
import { formatPhone } from "../lib/format";

export function AccountPage() {
  const { user, organisationName } = useSignedIn();
  const role = user.role === "ADMIN" ? "Admin" : "User";
  return (
    <div className="max-w-2xl">
      <BackLink />
      <PageHeader title="Your account" />
      <section aria-label="Your details" className="card">
        <div className="flex items-center gap-4 border-b border-line p-5">
          <Avatar name={user.name} className="size-14 bg-maroon text-2xl text-white" />
          <div className="min-w-0">
            <p className="text-lg font-bold break-words">{user.name}</p>
            <p className="text-muted">{role}</p>
          </div>
        </div>
        <Details
          rows={[
            ["Username", user.username],
            ["Phone", formatPhone(user.phone)],
            ...(organisationName ? [["Organisation", organisationName] as [string, string]] : []),
          ]}
        />
      </section>
      <p className="mt-4 text-muted">
        {user.role === "ADMIN"
          ? "To change these details or reset your password, ask another admin."
          : "To change these details or reset your password, ask your admin."}
      </p>
    </div>
  );
}
