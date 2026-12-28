import { useSignedIn } from "../auth/session";
import { formatPhone } from "../lib/format";

export function AccountPage() {
  const { user, organisationName } = useSignedIn();
  const rows = [
    ["Name", user.name],
    ["Username", user.username],
    ["Phone", formatPhone(user.phone)],
    ...(organisationName ? [["Organisation", organisationName]] : []),
    ["Role", user.role === "ADMIN" ? "Admin" : "User"],
  ];
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Your account</h1>
      <dl className="divide-y divide-line rounded-xl border border-line bg-white shadow-xs px-4">
        {rows.map(([label, value]) => (
          <div key={label} className="py-3 sm:grid sm:grid-cols-3">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium break-words sm:col-span-2">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-muted">
        {user.role === "ADMIN"
          ? "To change these details or reset your password, ask another admin."
          : "To change these details or reset your password, ask your admin."}
      </p>
    </>
  );
}
