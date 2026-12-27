"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BrandLogo } from "@/components/brand";

// Pornirea aplicației de iPhone. Capacitor servește fișierul ăsta pentru orice adresă reîncărcată
// (de exemplu când iOS eliberează memoria), deci întâi revenim la „/” și abia apoi deschidem Teren.
export default function Start() {
  const router = useRouter();
  useEffect(() => {
    if (window.location.pathname === "/") router.replace("/field");
    else window.location.replace("/");
  }, [router]);
  // Logo-ul stă exact unde e în ecranul de pornire iOS (760 din 2732 px), ca trecerea să nu se vadă.
  return (
    <div className="fixed inset-0 grid place-items-center bg-[#04060d]" role="status" aria-label="Se deschide">
      <BrandLogo className="h-auto w-[27.82lvh] max-w-none" priority />
    </div>
  );
}
