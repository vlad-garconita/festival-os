// Paginile publice: fără login, fără datele festivalului și fără antetul aplicației.
export const PUBLIC_PAGES = ["/privacy"] as const;

export function isPublicPage(pathname: string) {
  return PUBLIC_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`));
}
