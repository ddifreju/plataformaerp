// Contas do painel "Decisões da loja" (demonstração). Tudo em centavos inteiros: dinheiro nunca
// é fração. Os demais custos (comissão, imposto, Ads) ficam constantes na simulação.

export type Venda = {
  produtoId: string;
  nome: string;
  venda: number;
  frete: number;
  saldo: number;
};

export type ResumoProduto = {
  produtoId: string;
  nome: string;
  pedidos: number;
  negativos: number;
  receita: number;
  saldo: number;
};

/** Frete a partir deste percentual da venda acende o alerta (limite de exemplo). */
export const ALERTA_FRETE = 30;

export function freteElevado(v: { venda: number; frete: number }) {
  return v.frete * 100 >= ALERTA_FRETE * v.venda;
}

/** Percentual com uma casa; sem receita não há margem a mostrar. */
export function percentual(parte: number, total: number): number | null {
  return total > 0 ? Math.round((1000 * parte) / total) / 10 : null;
}

/** Resultado por produto, do que menos sobra para o que mais sobra. */
export function porProduto(vendas: Venda[]): ResumoProduto[] {
  const mapa = new Map<string, ResumoProduto>();
  for (const v of vendas) {
    const r = mapa.get(v.produtoId) ?? {
      produtoId: v.produtoId,
      nome: v.nome,
      pedidos: 0,
      negativos: 0,
      receita: 0,
      saldo: 0,
    };
    r.pedidos += 1;
    if (v.saldo < 0) r.negativos += 1;
    r.receita += v.venda;
    r.saldo += v.saldo;
    mapa.set(v.produtoId, r);
  }
  return [...mapa.values()].sort(
    (a, b) => a.saldo / a.receita - b.saldo / b.receita || a.nome.localeCompare(b.nome),
  );
}

export function simular(
  v: { venda: number; saldo: number },
  freteExtra: number,
  descontoPct: number,
) {
  const desconto = Math.round((v.venda * descontoPct) / 100);
  const antes = v.saldo - freteExtra;
  // Maior desconto inteiro que ainda não dá prejuízo. null: já há prejuízo sem desconto.
  let maximo: number | null = null;
  if (antes >= 0) {
    maximo = Math.min(100, Math.ceil((antes * 100) / v.venda));
    while (maximo > 0 && Math.round((v.venda * maximo) / 100) > antes) maximo -= 1;
  }
  return { desconto, resultado: antes - desconto, maximo };
}
