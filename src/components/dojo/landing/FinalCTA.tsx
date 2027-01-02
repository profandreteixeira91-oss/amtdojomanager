import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dojoWhatsappUrl } from "@/lib/dojo/contact";

export function FinalCTA() {
  return (
    <section id="cta" className="px-4 pb-14 pt-2 md:px-6 md:pb-24 md:pt-4">
      <div className="mx-auto max-w-5xl rounded-3xl bg-[#111111] px-6 py-14 text-center text-white md:px-16 md:py-20">
        <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
          Leve a gestão do seu dojo para outro nível.
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-base text-white/65 md:text-lg">
          Escolha seu plano e teste 14 dias grátis, com a implantação feita pela nossa equipe. Ficou
          alguma dúvida? Fale com a gente no WhatsApp.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button
            asChild
            size="lg"
            className="min-h-14 w-full rounded-full bg-[#C1121F] px-7 text-base font-extrabold uppercase text-white hover:bg-[#a30f1a] sm:w-auto"
          >
            <a href="/dojo/planos">Começar teste grátis de 14 dias</a>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="min-h-14 w-full rounded-full border-2 border-white/70 bg-transparent px-7 text-base font-extrabold uppercase text-white hover:bg-white hover:text-[#111111] sm:w-auto"
          >
            <a href={dojoWhatsappUrl()} target="_blank" rel="noreferrer">
              <MessageCircle className="mr-1 h-5 w-5" aria-hidden="true" />
              Tirar dúvidas no WhatsApp
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
