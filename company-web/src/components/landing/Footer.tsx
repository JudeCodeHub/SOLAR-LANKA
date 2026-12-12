import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-white px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-xs font-bold text-white">
            SL
          </span>
          <span className="text-sm font-medium text-gray-700">
            Solar Lanka
          </span>
        </div>
        <nav className="flex items-center gap-6 text-sm text-gray-500">
          <Link href="/sign-in" className="hover:text-gray-900">
            Sign in
          </Link>
          <Link href="/sign-up" className="hover:text-gray-900">
            List your company
          </Link>
        </nav>
        <p className="text-sm text-gray-400">© 2026 Solar Lanka</p>
      </div>
    </footer>
  );
}
