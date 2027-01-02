import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Check, MessageCircle } from "lucide-react";
import { dojoWhatsappUrl } from "@/lib/dojo/contact";
import { SHOT, type ShotKey } from "./shots";

// Blocos alternados de benefício na página inicial: um resultado por bloco, três provas e a tela REAL do sistema
// (public/dojo-shots), com leve profundidade na rolagem. Cada frase precisa existir no sistema: ao mudar um recurso,
// revise o bloco dele (e as entradas do Assistente virtual).
type Story = {
  id: string;
  eyebrow: string;
  title: string;
  text: string;
  bullets: string[];
  shot: ShotKey;
  alt: string;
  phone?: boolean;
};

const STORIES: Story[] = [
  {
    id: "financeiro",
    eyebrow: "Financeiro e cobrança",
    title: "Menos tempo cobrando. Menos aluno atrasado.",
    text: "O sistema gera as mensalidades, lembra o aluno no WhatsApp e dá baixa quando ele paga. Você só acompanha.",
    bullets: [
      "Lembrete de vencimento e de atraso automáticos no WhatsApp da academia",
      "Pix copia e cola na mensagem: o sistema lê o comprovante e dá a baixa (ou deixa para você conferir)",
      "Contas a receber e a pagar, fluxo de caixa e relatórios por período",
    ],
    shot: "finance",
    alt: "Tela real do financeiro do AMT Dojo Manager",
  },
  {
    id: "presenca",
    eyebrow: "Check-in e presença",
    title: "Presença registrada sem caderno e sem fila.",
    text: "O aluno faz check-in pelo QR Code, pelo PIN ou no quiosque da recepção, e a frequência de cada um fica salva.",
    bullets: [
      "Check-in por QR Code, PIN ou tablet na recepção",
      "Lista de presença em PDF, pronta para imprimir",
      "Lista de quem está faltando muito, para chamar antes que cancele",
    ],
    shot: "checkin",
    alt: "Tela real do check-in do AMT Dojo Manager",
  },
  {
    id: "graduacoes",
    eyebrow: "Graduações e ensino",
    title: "Faixas, graus e exames do jeito da sua arte.",
    text: "Cada modalidade com as suas faixas, graus e critérios. O professor avalia, o sistema mostra quem está pronto.",
    bullets: [
      "Critérios de graduação e histórico de faixas de cada aluno",
      "Avaliações preenchidas pelo professor",
      "Certificados de graduação com editor próprio",
    ],
    shot: "graduations",
    alt: "Tela real de graduações do AMT Dojo Manager",
  },
  {
    id: "app",
    eyebrow: "App do Aluno",
    title: "A academia no bolso de cada aluno.",
    text: "Incluído no plano, sem custo para o aluno: ele instala no celular direto do navegador.",
    bullets: [
      "Carteirinha com QR Code para o check-in",
      "Mensalidades, contratos, certificados e avisos da academia",
      "Notificações de aula, de vencimento e de mudança na grade",
    ],
    shot: "studentApp",
    alt: "Tela real de entrada do App do Aluno do AMT Dojo Manager",
    phone: true,
  },
  {
    id: "radar",
    eyebrow: "Radar da Academia",
    title: "Abra o painel e saiba o que fazer hoje.",
    text: "O Radar junta no topo da página inicial tudo o que precisa da sua atenção, com atalho para resolver.",
    bullets: [
      "Mensalidades atrasadas e contas a pagar",
      "Alunos sumidos, aulas experimentais, contratos e trancamentos",
      "Aniversariantes do dia para você dar os parabéns",
    ],
    shot: "dashboard",
    alt: "Tela real do painel do dono no AMT Dojo Manager",
  },
];

