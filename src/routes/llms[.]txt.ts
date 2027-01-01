import { createFileRoute } from "@tanstack/react-router";

import { dojoCanonical } from "@/lib/dojo-hosts";
import { LANDING_FAQS } from "@/lib/dojo/landing-faq";
import { DOJO_LEGAL } from "@/lib/dojo/legal";
import { SAAS_PLAN_ORDER, SAAS_PLANS } from "@/lib/dojo/saas-plans";
import { SITE_ANNUAL_PRICE, SITE_MONTHLY_PRICE } from "@/lib/dojo/site/site-billing";
import { CHATBOT_ANNUAL_PRICE, CHATBOT_MONTHLY_PRICE } from "@/lib/dojo/chatbot/chatbot-billing";
import {
  DOJO_FEATURES,
  DOJO_PUBLIC_PAGES,
  DOJO_SITE_DESCRIPTION,
  DOJO_SITE_NAME,
  DOJO_SOCIAL_PROFILES,
} from "@/lib/dojo/seo";

// /llms.txt (https://llmstxt.org): resumo do produto em Markdown para assistentes de IA (ChatGPT, Claude,
// Perplexity, Gemini). Montado das mesmas fontes da landing e dos planos, para nunca ficar desatualizado.

const brl = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function buildLlmsTxt(): string {
  const plans = SAAS_PLAN_ORDER.map((code) => {
    const plan = SAAS_PLANS[code];
    return `### Plano ${plan.name} — ${brl(plan.price)}/mês\n${plan.tagline}.\n${plan.highlights.map((h) => `- ${h}`).join("\n")}`;
  }).join("\n\n");
  const pages = DOJO_PUBLIC_PAGES.map(
    (page) => `- [${page.title}](${dojoCanonical(page.path)}): ${page.summary}`,
  ).join("\n");
  const faqs = LANDING_FAQS.map((faq) => `### ${faq.q}\n${faq.a}`).join("\n\n");

  return `# ${DOJO_SITE_NAME}

> ${DOJO_SITE_DESCRIPTION} Feito no Brasil pela ${DOJO_LEGAL.operator}, para academias de Jiu-Jitsu, Judô, Muay Thai, Karatê, Taekwondo, Boxe, MMA e outras artes marciais. Teste grátis de 14 dias, sem cartão.

O ${DOJO_SITE_NAME} é um sistema online (navegador e app instalável no celular) para o dono da academia, a equipe e os alunos. O dono gerencia a academia no painel; professores e recepção usam o portal da equipe; os alunos usam o App do Aluno, incluído no plano, sem custo para eles.

## O que o sistema faz
${DOJO_FEATURES.map((feature) => `- ${feature}`).join("\n")}

## Para quem é
Donos de academias, dojos, CTs e escolas de luta de qualquer tamanho, de uma sala com um professor a redes com várias unidades: Jiu-Jitsu, Judô, Muay Thai, Karatê, Taekwondo, Boxe, MMA, Capoeira, Kung Fu, Krav Maga e outras artes marciais. O sistema usa a linguagem da academia de luta (faixas, graus, kyu e dan, exames, competições).

## Diferenciais
- Feito para artes marciais por um professor faixa-preta com mais de 30 anos de tatame.
- Teste grátis de 14 dias, sem cartão, e implantação assistida gratuita (a equipe AMT cadastra planos, turmas e alunos).
- App do Aluno incluído no plano, sem custo para os alunos.
- Demonstração aberta: ${dojoCanonical("/dojo/demonstracao")} mostra o painel por dentro, sem cadastro, numa academia de exemplo.
- Sem fidelidade nem multa.

## Site da academia (contratado à parte)
Site pronto para a academia com 10 modelos, várias páginas e editor de arrastar. Grade de horários, planos, modalidades, professores e unidades vêm do sistema e ficam sempre atualizados. Endereço suaacademia.amtdojomanager.com.br ou domínio próprio. ${brl(SITE_MONTHLY_PRICE)}/mês ou ${brl(SITE_ANNUAL_PRICE)}/ano.

## Chatbot da academia no WhatsApp (incluso no Premium)
Robô que atende no WhatsApp da academia com o fluxo que o dono monta (modelo pronto e editor de fluxograma), sem IA. O aluno ou o responsável é reconhecido pelo celular da ficha e recebe a mensalidade em aberto com o Pix da academia, a grade de horários (ou o aviso de recesso), a faixa e o que falta para a próxima graduação; quem não é aluno vê os planos e pede a aula experimental. A academia assume a conversa quando quiser e o robô nunca começa conversa. Incluso no Premium; no Essencial e no Profissional, ${brl(CHATBOT_MONTHLY_PRICE)}/mês ou ${brl(CHATBOT_ANNUAL_PRICE)}/ano.

## Indicação e parceiros
- Indique e ganhe (clientes): cada academia indicada que pagar uma mensalidade vale 1 mês grátis para quem indicou, sem limite; a academia indicada testa 30 dias.
- Parceiros AMT (quem não tem academia no sistema: professores, contadores, federações, lojas, criadores de conteúdo): 25% do que cada academia indicada pagar nos primeiros 12 meses, por Pix, todo mês. Cadastro em ${dojoCanonical("/dojo/parceiros")}.

## Planos (preço mensal, sem fidelidade; no anual, 12 meses pelo preço de 10)
${plans}

## Páginas
${pages}

## Perguntas frequentes
${faqs}

## Contato
- Site: ${dojoCanonical("/dojo")}
- E-mail: ${DOJO_LEGAL.email}
- Empresa: ${DOJO_LEGAL.operator} (${DOJO_LEGAL.site})
${DOJO_SOCIAL_PROFILES.map((url) => `- ${url}`).join("\n")}
`;
}

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async () =>
        new Response(buildLlmsTxt(), {
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
