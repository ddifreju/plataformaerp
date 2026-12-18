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
  fluxo: ReturnType<typeof useFluxo>;
  aba: number;
  go: (p:string)=>void;
  resumo: Record<string,string>;
  titulos: Row[];
  baixos: number;
};
export function useFluxo(){
  const [id, setId] = useState("");
  const [frete, setFrete] = useState(0);
  const [desconto, setDesconto] = useState(10);
  const [etapa, setEtapa] = useState(0);
  const [nota, setNota] = useState("");
  const [comprovante, setComprovante] = useState(false);
  return {id,setId,frete,setFrete,desconto,setDesconto,etapa,setEtapa,nota,setNota,comprovante,setComprovante};
}
const CUSTOS = ["preco", "frete", "custo_unitario", "comissao", "imposto", "ads", "embalagem", "desconto"];
const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR")}%`);
export default function Decisao({ pedidos, produto, resultado, aba, fluxo, go, resumo, titulos, baixos }:Props) {
  const {id,setId,frete,setFrete,desconto,setDesconto,etapa,setEtapa,nota,setNota,comprovante,setComprovante}=fluxo;
  const [copia, setCopia] = useState<"" | "ok" | "falhou">("");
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

  const grupos = new Map<string, {v:number; n:number}>();
  for (const x of dados) {
    const canal = str(x.o.canal) || "Sem canal";
    const g = grupos.get(canal) ?? {v:0,n:0};
    grupos.set(canal,{v:g.v+x.venda,n:g.n+1});
  }
  const canais = [...grupos].sort((a,b)=>b[1].v-a[1].v);
  const soma = (k:string) => dados.reduce((t,x)=>t+cents(x.o[k]),0);
  const total = dados.reduce((t,x)=>t+x.venda,0);
  const perdas = negativos.reduce((t,x)=>t+x.saldo,0);
  const custos = [
    {nome:"Mercadoria", valor:dados.reduce((t,x)=>t+cents(x.o.custo_unitario)*Number(x.o.quantidade),0), cor:"#265dd8"},
    {nome:"Frete", valor:soma("frete"), cor:"#12a294"},
    {nome:"Comissões", valor:soma("comissao"), cor:"#8860d2"},
    {nome:"Publicidade", valor:soma("ads"), cor:"#eca547"},
    {nome:"Imposto, embalagem e descontos",valor:soma("imposto")+soma("embalagem")+soma("desconto"),cor:"#8fa6c4"}
  ];
  const custo = custos.reduce((t,x)=>t+x.valor,0);
  let pos=0;
  const fatias=custos.map(x=>{const inicio=pos;pos+=100*x.valor/(custo||1);return x.cor+" "+inicio+"% "+pos+"%";});
  const conta=(tipo:string)=>titulos.filter(t=>t.tipo===tipo && t.estado==="ABERTO").reduce((a,t)=>a+cents(t.valor),0);
  const abrir=(i:number)=>{go(["visao","mercado","ia","missao","financeiro"][i]);};
  if (aba===0) return <div className="op-view">
    <style>{`
      .op-view{font-variant-numeric:tabular-nums;color:#182945;--rule:#e2e8f1}
      .op-view .overview{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:white;border:1px solid var(--rule);border-radius:15px;padding:19px 0;margin:0 0 16px}
      .op-view .overview>div{padding:0 18px;border-right:1px solid var(--rule)}
      .op-view .overview>div:last-child{border:0}
      .op-view .overview b{display:block;font-size:clamp(19px,1.8vw,31px);line-height:1.55;letter-spacing:-.04em}
      .op-view small{color:#536882;font-size:12px;display:block}
      .op-view .pair{display:grid;grid-template-columns:1.08fr 1fr;gap:16px;margin-bottom:16px}
      .op-view article{border:1px solid var(--rule);background:white;border-radius:15px;padding:19px;min-width:0}
      .radar-app .op-view h2{font-size:17px;letter-spacing:-.3px;margin:0 0 3px}
      .op-view .spread{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .op-view .track{height:8px;background:#eef3fc;border-radius:6px;overflow:hidden;margin-top:5px}
      .op-view .track i{display:block;height:100%;border-radius:6px;background:#386ee8}
      .op-view .chan{margin-top:15px;font-size:13px}
      .op-view .ringbox{display:flex;align-items:center;gap:18px;margin-top:15px}
      .op-view .ring{width:34%;max-width:145px;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;flex-shrink:0}
      .op-view .hole{width:73%;aspect-ratio:1;background:white;border-radius:50%;display:grid;place-content:center;text-align:center}
      .op-view .legend{flex:1;min-width:0;font-size:12px}
      .op-view .legend .spread{padding:7px 0}
      .op-view .legend b,.op-view .num{white-space:nowrap}
      .op-view .dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
      .op-view .entry{padding:12px 0;border-bottom:1px solid #edf0f4;font-size:13px}
      .op-view .entry:last-child{border:0}
      .op-view .red{color:#b13137}.op-view .green{color:#007664}
      .radar-app .op-view .action{color:#234eb1;background:#eef4ff;border:0;font-size:13px;padding:7px 10px}
      .op-view .action:hover{text-decoration:underline}
      .op-view .flag{margin-top:12px;background:#fff4ee;color:#8a3822;padding:12px;border-radius:10px}
      .op-view details{margin:10px 0 16px}.op-view summary{cursor:pointer;color:#34578b}
      @media(max-width:1100px){.op-view .pair{grid-template-columns:1fr}.op-view .overview{grid-template-columns:1fr 1fr;gap:16px 0}}
      @media(max-width:540px){.op-view .ringbox{display:block}.op-view .ring{margin:auto}.op-view .overview>div{padding:0 9px}.op-view .overview b{font-size:17px}.op-view .entry{flex-wrap:wrap}}
    `}</style>
    <div className="overview">
      <div>Receita registrada<b>{centMoney(cents(resumo.bruto))}</b><small>Acumulado da loja</small></div>
      <div>Resultado gerencial<b className={cents(resumo.resultado)<0?"red":"green"}>{centMoney(cents(resumo.resultado))}</b><small>Inclui despesas lançadas</small></div>
      <div>A receber<b>{centMoney(conta("RECEBER"))}</b><small>Títulos em aberto</small></div>
      <div>A pagar<b>{centMoney(conta("PAGAR"))}</b><small>Títulos em aberto</small></div>
    </div>
    <div className="pair">
      <article><div className="spread"><h2>Vendas por canal</h2><button className="action" onClick={()=>go("pedidos")}>Pedidos →</button></div>
        <small>{dados.length} pedidos analisados · Ticket médio {centMoney(Math.round(total/dados.length))}</small>
        {canais.map(([canal,g])=><div className="chan" key={canal}><div className="spread"><span>{canal} · {g.n}</span><b>{centMoney(g.v)}</b></div><div className="track"><i style={{width:100*g.v/canais[0][1].v+"%"}}/></div></div>)}
      </article>
      <article><div className="spread"><h2>Custos das vendas</h2><button className="action" onClick={()=>abrir(4)}>Financeiro →</button></div>
        <small>{centMoney(custo)} sobre {centMoney(total)} em vendas analisadas</small>
        <div className="ringbox"><div className="ring" style={{background:custo>0?"conic-gradient("+fatias.join(",")+")":"#edf1f8"}}><div className="hole"><strong>{pct(percentual(custo,total))}</strong><small>das vendas</small></div></div>
        <div className="legend">{custos.map(x=><div className="spread" key={x.nome}><span><i className="dot" style={{background:x.cor}}/>{x.nome}</span><b>{centMoney(x.valor)}</b></div>)}</div></div>
      </article>
    </div>
    <div className="pair"><article><h2>Margem por produto</h2><small>Menores margens primeiro · Selecione para testar uma oferta</small>
      {produtos.slice(0,5).map(x=><div className="spread entry" key={x.produtoId}><span>{x.nome}<small>{x.pedidos} pedidos · {x.negativos} com prejuízo</small></span>
       <b className={x.saldo<0?"red num":"green num"}>{pct(percentual(x.saldo,x.receita))}</b>
       <button className="action" onClick={()=>{escolher(str(dados.find(d=>d.produtoId===x.produtoId)?.o.id));abrir(1);}}>Simular</button></div>)}
    </article><article><h2>Prioridades</h2>
    <div className="flag spread"><div><strong>{negativos.length} vendas com prejuízo</strong><div>Perda somada de {centMoney(Math.abs(perdas))}</div></div>
    <button className="action" onClick={()=>{escolher(str(dados[0].o.id));abrir(2);}}>Radar AI →</button></div>
    <div className="spread entry"><span>{dados.filter(freteElevado).length} pedidos com frete elevado<small>Alerta de {ALERTA_FRETE}% da venda · conferir a tarifa</small></span><button className="action" onClick={()=>{escolher(str((dados.find(freteElevado)??p).o.id));abrir(1);}}>Mercado →</button></div>
    <div className="spread entry"><span>{baixos} produtos no estoque mínimo<small>Estoque a custo · {centMoney(cents(resumo.estoque))}</small></span><button className="action" onClick={()=>go("estoque")}>Estoque →</button></div>
    <div className="spread entry"><span>Devolução sem pedido identificado<small>Exercício separado · R$ 35,00</small></span><button className="action" onClick={()=>abrir(4)}>Investigar →</button></div>
    <div className="spread entry"><span>Revisão da oferta<small>{etapa<4?"Próxima conferência · "+tarefas[etapa][0]:"Conferências concluídas"}</small></span><button className="action" onClick={()=>abrir(3)}>Ações →</button></div>
    </article></div>
    <details><summary>Como os valores foram calculados?</summary>Os totais no topo vêm do financeiro da loja. Gráficos e margens usam pedidos carregados com custo completo, antes das despesas gerais. Excluídos: {pedidos.length-ativos.length} cancelados ou devolvidos e {semDados} incompletos. O alerta de frete não comprova erro. Dados fictícios sem conciliação bancária.</details>
  </div>;
  return (
    <section className="rd-card rd-decisao">
      <div style={{padding:"16px 20px 0"}}>
        <small>DADOS DE EXEMPLO · SEM GRAVAÇÃO</small>
        <h2>{["","Simular promoção","Revisar uma oferta com IA","Responsáveis pela revisão","Devolução sem pedido identificado"][aba]}</h2>
      </div>
      <div className="rd-decisao-corpo">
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

        {aba === 1 && (<>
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
          </>)}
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
            <button type="button" className="primary" onClick={() => abrir(2)}>
              Consultar o Radar AI →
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
              Você escolhe se quer consultar uma IA externa. Os valores são fictícios e a troca é manual.
            </p>
            <button type="button" className="primary" onClick={() => abrir(3)}>
              Ver próximas ações →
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
              <button type="button" onClick={() => abrir(4)}>
                Investigar devolução no Financeiro →
              </button>
            </div>
            <p className="rd-decisao-nota">
              Fila simulada: ninguém é avisado e nada é publicado. Recarregar a página descarta o ensaio.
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
