// Link do selo "Desenvolvido pela AMT Sistemas" (divulgação orgânica, 22/12/2026). Cada lugar leva a própria UTM
// (utm_medium=selo), contada no site da AMT Sistemas em /admin › Visitas.

export type MadeByAmtSource =
  | "dojo-site"
  | "dojo-site-academia"
  | "dojo-ferramentas"
  | "dojo-painel"
  | "dojo-app-aluno"
  | "dojo-pagamento"
  | "dojo-parceiro";

export function amtSistemasUrl(source: MadeByAmtSource): string {
  return `https://amtsistemas.com.br/?utm_source=${source}&utm_medium=selo&utm_campaign=feito-pela-amt`;
}
