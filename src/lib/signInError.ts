/** The key of the `login` messages that explains why the backend refused a sign-in; null for any other refusal. */
export async function signInErrorKey(res: Response): Promise<"accountBlocked" | "tooManyAccounts" | null> {
  const code = await res
    .json()
    .then((body) => body?.code)
    .catch(() => null);
  if (code === "ACCOUNT_BLOCKED") return "accountBlocked";
  if (code === "RATE_LIMIT") return "tooManyAccounts";
  return null;
}
