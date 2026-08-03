export type BudgetCatalogSeedItem = {
  description: string;
  unitPrice: number;
};

/** Valores de referência de mercado (BRL) para seed inicial do catálogo. */
export const BUDGET_CATALOG_DEFAULTS: BudgetCatalogSeedItem[] = [
  { description: "Janela de correr 2 folhas (1,20x1,20m)", unitPrice: 980 },
  { description: "Janela de correr 2 folhas (1,50x1,20m)", unitPrice: 1180 },
  { description: "Janela de correr 4 folhas (2,00x1,20m)", unitPrice: 1850 },
  { description: "Janela maxim-ar (0,60x0,60m)", unitPrice: 420 },
  { description: "Janela maxim-ar (0,80x0,80m)", unitPrice: 560 },
  { description: "Janela basculante (0,80x0,50m)", unitPrice: 480 },
  { description: "Janela projetante (1,00x1,00m)", unitPrice: 720 },
  { description: "Janela fixa com vidro (1,00x1,00m)", unitPrice: 580 },
  { description: "Veneziana de alumínio (1,20x1,20m)", unitPrice: 890 },
  { description: "Veneziana de alumínio (1,50x1,20m)", unitPrice: 1050 },
  { description: "Porta de abrir alumínio (0,80x2,10m)", unitPrice: 1650 },
  { description: "Porta de abrir alumínio (0,90x2,10m)", unitPrice: 1850 },
  { description: "Porta de giro com vidro (0,90x2,10m)", unitPrice: 2100 },
  { description: "Porta de correr 2 folhas (1,50x2,10m)", unitPrice: 2400 },
  { description: "Porta de correr 4 folhas (2,40x2,10m)", unitPrice: 3800 },
  { description: "Porta pivotante de alumínio (1,00x2,20m)", unitPrice: 3200 },
  { description: "Porta balcão 2 folhas (1,80x2,10m)", unitPrice: 2900 },
  { description: "Porta balcão 4 folhas (2,80x2,10m)", unitPrice: 4200 },
  { description: "Porta social com bandeira (0,90x2,40m)", unitPrice: 2450 },
  { description: "Porta de enrolar alumínio (2,50x2,50m)", unitPrice: 4500 },
  { description: "Porta de enrolar alumínio (3,00x3,00m)", unitPrice: 5800 },
  { description: "Box de banheiro 2 folhas (1,20x1,90m)", unitPrice: 980 },
  { description: "Box de banheiro de canto (0,90x0,90x1,90m)", unitPrice: 1250 },
  { description: "Persiana de alumínio (1,20x1,50m)", unitPrice: 650 },
  { description: "Guarda-corpo de alumínio (por metro linear)", unitPrice: 350 },
  { description: "Peitoril de alumínio (por metro linear)", unitPrice: 85 },
  { description: "Pingadeira de alumínio (por metro linear)", unitPrice: 55 },
  { description: "Tela mosquiteira (por m²)", unitPrice: 95 },
  { description: "Vidro temperado 8mm (por m²)", unitPrice: 280 },
  { description: "Vidro laminado 8mm (por m²)", unitPrice: 360 },
  { description: "Fechadura multiponto para porta de alumínio", unitPrice: 320 },
  { description: "Maçaneta para porta de alumínio", unitPrice: 95 },
  { description: "Dobradiça para porta de alumínio (par)", unitPrice: 65 },
  { description: "Trilho inferior para porta de correr (por metro)", unitPrice: 75 },
  { description: "Kit roldanas para porta de correr", unitPrice: 140 },
];
