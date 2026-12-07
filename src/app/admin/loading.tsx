// Shown inside the admin frame while a page's data loads (the overview
// reads members, courses, revenue…): the sidebar is there at once, after
// the 2FA code too, instead of a screen that seems frozen.
export default function AdminLoading() {
  return (
    <div className="flex items-center gap-3 py-16 text-sm" role="status">
      <span className="border-primary size-5 animate-spin rounded-full border-2 border-t-transparent" />
      <span className="text-muted-foreground">Chargement...</span>
    </div>
  );
}
