import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Endpoint público (sem auth) para renderizar a página branded /pay/:id.
 * Retorna apenas dados seguros da fatura + identidade visual do dojo +
 * formas de pagamento aceitas para o tipo da cobrança (Financeiro › Formas de pagamento) + status AMT Pay.
 */
export const getPublicInvoice = createServerFn({ method: "GET" })
  .validator((i) => z.object({ invoiceId: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inv, error } = await supabaseAdmin
      .from("dojo_invoices")
      .select(
        "id, description, amount, due_date, status, paid_at, asaas_invoice_url, asaas_pix_qrcode, asaas_pix_copypaste, asaas_charge_id, owner_id, enrollment_id, charge_kind",
      )
      .eq("id", data.invoiceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!inv) throw new Error("Cobrança não encontrada");

    const { loadInvoiceIdentity } = await import("@/lib/dojo/invoice-branding.functions");
    const identity = await loadInvoiceIdentity(supabaseAdmin, (inv as any).owner_id);

    // Formas aceitas para o tipo desta cobrança (mensalidade, taxa, venda...), definidas no Financeiro.
    const { loadChargeMethods } = await import("@/lib/dojo/charge-methods.server");
    const { methodsForKind } = await import("@/lib/dojo/charge-methods");
    const chargeCfg = await loadChargeMethods(supabaseAdmin, (inv as any).owner_id);
    const codes = new Set<string>(methodsForKind(chargeCfg, (inv as any).charge_kind));

    // Descobre se o AMT Pay está ativo no dojo (subconta aprovada).
    const { getDojoAsaasCredentials } = await import("@/lib/asaas/dojo-credentials.server");
    const { mode } = await getDojoAsaasCredentials((inv as any).owner_id);
    const amtPayLinked = mode === "subaccount";
    const hasCharge = Boolean((inv as any).asaas_charge_id);
    // Só oferece pagamento online quando existe um charge OU o dojo tem
    // AMT Pay ativado (para gerar um novo charge on-demand).
    const amtPayActive = hasCharge || amtPayLinked;

    const planAllowsPix = codes.has("pix");
    const planAllowsCard = codes.has("payment_link");
    const planAllowsBoleto = codes.has("payment_link");

    const allowPix = amtPayActive && planAllowsPix;
    const allowCard = amtPayActive && planAllowsCard;
    const allowBoleto = amtPayActive && planAllowsBoleto;

    // Métodos "offline" para instruções ao pagador quando o online não está
    // disponível (ou como complemento).
    const OFFLINE_LABEL: Record<string, string> = {
      cash: "Dinheiro (presencial)",
      card_machine: "Maquininha de cartão (débito ou crédito)",
      pix: "PIX manual com o dojo",
      payment_link: "Link de pagamento enviado pelo dojo",
    };
    const offlineMethods: Array<{ code: string; label: string }> = [];
    {
      for (const code of codes) {
        // Se o online está desativado ou o método é sempre offline, listamos.
        const isOffline = code === "cash" || code === "card_machine";
        const isOnline = code === "pix" || code === "payment_link" || code === "credit_card" || code === "boleto";
        if (isOffline) offlineMethods.push({ code, label: OFFLINE_LABEL[code] ?? code });
        else if (isOnline && !amtPayActive) {
          offlineMethods.push({
            code,
            label: OFFLINE_LABEL[code] ?? code,
          });
        }
      }
    }

    // PIX direto na chave da academia (qualquer banco), quando não há pagamento
    // online: QR e copia e cola com o valor, e o comprovante enviado aqui dá baixa.
    let nativePix: { copypaste: string; holderName: string; keyType: string; key: string } | null = null;
    if (!amtPayActive && planAllowsPix && (inv as any).status !== "paid") {
      const { data: settings } = await supabaseAdmin
        .from("dojo_payment_settings")
        .select("extras")
        .eq("owner_id", (inv as any).owner_id)
        .maybeSingle();
      const { readNativeBilling } = await import("@/lib/dojo/native-billing.functions");
      const nb = readNativeBilling((settings as any)?.extras?.native_billing);
      if (nb.pix_enabled && nb.pix_key) {
        try {
          const { buildPixBrCode } = await import("@/lib/pix/brcode");
          nativePix = {
            copypaste: buildPixBrCode({
              pixKey: nb.pix_key,
              pixKeyType: nb.pix_key_type,
              merchantName: nb.pix_holder_name || "RECEBEDOR",
              merchantCity: "BRASIL",
              amount: Number((inv as any).amount) || 0,
              txid: String((inv as any).id).replace(/-/g, "").slice(0, 25),
            }),
            holderName: nb.pix_holder_name,
            keyType: nb.pix_key_type,
            key: nb.pix_key,
          };
        } catch {
          nativePix = null;
        }
      }
    }

    return {
      nativePix,
      invoice: {
        id: (inv as any).id,
        description: (inv as any).description,
        amount: Number((inv as any).amount),
        due_date: (inv as any).due_date,
        status: (inv as any).status,
        paid_at: (inv as any).paid_at,
        asaas_invoice_url: (inv as any).asaas_invoice_url,
        pix_qrcode: (inv as any).asaas_pix_qrcode,
        pix_copypaste: (inv as any).asaas_pix_copypaste,
        has_charge: hasCharge,
      },
      identity,
      payment: {
        amtPayActive,
        allowPix,
        allowCard,
        allowBoleto,
        anyOnline: allowPix || allowCard || allowBoleto,
        offlineMethods,
      },
    };
  });
