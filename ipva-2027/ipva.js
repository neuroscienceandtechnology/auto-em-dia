/* Calculadora IPVA 2027 — Auto em Dia. Sem dependências. */
(function () {
  "use strict";
  var APP = "https://apps.apple.com/br/app/id6782536551";
  var FIPE = "https://parallelum.com.br/fipe/api/v1/";

  // Alíquota de referência para automóvel (%). MG e SP: lei estadual/resolução 2027 conferidas.
  // Demais estados: valores de referência (2026), sujeitos a confirmação na SEFAZ.
  var UF = {
    AC: ["Acre", 2], AL: ["Alagoas", 3], AP: ["Amapá", 3], AM: ["Amazonas", 3], BA: ["Bahia", 2.5],
    CE: ["Ceará", 3], DF: ["Distrito Federal", 3.5], ES: ["Espírito Santo", 2], GO: ["Goiás", 3.75],
    MA: ["Maranhão", 2.5], MT: ["Mato Grosso", 3], MS: ["Mato Grosso do Sul", 3], MG: ["Minas Gerais", 4],
    PA: ["Pará", 2.5], PB: ["Paraíba", 2.5], PR: ["Paraná", 1.9], PE: ["Pernambuco", 3], PI: ["Piauí", 3],
    RJ: ["Rio de Janeiro", 4], RN: ["Rio Grande do Norte", 3], RS: ["Rio Grande do Sul", 3], RO: ["Rondônia", 3],
    RR: ["Roraima", 3], SC: ["Santa Catarina", 2], SP: ["São Paulo", 4], SE: ["Sergipe", 3], TO: ["Tocantins", 2]
  };

  // Tipos de veículo com alíquota oficial onde conferida.
  var TIPOS = {
    MG: [["carro", "Carro, SUV, utilitário ou picape cabine dupla", 4], ["picape", "Picape cabine simples ou furgão", 3],
         ["moto", "Moto", 2], ["app", "Carro de aluguel (táxi/aplicativo registrado como aluguel)", 2], ["caminhao", "Caminhão, ônibus ou micro-ônibus", 1]],
    SP: [["carro", "Carro a gasolina ou flex", 4], ["alcool", "Carro só a etanol, GNV ou elétrico", 3],
         ["moto", "Moto", 2], ["caminhao", "Caminhão", 1.5]]
  };

  // Calendários 2027 oficiais (MG: Resolução SEF 6.097/2026; SP: Decreto 70.960/2026).
  var CAL = {
    MG: { desconto: 3, bomPagador: 3, parcelas: 3, minParcelar: 200,
      datas: { 1: ["2027-02-15", "2027-03-15", "2027-04-14"], 2: ["2027-02-15", "2027-03-15", "2027-04-14"],
               3: ["2027-02-16", "2027-03-16", "2027-04-15"], 4: ["2027-02-16", "2027-03-16", "2027-04-15"],
               5: ["2027-02-17", "2027-03-17", "2027-04-16"], 6: ["2027-02-17", "2027-03-17", "2027-04-16"],
               7: ["2027-02-18", "2027-03-18", "2027-04-19"], 8: ["2027-02-18", "2027-03-18", "2027-04-19"],
               9: ["2027-02-19", "2027-03-19", "2027-04-20"], 0: ["2027-02-19", "2027-03-19", "2027-04-20"] },
      oficial: "https://www.fazenda.mg.gov.br/", fonte: "Resolução SEF 6.097/2026" },
    SP: { desconto: 3, bomPagador: 0, parcelas: 0,
      datas: { 1: ["2027-01-11"], 2: ["2027-01-12"], 3: ["2027-01-13"], 4: ["2027-01-14"], 5: ["2027-01-15"],
               6: ["2027-01-18"], 7: ["2027-01-19"], 8: ["2027-01-20"], 9: ["2027-01-21"], 0: ["2027-01-22"] },
      oficial: "https://portal.fazenda.sp.gov.br/servicos/ipva", fonte: "Decreto 70.960/2026" }
  };
  var ISENCAO = { MG: 20, SP: 20 };

  var $ = function (id) { return document.getElementById(id); };
  var brl = function (v) { return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  var dataBR = function (iso) { var p = iso.split("-"); var d = new Date(+p[0], p[1] - 1, +p[2]);
    return d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }); };
  var num = function (s) { s = String(s || "").replace(/[^\d,]/g, "").replace(",", "."); return parseFloat(s) || 0; };

  var root = $("ipva"); if (!root) return;
  var ufSel = $("uf"), tipoSel = $("tipo"), aliq = $("aliq"), valor = $("valor"), placa = $("placa"),
      ano = $("ano"), bom = $("bom"), res = $("res"), aliqNota = $("aliq-nota");
  var fipeAno = null;

  Object.keys(UF).sort(function (a, b) { return UF[a][0].localeCompare(UF[b][0]); }).forEach(function (k) {
    ufSel.insertAdjacentHTML("beforeend", '<option value="' + k + '">' + UF[k][0] + "</option>");
  });
  ufSel.value = root.dataset.uf || localStorage.getItem("ipva_uf") || "MG";

  function montaTipos() {
    var uf = ufSel.value, t = TIPOS[uf];
    tipoSel.innerHTML = t ? t.map(function (x) { return '<option value="' + x[2] + '">' + x[1] + " (" + String(x[2]).replace(".", ",") + "%)</option>"; }).join("")
                          : '<option value="' + UF[uf][1] + '">Carro (referência ' + String(UF[uf][1]).replace(".", ",") + "%)</option>";
    aliq.value = String(tipoSel.value).replace(".", ",");
    aliqNota.textContent = t ? "Alíquota oficial de 2027 em " + UF[uf][0] + "."
      : "Alíquota de referência para carro em " + UF[uf][0] + ". Varia por tipo e, em alguns estados, por potência ou valor: confira na SEFAZ e ajuste se precisar.";
    $("bom-wrap").hidden = !(CAL[uf] && CAL[uf].bomPagador);
    calcula();
  }
  ufSel.addEventListener("change", function () { localStorage.setItem("ipva_uf", ufSel.value); montaTipos(); });
  tipoSel.addEventListener("change", function () { aliq.value = String(tipoSel.value).replace(".", ","); calcula(); });
  [aliq, valor, placa, ano, bom].forEach(function (el) { el.addEventListener("input", calcula); el.addEventListener("change", calcula); });
  valor.addEventListener("blur", function () { var v = num(valor.value); if (v) valor.value = v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); });

  // ---------- FIPE ----------
  var tipoFipe = $("f-tipo"), marca = $("f-marca"), modelo = $("f-modelo"), anoF = $("f-ano"), fst = $("f-status");
  function get(path) { return fetch(FIPE + path).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function opts(sel, list, ph) { sel.innerHTML = '<option value="">' + ph + "</option>" + list.map(function (x) { return '<option value="' + x.codigo + '">' + String(x.nome).replace(/^32000/, "0 km") + "</option>"; }).join(""); sel.disabled = false; }
  function erro() { fst.textContent = "A Tabela FIPE não respondeu agora. Tente de novo em instantes ou digite o valor abaixo."; }
  function carregaMarcas() { marca.disabled = modelo.disabled = anoF.disabled = true; fst.textContent = "Carregando marcas…";
    get(tipoFipe.value + "/marcas").then(function (l) { opts(marca, l, "Marca"); fst.textContent = ""; }).catch(erro); }
  tipoFipe.addEventListener("change", carregaMarcas);
  marca.addEventListener("change", function () { modelo.disabled = anoF.disabled = true; if (!marca.value) return; fst.textContent = "Carregando modelos…";
    get(tipoFipe.value + "/marcas/" + marca.value + "/modelos").then(function (d) { opts(modelo, d.modelos, "Modelo"); fst.textContent = ""; }).catch(erro); });
  modelo.addEventListener("change", function () { anoF.disabled = true; if (!modelo.value) return; fst.textContent = "Carregando anos…";
    get(tipoFipe.value + "/marcas/" + marca.value + "/modelos/" + modelo.value + "/anos").then(function (l) { opts(anoF, l, "Ano"); fst.textContent = ""; }).catch(erro); });
  anoF.addEventListener("change", function () { if (!anoF.value) return; fst.textContent = "Consultando valor…";
    get(tipoFipe.value + "/marcas/" + marca.value + "/modelos/" + modelo.value + "/anos/" + anoF.value).then(function (d) {
      valor.value = num(d.Valor.replace("R$", "")).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
      ano.value = d.AnoModelo && d.AnoModelo < 3000 ? d.AnoModelo : 2027;
      fipeAno = d; fst.innerHTML = "✔ " + d.Modelo + " " + (d.AnoModelo < 3000 ? d.AnoModelo : "0 km") + " · FIPE " + d.MesReferencia.trim() + ": <b>" + d.Valor + "</b>";
      if (tipoFipe.value === "motos" && TIPOS[ufSel.value]) { var m = TIPOS[ufSel.value].filter(function (x) { return x[0] === "moto"; })[0]; if (m) { tipoSel.value = m[2]; aliq.value = String(m[2]).replace(".", ","); } }
      calcula(); res.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }).catch(erro); });
  carregaMarcas();

  // ---------- Cálculo ----------
  function ics(uf, datas, total) {
    var linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Auto em Dia//IPVA 2027//PT"];
    datas.forEach(function (d, i) { var dt = d.replace(/-/g, "");
      linhas.push("BEGIN:VEVENT", "UID:ipva2027-" + uf + "-" + dt + "-" + i + "@autoemdia", "DTSTAMP:20261215T000000Z",
        "DTSTART;VALUE=DATE:" + dt, "SUMMARY:IPVA 2027 " + uf + (datas.length > 1 ? " – " + (i ? (i + 1) + "ª parcela" : "cota única / 1ª parcela") : ""),
        "DESCRIPTION:Valor estimado: " + total + ". Confira o valor oficial na SEFAZ. Lembretes automáticos: app Auto em Dia " + APP,
        "BEGIN:VALARM", "TRIGGER:-P3D", "ACTION:DISPLAY", "DESCRIPTION:IPVA vence em 3 dias", "END:VALARM", "END:VEVENT"); });
    linhas.push("END:VCALENDAR");
    return "data:text/calendar;charset=utf-8," + encodeURIComponent(linhas.join("\r\n"));
  }

  function calcula() {
    var uf = ufSel.value, v = num(valor.value), a = num(aliq.value), cal = CAL[uf], fin = placa.value, anoV = parseInt(ano.value, 10);
    if (!v || !a) { res.innerHTML = '<p class="vazio">Escolha o veículo na Tabela FIPE ou digite o valor para ver o IPVA 2027.</p>'; return; }
    var idade = anoV ? 2027 - anoV : 0;
    if (ISENCAO[uf] && anoV && idade >= ISENCAO[uf]) {
      res.innerHTML = '<div class="big ok">Isento</div><p>Em ' + UF[uf][0] + ", veículos com " + ISENCAO[uf] + " anos ou mais de fabricação não pagam IPVA. Ainda é preciso pagar o licenciamento.</p>" + cta(); return;
    }
    var cheio = v * a / 100, h = "";
    h += '<p class="lbl">IPVA 2027 estimado</p><div class="big">' + brl(cheio) + "</div>";
    h += '<p class="sub">' + brl(v) + " × " + String(a).replace(".", ",") + "% · " + UF[uf][0] + "</p>";
    if (cal) {
      var desc = cal.desconto + (bom.checked && cal.bomPagador ? cal.bomPagador : 0), comDesc = cheio * (1 - desc / 100);
      h += '<div class="linha destaque"><span>À vista com ' + desc + "% de desconto</span><b>" + brl(comDesc) + "</b></div>";
      h += '<div class="linha"><span>Você economiza</span><b class="verde">' + brl(cheio - comDesc) + "</b></div>";
      if (fin !== "") {
        var d = cal.datas[fin];
        h += '<p class="lbl" style="margin-top:18px">Vencimento · placa final ' + fin + "</p>";
        if (cal.parcelas && d.length > 1) {
          h += '<div class="linha"><span>Cota única (com desconto) ou 1ª parcela</span><b>' + dataBR(d[0]) + "</b></div>";
          if (cheio >= (cal.minParcelar || 0)) {
            for (var i = 1; i < d.length; i++) h += '<div class="linha"><span>' + (i + 1) + "ª parcela (" + brl(cheio / cal.parcelas) + ")</span><b>" + dataBR(d[i]) + "</b></div>";
          } else h += '<p class="sub">Valores abaixo de ' + brl(cal.minParcelar) + " não podem ser parcelados.</p>";
        } else {
          h += '<div class="linha"><span>À vista com desconto</span><b>' + dataBR(d[0]) + "</b></div>";
          h += '<p class="sub">Também é possível parcelar; confira as datas das parcelas na SEFAZ-SP.</p>';
        }
        h += '<a class="btn sec" download="ipva-2027-' + uf.toLowerCase() + '.ics" href="' + ics(uf, d, brl(comDesc)) + '">📅 Adicionar ao calendário</a>';
      } else h += '<p class="sub" style="margin-top:14px">👉 Escolha o final da placa para ver a data de vencimento.</p>';
      h += '<p class="fonte">Fonte: ' + cal.fonte + '. A base de cálculo oficial é o valor venal definido pelo estado; confira o valor exato no <a href="' + cal.oficial + '" target="_blank" rel="noopener">site oficial</a> antes de pagar.</p>';
    } else {
      h += '<p class="sub" style="margin-top:14px">O calendário 2027 de ' + UF[uf][0] + ' ainda não está nesta calculadora. <a target="_blank" rel="noopener" href="https://www.google.com/search?q=' + encodeURIComponent("calendário IPVA 2027 " + UF[uf][0] + " SEFAZ") + '">Ver o calendário oficial ↗</a></p>';
      h += '<p class="fonte">Estimativa com alíquota de referência. A base oficial é o valor venal definido pelo estado.</p>';
    }
    var txt = "Calculei meu IPVA 2027: " + brl(cheio) + (cal ? " (" + brl(cheio * (1 - (cal.desconto + (bom.checked && cal.bomPagador ? cal.bomPagador : 0)) / 100)) + " à vista)" : "") + ". Calcule o seu: " + location.href.split("#")[0];
    h += '<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(txt) + '">Compartilhar no WhatsApp</a>';
    res.innerHTML = h + cta();
  }
  function cta() {
    return '<div class="cta"><b>Não perca o prazo nem o desconto.</b><span>O app Auto em Dia avisa antes do vencimento do IPVA, licenciamento, seguro e multas. Grátis.</span><a class="btn app" href="' + APP + '">Baixar grátis na App Store</a></div>';
  }
  montaTipos();
})();
