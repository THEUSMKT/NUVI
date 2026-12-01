const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../docs/assets/motor.js");

const base = (extra) => Object.assign({
  criadoEm: "2026-12-01", saldo: 100000, gastos: [],
  rendas: [{ id: "r", nome: "Salário", valor: 220000, freq: "mensal", dia: 5, resolvidas: [] }],
  contas: [{ id: "luz", nome: "Luz", valor: 20000, tipo: "mensal", dia: 3, inicio: "2026-12-03", pagas: [] }]
}, extra);

test("quanto dá por dia até o salário", () => {
  const r = M.resumo(base(), "2026-12-01");
  assert.equal(r.proxima.data, "2026-12-05");
  assert.equal(r.dias, 4);                    // 1,2,3,4
  assert.equal(r.totalAVencer, 20000);
  assert.equal(r.porDia, 20000);              // (1000 - 200) / 4
  assert.equal(r.clima, "sol");
});

test("gastar hoje não muda o limite do dia, só o que resta", () => {
  const e = base({ saldo: 95000, gastos: [{ valor: 5000, data: "2026-12-01" }] });
  const r = M.resumo(e, "2026-12-01");
  assert.equal(r.porDia, 20000);
  assert.equal(r.restaHoje, 15000);
});

test("pagar uma conta não muda o limite do dia", () => {
  const e = base();
  e.saldo -= 20000; e.contas[0].pagas.push("2026-12-03");
  assert.equal(M.resumo(e, "2026-12-01").porDia, 20000);
});

test("tempestade quando as contas passam do que há", () => {
  const e = base({ saldo: 15000 });
  const r = M.resumo(e, "2026-12-01");
  assert.equal(r.clima, "tempestade");
  assert.equal(r.falta, 5000);
  assert.equal(r.diaDaFalta, "2026-12-03");
  assert.equal(r.porDia, 0);
});

test("chuva quando o ritmo de gasto vai estourar antes do salário", () => {
  const gastos = [1, 2, 3, 4, 5, 6].map((d) => ({ valor: 10000, data: "2026-11-0" + d }));
  const e = base({ criadoEm: "2026-11-01", saldo: 30000, contas: [], gastos });
  const r = M.resumo(e, "2026-11-07");        // salário dia 5 já passou, próximo 05/12
  assert.ok(r.media > 0);
  assert.equal(r.clima, "chuva");
});

