"use client";

// Decisões da loja: demonstração de ponta a ponta (achar a venda que perde dinheiro, simular a
// promoção, ouvir a IA da lojista, passar para a equipe). Só na empresa de demonstração. Nada é
// gravado, nenhum pedido muda e nenhum provedor de IA é chamado: a troca com a IA é manual.

import { useState } from "react";
import { ALERTA_FRETE, freteElevado, percentual, porProduto, simular } from "@/lib/decisao";
import { cents, centMoney, str, type Row } from "./ui";

type Props = {
  pedidos: Row[];
  produto: (id: unknown) => Row | undefined;
  resultado: (pedido: Row) => number;
  abrirIA?: boolean;
};

const CUSTOS = ["preco", "frete", "custo_unitario", "comissao", "imposto", "ads", "embalagem", "desconto"];
const ABAS = [
  ["Diagnóstico", "Quais vendas merecem revisão hoje?"],
  ["Simular promoção", "Posso dar desconto nesta venda?"],
  ["Minha IA", "O que a sua IA acha desta conta?"],
  ["Equipe", "Quem faz o quê agora?"],
  ["Ajuste sem código", "E quando o débito vem sem o pedido?"],
];

const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR")}%`);

export default function Decisao({ pedidos, produto, resultado, abrirIA = false }: Props) {
  const [aba, setAba] = useState(abrirIA ? 2 : 0);
  const [id, setId] = useState("");
  const [frete, setFrete] = useState(0);
  const [desconto, setDesconto] = useState(10);
  const [etapa, setEtapa] = useState(0);
  const [nota, setNota] = useState("");
  const [copia, setCopia] = useState<"" | "ok" | "falhou">("");
  const [comprovante, setComprovante] = useState(false);

  const ativos = pedidos.filter((o) => !["CANCELADO", "DEVOLVIDO"].includes(str(o.estado)));
  // Pedido sem algum custo fica de fora (e é contado na tela) em vez de virar zero.
  const dados = ativos
    .flatMap((o) => {
      const venda = cents(o.preco) * Number(o.quantidade);
      const saldo = resultado(o);
      const completo = CUSTOS.every((k) => str(o[k]).trim() && Number.isSafeInteger(cents(o[k])));
      if (!str(o.id) || !completo || !Number.isSafeInteger(venda) || venda <= 0) return [];
      if (!Number.isSafeInteger(saldo)) return [];
      return [
        {
          o,
          venda,
          saldo,
          frete: cents(o.frete),
          produtoId: str(o.produto_id),
          nome: str(produto(o.produto_id)?.nome) || "Produto sem nome",
        },
      ];
    })
    .sort((a, b) => a.saldo - b.saldo);
  const p = dados.find((x) => str(x.o.id) === id) ?? dados[0];
  if (!p)
    return (
      <section className="rd-card">
        <h2>Decisões da loja</h2>
        <p>Nenhum pedido com todos os custos preenchidos. Carregue os dados de exemplo para simular.</p>
      </section>
    );

  const semDados = ativos.length - dados.length;
  const negativos = dados.filter((x) => x.saldo < 0);
  const produtos = porProduto(dados);
  const par = dados
    .filter(
      (x) =>
        x.o.id !== p.o.id &&
        x.produtoId === p.produtoId &&
        x.o.canal === p.o.canal &&
        x.venda === p.venda &&
        x.o.quantidade === p.o.quantidade,
    )
    .at(-1);
  const ads = cents(p.o.ads);
  const mercadoria = cents(p.o.custo_unitario) * Number(p.o.quantidade);
  const extra = frete * 100;
  const s = simular(p, extra, desconto);
  const perde = s.resultado < 0;

  const pergunta = [
    `Analise apenas este cenário fictício. Valores por pedido: receita ${centMoney(p.venda)}, mercadoria ${centMoney(mercadoria)}, comissão ${centMoney(cents(p.o.comissao))}, frete ${centMoney(p.frete)}, imposto ${centMoney(cents(p.o.imposto))}, publicidade ${centMoney(ads)}, embalagem ${centMoney(cents(p.o.embalagem))}, desconto já registrado ${centMoney(cents(p.o.desconto))}.`,
    `Para uma venda futura igual, some ${centMoney(extra)} ao frete e desconte mais ${desconto}% da receita original. Mantenha os demais custos.`,
    "Calcule o resultado original e o simulado. Separe risco de cobrança comprovada. Em até 80 palavras, indique uma verificação para expedição, financeiro e marketing. Não invente dados.",
  ].join(" ");

  function reiniciar() {
    setNota("");
    setEtapa(0);
    setCopia("");
  }
  function escolher(novo: string) {
    setId(novo);
    reiniciar();
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(pergunta);
      setCopia("ok");
    } catch {
      setCopia("falhou");
    }
  }

  const tarefas = [
    ["Expedição", "Conferir peso e medidas da embalagem: é o que define o frete cobrado."],
    ["Financeiro", "Comparar a tarifa da data com o lançamento do canal. Sem comprovante, fica em revisão."],
    [
      "Marketing",
      perde
        ? "Segurar o desconto e rever o preço antes de anunciar."
        : "Conferir estoque e margem mínima antes de propor um teste limitado.",
    ],
    ["Gestão", "Definir quem acompanha os próximos cinco pedidos e reabrir o caso se a margem cair."],
  ];
  const memoria: [string, number][] = [
    ["Receita", p.venda],
    ["Mercadoria", -mercadoria],
    ["Comissão", -cents(p.o.comissao)],
    ["Frete", -p.frete],
    ["Imposto", -cents(p.o.imposto)],
    ["Publicidade", -ads],
    ["Embalagem", -cents(p.o.embalagem)],
    ["Desconto", -cents(p.o.desconto)],
    ["Resultado", p.saldo],
  ];

  return (
    <section className="rd-card rd-decisao">
      <div className="rd-decisao-topo">
        <small>RADAR AI · DADOS FICTÍCIOS</small>
        <h2>{aba === 0 && !negativos.length ? "Como está a margem dos pedidos?" : ABAS[aba][1]}</h2>
        <span>
          {dados.length} pedidos analisados
          {semDados > 0 && ` · ${semDados} de fora por falta de custo`} · nada é gravado
        </span>
      </div>
      <div className="rd-decisao-corpo">
        <div className="rd-decisao-acoes rd-decisao-abas">
          {ABAS.map(([nome], i) => (
            <button
              type="button"
              key={nome}
              aria-pressed={aba === i}
              className={aba === i ? "primary" : ""}
              onClick={() => setAba(i)}
            >
              {nome}
            </button>
          ))}
        </div>

        {aba === 0 && (
          <>
            <div className="rd-decisao-numeros">
              <div>
                Vendas com prejuízo<b className={negativos.length ? "ruim" : "bom"}>{negativos.length}</b>
              </div>
              <div>
                Soma das perdas
                <b className={negativos.length ? "ruim" : "bom"}>
                  {centMoney(negativos.reduce((a, x) => a + x.saldo, 0))}
                </b>
              </div>
              <div>
                Frete acima do alerta ({ALERTA_FRETE}%)<b>{dados.filter(freteElevado).length}</b>
              </div>
            </div>
            <h3>Produtos que menos deixam margem</h3>
            {produtos.slice(0, 4).map((x) => (
              <div className="rd-decisao-linha" key={x.produtoId}>
                <span>
                  <strong>{x.nome}</strong>
                  <small>
                    {x.pedidos} {x.pedidos === 1 ? "pedido" : "pedidos"} · {x.negativos} com prejuízo ·
                    margem {pct(percentual(x.saldo, x.receita))}
                  </small>
                </span>
                <b className={x.saldo < 0 ? "ruim" : ""}>{centMoney(x.saldo)}</b>
                <button
                  type="button"
                  aria-label={`Ver a pior venda de ${x.nome}`}
                  onClick={() =>
                    escolher(str(dados.find((d) => d.produtoId === x.produtoId)?.o.id))
                  }
                >
                  Ver pior venda
                </button>
              </div>
            ))}
          </>
        )}

        {aba !== 4 && (
          <label className="rd-decisao-pedido">
            Pedido em análise
            <select value={str(p.o.id)} onChange={(e) => escolher(e.target.value)}>
              {dados.map((x) => (
                <option key={str(x.o.id)} value={str(x.o.id)}>
                  {centMoney(x.saldo)} · {str(x.o.numero)} · {x.nome} · {str(x.o.canal)}
                </option>
              ))}
            </select>
          </label>
        )}

        {aba === 0 && (
          <>
            <div className="rd-decisao-aviso">
              <strong>
                {p.saldo < 0 ? "Esta venda perdeu " : "Esta venda deixou "}
                {centMoney(Math.abs(p.saldo))}.
              </strong>{" "}
              O frete foi {centMoney(p.frete)} em uma venda de {centMoney(p.venda)} (
              {pct(percentual(p.frete, p.venda))}).{" "}
              {freteElevado(p)
                ? "Vale conferir pacote, tarifa e preço. O alerta é um sinal, não prova de cobrança errada."
                : "O frete está abaixo do alerta."}
              {ads > 0 && p.saldo < 0 && (
                <p>
                  {p.saldo + ads < 0
                    ? `Mesmo sem a publicidade, ainda faltariam ${centMoney(-p.saldo - ads)}. O problema não é só o anúncio.`
                    : `Sem a publicidade, sobrariam ${centMoney(p.saldo + ads)}.`}
                </p>
              )}
            </div>
            {par && (
              <div className="rd-decisao-linha">
                <span>
                  <strong>Venda parecida: {str(par.o.numero)}</strong>
                  <small>
                    Mesmo produto, canal, quantidade e preço. Publicidade de {centMoney(ads)} aqui e{" "}
                    {centMoney(cents(par.o.ads))} nela.
                  </small>
                </span>
                <b className={par.saldo < 0 ? "ruim" : ""}>{centMoney(par.saldo)}</b>
                <button type="button" onClick={() => escolher(str(par.o.id))}>
                  Comparar
                </button>
              </div>
            )}
            <details>
              <summary>Como cheguei nesse número</summary>
              {memoria.map(([k, v]) => (
                <div className="rd-decisao-linha" key={k}>
                  <span>{k}</span>
                  <b>{centMoney(v || 0)}</b>
                </div>
              ))}
            </details>
            <p className="rd-decisao-nota">
              Cancelados e devolvidos ficam de fora. Resultado gerencial, antes das despesas gerais da
              empresa.
            </p>
            <button type="button" className="primary" onClick={() => setAba(1)}>
              Simular uma promoção →
            </button>
          </>
        )}

        {aba === 1 && (
          <>
            <div className="rd-decisao-numeros">
              <label>
                Se o frete subir<b>{centMoney(extra)}</b>
                <input
                  type="range"
                  min="0"
                  max="40"
                  value={frete}
                  onChange={(e) => {
                    setFrete(+e.target.value);
                    reiniciar();
                  }}
                />
              </label>
              <label>
                E eu der de desconto<b>{desconto}%</b>
                <input
                  type="range"
                  min="0"
                  max="30"
                  value={desconto}
                  onChange={(e) => {
                    setDesconto(+e.target.value);
                    reiniciar();
                  }}
                />
              </label>
              <div aria-live="polite">
                {perde ? "Prejuízo por venda" : "Sobra por venda"}
                <b className={perde ? "ruim" : "bom"}>{centMoney(s.resultado)}</b>
                <small>
                  {s.maximo === null
                    ? "Já perde dinheiro sem desconto"
                    : `Desconto máximo sem prejuízo: ${s.maximo}%`}
                </small>
              </div>
            </div>
            <div className="rd-decisao-aviso">
              {centMoney(p.saldo)} − {centMoney(extra)} de frete − {centMoney(s.desconto)} de desconto ={" "}
              <b>{centMoney(s.resultado)}</b>.{" "}
              {perde ? "Reveja a oferta antes de anunciar." : "Compare com a sua meta e confira o estoque."}
            </div>
            <p className="rd-decisao-nota">
              Hipótese para uma nova venda igual. Comissão, imposto e os demais custos ficam como estão. O
              pedido original não muda.
            </p>
            <button type="button" className="primary" onClick={() => setAba(2)}>
              Comparar com minha IA →
            </button>
          </>
        )}

        {aba === 2 && (
          <>
            <div className="rd-decisao-aviso">
              Conta do Radar: <b>{centMoney(p.saldo)}</b> hoje e <b>{centMoney(s.resultado)}</b> com{" "}
              {extra > 0 && `${centMoney(extra)} a mais de frete e `}
              {desconto}% de desconto. Leve a pergunta pronta para a IA que você
              já usa e traga a resposta de volta.
            </div>
            <textarea
              aria-label="Pergunta com valores de demonstração"
              rows={6}
              readOnly
              value={pergunta}
              onFocus={(e) => e.target.select()}
            />
            <div className="rd-decisao-acoes">
              <button type="button" onClick={copiar}>
                {copia === "ok" ? "✓ Pergunta copiada" : "Copiar pergunta"}
              </button>
              <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">
                Abrir ChatGPT ↗
              </a>
              <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">
                Abrir Claude ↗
              </a>
            </div>
            {copia === "falhou" && (
              <p role="alert">Não consegui copiar. Clique no texto e use Ctrl+C.</p>
            )}
            <textarea
              aria-label="Resposta da IA"
              rows={3}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Cole aqui a resposta da sua IA (opcional)"
            />
            <p className="rd-decisao-nota">
              A troca é manual: o Radar não envia nada para esses serviços. Confira a resposta antes de agir.
            </p>
            <button type="button" className="primary" onClick={() => setAba(3)}>
              Passar para a equipe →
            </button>
          </>
        )}

        {aba === 3 && (
          <>
            <div className="rd-decisao-aviso">
              Com {desconto}% de desconto, {perde ? "a venda perde" : "sobram"}{" "}
              <b>{centMoney(Math.abs(s.resultado))}</b>.{" "}
              {perde ? "Recomendação: não liberar o desconto." : "Validar margem e estoque antes de testar."}
            </div>
            {nota.trim() && (
              <details>
                <summary>Resposta da sua IA</summary>
                <p className="rd-decisao-parecer">{nota}</p>
              </details>
            )}
            {tarefas.map(([area, tarefa], i) => (
              <div key={area} className="rd-decisao-linha">
                <span>
                  <strong>{area}</strong>
                  <small>{tarefa}</small>
                </span>
                <b className={i < etapa ? "bom" : i === etapa ? "vez" : "espera"}>
                  {i < etapa ? "✓ Conferido" : i === etapa ? "É a vez" : "Aguarda"}
                </b>
              </div>
            ))}
            {etapa === tarefas.length && (
              <p role="status">
                <strong>Todos conferiram.</strong> A decisão fica com a gestora.
              </p>
            )}
            <div className="rd-decisao-acoes">
              <button
                type="button"
                className="primary"
                onClick={() => setEtapa((etapa + 1) % (tarefas.length + 1))}
              >
                {etapa === tarefas.length ? "Repetir" : `Simular conferência: ${tarefas[etapa][0]}`}
              </button>
              <button type="button" onClick={() => setAba(4)}>
                Ver ajuste sem código →
              </button>
            </div>
            <p className="rd-decisao-nota">
              Fila simulada: ninguém é avisado e nada é publicado. Sair da tela descarta o ensaio.
            </p>
          </>
        )}

        {aba === 4 && (
          <>
            <p>
              Exemplo à parte dos pedidos da loja: duas vendas iguais e, dias depois, um débito de{" "}
              {centMoney(3500)} que não diz de qual venda veio.
            </p>
            <div className="rd-decisao-numeros">
              <div>
                Venda A<b>{centMoney(12000)}</b>
              </div>
              <div>
                Venda B<b>{centMoney(12000 - (comprovante ? 3500 : 0))}</b>
                {comprovante && <small>já com o débito</small>}
              </div>
              <div>
                Débito sem código<b>{comprovante ? "Identificado" : centMoney(-3500)}</b>
              </div>
              <div>
                Saldo das duas<b>{centMoney(20500)}</b>
              </div>
            </div>
            <div className="rd-decisao-aviso" aria-live="polite">
              {comprovante
                ? "O comprovante fictício mostra que o débito é da venda B. O saldo continua o mesmo: o valor não é descontado duas vezes."
                : "Não dá para saber se o débito é da venda A ou da B. O Radar registra uma vez, não chuta e pede o comprovante."}
            </div>
            <button type="button" onClick={() => setComprovante(!comprovante)}>
              {comprovante ? "Recomeçar" : "Simular chegada do comprovante"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
