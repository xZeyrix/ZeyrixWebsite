/** The page shown instead of the content while the connection to the server is being checked. */
export default function ConnectionCheckingScreen() {
  return (
    <div className="flex h-dvh items-center justify-center bg-background">
      <div className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
    </div>
  );
}