test("dia 31 em mês curto", () => {
  assert.equal(M.noMes(2027, 1, 31), "2027-02-28");
  const c = { id: "a", nome: "x", valor: 1, tipo: "mensal", dia: 31, inicio: "2027-01-31", pagas: [] };
  assert.deepEqual(M.ocorrenciasConta(c, "2027-01-01", "2027-04-30").map((o) => o.data),
    ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
});

test("parcelada para na última parcela", () => {
  const c = { id: "p", nome: "TV", valor: 100, tipo: "parcelada", dia: 10, inicio: "2026-12-10", total: 5, jaPagas: 3, pagas: [] };
  const o = M.ocorrenciasConta(c, "2026-12-01", "2027-12-31");
  assert.deepEqual(o.map((x) => x.parcela), [4, 5]);
});

test("quinzenal e semanal", () => {
  const q = M.ocorrenciasRenda({ valor: 1, freq: "quinzenal", dia: 5, dia2: 20 }, "2026-12-01", "2027-01-10");
  assert.deepEqual(q.map((x) => x.data), ["2026-12-05", "2026-12-20", "2027-01-05"]);
  const s = M.ocorrenciasRenda({ valor: 1, freq: "semanal", semana: 5 }, "2026-12-01", "2026-12-20");
  assert.deepEqual(s.map((x) => x.data), ["2026-12-04", "2026-12-11", "2026-12-18"]);
});

test("salário do dia ainda não confirmado entra como esperado e não conta duas vezes", () => {
  const e = base({ saldo: 1000, contas: [] });
  const antes = M.resumo(e, "2026-12-05");
  assert.equal(antes.esperadoHoje, 220000);
  assert.equal(M.paraConfirmar(e, "2026-12-05").length, 1);
  e.saldo += 220000; e.rendas[0].resolvidas.push("2026-12-05");
  const depois = M.resumo(e, "2026-12-05");
  assert.equal(depois.porDia, antes.porDia);
  assert.equal(M.projecao(e, "2026-12-05", 1)[0].saldo, 221000);
});

test("sem renda fixa olha 15 dias", () => {
  const e = base({ rendas: [{ id: "r", valor: 0, freq: "varia" }], contas: [], saldo: 30000 });
  const r = M.resumo(e, "2026-12-01");
  assert.equal(r.dias, 15);
  assert.equal(r.porDia, 2000);
});

test("posso comprar", () => {
  assert.equal(M.simular(base(), "2026-12-01", 1000, 1).veredito, "cabe");
  assert.equal(M.simular(base(), "2026-12-01", 200000, 1).veredito, "nao");
  assert.equal(M.simular(base(), "2026-12-01", 60000, 1).veredito, "aperta");
  assert.equal(M.simular(base(), "2026-12-01", 3000000, 12).veredito, "nao");
});

test("plano de dívidas: maior juro primeiro paga menos juros", () => {
  const d = [{ nome: "Cartão", saldo: 100000, juros: 12, pagamento: 15000 }, { nome: "Loja", saldo: 50000, juros: 2, pagamento: 5000 }];
  const a = M.planoDividas(d, 10000, "juros"), b = M.planoDividas(d, 10000, "menor");
  assert.ok(a.possivel && b.possivel);
  assert.ok(a.juros < b.juros);
  assert.equal(a.ordem[0].nome, "Cartão");
  assert.equal(M.planoDividas([{ nome: "x", saldo: 100000, juros: 15, pagamento: 1000 }], 0, "juros").possivel, false);
});

test("sequência perdoa um dia", () => {
  assert.equal(M.sequencia(["2026-12-01", "2026-11-29", "2026-11-28"], "2026-12-01"), 3);
  assert.equal(M.sequencia(["2026-12-01", "2026-11-28"], "2026-12-01"), 1);
});

test("segura dinheiro quando o próximo salário não cobre as contas seguintes", () => {
  const aluguel = { id: "al", nome: "Aluguel", valor: 230000, tipo: "unica", dia: 6, inicio: "2026-12-06", pagas: [] };
  const e = base({ saldo: 100000, contas: [aluguel] });   // salário 2.200 no dia 5, aluguel 2.300 no dia 6
  const r = M.resumo(e, "2026-12-01");
  assert.equal(r.reservado, 10000);
  assert.equal(r.porDia, 22500);                           // (1000 - 100) / 4
  assert.equal(r.apertoFuturo, null);
});

test("chuva quando nem guardando tudo as próximas contas fecham", () => {
  const aluguel = { id: "al", nome: "Aluguel", valor: 400000, tipo: "unica", dia: 6, inicio: "2026-12-06", pagas: [] };
  const r = M.resumo(base({ saldo: 100000, contas: [aluguel] }), "2026-12-01");
  assert.equal(r.clima, "chuva");
  assert.equal(r.porDia, 0);
  assert.equal(r.falta, 80000);
  assert.equal(r.diaDaFalta, "2026-12-06");
});

test("salário que a pessoa disse que ainda não caiu sai da conta de hoje", () => {
  const e = base({ saldo: 100000, contas: [], vistos: { "adiado_r2026-12-05": "2026-12-05" } });
  const r = M.resumo(e, "2026-12-05");
  assert.equal(r.esperadoHoje, 0);
  assert.equal(r.aguardando, 220000);
  assert.equal(M.projecao(e, "2026-12-05", 1)[0].saldo, 100000);
  assert.equal(M.paraConfirmar(e, "2026-12-05").length, 1);   // continua esperando confirmação
});

test("dado estragado não trava nem inventa parcelas", () => {
  const semana = M.ocorrenciasRenda({ valor: 1, freq: "semanal", semana: -2 }, "2026-12-01", "2026-12-20");
  assert.ok(semana.length > 0 && semana.length < 5);
  assert.ok(M.ocorrenciasRenda({ valor: 1, freq: "semanal", semana: NaN }, "2026-12-01", "2026-12-20").length < 5);
  const quitada = { id: "p", nome: "x", valor: 100, tipo: "parcelada", dia: 10, inicio: "2026-12-10", total: 3, jaPagas: 3, pagas: [] };
  assert.equal(M.ocorrenciasConta(quitada, "2026-12-01", "2030-01-01").length, 0);
  assert.equal(M.ocorrenciasConta({ ...quitada, total: 0, jaPagas: 0 }, "2026-12-01", "2030-01-01").length, 0);
});

test("próximo vencimento não pago respeita o dia 31", () => {
  const c = { id: "a", nome: "x", valor: 1, tipo: "mensal", dia: 31, inicio: "2027-01-31", pagas: ["2027-01-31"] };
  assert.equal(M.proximoVencimento(c), "2027-02-28");
  const editada = { ...c, inicio: "2027-02-28", pagas: [] };       // como o formulário salva
  assert.deepEqual(M.ocorrenciasConta(editada, "2027-02-01", "2027-04-01").map((o) => o.data), ["2027-02-28", "2027-03-31"]);
  assert.equal(M.proximoVencimento({ ...c, tipo: "unica" }), null);
});

test("posso comprar considera o ritmo de gasto", () => {
  const gastos = [1, 2, 3, 4, 5, 6].map((d) => ({ valor: 8000, data: "2026-12-0" + d }));
  const e = base({ saldo: 150000, contas: [], gastos });
  const com = M.simular(e, "2026-12-07", 10000, 1);
  const sem = M.simular({ ...e, gastos: [] }, "2026-12-07", 10000, 1);
  assert.ok(com.menorDepois.saldo < sem.menorDepois.saldo);
});
