import assert from "node:assert/strict";
import { test } from "node:test";
import { freteElevado, percentual, porProduto, simular } from "./decisao.ts";

const v = (produtoId: string, venda: number, saldo: number) => ({
  produtoId,
  nome: produtoId,
  venda,
  frete: 0,
  saldo,
});

test("simula frete e desconto em centavos", () => {
  assert.deepEqual(simular({ venda: 10000, saldo: 2500 }, 1100, 10), {
    desconto: 1000,
    resultado: 400,
    maximo: 14,
  });
});

test("venda que já dá prejuízo não tem desconto possível", () => {
  const r = simular({ venda: 3990, saldo: -867 }, 0, 10);
  assert.equal(r.resultado, -1266);
  assert.equal(r.maximo, null);
});

test("o desconto máximo nunca dá prejuízo, e um ponto a mais dá", () => {
  for (let venda = 990; venda < 30000; venda += 737)
    for (let saldo = 0; saldo < venda; saldo += 311) {
      const { maximo } = simular({ venda, saldo }, 0, 0);
      assert.ok(maximo !== null);
      assert.ok(simular({ venda, saldo }, 0, maximo).resultado >= 0);
      if (maximo < 100) assert.ok(simular({ venda, saldo }, 0, maximo + 1).resultado < 0);
    }
});

test("agrupa por produto, pior margem primeiro, sem perder pedido nem centavo", () => {
  const r = porProduto([v("a", 1000, 300), v("b", 1000, -50), v("a", 1000, -100), v("b", 500, 20)]);
  assert.deepEqual(
    r.map((x) => [x.produtoId, x.pedidos, x.negativos, x.receita, x.saldo]),
    [
      ["b", 2, 1, 1500, -30],
      ["a", 2, 1, 2000, 200],
    ],
  );
});

test("alerta de frete começa exatamente em 30%", () => {
  assert.equal(freteElevado({ venda: 1000, frete: 300 }), true);
  assert.equal(freteElevado({ venda: 1000, frete: 299 }), false);
  assert.equal(percentual(1890, 3990), 47.4);
  assert.equal(percentual(10, 0), null);
});
