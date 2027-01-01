// Comercial › Chatbot › editor de um fluxo: o editor de fluxograma e o simulador vêm do pacote
// @amtsistemas/atendimento (o mesmo do AMT Assist). Aqui só se ligam as funções do servidor do Dojo, as Consultas ao
// sistema (FONTES_CHATBOT + dados de verdade do simulador), o envio de imagens e o tema do painel.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { conferirMidia, type Fluxo, type TipoMidia } from "@amtsistemas/atendimento";
import {
  EditorFluxo,
  ProvedorFluxo,
  type AdaptadorEditor,
  type DadosEditor,
} from "@amtsistemas/atendimento/react";
import "@amtsistemas/atendimento/estilo.css";
import { supabase } from "@/integrations/supabase/client";
import { useDojoThemePref } from "@/hooks/useDojoPanelTheme";
import { CERTIFICATE_BUCKET, chatbotImageUploadPath } from "@/lib/dojo/certificates/upload-path";
import { criarResolver, FONTES_CHATBOT } from "@/lib/dojo/chatbot/consultas";
import {
  chatbotSimulatorData,
  getChatbotEditor,
  publishChatbotFlow,
  saveChatbotDraft,
} from "@/lib/dojo/chatbot/chatbot.functions";

export const Route = createFileRoute("/dojo/app/chatbot/$id")({
  head: () => ({
    meta: [{ title: "Editor do chatbot — AMT Dojo Manager" }, { name: "robots", content: "noindex" }],
  }),
  component: EditorPage,
});

const LinkDojo: AdaptadorEditor["Link"] = ({ to, children, className }) => (
  <Link to={to} className={className}>
    {children}
  </Link>
);

/** Imagem de um bloco de mensagem: JPG ou PNG (o WhatsApp não manda WebP como foto), na pasta do dono no dojo-brand. */
async function enviarImagem(arquivo: File): Promise<{ tipo: TipoMidia; url: string; nome: string }> {
  if (arquivo.type !== "image/jpeg" && arquivo.type !== "image/png")
    throw new Error("No chatbot da academia, as mensagens levam imagem JPG ou PNG.");
  const info = conferirMidia(arquivo);
  const caminho = await chatbotImageUploadPath(`${crypto.randomUUID()}.${info.ext}`);
  const { error } = await supabase.storage
    .from(CERTIFICATE_BUCKET)
    .upload(caminho, arquivo, { contentType: arquivo.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error("Não consegui enviar a imagem. Tente de novo.");
  const url = supabase.storage.from(CERTIFICATE_BUCKET).getPublicUrl(caminho).data.publicUrl;
  return { tipo: info.tipo, url, nome: arquivo.name.slice(0, 120) };
}

function EditorPage() {
  const { id } = Route.useParams();
  const abrir = useServerFn(getChatbotEditor);
  const salvar = useServerFn(saveChatbotDraft);
  const publicar = useServerFn(publishChatbotFlow);
  const simulador = useServerFn(chatbotSimulatorData);
  const { resolved } = useDojoThemePref();

  const q = useQuery({
    queryKey: ["dojo", "chatbot", "editor", id],
    queryFn: () => abrir({ data: { id } }),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const contatos = q.data?.contatosTeste;
  const adaptador = useMemo<AdaptadorEditor>(
    () => ({
      salvarRascunho: (d) => salvar({ data: d }),
      publicar: async (d) => {
        const r = await publicar({ data: d });
        return { ok: r.ok };
      },
      salvarPix: async () => ({
        ok: false,
        erro: "No chatbot da academia o PIX sai da consulta Mensalidade, com a chave de Financeiro › Formas de pagamento.",
      }),
      enviarMidia: enviarImagem,
      avisar: { sucesso: (m) => toast.success(m), erro: (m) => toast.error(m) },
      Link: LinkDojo,
      rotas: { fluxos: "/dojo/app/chatbot" },
      escuro: resolved === "dark",
      // PIX avulso e horário de atendimento ficam de fora: o PIX certo vem da Mensalidade.
      ocultarBlocos: ["pix", "horario"],
      consultas: {
        fontes: FONTES_CHATBOT,
        contatosTeste: contatos ?? [],
        preparar: async (studentId) => {
          const { dados, hoje } = await simulador({ data: { studentId } });
          return criarResolver(dados, hoje);
        },
      },
    }),
    [salvar, publicar, simulador, resolved, contatos],
  );

  if (q.isLoading)
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Abrindo o editor…
      </div>
    );
  if (q.error || !q.data)
    return (
      <p className="p-6 text-sm text-destructive">
        {(q.error as Error | null)?.message || "Não foi possível abrir o fluxo."}
      </p>
    );

  const inicial = { ...q.data.editor, rascunho: q.data.editor.rascunho as Fluxo } as DadosEditor;
  return (
    <div className="-m-3 sm:-m-4 md:-m-6 lg:-m-8">
      <ProvedorFluxo>
        <EditorFluxo
          inicial={inicial}
          adaptador={adaptador}
          className="h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-4rem)]"
        />
      </ProvedorFluxo>
    </div>
  );
}
