import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isCheckoutReturnPath } from "@/services/auth/password-recovery";
import { ForgotPasswordForm } from "./forgot-password-form";

// ?next=: a course's purchase page (« Mot de passe oublié » from its
// checkout), where the member goes back to once the new password is set.
export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const checkoutReturn = isCheckoutReturnPath(next) ? next : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mot de passe oublié</CardTitle>
        <CardDescription>
          <Link
            href={
              checkoutReturn
                ? `/login?next=${encodeURIComponent(checkoutReturn)}`
                : "/login"
            }
            className="text-primary underline underline-offset-4"
          >
            Retour à la connexion
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ForgotPasswordForm next={checkoutReturn} />
      </CardContent>
    </Card>
  );
}