function Shot({ story }: { story: Story }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [40, -40]);
  if (story.phone) {
    return (
      <div ref={ref} className="relative flex justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-x-10 top-10 bottom-0 rounded-full bg-[#C1121F]/15 blur-3xl"
        />
        <motion.div
          style={{ y }}
          className="relative w-[250px] rounded-[2.6rem] border-[10px] border-[#111111] bg-[#111111] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.5)] sm:w-[280px]"
        >
          <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-[#111111]" />
          <img
            src={SHOT[story.shot]}
            alt={story.alt}
            loading="lazy"
            decoding="async"
            className="aspect-[9/19] w-full rounded-[2rem] object-cover object-top"
          />
        </motion.div>
      </div>
    );
  }
  return (
    <div ref={ref} className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-[#C1121F]/10 to-transparent blur-2xl"
      />
      <motion.figure
        style={{ y }}
        className="relative overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_40px_80px_-40px_rgba(0,0,0,0.35)]"
      >
        <div
          className="flex items-center gap-1.5 border-b border-black/5 bg-neutral-50 px-4 py-2.5"
          aria-hidden="true"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-3 truncate rounded-md bg-white px-3 py-0.5 text-[11px] text-[#111111]/40">
            amtdojomanager.com.br/dojo/app
          </span>
        </div>
        <img
          src={SHOT[story.shot]}
          alt={story.alt}
          loading="lazy"
          decoding="async"
          className="aspect-[16/10] w-full object-cover object-left-top"
        />
      </motion.figure>
    </div>
  );
}

export function FeatureStories() {
  return (
    <section id="recursos" className="scroll-mt-20 px-4 pb-16 pt-6 md:px-6 md:pb-28 md:pt-10">
      <div className="mx-auto max-w-3xl text-center">
        <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
          Na prática
        </span>
        <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#111111] md:text-4xl lg:text-5xl">
          O trabalho chato da academia, feito pelo sistema.
        </h2>
        <p className="mt-4 text-base text-[#111111]/65 md:text-lg">
          Telas reais do Dojo Manager, do jeito que você vai usar.
        </p>
      </div>

      <div className="mx-auto mt-16 max-w-6xl space-y-24 md:mt-24 md:space-y-32">
        {STORIES.map((s, i) => (
          <article
            key={s.id}
            id={`recurso-${s.id}`}
            className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16"
          >
            <motion.div
              initial={{ opacity: 0, x: i % 2 ? 24 : -24 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className={i % 2 ? "lg:order-2" : ""}
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#C1121F]">
                {s.eyebrow}
              </p>
              <h3 className="mt-3 text-2xl font-black leading-tight tracking-tight text-[#111111] md:text-4xl">
                {s.title}
              </h3>
              <p className="mt-4 text-base leading-relaxed text-[#111111]/65 md:text-lg">
                {s.text}
              </p>
              <ul className="mt-6 space-y-3">
                {s.bullets.map((b) => (
                  <li
                    key={b}
                    className="flex items-start gap-3 text-sm text-[#111111]/80 md:text-base"
                  >
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#C1121F] text-white">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    </span>
                    {b}
                  </li>
                ))}
              </ul>
            </motion.div>
            <div className={i % 2 ? "lg:order-1" : ""}>
              <Shot story={s} />
            </div>
          </article>
        ))}
      </div>

      <div className="mx-auto mt-24 flex max-w-5xl flex-col items-center gap-4 rounded-3xl bg-[#111111] px-6 py-8 text-center text-white md:mt-32 md:flex-row md:justify-between md:px-10 md:text-left">
        <div>
          <p className="text-lg font-bold md:text-xl">
            Ficou com alguma dúvida? Fale com quem fez o sistema.
          </p>
          <p className="mt-1 text-sm text-white/65">
            A equipe AMT responde no WhatsApp e mostra como o sistema funciona na rotina da sua
            academia.
          </p>
        </div>
        <a
          href={dojoWhatsappUrl()}
          target="_blank"
          rel="noreferrer"
          className="group inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[#C1121F] px-6 text-sm font-extrabold uppercase tracking-wide text-white shadow-lg shadow-[#C1121F]/30 transition-colors hover:bg-[#a30f1a]"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          Tirar dúvidas no WhatsApp
          <ArrowRight
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </a>
      </div>
    </section>
  );
}
