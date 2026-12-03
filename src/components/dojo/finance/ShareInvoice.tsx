import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { Send, ExternalLink, Copy, MessageCircle, Mail, Smartphone, Loader2, Zap, Link2 } from "lucide-react";
import { getWhatsAppSendReady, sendInvoiceWhatsApp } from "@/lib/whatsapp/whatsapp.functions";
import type { InvoiceRow } from "./shared";

const brl = (n: number | null | undefined) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const onlyDigits = (v?: string | null) => (v ?? "").replace(/\D+/g, "");

function invoiceUrl(id: string) {
  if (typeof window === "undefined") return `/dojo/pay/${id}`;
  return `${window.location.origin}/dojo/pay/${id}`;
}

/** Texto para e-mail, SMS e WhatsApp do aparelho (o envio pela academia monta o texto no servidor). */
function buildMessage(r: InvoiceRow) {
  const name = r.student?.full_name?.split(" ")[0] ?? "";
  const due = new Date(r.due_date + "T00:00:00").toLocaleDateString("pt-BR");
  const url = invoiceUrl(r.id);
  if (r.status === "paid") {
    return `Olá${name ? ", " + name : ""}! Recebemos o seu pagamento de ${brl(r.amount)}. Obrigado!\n\nComprovante:\n${url}`;
  }
  return (
    `Olá${name ? ", " + name : ""}! Segue sua cobrança de ${brl(r.amount)}` +
    ` com vencimento em ${due}.\n\nPague de forma segura:\n${url}`
  );
}

/**
 * Menu "Enviar cobrança" (Contas a receber e Mensalidades). Com o WhatsApp da academia conectado, o envio sai na
 * hora pelo número do dojo; sem ele, abre o WhatsApp do aparelho com a mensagem pronta (wa.me).
 */
export function ShareInvoiceMenu({ invoice }: { invoice: InvoiceRow }) {
  const readyFn = useServerFn(getWhatsAppSendReady);
  const sendFn = useServerFn(sendInvoiceWhatsApp);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const ready = useQuery({
    queryKey: ["dojo-whatsapp-ready"],
    queryFn: () => readyFn(),
    enabled: open,
    staleTime: 60_000,
  });
  const academyReady = !!ready.data?.ready;

  const url = invoiceUrl(invoice.id);
  const message = buildMessage(invoice);
  const encodedMsg = encodeURIComponent(message);
  const phone = onlyDigits(invoice.student?.phone) || onlyDigits(invoice.student?.guardian_phone);
  const email = (invoice.student?.email ?? "").trim();
  const isPaid = invoice.status === "paid";

  const openPage = () => window.open(url, "_blank", "noopener,noreferrer");

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const openWaMe = () => {
    if (!phone) {
      toast.error("Aluno sem telefone cadastrado");
      return;
    }
    // wa.me exige DDI. Assume Brasil quando começar com 0 ou tiver 10/11 dígitos.
    const withCountry = phone.length <= 11 ? `55${phone.replace(/^0+/, "")}` : phone;
    window.open(`https://wa.me/${withCountry}?text=${encodedMsg}`, "_blank", "noopener,noreferrer");
  };

  const sendByAcademy = async () => {
    setSending(true);
    try {
      const r = await sendFn({ data: { invoiceId: invoice.id } });
      toast.success(isPaid ? "Comprovante enviado pelo WhatsApp da academia" : "Cobrança enviada pelo WhatsApp da academia", {
        description: `${r.guardian ? "Para o responsável" : "Para o aluno"} (final ${r.phoneEnd}).`,
      });
    } catch (e: any) {
      if (e?.message === "WHATSAPP_OFF") {
        toast.info("O WhatsApp da academia está desconectado", { description: "Abrindo no WhatsApp deste aparelho." });
        openWaMe();
      } else {
        toast.error(e?.message ?? "Não foi possível enviar", phone ? { action: { label: "Abrir no meu WhatsApp", onClick: openWaMe } } : undefined);
      }
    } finally {
      setSending(false);
    }
  };

  const sendEmail = () => {
    if (!email) {
      toast.error("Aluno sem e-mail cadastrado");
      return;
    }
    const subject = encodeURIComponent(isPaid ? `Comprovante — ${brl(invoice.amount)}` : `Cobrança — ${brl(invoice.amount)}`);
    window.location.href = `mailto:${email}?subject=${subject}&body=${encodedMsg}`;
  };

  const sendSms = () => {
    if (!phone) {
      toast.error("Aluno sem telefone cadastrado");
      return;
    }
    // sms: aceita separador ? em iOS/Android
    window.location.href = `sms:${phone}?body=${encodedMsg}`;
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" title={isPaid ? "Enviar comprovante" : "Enviar cobrança"} className="shrink-0 h-8 w-8" disabled={sending}>
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-xs">{isPaid ? "Comprovante" : "Página de cobrança"}</DropdownMenuLabel>
        <DropdownMenuItem onClick={openPage}>
          <ExternalLink className="h-4 w-4 mr-2" /> Visualizar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={copyLink}>
          <Copy className="h-4 w-4 mr-2" /> Copiar link
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs">Enviar para o aluno</DropdownMenuLabel>
        {ready.isLoading ? (
          <DropdownMenuItem disabled><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Verificando WhatsApp…</DropdownMenuItem>
        ) : academyReady ? (
          <>
            <DropdownMenuItem onClick={() => void sendByAcademy()} disabled={!phone}>
              <Zap className="h-4 w-4 mr-2 text-emerald-600" />
              <div className="min-w-0">
                <div>WhatsApp da academia</div>
                <div className="text-[10px] text-muted-foreground">{phone ? "Envia agora, automaticamente" : "sem telefone"}</div>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={openWaMe} disabled={!phone}>
              <MessageCircle className="h-4 w-4 mr-2" /> Abrir no meu WhatsApp
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem onClick={openWaMe} disabled={!phone}>
              <MessageCircle className="h-4 w-4 mr-2 text-emerald-600" /> WhatsApp
              {!phone && <span className="ml-auto text-[10px] text-muted-foreground">sem telefone</span>}
            </DropdownMenuItem>
            {ready.data && (
              <DropdownMenuItem asChild>
                <Link to="/dojo/app/whatsapp" className="text-[11px] text-muted-foreground">
                  <Link2 className="h-3.5 w-3.5 mr-2" /> Conectar o WhatsApp da academia para enviar automaticamente
                </Link>
              </DropdownMenuItem>
            )}
          </>
        )}
        <DropdownMenuItem onClick={sendEmail} disabled={!email}>
          <Mail className="h-4 w-4 mr-2" /> E-mail
          {!email && <span className="ml-auto text-[10px] text-muted-foreground">sem e-mail</span>}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={sendSms} disabled={!phone}>
          <Smartphone className="h-4 w-4 mr-2" /> SMS
          {!phone && <span className="ml-auto text-[10px] text-muted-foreground">sem telefone</span>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
