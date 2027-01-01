import { Instagram, Facebook } from "lucide-react";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { MadeByAmt } from "@/components/common/MadeByAmt";
import { amtSistemasUrl } from "@/lib/amt-sistemas";
import { openCookieSettings } from "@/lib/cookie-consent";

// Redes do Dojo Manager (também em sameAs do schema.org, src/lib/dojo/seo.ts).
const socials = [
  { label: "Instagram do AMT Dojo Manager", href: "https://www.instagram.com/amtdojomanager", Icon: Instagram },
  { label: "Facebook do AMT Dojo Manager", href: "https://www.facebook.com/amtdojomanager", Icon: Facebook },
];

const groups = [
  // Endereços completos: o rodapé também aparece em /dojo/planos, onde as âncoras da landing não existem.
  { title: "Produto", links: [{ label: "Recursos", href: "/dojo#recursos" }, { label: "Módulos", href: "/dojo#modulos" }, { label: "Planos e preços", href: "/dojo/planos" }, { label: "Sistema para academia de artes marciais", href: "/dojo/sistema-para-academia-de-artes-marciais" }, { label: "Calculadora de ticket médio", href: "/ferramentas/calculadora-ticket-medio" }, { label: "Cronômetro de rounds", href: "/ferramentas/cronometro-de-rounds" }, { label: "Gerador de chaves", href: "/ferramentas/gerador-de-chaves" }, { label: "Grade de horários", href: "/ferramentas/grade-de-horarios" }] },
  { title: "Para academias", links: [{ label: "Guias para donos de academia", href: "/guias" }, { label: "Sistema para Jiu-Jitsu", href: "/dojo/sistema-para-academia-de-jiu-jitsu" }, { label: "Sistema para Judô", href: "/dojo/sistema-para-academia-de-judo" }, { label: "Sistema para Karatê", href: "/dojo/sistema-para-academia-de-karate" }, { label: "Sistema para Muay Thai", href: "/dojo/sistema-para-academia-de-muay-thai" }, { label: "Sistema para Taekwondo", href: "/dojo/sistema-para-academia-de-taekwondo" }] },
  { title: "Empresa", links: [{ label: "AMT Fight Wear", href: "https://amtfightwear.com.br" }, { label: "AMT Sistemas", href: amtSistemasUrl("dojo-site") }, { label: "Seja parceiro", href: "/dojo/parceiros" }, { label: "Contato", href: "mailto:contato@amtfightwear.com.br" }] },
  { title: "Legal", links: [{ label: "Política de Privacidade", href: "/dojo/privacidade" }, { label: "Termos de Uso", href: "/dojo/termos" }, { label: "Preferências de cookies", href: "#cookies" }] },
];

export function Footer() {
  return (
    <footer className="border-t border-black/5 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <DojoLogo className="h-16 w-auto" />
            <p className="mt-4 max-w-xs text-sm text-[#111111]/55">
              Software de gestão completo para academias de artes marciais.
            </p>
            <div className="mt-5 flex gap-3">
              {socials.map(({ label, href, Icon }) => (
                <a key={href} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="grid h-11 w-11 place-items-center rounded-full border border-black/10 text-[#111111]/70 transition-colors hover:border-[#C1121F] hover:text-[#C1121F]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
          {groups.map((g) => (
            <div key={g.title} className="min-w-0">
              <p className="text-sm font-semibold text-[#111111]">{g.title}</p>
              <ul className="mt-2 text-sm">
                {g.links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href} onClick={l.href === "#cookies" ? openCookieSettings : undefined} className="inline-flex min-h-11 items-center break-words text-[#111111]/60 transition-colors hover:text-[#C1121F]">{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-black/5 pt-6 text-xs text-[#111111]/50 md:flex-row">
          <span>© {new Date().getFullYear()} AMT Dojo Manager. Todos os direitos reservados.</span>
          <MadeByAmt source="dojo-site" className="text-xs" />
        </div>
      </div>
    </footer>
  );
}
