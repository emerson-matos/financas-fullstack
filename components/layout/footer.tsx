import Link from "next/link";

export const Footer = () => {
  return (
    <footer className="w-full px-4 py-6 text-center">
      <div className="flex flex-col gap-2 text-xs text-muted-foreground">
        <p>
          {new Date().getFullYear()} -{" "}
          <a
            href="https://tophatcompany.com.br"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            TopHatCompany
          </a>
        </p>
        <p className="text-[10px]">
          Utilizamos cookies de análise para melhorar sua experiência.{" "}
          <Link href="/privacy" className="hover:underline">
            Política de Privacidade
          </Link>
        </p>
      </div>
    </footer>
  );
};
