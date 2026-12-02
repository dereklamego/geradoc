// Conteúdo de exemplo do talão vivo da landing. Empresa, cliente e preços são
// fictícios e servem só para mostrar o documento preenchido.

export type DocType = "orcamento" | "os" | "recibo";
export type PlanPreview = "gratuito" | "profissional";

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
}

export interface LineItem extends CatalogItem {
  qty: number;
}

export const DOC_TYPES: { id: DocType; label: string; short: string; title: string; number: number }[] = [
  { id: "orcamento", label: "Orçamento", short: "Orçamento", title: "Orçamento", number: 42 },
  { id: "os", label: "Ordem de serviço", short: "OS", title: "Ordem de serviço", number: 17 },
  { id: "recibo", label: "Recibo", short: "Recibo", title: "Recibo", number: 31 },
];

export const CATALOG: CatalogItem[] = [
  { id: "disjuntor", name: "Troca de disjuntor", price: 120 },
  { id: "tomada", name: "Instalação de tomada 20A", price: 45 },
  { id: "chuveiro", name: "Instalação de chuveiro", price: 90 },
  { id: "luminaria", name: "Instalação de luminária", price: 60 },
  { id: "visita", name: "Visita técnica", price: 80 },
];

export const START_ITEMS: LineItem[] = [
  { ...CATALOG[0], qty: 1 },
  { ...CATALOG[1], qty: 3 },
];

export const COMPANY = {
  name: "Elétrica Ramos",
  doc: "CNPJ 12.345.678/0001-90",
  phone: "(11) 98765-4321",
  address: "Rua das Palmeiras, 120, São Paulo/SP",
};

export const CLIENT = {
  name: "Mariana Costa",
  phone: "(11) 91234-5678",
  address: "Rua Augusta, 850, ap. 32, São Paulo/SP",
};

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const money = (n: number) => brl.format(n);

export const docTitle = (t: DocType) => DOC_TYPES.find((d) => d.id === t)!;
